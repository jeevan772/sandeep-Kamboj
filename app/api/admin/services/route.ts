import { NextResponse } from "next/server";
import { getClientIp, isAdminAuthenticated } from "@/lib/admin-auth";
import { appendAuditLog, listStoredServices, saveStoredServices } from "@/lib/github-store";
import type { ServiceItem } from "@/lib/types";

const ALLOWED_CATEGORIES: ServiceItem["category"][] = [
  "HAIR",
  "GROOMING",
  "SKIN",
  "BRIDAL",
  "NAILS",
];

export async function GET() {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { services } = await listStoredServices();
  return NextResponse.json({ services }, { headers: { "Cache-Control": "no-store" } });
}

export async function POST(request: Request) {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  let raw: unknown;
  try {
    raw = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 });
  }

  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return NextResponse.json({ error: "Invalid request payload." }, { status: 400 });
  }

  const body = raw as Record<string, unknown>;
  const nameEn = typeof body.nameEn === "string" ? body.nameEn.trim() : "";
  const namePa = typeof body.namePa === "string" && body.namePa.trim() ? body.namePa.trim() : nameEn;
  const descEn = typeof body.descEn === "string" ? body.descEn.trim() : "";
  const descPa = typeof body.descPa === "string" && body.descPa.trim() ? body.descPa.trim() : descEn;
  const categoryRaw = typeof body.category === "string" ? body.category.trim().toUpperCase() : "HAIR";
  const priceInr = typeof body.priceInr === "number" ? Math.round(body.priceInr) : Number(body.priceInr);
  const durationMin =
    typeof body.durationMin === "number" ? Math.round(body.durationMin) : Number(body.durationMin);

  if (nameEn.length < 2 || nameEn.length > 80) {
    return NextResponse.json({ error: "Please enter a valid service name." }, { status: 400 });
  }
  if (!ALLOWED_CATEGORIES.includes(categoryRaw as ServiceItem["category"])) {
    return NextResponse.json({ error: "Invalid service category." }, { status: 400 });
  }
  if (!Number.isFinite(priceInr) || priceInr <= 0 || priceInr > 1000000) {
    return NextResponse.json({ error: "Please enter a valid price in INR." }, { status: 400 });
  }
  if (!Number.isFinite(durationMin) || durationMin < 5 || durationMin > 600) {
    return NextResponse.json({ error: "Please enter a valid duration (5-600 min)." }, { status: 400 });
  }

  const { services, sha } = await listStoredServices();
  const slug = nameEn
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 32);
  const id = `${slug || "service"}-${crypto.randomUUID().slice(0, 6)}`;

  const newService: ServiceItem = {
    id,
    nameEn,
    namePa,
    descEn: descEn || `${nameEn} salon treatment.`,
    descPa: descPa || descEn || namePa,
    category: categoryRaw as ServiceItem["category"],
    priceInr,
    durationMin,
    active: true,
    featured: false,
    sortOrder: services.length + 1,
    imageUrl: typeof body.imageUrl === "string" && body.imageUrl.trim() ? body.imageUrl.trim() : "/hair-blowout.jpg",
  };

  try {
    const persisted = await saveStoredServices([...services, newService], sha, `service add: ${nameEn}`);
    await appendAuditLog({
      action: "SERVICE_CREATE",
      entity: "Service",
      entityId: id,
      actor: "admin",
      ipAddress: getClientIp(request),
    });
    return NextResponse.json({ service: newService, persistedToGithub: persisted }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to save service." },
      { status: 500 }
    );
  }
}
