"use client";

import { useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  CalendarCheck,
  Check,
  Clock,
  Copy,
  Download,
  Globe,
  MapPin,
  MessageCircle,
  Phone,
  Share2,
  Scissors,
  Sparkles,
  SlidersHorizontal,
} from "lucide-react";
import { LooksLogo } from "./LooksLogo";
import { BookingDrawer } from "./BookingDrawer";
import { InstallAppPrompt, triggerInstallPopup, useIsAppInstalled } from "./InstallAppPrompt";
import { formatTelHref, normalizeWhatsAppDigits } from "@/lib/constants";
import { resolveMapsUrl } from "@/lib/content-schema";
import type { Lang, SalonContent } from "@/lib/types";

interface LinksHubProps {
  content: SalonContent;
}

export function LinksHub({ content }: LinksHubProps) {
  const [lang, setLang] = useState<Lang>("en");
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const isAppInstalled = useIsAppInstalled();

  const salon = content.salon;
  const activeServices = content.services
    .filter((s) => s.active)
    .sort((a, b) => a.sortOrder - b.sortOrder);

  const mapsUrl = resolveMapsUrl(salon);
  const whatsappHref = `https://wa.me/${normalizeWhatsAppDigits(
    salon.whatsappDigits
  )}?text=${encodeURIComponent(
    "Hi THE LOOKS Salon by Sandeep Kamboj! I would like to book an appointment."
  )}`;
  const telHref = formatTelHref(salon.phoneDisplay);

  const handleShareOrCopy = async () => {
    const shareUrl = typeof window !== "undefined" ? window.location.origin : "";
    if (typeof navigator !== "undefined" && navigator.share) {
      try {
        await navigator.share({
          title: "THE LOOKS — Salon by Sandeep Kamboj",
          text:
            lang === "pa"
              ? "THE LOOKS Salon by Sandeep Kamboj — ਅਪਾਇੰਟਮੈਂਟ ਬੁੱਕ ਕਰੋ"
              : "THE LOOKS Salon by Sandeep Kamboj — Book your appointment",
          url: shareUrl,
        });
        return;
      } catch {
        // Fallback to clipboard copy if share is dismissed
      }
    }
    if (typeof navigator !== "undefined" && navigator.clipboard && shareUrl) {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2200);
    }
  };

  return (
    <div className="relative min-h-[100dvh] w-full overflow-x-clip px-4 pb-16 pt-6 sm:px-6 sm:pt-10">
      <div
        className="pointer-events-none absolute left-1/2 top-10 h-72 w-72 -translate-x-1/2 rounded-full bg-[#DFB775]/15 blur-[100px]"
        aria-hidden="true"
      />

      <div className="relative mx-auto max-w-lg">
        {/* Top Bar */}
        <div className="flex items-center justify-between gap-2">
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/[0.04] px-3 py-1.5 text-xs font-medium text-white/80 transition hover:border-[#DFB775] hover:text-[#DFB775]"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            {lang === "pa" ? "ਵੈੱਬਸਾਈਟ ਵੇਖੋ" : "Full Website"}
          </Link>

          <button
            type="button"
            onClick={() => setLang((prev) => (prev === "en" ? "pa" : "en"))}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-white/20 bg-white/[0.04] px-3 py-1.5 text-xs font-semibold text-white/90 transition hover:border-[#DFB775]"
          >
            <Globe className="h-3.5 w-3.5 text-[#DFB775]" aria-hidden="true" />
            {lang === "en" ? "ਪੰਜਾਬੀ" : "EN"}
          </button>
        </div>

        {/* Profile / Emblem Header */}
        <header className="mt-7 flex flex-col items-center text-center">
          <div className="drop-shadow-[0_0_32px_rgba(223,183,117,0.3)]">
            <LooksLogo size={108} />
          </div>

          <p className="mt-4 text-[10px] font-semibold uppercase tracking-[0.34em] text-[#DFB775]">
            {lang === "pa" ? "ਯੂਨੀਸੈਕਸ ਸੈਲੂਨ" : "UNISEX SALON"}
          </p>
          <h1 className="font-display mt-1.5 text-3xl font-bold tracking-[0.14em] gold-gradient-text sm:text-4xl">
            THE LOOKS
          </h1>
          <p className="mt-1 text-xs font-semibold uppercase tracking-[0.24em] text-white/85">
            Salon by Sandeep Kamboj
          </p>
          <p className="mt-2.5 max-w-sm text-xs leading-relaxed text-white/65 sm:text-sm">
            {lang === "pa" ? salon.taglinePa : salon.taglineEn}
          </p>

          <div className="mt-4 flex flex-wrap items-center justify-center gap-2 text-[11px] text-white/75">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-[#DFB775]/30 bg-[#141315] px-3 py-1">
              <Clock className="h-3 w-3 text-[#DFB775]" aria-hidden="true" />
              {lang === "pa" ? salon.hoursPa : salon.hoursEn}
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-[#141315] px-3 py-1">
              <MapPin className="h-3 w-3 text-[#DFB775]" aria-hidden="true" />
              Jalalabad (W)
            </span>
          </div>
        </header>

        {/* Primary Action Stack */}
        <main className="mt-8 space-y-3">
          <button
            type="button"
            onClick={() => setDrawerOpen(true)}
            className="gold-btn flex w-full cursor-pointer items-center justify-between rounded-2xl px-5 py-4 text-left transition active:scale-[0.99]"
          >
            <div className="flex items-center gap-3.5">
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#09090a]/15 text-[#09090a]">
                <CalendarCheck className="h-5 w-5" aria-hidden="true" />
              </span>
              <div>
                <p className="text-sm font-bold uppercase tracking-[0.12em]">
                  {lang === "pa" ? "ਅਪਾਇੰਟਮੈਂਟ ਬੁੱਕ ਕਰੋ" : "Book Appointment Online"}
                </p>
                <p className="text-xs font-medium text-[#09090a]/75">
                  {lang === "pa"
                    ? "ਆਪਣਾ ਸਮਾਂ ਤੇ ਸੇਵਾ ਤੁਰੰਤ ਚੁਣੋ"
                    : "Choose your service & time slot instantly"}
                </p>
              </div>
            </div>
            <Sparkles className="h-4 w-4 shrink-0" aria-hidden="true" />
          </button>

          <a
            href={whatsappHref}
            target="_blank"
            rel="noopener noreferrer"
            className="luxury-card flex w-full items-center justify-between rounded-2xl border border-[#DFB775]/40 px-5 py-4 transition hover:border-[#F6DCA7]"
          >
            <div className="flex items-center gap-3.5">
              <span className="flex h-10 w-10 items-center justify-center rounded-xl border border-[#DFB775]/35 bg-[#DFB775]/15 text-[#F6DCA7]">
                <MessageCircle className="h-5 w-5" aria-hidden="true" />
              </span>
              <div>
                <p className="text-sm font-semibold text-white">
                  {lang === "pa" ? "WhatsApp 'ਤੇ ਗੱਲ ਕਰੋ" : "Chat on WhatsApp"}
                </p>
                <p className="text-xs text-white/60">{salon.phoneDisplay}</p>
              </div>
            </div>
            <span className="rounded-full border border-[#DFB775]/40 px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-[0.14em] text-[#DFB775]">
              {lang === "pa" ? "ਚੈਟ" : "Chat"}
            </span>
          </a>

          <a
            href={telHref}
            className="luxury-card flex w-full items-center justify-between rounded-2xl border border-white/15 px-5 py-4 transition hover:border-[#DFB775]/60"
          >
            <div className="flex items-center gap-3.5">
              <span className="flex h-10 w-10 items-center justify-center rounded-xl border border-white/15 bg-white/[0.05] text-[#DFB775]">
                <Phone className="h-5 w-5" aria-hidden="true" />
              </span>
              <div>
                <p className="text-sm font-semibold text-white">
                  {lang === "pa" ? "ਸੈਲੂਨ ਨੂੰ ਕਾਲ ਕਰੋ" : "Call the Salon"}
                </p>
                <p className="text-xs text-white/60">{salon.phoneDisplay}</p>
              </div>
            </div>
            <span className="text-xs font-medium text-white/60">
              {lang === "pa" ? "ਕਾਲ" : "Call"}
            </span>
          </a>

          <a
            href={mapsUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="luxury-card flex w-full items-center justify-between rounded-2xl border border-white/15 px-5 py-4 transition hover:border-[#DFB775]/60"
          >
            <div className="flex items-center gap-3.5">
              <span className="flex h-10 w-10 items-center justify-center rounded-xl border border-white/15 bg-white/[0.05] text-[#DFB775]">
                <MapPin className="h-5 w-5" aria-hidden="true" />
              </span>
              <div>
                <p className="text-sm font-semibold text-white">
                  {lang === "pa" ? "ਗੂਗਲ ਮੈਪ ਲੋਕੇਸ਼ਨ" : "Google Maps Directions"}
                </p>
                <p className="text-xs text-white/60">
                  {lang === "pa" ? salon.addressPa : salon.addressEn}
                </p>
              </div>
            </div>
            <span className="text-xs font-medium text-white/60">
              {lang === "pa" ? "ਨਕਸ਼ਾ" : "Map"}
            </span>
          </a>

          <Link
            href="/#craft"
            className="luxury-card flex w-full items-center justify-between rounded-2xl border border-white/15 px-5 py-4 transition hover:border-[#DFB775]/60"
          >
            <div className="flex items-center gap-3.5">
              <span className="flex h-10 w-10 items-center justify-center rounded-xl border border-white/15 bg-white/[0.05] text-[#DFB775]">
                <SlidersHorizontal className="h-5 w-5" aria-hidden="true" />
              </span>
              <div>
                <p className="text-sm font-semibold text-white">
                  {lang === "pa" ? "Before & After ਤਬਦੀਲੀ ਵੇਖੋ" : "Before & After Transformations"}
                </p>
                <p className="text-xs text-white/60">
                  {lang === "pa"
                    ? "ਸਲਾਈਡ ਕਰਕੇ ਅਸਲੀ ਤਬਦੀਲੀ ਵੇਖੋ"
                    : "Swipe live before & after results"}
                </p>
              </div>
            </div>
            <span className="text-xs font-medium text-[#DFB775]">
              {lang === "pa" ? "ਵੇਖੋ" : "View"}
            </span>
          </Link>

          <Link
            href="/#services"
            className="luxury-card flex w-full items-center justify-between rounded-2xl border border-white/15 px-5 py-4 transition hover:border-[#DFB775]/60"
          >
            <div className="flex items-center gap-3.5">
              <span className="flex h-10 w-10 items-center justify-center rounded-xl border border-white/15 bg-white/[0.05] text-[#DFB775]">
                <Scissors className="h-5 w-5" aria-hidden="true" />
              </span>
              <div>
                <p className="text-sm font-semibold text-white">
                  {lang === "pa" ? "ਸੇਵਾਵਾਂ ਅਤੇ ਰੇਟ ਵੇਖੋ" : "Services & Price Menu"}
                </p>
                <p className="text-xs text-white/60">
                  {lang === "pa"
                    ? "ਹੇਅਰ, ਗਰੂਮਿੰਗ, ਸਕਿਨ ਅਤੇ ਦੁਲਹਨ"
                    : "Hair, Grooming, Skin & Bridal"}
                </p>
              </div>
            </div>
            <span className="text-xs font-medium text-[#DFB775]">
              {lang === "pa" ? "ਮੇਨੂ" : "Menu"}
            </span>
          </Link>
        </main>

        {/* Share / Copy Link & Install App Footer */}
        <div className="mt-7 flex flex-wrap items-center justify-center gap-2.5">
          <button
            type="button"
            onClick={handleShareOrCopy}
            className="inline-flex cursor-pointer items-center gap-2 rounded-full border border-[#DFB775]/40 bg-[#141315] px-5 py-2.5 text-xs font-semibold tracking-[0.12em] text-[#F6DCA7] transition hover:border-[#F6DCA7] hover:bg-[#DFB775]/15"
          >
            {copied ? (
              <>
                <Check className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
                {lang === "pa" ? "ਲਿੰਕ ਕਾਪੀ ਹੋ ਗਿਆ!" : "Website link copied!"}
              </>
            ) : (
              <>
                <Share2 className="h-3.5 w-3.5 text-[#DFB775]" aria-hidden="true" />
                {lang === "pa" ? "ਵੈੱਬਸਾਈਟ ਲਿੰਕ ਸਾਂਝਾ ਕਰੋ" : "Share Salon Website Link"}
                <Copy className="h-3 w-3 opacity-60" aria-hidden="true" />
              </>
            )}
          </button>

          {!isAppInstalled && (
            <button
              type="button"
              onClick={triggerInstallPopup}
              className="inline-flex cursor-pointer items-center gap-2 rounded-full border border-white/20 bg-[#141315] px-4 py-2.5 text-xs font-semibold tracking-[0.12em] text-white/85 transition hover:border-[#DFB775] hover:text-[#F6DCA7]"
            >
              <Download className="h-3.5 w-3.5 text-[#DFB775]" aria-hidden="true" />
              {lang === "pa" ? "ਐਪ ਇੰਸਟਾਲ ਕਰੋ" : "Install App"}
            </button>
          )}
        </div>
      </div>

      <BookingDrawer
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        lang={lang}
        services={activeServices}
        salon={salon}
        dbReady={true}
      />

      <InstallAppPrompt lang={lang} />
    </div>
  );
}
