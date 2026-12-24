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

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function PATCH(request: Request, context: RouteContext) {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await context.params;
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
  const { services, sha } = await listStoredServices();
  const idx = services.findIndex((s) => s.id === id);
  if (idx === -1) {
    return NextResponse.json({ error: "Service not found." }, { status: 404 });
  }

  const current = services[idx];
  const categoryCandidate =
    typeof body.category === "string" ? body.category.trim().toUpperCase() : current.category;

  const updated: ServiceItem = {
    ...current,
    active: typeof body.active === "boolean" ? body.active : current.active,
    featured: typeof body.featured === "boolean" ? body.featured : current.featured,
    category: ALLOWED_CATEGORIES.includes(categoryCandidate as ServiceItem["category"])
      ? (categoryCandidate as ServiceItem["category"])
      : current.category,
    priceInr:
      typeof body.priceInr === "number" && Number.isFinite(body.priceInr) && body.priceInr > 0
        ? Math.round(body.priceInr)
        : current.priceInr,
    durationMin:
      typeof body.durationMin === "number" && Number.isFinite(body.durationMin) && body.durationMin >= 5
        ? Math.round(body.durationMin)
        : current.durationMin,
    nameEn:
      typeof body.nameEn === "string" && body.nameEn.trim().length >= 2
        ? body.nameEn.trim()
        : current.nameEn,
    namePa:
      typeof body.namePa === "string" && body.namePa.trim().length >= 1
        ? body.namePa.trim()
        : current.namePa,
    descEn:
      typeof body.descEn === "string" ? body.descEn.trim() : current.descEn,
    descPa:
      typeof body.descPa === "string" ? body.descPa.trim() : current.descPa,
    imageUrl:
      typeof body.imageUrl === "string" && body.imageUrl.trim()
        ? body.imageUrl.trim()
        : current.imageUrl,
  };

  const nextServices = services.map((s, i) => (i === idx ? updated : s));
  try {
    const persisted = await saveStoredServices(nextServices, sha, `service update: ${updated.nameEn}`);
    await appendAuditLog({
      action: "SERVICE_UPDATE",
      entity: "Service",
      entityId: id,
      actor: "admin",
      ipAddress: getClientIp(request),
    });
    return NextResponse.json({ service: updated, persistedToGithub: persisted });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to update service." },
      { status: 500 }
    );
  }
}

export async function DELETE(request: Request, context: RouteContext) {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await context.params;
  const { services, sha } = await listStoredServices();
  const existing = services.find((s) => s.id === id);
  if (!existing) {
    return NextResponse.json({ error: "Service not found." }, { status: 404 });
  }

  const nextServices = services.filter((s) => s.id !== id);
  try {
    const persisted = await saveStoredServices(nextServices, sha, `service delete: ${existing.nameEn}`);
    await appendAuditLog({
      action: "SERVICE_DELETE",
      entity: "Service",
      entityId: id,
      actor: "admin",
      ipAddress: getClientIp(request),
    });
    return NextResponse.json({ ok: true, persistedToGithub: persisted });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to delete service." },
      { status: 500 }
    );
  }
}
