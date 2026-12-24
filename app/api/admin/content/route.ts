import { NextResponse } from "next/server";
import { getClientIp, isAdminAuthenticated } from "@/lib/admin-auth";
import { appendAuditLog, loadStoredContent, saveStoredSalonInfo } from "@/lib/github-store";
import type { SalonInfo } from "@/lib/types";

const ALLOWED_STRING_KEYS: (keyof SalonInfo)[] = [
  "name",
  "phoneDisplay",
  "whatsappDigits",
  "addressEn",
  "addressPa",
  "hoursEn",
  "hoursPa",
  "taglineEn",
  "taglinePa",
  "announcementEn",
  "announcementPa",
  "mapsUrl",
  "instagramUrl",
];

export async function GET() {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { content } = await loadStoredContent();
  return NextResponse.json({ content }, { headers: { "Cache-Control": "no-store" } });
}

export async function PATCH(request: Request) {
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
  const patch: Partial<SalonInfo> = {};
  for (const key of ALLOWED_STRING_KEYS) {
    if (typeof body[key] === "string") {
      (patch as Record<string, string>)[key] = (body[key] as string).trim();
    }
  }

  if (Object.keys(patch).length === 0) {
    return NextResponse.json({ error: "No valid content fields provided." }, { status: 400 });
  }

  try {
    const { content, persistedToGithub } = await saveStoredSalonInfo(patch, "content: update salon info");
    await appendAuditLog({
      action: "CONTENT_UPDATE",
      entity: "SalonContent",
      actor: "admin",
      ipAddress: getClientIp(request),
    });
    return NextResponse.json({ content, persistedToGithub });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to save content." },
      { status: 500 }
    );
  }
}
