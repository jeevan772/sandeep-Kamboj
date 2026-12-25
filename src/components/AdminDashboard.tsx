"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { AuditLogsViewer, type AuditLogEntry } from "./AuditLogsViewer";
import { BookingsManager, type AdminBooking } from "./BookingsManager";
import type { BeforeAfterPair, LookCardItem, SalonInfo, ServiceItem } from "@/lib/types";

export interface AdminConfigStatus {
  authConfigured: boolean;
  hasPassword: boolean;
  hasSecret: boolean;
  redisConfigured?: boolean;
  hasRedisUrl?: boolean;
  hasRedisToken?: boolean;
  storageMode?: "redis" | "github" | "local";
  githubConfigured: boolean;
  hasGithubToken: boolean;
  hasGithubRepo: boolean;
  githubRepo: string | null;
  githubBranch: string;
  siteUrl: string | null;
}

const LOCAL_SERVICES_KEY = "thelooks_local_services_v1";
const LOCAL_CONTENT_KEY = "thelooks_local_content_v1";
const LOCAL_BOOKINGS_KEY = "thelooks_local_bookings_v1";

function readLocalJson<T>(key: string): T | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return null;
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

function writeLocalJson<T>(key: string, value: T): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage quota / private mode errors
  }
}

interface Props {
  initialAuthenticated: boolean;
  initialConfig: AdminConfigStatus;
}

type TabKey = "bookings" | "services" | "photos" | "content" | "logs" | "api";

const EMPTY_SALON_FORM = {
  name: "",
  phoneDisplay: "",
  whatsappDigits: "",
  addressEn: "",
  addressPa: "",
  hoursEn: "",
  hoursPa: "",
  taglineEn: "",
  taglinePa: "",
  announcementEn: "",
  announcementPa: "",
  studioImageUrl: "/salon-interior.jpg",
};

const SERVICE_CATEGORIES: ServiceItem["category"][] = [
  "HAIR",
  "GROOMING",
  "SKIN",
  "BRIDAL",
  "NAILS",
];

function PhotoField({
  label,
  value,
  onChange,
  onUpload,
  uploading,
  canUpload,
}: {
  label: string;
  value: string;
  onChange: (url: string) => void;
  onUpload: (file: File) => void;
  uploading: boolean;
  canUpload: boolean;
}) {
  return (
    <div className="space-y-1.5">
      <label className="block text-[11px] font-medium text-[#CFC8BA]">{label}</label>
      <div className="flex items-start gap-2.5">
        <div className="h-14 w-14 shrink-0 overflow-hidden rounded-lg border border-white/15 bg-[#0B0B0C]">
          {value ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={value} alt={label} className="h-full w-full object-cover" />
          ) : (
            <div className="flex h-full w-full items-center justify-center text-[10px] text-[#9E9789]">
              No pic
            </div>
          )}
        </div>
        <div className="min-w-0 flex-1 space-y-1.5">
          <input
            type="text"
            value={value}
            onChange={(e) => onChange(e.target.value)}
            placeholder="https://... or /hair-blowout.jpg"
            className="w-full rounded-lg border border-white/15 bg-[#0B0B0C] px-2.5 py-1.5 text-xs text-[#F5F2EB] outline-none focus:border-[#DFB775]"
          />
          <label
            className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] font-medium transition ${
              canUpload
                ? "border-[#DFB775]/40 text-[#DFB775] hover:bg-[#DFB775]/10"
                : "border-white/15 text-[#9E9789]"
            }`}
          >
            <span>{uploading ? "Uploading..." : "Upload Photo (ਫੋਟੋ ਚੁਣੋ)"}</span>
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp"
              className="hidden"
              disabled={uploading}
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) onUpload(file);
                e.currentTarget.value = "";
              }}
            />
          </label>
        </div>
      </div>
    </div>
  );
}

export function AdminDashboard({ initialAuthenticated, initialConfig }: Props) {
  const [authenticated, setAuthenticated] = useState(initialAuthenticated);
  const [config, setConfig] = useState<AdminConfigStatus>(initialConfig);
  const [activeTab, setActiveTab] = useState<TabKey>("services");

  const [password, setPassword] = useState("");
  const [authError, setAuthError] = useState<string | null>(null);
  const [submittingLogin, setSubmittingLogin] = useState(false);

  const [bookings, setBookings] = useState<AdminBooking[]>([]);
  const [services, setServices] = useState<ServiceItem[]>([]);
  const [logs, setLogs] = useState<AuditLogEntry[]>([]);
  const [salonForm, setSalonForm] = useState(EMPTY_SALON_FORM);
  const [transformations, setTransformations] = useState<BeforeAfterPair[]>([]);
  const [signatureLooks, setSignatureLooks] = useState<LookCardItem[]>([]);

  const [editingServiceId, setEditingServiceId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState<ServiceItem | null>(null);

  const [newService, setNewService] = useState({
    nameEn: "",
    namePa: "",
    category: "HAIR" as ServiceItem["category"],
    priceInr: "799",
    durationMin: "45",
    imageUrl: "/hair-blowout.jpg",
  });

  const [uploadingKey, setUploadingKey] = useState<string | null>(null);
  const [loadingData, setLoadingData] = useState(false);
  const [saving, setSaving] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const notify = (msg: string, isError = false) => {
    if (isError) {
      setErrorMessage(msg);
      setStatusMessage(null);
    } else {
      setStatusMessage(msg);
      setErrorMessage(null);
    }
  };

  const uploadPhotoFile = async (file: File, key: string, onUploaded: (url: string) => void) => {
    setUploadingKey(key);
    setErrorMessage(null);
    try {
      const formData = new FormData();
      formData.append("file", file);
      const res = await fetch("/api/admin/upload", {
        method: "POST",
        body: formData,
      });
      const data = (await res.json()) as { error?: string; url?: string };
      if (!res.ok || !data.url) {
        notify(data.error || "Photo upload failed.", true);
        return;
      }
      onUploaded(data.url);
      notify("Photo uploaded! Remember to tap Save to publish it.");
    } catch {
      notify("Network error while uploading photo.", true);
    } finally {
      setUploadingKey(null);
    }
  };

  const isOnlineStorage = Boolean(config.redisConfigured || config.githubConfigured);

  const loadAllData = useCallback(async () => {
    setLoadingData(true);
    setErrorMessage(null);
    try {
      const [bookingsRes, servicesRes, contentRes, logsRes] = await Promise.all([
        fetch("/api/admin/bookings", { cache: "no-store" }),
        fetch("/api/admin/services", { cache: "no-store" }),
        fetch("/api/admin/content", { cache: "no-store" }),
        fetch("/api/admin/audit-logs", { cache: "no-store" }),
      ]);

      if (bookingsRes.status === 401 || servicesRes.status === 401) {
        setAuthenticated(false);
        return;
      }

      if (bookingsRes.ok) {
        const data = (await bookingsRes.json()) as { bookings?: AdminBooking[] };
        const remote = data.bookings ?? [];
        const local = !isOnlineStorage ? readLocalJson<AdminBooking[]>(LOCAL_BOOKINGS_KEY) : null;
        setBookings(local && local.length > 0 && remote.length === 0 ? local : remote);
      }
      if (servicesRes.ok) {
        const data = (await servicesRes.json()) as { services?: ServiceItem[] };
        const remote = data.services ?? [];
        const local = !isOnlineStorage ? readLocalJson<ServiceItem[]>(LOCAL_SERVICES_KEY) : null;
        setServices(local && local.length > 0 ? local : remote);
      }
      if (contentRes.ok) {
        const data = (await contentRes.json()) as {
          content?: { salon?: SalonInfo; signatureLooks?: LookCardItem[] };
        };
        const localContent = !isOnlineStorage
          ? readLocalJson<{
              salonForm?: typeof EMPTY_SALON_FORM;
              transformations?: BeforeAfterPair[];
              signatureLooks?: LookCardItem[];
            }>(LOCAL_CONTENT_KEY)
          : null;

        const s = data.content?.salon;
        if (localContent?.salonForm) {
          setSalonForm(localContent.salonForm);
        } else if (s) {
          setSalonForm({
            name: s.name || "",
            phoneDisplay: s.phoneDisplay || "",
            whatsappDigits: s.whatsappDigits || "",
            addressEn: s.addressEn || "",
            addressPa: s.addressPa || "",
            hoursEn: s.hoursEn || "",
            hoursPa: s.hoursPa || "",
            taglineEn: s.taglineEn || "",
            taglinePa: s.taglinePa || "",
            announcementEn: s.announcementEn || "",
            announcementPa: s.announcementPa || "",
            studioImageUrl: s.studioImageUrl || "/salon-interior.jpg",
          });
        }
        setTransformations(localContent?.transformations ?? s?.transformations ?? []);
        setSignatureLooks(localContent?.signatureLooks ?? data.content?.signatureLooks ?? []);
      }
      if (logsRes.ok) {
        const data = (await logsRes.json()) as { logs?: AuditLogEntry[] };
        setLogs(data.logs ?? []);
      }
    } catch {
      notify("Failed to load admin data. Please refresh.", true);
    } finally {
      setLoadingData(false);
    }
  }, [isOnlineStorage]);

  useEffect(() => {
    if (authenticated) {
      void loadAllData();
    }
  }, [authenticated, loadAllData]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmittingLogin(true);
    setAuthError(null);
    try {
      const res = await fetch("/api/admin/session", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password }),
      });
      const data = (await res.json()) as {
        error?: string;
        authenticated?: boolean;
        config?: AdminConfigStatus;
      };
      if (data.config) setConfig(data.config);
      if (!res.ok) {
        setAuthError(data.error || "Login failed.");
        return;
      }
      setPassword("");
      setAuthenticated(true);
    } catch {
      setAuthError("Network error while signing in.");
    } finally {
      setSubmittingLogin(false);
    }
  };

  const handleLogout = async () => {
    await fetch("/api/admin/session", { method: "DELETE" });
    setAuthenticated(false);
    setBookings([]);
    setLogs([]);
    setStatusMessage(null);
    setErrorMessage(null);
  };

  const handleBookingStatus = async (id: string, status: string) => {
    const res = await fetch(`/api/admin/bookings/${encodeURIComponent(id)}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status }),
    });
    const data = (await res.json().catch(() => ({}))) as { error?: string; persistedToGithub?: boolean };
    if (!res.ok && !(!isOnlineStorage && res.status === 404)) {
      notify(data.error || "Could not update booking status.", true);
      return;
    }
    setBookings((prev) => {
      const next = prev.map((b) => (b.id === id ? { ...b, status } : b));
      if (!isOnlineStorage) writeLocalJson(LOCAL_BOOKINGS_KEY, next);
      return next;
    });
    notify(
      data.persistedToGithub
        ? "Booking status updated & saved online."
        : "Booking status saved on this phone (connect Upstash Redis or GITHUB_TOKEN for live online sync)."
    );
  };

  const handleBookingDelete = async (id: string) => {
    const res = await fetch(`/api/admin/bookings/${encodeURIComponent(id)}`, {
      method: "DELETE",
    });
    const data = (await res.json().catch(() => ({}))) as { error?: string; persistedToGithub?: boolean };
    if (!res.ok && !(!isOnlineStorage && res.status === 404)) {
      notify(data.error || "Could not delete booking.", true);
      return;
    }
    setBookings((prev) => {
      const next = prev.filter((b) => b.id !== id);
      if (!isOnlineStorage) writeLocalJson(LOCAL_BOOKINGS_KEY, next);
      return next;
    });
    notify(data.persistedToGithub ? "Booking deleted & synced online." : "Booking deleted from this phone.");
  };

  const startEditService = (service: ServiceItem) => {
    setEditingServiceId(service.id);
    setEditDraft({ ...service });
  };

  const cancelEditService = () => {
    setEditingServiceId(null);
    setEditDraft(null);
  };

  const saveEditService = async () => {
    if (!editDraft) return;
    setSaving(true);
    try {
      const res = await fetch(`/api/admin/services/${encodeURIComponent(editDraft.id)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          nameEn: editDraft.nameEn,
          namePa: editDraft.namePa,
          category: editDraft.category,
          priceInr: Number(editDraft.priceInr),
          durationMin: Number(editDraft.durationMin),
          imageUrl: editDraft.imageUrl,
          active: editDraft.active,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        error?: string;
        service?: ServiceItem;
        persistedToGithub?: boolean;
      };
      if (!res.ok && !(!isOnlineStorage && res.status === 404)) {
        notify(data.error || "Could not update service.", true);
        return;
      }
      const savedService: ServiceItem = data.service ?? {
        ...editDraft,
        priceInr: Math.round(Number(editDraft.priceInr)),
        durationMin: Math.round(Number(editDraft.durationMin)),
      };
      setServices((prev) => {
        const next = prev.map((s) => (s.id === savedService.id ? savedService : s));
        if (!isOnlineStorage) writeLocalJson(LOCAL_SERVICES_KEY, next);
        return next;
      });
      setEditingServiceId(null);
      setEditDraft(null);
      notify(
        data.persistedToGithub
          ? "Service rate, time & photo saved online!"
          : "Saved on this phone (connect Upstash Redis or GITHUB_TOKEN so customers see it live)."
      );
    } finally {
      setSaving(false);
    }
  };

  const handleServiceToggle = async (id: string, active: boolean) => {
    const res = await fetch(`/api/admin/services/${encodeURIComponent(id)}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ active }),
    });
    const data = (await res.json().catch(() => ({}))) as { error?: string; persistedToGithub?: boolean };
    if (!res.ok && !(!isOnlineStorage && res.status === 404)) {
      notify(data.error || "Could not update service.", true);
      return;
    }
    setServices((prev) => {
      const next = prev.map((s) => (s.id === id ? { ...s, active } : s));
      if (!isOnlineStorage) writeLocalJson(LOCAL_SERVICES_KEY, next);
      return next;
    });
    notify(data.persistedToGithub ? "Service visibility updated online." : "Saved on this phone.");
  };

  const handleServiceDelete = async (id: string) => {
    const res = await fetch(`/api/admin/services/${encodeURIComponent(id)}`, {
      method: "DELETE",
    });
    const data = (await res.json().catch(() => ({}))) as { error?: string; persistedToGithub?: boolean };
    if (!res.ok && !(!isOnlineStorage && res.status === 404)) {
      notify(data.error || "Could not delete service.", true);
      return;
    }
    setServices((prev) => {
      const next = prev.filter((s) => s.id !== id);
      if (!isOnlineStorage) writeLocalJson(LOCAL_SERVICES_KEY, next);
      return next;
    });
    notify(data.persistedToGithub ? "Service deleted & synced online." : "Service deleted from this phone.");
  };

  const handleAddService = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch("/api/admin/services", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          nameEn: newService.nameEn,
          namePa: newService.namePa || newService.nameEn,
          category: newService.category,
          priceInr: Number(newService.priceInr),
          durationMin: Number(newService.durationMin),
          imageUrl: newService.imageUrl,
        }),
      });
      const data = (await res.json()) as {
        error?: string;
        service?: ServiceItem;
        persistedToGithub?: boolean;
      };
      if (!res.ok || !data.service) {
        notify(data.error || "Could not create service.", true);
        return;
      }
      setServices((prev) => {
        const next = [...prev, data.service!];
        if (!isOnlineStorage) writeLocalJson(LOCAL_SERVICES_KEY, next);
        return next;
      });
      setNewService({
        nameEn: "",
        namePa: "",
        category: "HAIR",
        priceInr: "799",
        durationMin: "45",
        imageUrl: "/hair-blowout.jpg",
      });
      notify(
        data.persistedToGithub
          ? "New service added & live online!"
          : "New service saved on this phone (connect Upstash Redis or GITHUB_TOKEN for live sync)."
      );
    } finally {
      setSaving(false);
    }
  };

  const handleSavePhotosAndLooks = async () => {
    setSaving(true);
    try {
      const res = await fetch("/api/admin/content", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          studioImageUrl: salonForm.studioImageUrl,
          transformations,
          signatureLooks,
        }),
      });
      const data = (await res.json()) as { error?: string; persistedToGithub?: boolean };
      if (!res.ok) {
        notify(data.error || "Could not save photos.", true);
        return;
      }
      if (!isOnlineStorage) {
        writeLocalJson(LOCAL_CONTENT_KEY, { salonForm, transformations, signatureLooks });
      }
      notify(
        data.persistedToGithub
          ? "All photos & looks saved live online!"
          : "Photos saved on this phone (connect Upstash Redis or GITHUB_TOKEN for live sync)."
      );
    } finally {
      setSaving(false);
    }
  };

  const handleSaveContent = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch("/api/admin/content", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(salonForm),
      });
      const data = (await res.json()) as { error?: string; persistedToGithub?: boolean };
      if (!res.ok) {
        notify(data.error || "Could not save content.", true);
        return;
      }
      if (!isOnlineStorage) {
        writeLocalJson(LOCAL_CONTENT_KEY, { salonForm, transformations, signatureLooks });
      }
      notify(
        data.persistedToGithub
          ? "Salon details saved live online!"
          : "Salon details saved on this phone (connect Upstash Redis or GITHUB_TOKEN for live sync)."
      );
    } finally {
      setSaving(false);
    }
  };

  if (!authenticated) {
    return (
      <main className="min-h-[100dvh] bg-[#0B0B0C] px-5 py-16 text-[#F5F2EB]">
        <div className="mx-auto max-w-md rounded-2xl border border-[#DFB775]/25 bg-[#141416] p-6 shadow-2xl">
          <p className="text-xs font-semibold tracking-[0.24em] text-[#DFB775]">
            THE LOOKS — SALON BY SANDEEP KAMBOJ
          </p>
          <h1 className="mt-3 text-2xl font-bold">Admin Sign In</h1>
          <p className="mt-2 text-xs text-[#CFC8BA]">
            Enter your <code className="text-[#DFB775]">ADMIN_PASSWORD</code> configured in Vercel Environment Variables.
          </p>

          {!config.authConfigured && (
            <div className="mt-4 rounded-xl border border-amber-500/40 bg-amber-500/10 p-3.5 text-xs text-amber-200">
              <p className="font-semibold">Environment variables missing on server:</p>
              <ul className="mt-1.5 list-disc space-y-1 pl-4">
                {!config.hasPassword && <li><code>ADMIN_PASSWORD</code> is not set</li>}
                {!config.hasSecret && <li><code>SESSION_SECRET</code> is not set</li>}
              </ul>
              <p className="mt-2 text-amber-100/80">
                Add them in Vercel → Settings → Environment Variables, then Redeploy.
              </p>
            </div>
          )}

          <form onSubmit={handleLogin} className="mt-5 space-y-4">
            <div>
              <label htmlFor="admin-password" className="block text-xs font-medium text-[#CFC8BA]">
                Admin Password
              </label>
              <input
                id="admin-password"
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter password"
                className="mt-1.5 w-full rounded-lg border border-white/15 bg-[#0B0B0C] px-3.5 py-2.5 text-sm text-[#F5F2EB] outline-none focus:border-[#DFB775]"
              />
            </div>

            {authError && (
              <p className="rounded-lg border border-red-500/40 bg-red-500/10 px-3 py-2 text-xs text-red-200">
                {authError}
              </p>
            )}

            <button
              type="submit"
              disabled={submittingLogin || !config.authConfigured}
              className="w-full rounded-lg bg-[#DFB775] px-4 py-2.5 text-sm font-semibold text-[#0B0B0C] transition hover:bg-[#e8c68b] disabled:opacity-50"
            >
              {submittingLogin ? "Signing in..." : "Sign In"}
            </button>
          </form>

          <div className="mt-6 flex items-center justify-between border-t border-white/10 pt-4 text-xs text-[#9E9789]">
            <Link href="/" className="hover:text-[#DFB775]">
              ← Back to site
            </Link>
            <Link href="/api/health" className="hover:text-[#DFB775]">
              API Health
            </Link>
          </div>
        </div>
      </main>
    );
  }

  const tabs: { key: TabKey; label: string }[] = [
    { key: "services", label: `Rates & Services (${services.length})` },
    { key: "photos", label: "Photos & Looks" },
    { key: "bookings", label: `Bookings (${bookings.length})` },
    { key: "content", label: "Salon Info" },
    { key: "logs", label: "Logs" },
    { key: "api", label: "API Status" },
  ];

  return (
    <main className="min-h-[100dvh] bg-[#0B0B0C] px-4 py-8 text-[#F5F2EB] sm:px-6">
      <div className="mx-auto max-w-5xl">
        <header className="flex flex-col justify-between gap-4 border-b border-[#DFB775]/20 pb-5 sm:flex-row sm:items-center">
          <div>
            <p className="text-[11px] font-semibold tracking-[0.24em] text-[#DFB775]">
              THE LOOKS — SALON BY SANDEEP KAMBOJ
            </p>
            <h1 className="mt-1 text-2xl font-bold sm:text-3xl">Admin Dashboard</h1>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => void loadAllData()}
              disabled={loadingData}
              className="rounded-lg border border-white/15 px-3 py-1.5 text-xs font-medium text-[#F5F2EB] hover:border-[#DFB775] disabled:opacity-50"
            >
              {loadingData ? "Refreshing..." : "Refresh"}
            </button>
            <Link
              href="/"
              className="rounded-lg border border-white/15 px-3 py-1.5 text-xs font-medium text-[#F5F2EB] hover:border-[#DFB775]"
            >
              View Live Site
            </Link>
            <button
              type="button"
              onClick={() => void handleLogout()}
              className="rounded-lg border border-red-500/40 px-3 py-1.5 text-xs font-medium text-red-300 hover:bg-red-500/10"
            >
              Sign Out
            </button>
          </div>
        </header>

        {isOnlineStorage ? (
          <div className="mt-4 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-2.5 text-xs text-emerald-200">
            <strong>Online Save Active:</strong>{" "}
            {config.redisConfigured
              ? "Upstash Redis connected — every change & booking saves live across all phones."
              : "GitHub CMS connected — every change & booking saves permanently."}
          </div>
        ) : (
          <div className="mt-4 rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-xs text-amber-200">
            <strong>Mobile Memory Mode (ਮੋਬਾਈਲ ਮੈਂਬਰੀ):</strong> Changes stay saved on this phone after refresh.
            For ALL customers to see updates live, open <strong>Vercel → Storage → Upstash Redis (Free)</strong>{" "}
            and connect it (1 click), or add <code className="text-amber-100">GITHUB_TOKEN</code> +{" "}
            <code className="text-amber-100">GITHUB_REPO</code>.
          </div>
        )}

        <nav className="mt-5 flex flex-wrap gap-2">
          {tabs.map((tab) => (
            <button
              key={tab.key}
              type="button"
              onClick={() => setActiveTab(tab.key)}
              className={`rounded-lg px-3.5 py-2 text-xs font-semibold transition ${
                activeTab === tab.key
                  ? "bg-[#DFB775] text-[#0B0B0C]"
                  : "border border-white/10 bg-[#141416] text-[#CFC8BA] hover:border-[#DFB775]/40"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </nav>

        {statusMessage && (
          <div className="mt-4 rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-4 py-2.5 text-xs text-emerald-200">
            {statusMessage}
          </div>
        )}
        {errorMessage && (
          <div className="mt-4 rounded-lg border border-red-500/40 bg-red-500/10 px-4 py-2.5 text-xs text-red-200">
            {errorMessage}
          </div>
        )}

        <section className="mt-6">
          {activeTab === "bookings" && (
            <BookingsManager
              bookings={bookings}
              onStatusChange={(id, status) => void handleBookingStatus(id, status)}
              onDelete={(id) => void handleBookingDelete(id)}
            />
          )}

          {activeTab === "services" && (
            <div className="space-y-6">
              <form
                onSubmit={handleAddService}
                className="space-y-4 rounded-xl border border-[#DFB775]/25 bg-[#141416] p-4"
              >
                <h2 className="text-sm font-semibold text-[#DFB775]">+ Add New Service (ਨਵੀਂ ਸਰਵਿਸ ਜੋੜੋ)</h2>
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                  <input
                    type="text"
                    required
                    placeholder="Service Name (EN)"
                    value={newService.nameEn}
                    onChange={(e) => setNewService((p) => ({ ...p, nameEn: e.target.value }))}
                    className="rounded-lg border border-white/15 bg-[#0B0B0C] px-3 py-2 text-xs text-[#F5F2EB]"
                  />
                  <input
                    type="text"
                    placeholder="ਸਰਵਿਸ ਦਾ ਨਾਮ (PA)"
                    value={newService.namePa}
                    onChange={(e) => setNewService((p) => ({ ...p, namePa: e.target.value }))}
                    className="rounded-lg border border-white/15 bg-[#0B0B0C] px-3 py-2 text-xs text-[#F5F2EB]"
                  />
                  <select
                    value={newService.category}
                    onChange={(e) =>
                      setNewService((p) => ({ ...p, category: e.target.value as ServiceItem["category"] }))
                    }
                    className="rounded-lg border border-white/15 bg-[#0B0B0C] px-3 py-2 text-xs text-[#F5F2EB]"
                  >
                    {SERVICE_CATEGORIES.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      type="number"
                      min={1}
                      required
                      placeholder="Rate ₹"
                      value={newService.priceInr}
                      onChange={(e) => setNewService((p) => ({ ...p, priceInr: e.target.value }))}
                      className="rounded-lg border border-white/15 bg-[#0B0B0C] px-3 py-2 text-xs text-[#F5F2EB]"
                    />
                    <input
                      type="number"
                      min={5}
                      max={600}
                      required
                      placeholder="Min"
                      value={newService.durationMin}
                      onChange={(e) => setNewService((p) => ({ ...p, durationMin: e.target.value }))}
                      className="rounded-lg border border-white/15 bg-[#0B0B0C] px-3 py-2 text-xs text-[#F5F2EB]"
                    />
                  </div>
                </div>
                <PhotoField
                  label="Service Photo (ਫੋਟੋ)"
                  value={newService.imageUrl}
                  onChange={(url) => setNewService((p) => ({ ...p, imageUrl: url }))}
                  onUpload={(file) =>
                    void uploadPhotoFile(file, "new-service", (url) =>
                      setNewService((p) => ({ ...p, imageUrl: url }))
                    )
                  }
                  uploading={uploadingKey === "new-service"}
                  canUpload={config.githubConfigured}
                />
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-lg bg-[#DFB775] px-5 py-2 text-xs font-semibold text-[#0B0B0C] hover:bg-[#e8c68b] disabled:opacity-50"
                >
                  {saving ? "Saving..." : "+ Add Service"}
                </button>
              </form>

              <div className="space-y-3">
                {services.map((s) => {
                  const isEditing = editingServiceId === s.id && editDraft;
                  return (
                    <div
                      key={s.id}
                      className="rounded-xl border border-white/10 bg-[#141416] p-4"
                    >
                      {isEditing ? (
                        <div className="space-y-3">
                          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                            <div>
                              <label className="block text-[10px] text-[#CFC8BA]">Name (EN)</label>
                              <input
                                type="text"
                                value={editDraft.nameEn}
                                onChange={(e) =>
                                  setEditDraft((d) => (d ? { ...d, nameEn: e.target.value } : d))
                                }
                                className="mt-1 w-full rounded-lg border border-white/15 bg-[#0B0B0C] px-2.5 py-1.5 text-xs text-[#F5F2EB]"
                              />
                            </div>
                            <div>
                              <label className="block text-[10px] text-[#CFC8BA]">ਨਾਮ (PA)</label>
                              <input
                                type="text"
                                value={editDraft.namePa}
                                onChange={(e) =>
                                  setEditDraft((d) => (d ? { ...d, namePa: e.target.value } : d))
                                }
                                className="mt-1 w-full rounded-lg border border-white/15 bg-[#0B0B0C] px-2.5 py-1.5 text-xs text-[#F5F2EB]"
                              />
                            </div>
                            <div>
                              <label className="block text-[10px] text-[#CFC8BA]">Rate / Price (₹)</label>
                              <input
                                type="number"
                                min={1}
                                value={editDraft.priceInr}
                                onChange={(e) =>
                                  setEditDraft((d) =>
                                    d ? { ...d, priceInr: Number(e.target.value) } : d
                                  )
                                }
                                className="mt-1 w-full rounded-lg border border-white/15 bg-[#0B0B0C] px-2.5 py-1.5 text-xs text-[#F5F2EB]"
                              />
                            </div>
                            <div>
                              <label className="block text-[10px] text-[#CFC8BA]">Time (minutes)</label>
                              <input
                                type="number"
                                min={5}
                                max={600}
                                value={editDraft.durationMin}
                                onChange={(e) =>
                                  setEditDraft((d) =>
                                    d ? { ...d, durationMin: Number(e.target.value) } : d
                                  )
                                }
                                className="mt-1 w-full rounded-lg border border-white/15 bg-[#0B0B0C] px-2.5 py-1.5 text-xs text-[#F5F2EB]"
                              />
                            </div>
                          </div>
                          <PhotoField
                            label="Service Photo (ਫੋਟੋ)"
                            value={editDraft.imageUrl || ""}
                            onChange={(url) =>
                              setEditDraft((d) => (d ? { ...d, imageUrl: url } : d))
                            }
                            onUpload={(file) =>
                              void uploadPhotoFile(file, `svc-${s.id}`, (url) =>
                                setEditDraft((d) => (d ? { ...d, imageUrl: url } : d))
                              )
                            }
                            uploading={uploadingKey === `svc-${s.id}`}
                            canUpload={config.githubConfigured}
                          />
                          <div className="flex flex-wrap gap-2">
                            <button
                              type="button"
                              disabled={saving}
                              onClick={() => void saveEditService()}
                              className="rounded-lg bg-[#DFB775] px-4 py-1.5 text-xs font-semibold text-[#0B0B0C]"
                            >
                              {saving ? "Saving..." : "Save Changes"}
                            </button>
                            <button
                              type="button"
                              onClick={cancelEditService}
                              className="rounded-lg border border-white/15 px-4 py-1.5 text-xs text-[#CFC8BA]"
                            >
                              Cancel
                            </button>
                          </div>
                        </div>
                      ) : (
                        <div className="flex flex-wrap items-center justify-between gap-3">
                          <div className="flex items-center gap-3">
                            <div className="h-12 w-12 shrink-0 overflow-hidden rounded-lg border border-white/10 bg-[#0B0B0C]">
                              {s.imageUrl && (
                                // eslint-disable-next-line @next/next/no-img-element
                                <img
                                  src={s.imageUrl}
                                  alt={s.nameEn}
                                  className="h-full w-full object-cover"
                                />
                              )}
                            </div>
                            <div>
                              <p className="font-medium text-[#F5F2EB]">
                                {s.nameEn} <span className="text-xs text-[#9E9789]">({s.namePa})</span>
                              </p>
                              <p className="text-xs text-[#CFC8BA]">
                                {s.category} • <strong className="text-[#DFB775]">₹{s.priceInr}</strong> •{" "}
                                {s.durationMin} min
                              </p>
                            </div>
                          </div>
                          <div className="flex flex-wrap items-center gap-2">
                            <button
                              type="button"
                              onClick={() => startEditService(s)}
                              className="rounded-lg bg-[#DFB775]/15 px-3 py-1 text-xs font-medium text-[#DFB775] hover:bg-[#DFB775]/25"
                            >
                              Edit Rate / Photo
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleServiceToggle(s.id, !s.active)}
                              className="rounded-lg border border-white/15 px-3 py-1 text-xs text-[#CFC8BA]"
                            >
                              {s.active ? "Active" : "Hidden"}
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleServiceDelete(s.id)}
                              className="rounded-lg border border-red-500/40 px-3 py-1 text-xs text-red-300"
                            >
                              Delete
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {activeTab === "photos" && (
            <div className="space-y-6">
              <div className="rounded-xl border border-[#DFB775]/25 bg-[#141416] p-5 space-y-4">
                <h2 className="text-sm font-semibold text-[#DFB775]">Studio Hero Photo (ਸਟੂਡੀਓ ਫੋਟੋ)</h2>
                <PhotoField
                  label="Main Studio Image"
                  value={salonForm.studioImageUrl}
                  onChange={(url) => setSalonForm((p) => ({ ...p, studioImageUrl: url }))}
                  onUpload={(file) =>
                    void uploadPhotoFile(file, "studio", (url) =>
                      setSalonForm((p) => ({ ...p, studioImageUrl: url }))
                    )
                  }
                  uploading={uploadingKey === "studio"}
                  canUpload={config.githubConfigured}
                />
              </div>

              <div className="rounded-xl border border-[#DFB775]/25 bg-[#141416] p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="text-sm font-semibold text-[#DFB775]">
                    Before &amp; After Transformations (ਪਹਿਲਾਂ / ਬਾਅਦ ਦੀਆਂ ਫੋਟੋਆਂ)
                  </h2>
                  <button
                    type="button"
                    onClick={() =>
                      setTransformations((prev) => [
                        ...prev,
                        {
                          id: `pair-${Date.now()}`,
                          labelEn: "New Transformation",
                          labelPa: "ਨਵਾਂ ਲੁੱਕ",
                          beforeImageUrl: "/hair-before.jpg",
                          afterImageUrl: "/hair-blowout.jpg",
                        },
                      ])
                    }
                    className="rounded-lg border border-[#DFB775]/40 px-3 py-1 text-xs text-[#DFB775]"
                  >
                    + Add Pair
                  </button>
                </div>
                {transformations.map((pair, idx) => (
                  <div
                    key={pair.id}
                    className="space-y-3 rounded-lg border border-white/10 bg-[#0B0B0C]/60 p-4"
                  >
                    <div className="grid gap-2 sm:grid-cols-2">
                      <input
                        type="text"
                        placeholder="Label (EN)"
                        value={pair.labelEn}
                        onChange={(e) =>
                          setTransformations((prev) =>
                            prev.map((item, i) => (i === idx ? { ...item, labelEn: e.target.value } : item))
                          )
                        }
                        className="rounded-lg border border-white/15 bg-[#0B0B0C] px-3 py-1.5 text-xs text-[#F5F2EB]"
                      />
                      <input
                        type="text"
                        placeholder="ਲੇਬਲ (PA)"
                        value={pair.labelPa}
                        onChange={(e) =>
                          setTransformations((prev) =>
                            prev.map((item, i) => (i === idx ? { ...item, labelPa: e.target.value } : item))
                          )
                        }
                        className="rounded-lg border border-white/15 bg-[#0B0B0C] px-3 py-1.5 text-xs text-[#F5F2EB]"
                      />
                    </div>
                    <div className="grid gap-4 sm:grid-cols-2">
                      <PhotoField
                        label="Before Photo (ਪਹਿਲਾਂ)"
                        value={pair.beforeImageUrl}
                        onChange={(url) =>
                          setTransformations((prev) =>
                            prev.map((item, i) => (i === idx ? { ...item, beforeImageUrl: url } : item))
                          )
                        }
                        onUpload={(file) =>
                          void uploadPhotoFile(file, `before-${idx}`, (url) =>
                            setTransformations((prev) =>
                              prev.map((item, i) => (i === idx ? { ...item, beforeImageUrl: url } : item))
                            )
                          )
                        }
                        uploading={uploadingKey === `before-${idx}`}
                        canUpload={config.githubConfigured}
                      />
                      <PhotoField
                        label="After Photo (ਬਾਅਦ)"
                        value={pair.afterImageUrl}
                        onChange={(url) =>
                          setTransformations((prev) =>
                            prev.map((item, i) => (i === idx ? { ...item, afterImageUrl: url } : item))
                          )
                        }
                        onUpload={(file) =>
                          void uploadPhotoFile(file, `after-${idx}`, (url) =>
                            setTransformations((prev) =>
                              prev.map((item, i) => (i === idx ? { ...item, afterImageUrl: url } : item))
                            )
                          )
                        }
                        uploading={uploadingKey === `after-${idx}`}
                        canUpload={config.githubConfigured}
                      />
                    </div>
                  </div>
                ))}
              </div>

              <div className="rounded-xl border border-[#DFB775]/25 bg-[#141416] p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="text-sm font-semibold text-[#DFB775]">
                    Signature Looks Gallery (ਗੈਲਰੀ ਫੋਟੋਆਂ)
                  </h2>
                  <button
                    type="button"
                    onClick={() =>
                      setSignatureLooks((prev) => [
                        ...prev,
                        {
                          id: `look-${Date.now()}`,
                          num: String(prev.length + 1).padStart(2, "0"),
                          tag: "SIGNATURE",
                          titleEn: "New Look",
                          titlePa: "ਨਵਾਂ ਲੁੱਕ",
                          imageUrl: "/hair-blowout.jpg",
                          pos: "object-center",
                          sortOrder: prev.length + 1,
                        },
                      ])
                    }
                    className="rounded-lg border border-[#DFB775]/40 px-3 py-1 text-xs text-[#DFB775]"
                  >
                    + Add Look
                  </button>
                </div>
                {signatureLooks.map((look, idx) => (
                  <div
                    key={look.id}
                    className="space-y-3 rounded-lg border border-white/10 bg-[#0B0B0C]/60 p-4"
                  >
                    <div className="grid gap-2 sm:grid-cols-3">
                      <input
                        type="text"
                        placeholder="Tag (e.g. CLASSIC)"
                        value={look.tag}
                        onChange={(e) =>
                          setSignatureLooks((prev) =>
                            prev.map((item, i) => (i === idx ? { ...item, tag: e.target.value } : item))
                          )
                        }
                        className="rounded-lg border border-white/15 bg-[#0B0B0C] px-3 py-1.5 text-xs text-[#F5F2EB]"
                      />
                      <input
                        type="text"
                        placeholder="Title (EN)"
                        value={look.titleEn}
                        onChange={(e) =>
                          setSignatureLooks((prev) =>
                            prev.map((item, i) => (i === idx ? { ...item, titleEn: e.target.value } : item))
                          )
                        }
                        className="rounded-lg border border-white/15 bg-[#0B0B0C] px-3 py-1.5 text-xs text-[#F5F2EB]"
                      />
                      <input
                        type="text"
                        placeholder="ਟਾਈਟਲ (PA)"
                        value={look.titlePa}
                        onChange={(e) =>
                          setSignatureLooks((prev) =>
                            prev.map((item, i) => (i === idx ? { ...item, titlePa: e.target.value } : item))
                          )
                        }
                        className="rounded-lg border border-white/15 bg-[#0B0B0C] px-3 py-1.5 text-xs text-[#F5F2EB]"
                      />
                    </div>
                    <PhotoField
                      label={`Look ${look.num} Photo`}
                      value={look.imageUrl || ""}
                      onChange={(url) =>
                        setSignatureLooks((prev) =>
                          prev.map((item, i) => (i === idx ? { ...item, imageUrl: url } : item))
                        )
                      }
                      onUpload={(file) =>
                        void uploadPhotoFile(file, `look-${idx}`, (url) =>
                          setSignatureLooks((prev) =>
                            prev.map((item, i) => (i === idx ? { ...item, imageUrl: url } : item))
                          )
                        )
                      }
                      uploading={uploadingKey === `look-${idx}`}
                      canUpload={config.githubConfigured}
                    />
                  </div>
                ))}
              </div>

              <button
                type="button"
                disabled={saving}
                onClick={() => void handleSavePhotosAndLooks()}
                className="w-full rounded-xl bg-[#DFB775] px-6 py-3 text-sm font-semibold text-[#0B0B0C] hover:bg-[#e8c68b] disabled:opacity-50 sm:w-auto"
              >
                {saving ? "Saving..." : "Save All Photos & Looks (ਸਾਰੀਆਂ ਫੋਟੋਆਂ ਸੇਵ ਕਰੋ)"}
              </button>
            </div>
          )}

          {activeTab === "content" && (
            <form
              onSubmit={handleSaveContent}
              className="grid gap-4 rounded-xl border border-[#DFB775]/20 bg-[#141416] p-5 sm:grid-cols-2"
            >
              <div>
                <label className="block text-xs text-[#CFC8BA]">Salon Name</label>
                <input
                  type="text"
                  value={salonForm.name}
                  onChange={(e) => setSalonForm((p) => ({ ...p, name: e.target.value }))}
                  className="mt-1 w-full rounded-lg border border-white/15 bg-[#0B0B0C] px-3 py-2 text-sm text-[#F5F2EB]"
                />
              </div>
              <div>
                <label className="block text-xs text-[#CFC8BA]">Phone Display</label>
                <input
                  type="text"
                  value={salonForm.phoneDisplay}
                  onChange={(e) => setSalonForm((p) => ({ ...p, phoneDisplay: e.target.value }))}
                  className="mt-1 w-full rounded-lg border border-white/15 bg-[#0B0B0C] px-3 py-2 text-sm text-[#F5F2EB]"
                />
              </div>
              <div>
                <label className="block text-xs text-[#CFC8BA]">WhatsApp Digits</label>
                <input
                  type="text"
                  value={salonForm.whatsappDigits}
                  onChange={(e) => setSalonForm((p) => ({ ...p, whatsappDigits: e.target.value }))}
                  className="mt-1 w-full rounded-lg border border-white/15 bg-[#0B0B0C] px-3 py-2 text-sm text-[#F5F2EB]"
                />
              </div>
              <div>
                <label className="block text-xs text-[#CFC8BA]">Hours (EN)</label>
                <input
                  type="text"
                  value={salonForm.hoursEn}
                  onChange={(e) => setSalonForm((p) => ({ ...p, hoursEn: e.target.value }))}
                  className="mt-1 w-full rounded-lg border border-white/15 bg-[#0B0B0C] px-3 py-2 text-sm text-[#F5F2EB]"
                />
              </div>
              <div>
                <label className="block text-xs text-[#CFC8BA]">Hours (PA)</label>
                <input
                  type="text"
                  value={salonForm.hoursPa}
                  onChange={(e) => setSalonForm((p) => ({ ...p, hoursPa: e.target.value }))}
                  className="mt-1 w-full rounded-lg border border-white/15 bg-[#0B0B0C] px-3 py-2 text-sm text-[#F5F2EB]"
                />
              </div>
              <div>
                <label className="block text-xs text-[#CFC8BA]">Announcement (EN)</label>
                <input
                  type="text"
                  value={salonForm.announcementEn}
                  onChange={(e) => setSalonForm((p) => ({ ...p, announcementEn: e.target.value }))}
                  className="mt-1 w-full rounded-lg border border-white/15 bg-[#0B0B0C] px-3 py-2 text-sm text-[#F5F2EB]"
                />
              </div>
              <div>
                <label className="block text-xs text-[#CFC8BA]">Announcement (PA)</label>
                <input
                  type="text"
                  value={salonForm.announcementPa}
                  onChange={(e) => setSalonForm((p) => ({ ...p, announcementPa: e.target.value }))}
                  className="mt-1 w-full rounded-lg border border-white/15 bg-[#0B0B0C] px-3 py-2 text-sm text-[#F5F2EB]"
                />
              </div>
              <div>
                <label className="block text-xs text-[#CFC8BA]">Address (EN)</label>
                <input
                  type="text"
                  value={salonForm.addressEn}
                  onChange={(e) => setSalonForm((p) => ({ ...p, addressEn: e.target.value }))}
                  className="mt-1 w-full rounded-lg border border-white/15 bg-[#0B0B0C] px-3 py-2 text-sm text-[#F5F2EB]"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs text-[#CFC8BA]">Address (PA)</label>
                <input
                  type="text"
                  value={salonForm.addressPa}
                  onChange={(e) => setSalonForm((p) => ({ ...p, addressPa: e.target.value }))}
                  className="mt-1 w-full rounded-lg border border-white/15 bg-[#0B0B0C] px-3 py-2 text-sm text-[#F5F2EB]"
                />
              </div>
              <div className="sm:col-span-2">
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-lg bg-[#DFB775] px-5 py-2.5 text-xs font-semibold text-[#0B0B0C] hover:bg-[#e8c68b] disabled:opacity-50"
                >
                  {saving ? "Saving..." : "Save Salon Info"}
                </button>
              </div>
            </form>
          )}

          {activeTab === "logs" && <AuditLogsViewer logs={logs} />}

          {activeTab === "api" && (
            <div className="grid gap-3 rounded-xl border border-[#DFB775]/20 bg-[#141416] p-5 text-sm">
              <h2 className="font-semibold text-[#DFB775]">Environment &amp; API Configuration</h2>
              <p className="text-xs text-[#CFC8BA]">
                Keys are read securely from Vercel Environment Variables (never exposed in the browser).
              </p>
              <div className="mt-2 divide-y divide-white/10 text-xs">
                {[
                  { key: "STORAGE_MODE", ok: isOnlineStorage, detail: config.redisConfigured ? "Upstash Redis (Online DB)" : config.githubConfigured ? "GitHub CMS (Online)" : "Mobile Memory Only (localStorage)" },
                  { key: "ADMIN_PASSWORD", ok: config.hasPassword, detail: config.hasPassword ? "Configured" : "Missing" },
                  { key: "SESSION_SECRET", ok: config.hasSecret, detail: config.hasSecret ? "Configured" : "Missing" },
                  { key: "KV_REST_API / UPSTASH", ok: Boolean(config.redisConfigured), detail: config.redisConfigured ? "Connected (instant online save)" : "Recommended free 1-click DB in Vercel Storage" },
                  { key: "GITHUB_TOKEN", ok: config.hasGithubToken, detail: config.hasGithubToken ? "Configured" : "Optional (needed for photo uploads)" },
                  { key: "GITHUB_REPO", ok: config.hasGithubRepo, detail: config.githubRepo || "Not set (use jeevan772/sandeep-Kamboj)" },
                  { key: "GITHUB_BRANCH", ok: true, detail: config.githubBranch },
                  { key: "NEXT_PUBLIC_SITE_URL", ok: Boolean(config.siteUrl), detail: config.siteUrl || "Using default URL" },
                ].map((item) => (
                  <div key={item.key} className="flex items-center justify-between py-2.5">
                    <code className="text-[#F5F2EB]">{item.key}</code>
                    <span className={item.ok ? "text-emerald-400" : "text-amber-300"}>{item.detail}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>
      </div>
    </main>
  );
}
