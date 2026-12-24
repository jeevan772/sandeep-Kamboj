"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { AuditLogsViewer, type AuditLogEntry } from "./AuditLogsViewer";
import { BookingsManager, type AdminBooking } from "./BookingsManager";
import { ServicesManager, type AdminService } from "./ServicesManager";
import type { SalonInfo } from "@/lib/types";

export interface AdminConfigStatus {
  authConfigured: boolean;
  hasPassword: boolean;
  hasSecret: boolean;
  githubConfigured: boolean;
  hasGithubToken: boolean;
  hasGithubRepo: boolean;
  githubRepo: string | null;
  githubBranch: string;
  siteUrl: string | null;
}

interface Props {
  initialAuthenticated: boolean;
  initialConfig: AdminConfigStatus;
}

type TabKey = "bookings" | "services" | "content" | "logs" | "api";

const EMPTY_SALON_FORM = {
  name: "",
  phoneDisplay: "",
  whatsappDigits: "",
  addressEn: "",
  addressPa: "",
  hoursEn: "",
  hoursPa: "",
  announcementEn: "",
  announcementPa: "",
};

export function AdminDashboard({ initialAuthenticated, initialConfig }: Props) {
  const [authenticated, setAuthenticated] = useState(initialAuthenticated);
  const [config, setConfig] = useState<AdminConfigStatus>(initialConfig);
  const [activeTab, setActiveTab] = useState<TabKey>("bookings");

  const [password, setPassword] = useState("");
  const [authError, setAuthError] = useState<string | null>(null);
  const [submittingLogin, setSubmittingLogin] = useState(false);

  const [bookings, setBookings] = useState<AdminBooking[]>([]);
  const [services, setServices] = useState<AdminService[]>([]);
  const [logs, setLogs] = useState<AuditLogEntry[]>([]);
  const [salonForm, setSalonForm] = useState(EMPTY_SALON_FORM);

  const [newService, setNewService] = useState({
    nameEn: "",
    category: "HAIR",
    priceInr: "799",
    durationMin: "45",
  });

  const [loadingData, setLoadingData] = useState(false);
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
        setBookings(data.bookings ?? []);
      }
      if (servicesRes.ok) {
        const data = (await servicesRes.json()) as { services?: AdminService[] };
        setServices(data.services ?? []);
      }
      if (contentRes.ok) {
        const data = (await contentRes.json()) as { content?: { salon?: SalonInfo } };
        const s = data.content?.salon;
        if (s) {
          setSalonForm({
            name: s.name || "",
            phoneDisplay: s.phoneDisplay || "",
            whatsappDigits: s.whatsappDigits || "",
            addressEn: s.addressEn || "",
            addressPa: s.addressPa || "",
            hoursEn: s.hoursEn || "",
            hoursPa: s.hoursPa || "",
            announcementEn: s.announcementEn || "",
            announcementPa: s.announcementPa || "",
          });
        }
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
  }, []);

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
    const data = (await res.json()) as { error?: string; persistedToGithub?: boolean };
    if (!res.ok) {
      notify(data.error || "Could not update booking status.", true);
      return;
    }
    setBookings((prev) => prev.map((b) => (b.id === id ? { ...b, status } : b)));
    notify(
      data.persistedToGithub
        ? "Booking status updated & saved to GitHub."
        : "Booking status updated in memory (add GITHUB_TOKEN for permanent storage)."
    );
  };

  const handleBookingDelete = async (id: string) => {
    const res = await fetch(`/api/admin/bookings/${encodeURIComponent(id)}`, {
      method: "DELETE",
    });
    const data = (await res.json()) as { error?: string; persistedToGithub?: boolean };
    if (!res.ok) {
      notify(data.error || "Could not delete booking.", true);
      return;
    }
    setBookings((prev) => prev.filter((b) => b.id !== id));
    notify(data.persistedToGithub ? "Booking deleted & synced." : "Booking deleted from memory.");
  };

  const handleServiceToggle = async (id: string, active: boolean) => {
    const res = await fetch(`/api/admin/services/${encodeURIComponent(id)}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ active }),
    });
    const data = (await res.json()) as { error?: string; persistedToGithub?: boolean };
    if (!res.ok) {
      notify(data.error || "Could not update service.", true);
      return;
    }
    setServices((prev) => prev.map((s) => (s.id === id ? { ...s, active } : s)));
    notify(data.persistedToGithub ? "Service updated & saved to GitHub." : "Service updated in memory.");
  };

  const handleServiceDelete = async (id: string) => {
    const res = await fetch(`/api/admin/services/${encodeURIComponent(id)}`, {
      method: "DELETE",
    });
    const data = (await res.json()) as { error?: string; persistedToGithub?: boolean };
    if (!res.ok) {
      notify(data.error || "Could not delete service.", true);
      return;
    }
    setServices((prev) => prev.filter((s) => s.id !== id));
    notify(data.persistedToGithub ? "Service deleted & synced." : "Service deleted from memory.");
  };

  const handleAddService = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch("/api/admin/services", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        nameEn: newService.nameEn,
        category: newService.category,
        priceInr: Number(newService.priceInr),
        durationMin: Number(newService.durationMin),
      }),
    });
    const data = (await res.json()) as {
      error?: string;
      service?: AdminService;
      persistedToGithub?: boolean;
    };
    if (!res.ok || !data.service) {
      notify(data.error || "Could not create service.", true);
      return;
    }
    setServices((prev) => [...prev, data.service as AdminService]);
    setNewService({ nameEn: "", category: "HAIR", priceInr: "799", durationMin: "45" });
    notify(data.persistedToGithub ? "Service added & saved to GitHub." : "Service added in memory.");
  };

  const handleSaveContent = async (e: React.FormEvent) => {
    e.preventDefault();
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
    notify(
      data.persistedToGithub
        ? "Salon details saved to GitHub."
        : "Salon details saved in memory (add GITHUB_TOKEN for permanent storage)."
    );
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
                placeholder="Enter ADMIN_PASSWORD"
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
    { key: "bookings", label: `Bookings (${bookings.length})` },
    { key: "services", label: `Services (${services.length})` },
    { key: "content", label: "Salon Content" },
    { key: "logs", label: "Audit Logs" },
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
              View Site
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

        {!config.githubConfigured && (
          <div className="mt-4 rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-xs text-amber-200">
            <strong>Memory Mode Active:</strong> Add <code className="text-amber-100">GITHUB_TOKEN</code> and{" "}
            <code className="text-amber-100">GITHUB_REPO</code> in Vercel Environment Variables to save bookings,
            services, and content permanently to GitHub.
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
            <div className="space-y-5">
              <form
                onSubmit={handleAddService}
                className="grid gap-3 rounded-xl border border-[#DFB775]/20 bg-[#141416] p-4 sm:grid-cols-5"
              >
                <input
                  type="text"
                  required
                  placeholder="Service name (e.g. Keratin Spa)"
                  value={newService.nameEn}
                  onChange={(e) => setNewService((p) => ({ ...p, nameEn: e.target.value }))}
                  className="rounded-lg border border-white/15 bg-[#0B0B0C] px-3 py-2 text-xs text-[#F5F2EB] sm:col-span-2"
                />
                <select
                  value={newService.category}
                  onChange={(e) => setNewService((p) => ({ ...p, category: e.target.value }))}
                  className="rounded-lg border border-white/15 bg-[#0B0B0C] px-3 py-2 text-xs text-[#F5F2EB]"
                >
                  <option value="HAIR">HAIR</option>
                  <option value="GROOMING">GROOMING</option>
                  <option value="SKIN">SKIN</option>
                  <option value="BRIDAL">BRIDAL</option>
                  <option value="NAILS">NAILS</option>
                </select>
                <input
                  type="number"
                  min={1}
                  required
                  placeholder="Price ₹"
                  value={newService.priceInr}
                  onChange={(e) => setNewService((p) => ({ ...p, priceInr: e.target.value }))}
                  className="rounded-lg border border-white/15 bg-[#0B0B0C] px-3 py-2 text-xs text-[#F5F2EB]"
                />
                <button
                  type="submit"
                  className="rounded-lg bg-[#DFB775] px-4 py-2 text-xs font-semibold text-[#0B0B0C] hover:bg-[#e8c68b]"
                >
                  + Add Service
                </button>
              </form>

              <ServicesManager
                services={services}
                onToggleActive={(id, active) => void handleServiceToggle(id, active)}
                onDelete={(id) => void handleServiceDelete(id)}
              />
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
                <label className="block text-xs text-[#CFC8BA]">Address (EN)</label>
                <input
                  type="text"
                  value={salonForm.addressEn}
                  onChange={(e) => setSalonForm((p) => ({ ...p, addressEn: e.target.value }))}
                  className="mt-1 w-full rounded-lg border border-white/15 bg-[#0B0B0C] px-3 py-2 text-sm text-[#F5F2EB]"
                />
              </div>
              <div>
                <label className="block text-xs text-[#CFC8BA]">Address (PA)</label>
                <input
                  type="text"
                  value={salonForm.addressPa}
                  onChange={(e) => setSalonForm((p) => ({ ...p, addressPa: e.target.value }))}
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
              <div className="sm:col-span-2">
                <button
                  type="submit"
                  className="rounded-lg bg-[#DFB775] px-5 py-2.5 text-xs font-semibold text-[#0B0B0C] hover:bg-[#e8c68b]"
                >
                  Save Salon Content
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
                  { key: "ADMIN_PASSWORD", ok: config.hasPassword, detail: config.hasPassword ? "Configured" : "Missing" },
                  { key: "SESSION_SECRET", ok: config.hasSecret, detail: config.hasSecret ? "Configured" : "Missing" },
                  { key: "GITHUB_TOKEN", ok: config.hasGithubToken, detail: config.hasGithubToken ? "Configured" : "Optional (needed for permanent saves)" },
                  { key: "GITHUB_REPO", ok: config.hasGithubRepo, detail: config.githubRepo || "Not set (e.g. jeevan772/sandeep-Kamboj)" },
                  { key: "GITHUB_BRANCH", ok: true, detail: config.githubBranch },
                  { key: "NEXT_PUBLIC_SITE_URL", ok: Boolean(config.siteUrl), detail: config.siteUrl || "Using default URL" },
                ].map((item) => (
                  <div key={item.key} className="flex items-center justify-between py-2.5">
                    <code className="text-[#F5F2EB]">{item.key}</code>
                    <span className={item.ok ? "text-emerald-400" : "text-amber-300"}>{item.detail}</span>
                  </div>
                ))}
              </div>
              <div className="mt-3 flex flex-wrap gap-2 text-xs">
                <Link href="/api/health" className="rounded-lg border border-white/15 px-3 py-1.5 hover:border-[#DFB775]">
                  /api/health
                </Link>
                <span className="rounded-lg border border-white/10 px-3 py-1.5 text-[#9E9789]">/api/bookings</span>
                <span className="rounded-lg border border-white/10 px-3 py-1.5 text-[#9E9789]">/api/availability</span>
                <span className="rounded-lg border border-white/10 px-3 py-1.5 text-[#9E9789]">/api/admin/*</span>
              </div>
            </div>
          )}
        </section>
      </div>
    </main>
  );
}
