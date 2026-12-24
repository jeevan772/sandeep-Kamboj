import { NextResponse } from "next/server";
import {
  ADMIN_COOKIE_NAME,
  createSessionToken,
  getAdminConfigStatus,
  getClientIp,
  getSessionCookieOptions,
  isAdminAuthenticated,
  verifyAdminPassword,
} from "@/lib/admin-auth";
import { appendAuditLog } from "@/lib/github-store";

export async function GET() {
  const authenticated = await isAdminAuthenticated();
  return NextResponse.json(
    {
      authenticated,
      config: getAdminConfigStatus(),
    },
    { headers: { "Cache-Control": "no-store" } }
  );
}

export async function POST(request: Request) {
  const config = getAdminConfigStatus();
  if (!config.authConfigured) {
    return NextResponse.json(
      {
        error: "ADMIN_PASSWORD and SESSION_SECRET must be set in Vercel Environment Variables.",
        config,
      },
      { status: 503 }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 });
  }

  const password =
    body && typeof body === "object" && !Array.isArray(body) && typeof (body as { password?: unknown }).password === "string"
      ? (body as { password: string }).password
      : "";

  if (!verifyAdminPassword(password)) {
    return NextResponse.json({ error: "Invalid password." }, { status: 401 });
  }

  const token = createSessionToken();
  const response = NextResponse.json({ ok: true, authenticated: true, config });
  response.cookies.set({ ...getSessionCookieOptions(request), value: token });

  await appendAuditLog({
    action: "ADMIN_LOGIN",
    entity: "Session",
    actor: "admin",
    ipAddress: getClientIp(request),
  });

  return response;
}

export async function DELETE(request: Request) {
  const response = NextResponse.json({ ok: true, authenticated: false });
  response.cookies.set({
    ...getSessionCookieOptions(request),
    name: ADMIN_COOKIE_NAME,
    value: "",
    maxAge: 0,
  });

  await appendAuditLog({
    action: "ADMIN_LOGOUT",
    entity: "Session",
    actor: "admin",
    ipAddress: getClientIp(request),
  });

  return response;
}
