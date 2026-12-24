import { createHash, createHmac, timingSafeEqual } from "crypto";
import { cookies } from "next/headers";

export const ADMIN_COOKIE_NAME = "sk_admin_session";
const SESSION_MAX_AGE_SECONDS = 60 * 60 * 24 * 7; // 7 days

function sha256(value: string): Buffer {
  return createHash("sha256").update(value, "utf8").digest();
}

export function getAdminConfigStatus() {
  const hasPassword = Boolean(process.env.ADMIN_PASSWORD?.trim());
  const hasSecret = Boolean(process.env.SESSION_SECRET?.trim());
  const hasGithubToken = Boolean(process.env.GITHUB_TOKEN?.trim());
  const hasGithubRepo = Boolean(process.env.GITHUB_REPO?.trim());
  const githubBranch = process.env.GITHUB_BRANCH?.trim() || "deploy-initial";

  return {
    authConfigured: hasPassword && hasSecret,
    hasPassword,
    hasSecret,
    githubConfigured: hasGithubToken && hasGithubRepo,
    hasGithubToken,
    hasGithubRepo,
    githubRepo: process.env.GITHUB_REPO?.trim() || null,
    githubBranch,
    siteUrl: process.env.NEXT_PUBLIC_SITE_URL?.trim() || null,
  };
}

export function verifyAdminPassword(inputPassword: string): boolean {
  const configured = process.env.ADMIN_PASSWORD;
  if (!configured || !configured.trim()) return false;
  if (!inputPassword) return false;
  return timingSafeEqual(sha256(inputPassword), sha256(configured));
}

function signPayload(payloadB64: string, secret: string): string {
  return createHmac("sha256", secret).update(payloadB64).digest("base64url");
}

export function createSessionToken(): string {
  const secret = process.env.SESSION_SECRET?.trim();
  if (!secret) {
    throw new Error("SESSION_SECRET is not configured.");
  }
  const now = Math.floor(Date.now() / 1000);
  const payload = JSON.stringify({ role: "admin", iat: now, exp: now + SESSION_MAX_AGE_SECONDS });
  const payloadB64 = Buffer.from(payload, "utf8").toString("base64url");
  const signature = signPayload(payloadB64, secret);
  return `${payloadB64}.${signature}`;
}

export function verifySessionToken(token: string | undefined): boolean {
  const secret = process.env.SESSION_SECRET?.trim();
  if (!secret || !token) return false;

  const dotIdx = token.indexOf(".");
  if (dotIdx <= 0) return false;

  const payloadB64 = token.slice(0, dotIdx);
  const providedSig = token.slice(dotIdx + 1);
  if (!payloadB64 || !providedSig) return false;

  const expectedSig = signPayload(payloadB64, secret);
  const a = Buffer.from(providedSig, "utf8");
  const b = Buffer.from(expectedSig, "utf8");
  if (a.length !== b.length || !timingSafeEqual(a, b)) return false;

  try {
    const parsed = JSON.parse(Buffer.from(payloadB64, "base64url").toString("utf8")) as {
      role?: string;
      exp?: number;
    };
    if (parsed.role !== "admin") return false;
    if (typeof parsed.exp !== "number" || parsed.exp < Math.floor(Date.now() / 1000)) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

export async function isAdminAuthenticated(): Promise<boolean> {
  const cookieStore = await cookies();
  const token = cookieStore.get(ADMIN_COOKIE_NAME)?.value;
  return verifySessionToken(token);
}

export function shouldUseSecureCookie(request: Request): boolean {
  const override = process.env.COOKIE_SECURE?.trim().toLowerCase();
  if (override === "true") return true;
  if (override === "false") return false;
  const proto = request.headers.get("x-forwarded-proto");
  if (proto) return proto.split(",")[0].trim() === "https";
  return request.url.startsWith("https://");
}

export function getSessionCookieOptions(request: Request) {
  return {
    name: ADMIN_COOKIE_NAME,
    httpOnly: true,
    sameSite: "lax" as const,
    secure: shouldUseSecureCookie(request),
    path: "/",
    maxAge: SESSION_MAX_AGE_SECONDS,
  };
}

export function getClientIp(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) return forwarded.split(",")[0].trim().slice(0, 64);
  return request.headers.get("x-real-ip")?.trim().slice(0, 64) || "unknown";
}
