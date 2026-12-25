import { NextResponse } from "next/server";
import { getClientIp, isAdminAuthenticated } from "@/lib/admin-auth";
import { appendAuditLog } from "@/lib/github-store";

const ALLOWED_TYPES: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/jpg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};

const MAX_BYTES = 3 * 1024 * 1024; // 3 MB

export async function POST(request: Request) {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const token = (process.env.GITHUB_TOKEN || "").trim().replace(/^["']|["']$/g, "").trim();
  const repo = (process.env.GITHUB_REPO || "").trim().replace(/^["']|["']$/g, "").trim();
  const branch = (process.env.GITHUB_BRANCH || "").trim().replace(/^["']|["']$/g, "").trim() || "deploy-initial";

  if (!token || !repo) {
    return NextResponse.json(
      {
        error:
          "Photo upload requires GITHUB_TOKEN and GITHUB_REPO in Vercel Environment Variables. You can still paste any image URL directly.",
      },
      { status: 503 }
    );
  }

  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return NextResponse.json({ error: "Invalid upload request." }, { status: 400 });
  }

  const file = formData.get("file");
  if (!(file instanceof File)) {
    return NextResponse.json({ error: "No image file provided." }, { status: 400 });
  }

  const ext = ALLOWED_TYPES[file.type];
  if (!ext) {
    return NextResponse.json(
      { error: "Only JPG, PNG, and WebP images are supported." },
      { status: 400 }
    );
  }

  if (file.size === 0 || file.size > MAX_BYTES) {
    return NextResponse.json(
      { error: "Image must be smaller than 3 MB." },
      { status: 400 }
    );
  }

  const buffer = Buffer.from(await file.arrayBuffer());
  const safeBase = (file.name || "photo")
    .toLowerCase()
    .replace(/\.[^/.]+$/, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 32) || "photo";

  const filename = `${Date.now()}-${safeBase}.${ext}`;
  const repoPath = `public/uploads/${filename}`;
  const apiUrl = `https://api.github.com/repos/${repo}/contents/${repoPath}`;

  const res = await fetch(apiUrl, {
    method: "PUT",
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: "application/vnd.github+json",
      "Content-Type": "application/json",
      "X-GitHub-Api-Version": "2022-11-28",
    },
    body: JSON.stringify({
      message: `upload photo: ${filename}`,
      content: buffer.toString("base64"),
      branch,
    }),
    cache: "no-store",
  });

  if (!res.ok) {
    const message =
      res.status === 401
        ? "GitHub photo upload failed (401 — invalid or expired GITHUB_TOKEN). Update GITHUB_TOKEN in Vercel and redeploy."
        : res.status === 403
          ? `GitHub photo upload failed (403 — permission denied). Give GITHUB_TOKEN "Contents: Read and write" access to ${repo}.`
          : res.status === 404
            ? `GitHub photo upload failed (404 — not found). Check GITHUB_REPO (${repo}) and GITHUB_BRANCH (${branch}).`
            : `GitHub photo upload failed (${res.status}).`;
    return NextResponse.json({ error: message }, { status: 500 });
  }

  // Raw GitHub URL works immediately on Vercel without waiting for a rebuild
  const rawUrl = `https://raw.githubusercontent.com/${repo}/${branch}/${repoPath}`;

  await appendAuditLog({
    action: "PHOTO_UPLOAD",
    entity: "Image",
    entityId: filename,
    actor: "admin",
    ipAddress: getClientIp(request),
  });

  return NextResponse.json({ url: rawUrl, path: `/uploads/${filename}` }, { status: 201 });
}
