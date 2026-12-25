import type { BookingRecord } from "./booking-store";
import { getBookings } from "./booking-store";
import { defaultContent } from "./content-store";
import type { SalonContent, SalonInfo, ServiceItem } from "./types";

export interface AuditLogRecord {
  id: string;
  action: string;
  entity: string;
  entityId?: string | null;
  actor: string;
  ipAddress?: string | null;
  createdAt: string;
}

const BOOKINGS_PATH = "data/bookings.json";
const SERVICES_PATH = "data/services.json";
const CONTENT_PATH = "data/content.json";
const AUDIT_PATH = "data/audit-logs.json";
const MAX_AUDIT_LOGS = 200;

declare global {
  var __sandeepServices: ServiceItem[] | undefined;
  var __sandeepSalonContent: SalonContent | undefined;
  var __sandeepAuditLogs: AuditLogRecord[] | undefined;
}

function cleanEnv(value?: string): string {
  if (!value) return "";
  return value.trim().replace(/^["']|["']$/g, "").trim();
}

function getGithubConfig() {
  const token = cleanEnv(process.env.GITHUB_TOKEN);
  const repo = cleanEnv(process.env.GITHUB_REPO);
  const branch = cleanEnv(process.env.GITHUB_BRANCH) || "deploy-initial";
  if (!token || !repo) return null;
  return { token, repo, branch };
}

function formatGithubError(
  op: "read" | "write",
  status: number,
  path: string,
  repo: string,
  apiMessage?: string
): string {
  if (status === 401) {
    return `GitHub ${op} failed (401 — invalid or expired GITHUB_TOKEN). Update GITHUB_TOKEN in Vercel Environment Variables and redeploy.`;
  }
  if (status === 403) {
    return `GitHub ${op} failed (403 — permission denied). Give GITHUB_TOKEN "Contents: Read and write" access to ${repo}.`;
  }
  if (status === 404) {
    return `GitHub ${op} failed (404 — not found). Check GITHUB_REPO (${repo}) and GITHUB_BRANCH in Vercel Environment Variables.`;
  }
  return apiMessage
    ? `GitHub ${op} failed (${status}) for ${path}: ${apiMessage}`
    : `GitHub ${op} failed (${status}) for ${path}`;
}

interface GithubFileResult<T> {
  data: T | null;
  sha: string | null;
}

async function readGithubJson<T>(path: string): Promise<GithubFileResult<T>> {
  const cfg = getGithubConfig();
  if (!cfg) return { data: null, sha: null };

  const url = `https://api.github.com/repos/${cfg.repo}/contents/${path}?ref=${encodeURIComponent(cfg.branch)}`;
  const res = await fetch(url, {
    headers: {
      Authorization: `Bearer ${cfg.token}`,
      Accept: "application/vnd.github+json",
      "X-GitHub-Api-Version": "2022-11-28",
    },
    cache: "no-store",
  });

  if (res.status === 404) return { data: null, sha: null };
  if (!res.ok) {
    const errBody = (await res.json().catch(() => null)) as { message?: string } | null;
    throw new Error(formatGithubError("read", res.status, path, cfg.repo, errBody?.message));
  }

  const json = (await res.json()) as { content?: string; sha?: string };
  if (!json.content) return { data: null, sha: json.sha ?? null };
  const decoded = Buffer.from(json.content, "base64").toString("utf8");
  return { data: JSON.parse(decoded) as T, sha: json.sha ?? null };
}

async function writeGithubJson<T>(path: string, data: T, message: string, sha: string | null): Promise<void> {
  const cfg = getGithubConfig();
  if (!cfg) return;

  const url = `https://api.github.com/repos/${cfg.repo}/contents/${path}`;
  const content = Buffer.from(JSON.stringify(data, null, 2), "utf8").toString("base64");
  const body: Record<string, string> = {
    message,
    content,
    branch: cfg.branch,
  };
  if (sha) body.sha = sha;

  const res = await fetch(url, {
    method: "PUT",
    headers: {
      Authorization: `Bearer ${cfg.token}`,
      Accept: "application/vnd.github+json",
      "Content-Type": "application/json",
      "X-GitHub-Api-Version": "2022-11-28",
    },
    body: JSON.stringify(body),
    cache: "no-store",
  });

  if (!res.ok) {
    const errBody = (await res.json().catch(() => null)) as { message?: string } | null;
    throw new Error(formatGithubError("write", res.status, path, cfg.repo, errBody?.message));
  }
}

function getMemoryServices(): ServiceItem[] {
  if (!globalThis.__sandeepServices) {
    globalThis.__sandeepServices = defaultContent.services.map((s) => ({ ...s }));
  }
  return globalThis.__sandeepServices;
}

function getMemoryContent(): SalonContent {
  if (!globalThis.__sandeepSalonContent) {
    globalThis.__sandeepSalonContent = {
      salon: { ...defaultContent.salon },
      services: getMemoryServices(),
      signatureLooks: defaultContent.signatureLooks.map((l) => ({ ...l })),
    };
  }
  return globalThis.__sandeepSalonContent;
}

function getMemoryAuditLogs(): AuditLogRecord[] {
  if (!globalThis.__sandeepAuditLogs) {
    globalThis.__sandeepAuditLogs = [];
  }
  return globalThis.__sandeepAuditLogs;
}

export async function listStoredBookings(): Promise<{ bookings: BookingRecord[]; sha: string | null }> {
  const cfg = getGithubConfig();
  if (!cfg) {
    return { bookings: [...getBookings()].reverse(), sha: null };
  }
  try {
    const result = await readGithubJson<BookingRecord[]>(BOOKINGS_PATH);
    if (result.data && Array.isArray(result.data)) {
      return { bookings: result.data, sha: result.sha };
    }
    return { bookings: [...getBookings()].reverse(), sha: result.sha };
  } catch {
    return { bookings: [...getBookings()].reverse(), sha: null };
  }
}

export async function saveStoredBookings(
  bookings: BookingRecord[],
  sha: string | null,
  message: string
): Promise<boolean> {
  globalThis.__sandeepBookings = [...bookings].reverse();
  const cfg = getGithubConfig();
  if (!cfg) return false;
  await writeGithubJson(BOOKINGS_PATH, bookings, message, sha);
  return true;
}

export async function persistNewBooking(booking: BookingRecord): Promise<void> {
  const cfg = getGithubConfig();
  if (!cfg) return;
  try {
    const { bookings, sha } = await listStoredBookings();
    const updated = [booking, ...bookings.filter((b) => b.id !== booking.id)];
    await writeGithubJson(BOOKINGS_PATH, updated, `booking: ${booking.refCode}`, sha);
  } catch {
    // Keep public booking flow resilient if GitHub API is temporarily unavailable
  }
}

export async function listStoredServices(): Promise<{ services: ServiceItem[]; sha: string | null }> {
  const cfg = getGithubConfig();
  if (!cfg) {
    return { services: getMemoryServices(), sha: null };
  }
  try {
    const result = await readGithubJson<ServiceItem[]>(SERVICES_PATH);
    if (result.data && Array.isArray(result.data)) {
      globalThis.__sandeepServices = result.data;
      return { services: result.data, sha: result.sha };
    }
    return { services: getMemoryServices(), sha: result.sha };
  } catch {
    return { services: getMemoryServices(), sha: null };
  }
}

export async function saveStoredServices(
  services: ServiceItem[],
  sha: string | null,
  message: string
): Promise<boolean> {
  globalThis.__sandeepServices = services;
  const cfg = getGithubConfig();
  if (!cfg) return false;
  await writeGithubJson(SERVICES_PATH, services, message, sha);
  return true;
}

export async function loadStoredContent(): Promise<{ content: SalonContent; sha: string | null }> {
  const cfg = getGithubConfig();
  if (!cfg) {
    return { content: getMemoryContent(), sha: null };
  }
  try {
    const result = await readGithubJson<Partial<SalonContent>>(CONTENT_PATH);
    if (result.data?.salon) {
      const merged: SalonContent = {
        salon: { ...defaultContent.salon, ...result.data.salon },
        services: result.data.services ?? getMemoryServices(),
        signatureLooks: result.data.signatureLooks ?? defaultContent.signatureLooks,
      };
      globalThis.__sandeepSalonContent = merged;
      return { content: merged, sha: result.sha };
    }
    return { content: getMemoryContent(), sha: result.sha };
  } catch {
    return { content: getMemoryContent(), sha: null };
  }
}

export async function saveStoredSalonInfo(
  patch: Partial<SalonInfo>,
  message: string
): Promise<{ content: SalonContent; persistedToGithub: boolean }> {
  const { content, sha } = await loadStoredContent();
  const updated: SalonContent = {
    ...content,
    salon: { ...content.salon, ...patch },
  };
  globalThis.__sandeepSalonContent = updated;
  const cfg = getGithubConfig();
  if (!cfg) return { content: updated, persistedToGithub: false };
  await writeGithubJson(CONTENT_PATH, updated, message, sha);
  return { content: updated, persistedToGithub: true };
}

export async function saveStoredFullContent(
  patch: {
    salon?: Partial<SalonInfo>;
    signatureLooks?: SalonContent["signatureLooks"];
  },
  message: string
): Promise<{ content: SalonContent; persistedToGithub: boolean }> {
  const { content, sha } = await loadStoredContent();
  const updated: SalonContent = {
    ...content,
    salon: patch.salon ? { ...content.salon, ...patch.salon } : content.salon,
    signatureLooks: patch.signatureLooks ?? content.signatureLooks,
  };
  globalThis.__sandeepSalonContent = updated;
  const cfg = getGithubConfig();
  if (!cfg) return { content: updated, persistedToGithub: false };
  await writeGithubJson(CONTENT_PATH, updated, message, sha);
  return { content: updated, persistedToGithub: true };
}

export async function loadLiveSalonContent(): Promise<SalonContent> {
  const [{ content }, { services }] = await Promise.all([
    loadStoredContent(),
    listStoredServices(),
  ]);
  return {
    salon: content.salon,
    services,
    signatureLooks: content.signatureLooks,
  };
}

export async function listAuditLogs(): Promise<AuditLogRecord[]> {
  const cfg = getGithubConfig();
  if (!cfg) {
    return getMemoryAuditLogs();
  }
  try {
    const result = await readGithubJson<AuditLogRecord[]>(AUDIT_PATH);
    if (result.data && Array.isArray(result.data)) {
      globalThis.__sandeepAuditLogs = result.data;
      return result.data;
    }
    return getMemoryAuditLogs();
  } catch {
    return getMemoryAuditLogs();
  }
}

export async function appendAuditLog(entry: Omit<AuditLogRecord, "id" | "createdAt">): Promise<void> {
  const record: AuditLogRecord = {
    ...entry,
    id: crypto.randomUUID(),
    createdAt: new Date().toISOString(),
  };

  const memory = getMemoryAuditLogs();
  const updated = [record, ...memory].slice(0, MAX_AUDIT_LOGS);
  globalThis.__sandeepAuditLogs = updated;

  const cfg = getGithubConfig();
  if (!cfg) return;
  try {
    const result = await readGithubJson<AuditLogRecord[]>(AUDIT_PATH);
    const existing = result.data && Array.isArray(result.data) ? result.data : [];
    const nextLogs = [record, ...existing].slice(0, MAX_AUDIT_LOGS);
    await writeGithubJson(AUDIT_PATH, nextLogs, `audit: ${entry.action}`, result.sha);
  } catch {
    // Non-fatal audit logging failure
  }
}
