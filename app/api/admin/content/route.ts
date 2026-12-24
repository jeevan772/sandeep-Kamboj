import { NextResponse } from "next/server";
import { getClientIp, isAdminAuthenticated } from "@/lib/admin-auth";
import { appendAuditLog, loadStoredContent, saveStoredFullContent } from "@/lib/github-store";
import type { BeforeAfterPair, LookCardItem, SalonInfo } from "@/lib/types";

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
  "studioImageUrl",
  "beforeImageUrl",
  "afterImageUrl",
];

function sanitizeTransformations(input: unknown): BeforeAfterPair[] | undefined {
  if (!Array.isArray(input)) return undefined;
  const result: BeforeAfterPair[] = [];
  for (let i = 0; i < input.length; i++) {
    const item = input[i];
    if (!item || typeof item !== "object" || Array.isArray(item)) continue;
    const obj = item as Record<string, unknown>;
    const beforeImageUrl = typeof obj.beforeImageUrl === "string" ? obj.beforeImageUrl.trim() : "";
    const afterImageUrl = typeof obj.afterImageUrl === "string" ? obj.afterImageUrl.trim() : "";
    if (!beforeImageUrl || !afterImageUrl) continue;
    result.push({
      id: typeof obj.id === "string" && obj.id.trim() ? obj.id.trim() : `pair-${i + 1}`,
      labelEn: typeof obj.labelEn === "string" && obj.labelEn.trim() ? obj.labelEn.trim() : `Look ${i + 1}`,
      labelPa: typeof obj.labelPa === "string" && obj.labelPa.trim() ? obj.labelPa.trim() : `ਲੁੱਕ ${i + 1}`,
      beforeImageUrl,
      afterImageUrl,
    });
  }
  return result;
}

function sanitizeSignatureLooks(input: unknown): LookCardItem[] | undefined {
  if (!Array.isArray(input)) return undefined;
  const result: LookCardItem[] = [];
  for (let i = 0; i < input.length; i++) {
    const item = input[i];
    if (!item || typeof item !== "object" || Array.isArray(item)) continue;
    const obj = item as Record<string, unknown>;
    result.push({
      id: typeof obj.id === "string" && obj.id.trim() ? obj.id.trim() : `look-${i + 1}`,
      num: typeof obj.num === "string" && obj.num.trim() ? obj.num.trim() : String(i + 1).padStart(2, "0"),
      tag: typeof obj.tag === "string" && obj.tag.trim() ? obj.tag.trim().toUpperCase() : "STYLE",
      titleEn: typeof obj.titleEn === "string" && obj.titleEn.trim() ? obj.titleEn.trim() : `Look ${i + 1}`,
      titlePa: typeof obj.titlePa === "string" && obj.titlePa.trim() ? obj.titlePa.trim() : `ਲੁੱਕ ${i + 1}`,
      imageUrl: typeof obj.imageUrl === "string" ? obj.imageUrl.trim() : undefined,
      pos: typeof obj.pos === "string" && obj.pos.trim() ? obj.pos.trim() : "object-center",
      sortOrder: typeof obj.sortOrder === "number" ? obj.sortOrder : i + 1,
    });
  }
  return result;
}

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
  const salonPatch: Partial<SalonInfo> = {};
  for (const key of ALLOWED_STRING_KEYS) {
    if (typeof body[key] === "string") {
      (salonPatch as Record<string, string>)[key] = (body[key] as string).trim();
    }
  }

  const transformations = sanitizeTransformations(body.transformations);
  if (transformations) {
    salonPatch.transformations = transformations;
    if (transformations[0]) {
      salonPatch.beforeImageUrl = transformations[0].beforeImageUrl;
      salonPatch.afterImageUrl = transformations[0].afterImageUrl;
    }
  }

  const signatureLooks = sanitizeSignatureLooks(body.signatureLooks);

  if (Object.keys(salonPatch).length === 0 && !signatureLooks) {
    return NextResponse.json({ error: "No valid content fields provided." }, { status: 400 });
  }

  try {
    const { content, persistedToGithub } = await saveStoredFullContent(
      {
        salon: Object.keys(salonPatch).length > 0 ? salonPatch : undefined,
        signatureLooks,
      },
      "content: update salon details and photos"
    );
    await appendAuditLog({
      action: signatureLooks ? "PHOTOS_CONTENT_UPDATE" : "CONTENT_UPDATE",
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
