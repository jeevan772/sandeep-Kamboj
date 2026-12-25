"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  AnimatePresence,
  MotionConfig,
  motion,
  useScroll,
  useSpring,
} from "framer-motion";
import {
  Download,
  Globe,
  MapPin,
  Menu,
  MessageCircle,
  Phone,
  ShieldCheck,
  X,
} from "lucide-react";
import { LooksLogo } from "./LooksLogo";
import { HeroScroll } from "./HeroScroll";
import { DiagonalMarquee } from "./DiagonalMarquee";
import { SignatureLooks } from "./SignatureLooks";
import { StatsStrip } from "./StatsStrip";
import { CraftShowcase } from "./CraftShowcase";
import { ServicesMenu } from "./ServicesMenu";
import { BookingDrawer } from "./BookingDrawer";
import { InstallAppPrompt, triggerInstallPopup, useIsAppInstalled } from "./InstallAppPrompt";
import { formatTelHref, normalizeWhatsAppDigits } from "@/lib/constants";
import { resolveMapsUrl } from "@/lib/content-schema";
import { copy } from "@/lib/translations";
import type { Lang, SalonContent, ServiceItem } from "@/lib/types";

interface SalonExperienceProps {
  content: SalonContent;
}

export function SalonExperience({ content }: SalonExperienceProps) {
  const [lang, setLang] = useState<Lang>("en");
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const [showSplash, setShowSplash] = useState(true);
  const [selectedServiceId, setSelectedServiceId] = useState<string | undefined>();
  const isAppInstalled = useIsAppInstalled();

  const { scrollYProgress } = useScroll();
  const scaleX = useSpring(scrollYProgress, { stiffness: 180, damping: 30 });
  const t = copy[lang];
  const salon = content.salon;
  const mapsUrl = resolveMapsUrl(salon);

  const activeServices = useMemo(
    () =>
      content.services
        .filter((s) => s.active)
        .sort((a, b) => a.sortOrder - b.sortOrder),
    [content.services]
  );

  const sortedLooks = useMemo(
    () => [...content.signatureLooks].sort((a, b) => a.sortOrder - b.sortOrder),
    [content.signatureLooks]
  );

  const announcement =
    lang === "pa" ? salon.announcementPa || salon.announcementEn : salon.announcementEn;

  useEffect(() => {
    const timer = window.setTimeout(() => setShowSplash(false), 1600);
    return () => window.clearTimeout(timer);
  }, []);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 36);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  const openBooking = (service?: ServiceItem) => {
    setMobileMenuOpen(false);
    setSelectedServiceId(service?.id);
    setDrawerOpen(true);
  };

  const toggleLang = () => setLang((prev) => (prev === "en" ? "pa" : "en"));

  return (
    <MotionConfig reducedMotion="user">
      <div className="relative min-h-[100dvh] w-full">
        <motion.div
          style={{ scaleX }}
          className="fixed left-0 right-0 top-0 z-50 h-[3px] origin-left bg-gradient-to-r from-[#B88F4F] via-[#F3D59B] to-[#DFB775]"
          aria-hidden="true"
        />
      <AnimatePresence>
        {showSplash && (
          <motion.div
            key="sandeep-splash"
            initial={{ opacity: 1 }}
            exit={{ opacity: 0, transition: { duration: 0.55, ease: [0.22, 1, 0.36, 1] } }}
            className="fixed inset-0 z-[100] flex flex-col items-center justify-center bg-[#0B0B0C] px-6 text-center"
            aria-label="THE LOOKS Salon by Sandeep Kamboj loading"
          >
            <div className="pointer-events-none absolute h-72 w-72 rounded-full bg-[#DFB775]/15 blur-3xl" />
            <motion.div
              initial={{ opacity: 0, scale: 0.85 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ duration: 0.65, ease: [0.16, 1, 0.3, 1] }}
              className="relative mb-5 drop-shadow-[0_0_32px_rgba(223,183,117,0.3)]"
            >
              <LooksLogo className="h-28 w-28 sm:h-36 sm:w-36" />
            </motion.div>
            <motion.p
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.5 }}
              className="mb-2 text-[11px] font-semibold uppercase tracking-[0.42em] text-[#DFB775]/80"
            >
              {lang === "pa" ? "ਯੂਨੀਸੈਕਸ ਸੈਲੂਨ" : "UNISEX SALON"}
            </motion.p>
            <motion.p
              initial={{ opacity: 0, letterSpacing: "0.45em", scale: 0.94 }}
              animate={{ opacity: 1, letterSpacing: "0.22em", scale: 1 }}
              transition={{ duration: 0.95, ease: [0.16, 1, 0.3, 1] }}
              className="font-display bg-gradient-to-r from-[#B88F4F] via-[#F7DFA6] to-[#DFB775] bg-clip-text text-3xl font-bold uppercase text-transparent sm:text-5xl"
            >
              THE LOOKS
            </motion.p>
            <motion.p
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.65, delay: 0.15 }}
              className="mt-2 text-xs font-semibold uppercase tracking-[0.28em] text-white/80 sm:text-sm"
            >
              BY SANDEEP KAMBOJ
            </motion.p>
            <motion.div
              initial={{ scaleX: 0 }}
              animate={{ scaleX: 1 }}
              transition={{ duration: 1.05, delay: 0.15, ease: [0.22, 1, 0.36, 1] }}
              className="mt-5 h-[2px] w-44 origin-center bg-gradient-to-r from-transparent via-[#DFB775] to-transparent"
            />
          </motion.div>
        )}
      </AnimatePresence>


        <header
          className={`safe-pt fixed left-0 right-0 top-[3px] z-40 border-b transition-colors duration-300 ${
            scrolled
              ? "border-[#DFB775]/20 bg-[#0B0B0C]/92 backdrop-blur-lg"
              : "border-white/10 bg-[#0B0B0C]/75 backdrop-blur-md"
          }`}
        >
          <div className="mx-auto flex max-w-6xl items-center justify-between gap-1.5 px-2.5 py-2.5 sm:gap-2 sm:px-6 sm:py-3">
            <a href="#" className="flex min-w-0 shrink items-center gap-1.5 sm:gap-3">
              <LooksLogo className="h-9 w-9 shrink-0 sm:h-11 sm:w-11" />
              <div className="min-w-0 leading-none">
                <span className="font-display block whitespace-nowrap text-xs font-bold tracking-[0.1em] text-[#DFB775] min-[390px]:text-sm min-[390px]:tracking-[0.16em] sm:text-base sm:tracking-[0.2em]">
                  THE LOOKS
                </span>
                <span className="hidden text-[9px] uppercase tracking-[0.18em] text-white/70 min-[440px]:block">
                  by Sandeep Kamboj
                </span>
              </div>
            </a>

            <nav className="hidden items-center gap-5 text-xs font-medium uppercase tracking-[0.14em] text-white/75 md:flex lg:gap-6">
              <a href="#looks" className="transition hover:text-[#DFB775]">
                {t.nav.looks}
              </a>
              <a href="#craft" className="transition hover:text-[#DFB775]">
                {t.nav.craft}
              </a>
              <a href="#services" className="transition hover:text-[#DFB775]">
                {t.nav.services}
              </a>
              <Link href="/links" className="transition hover:text-[#DFB775]">
                {t.nav.links}
              </Link>
              <Link
                href="/admin"
                className="flex items-center gap-1 transition hover:text-[#DFB775]"
              >
                <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                {t.nav.admin}
              </Link>
            </nav>

            <div className="flex shrink-0 items-center gap-1.5 sm:gap-2.5">
              <button
                type="button"
                onClick={toggleLang}
                aria-label="Toggle language"
                className="flex cursor-pointer items-center gap-1 rounded-full border border-white/20 px-2.5 py-1.5 text-[11px] font-semibold text-white/90 transition hover:border-[#DFB775] sm:px-3"
              >
                <Globe className="h-3.5 w-3.5 text-[#DFB775]" aria-hidden="true" />
                <span className="hidden sm:inline">
                  {lang === "en" ? "ਪੰਜਾਬੀ" : "EN"}
                </span>
                <span className="sm:hidden">{lang === "en" ? "ਪੰ" : "EN"}</span>
              </button>

              <button
                type="button"
                onClick={() => openBooking()}
                className="gold-btn cursor-pointer whitespace-nowrap rounded-full px-2.5 py-1.5 text-[10px] font-bold uppercase tracking-[0.1em] transition active:scale-[0.98] min-[390px]:px-3 min-[390px]:tracking-[0.14em] sm:px-4 sm:text-[11px] sm:tracking-[0.16em]"
              >
                <span className="min-[390px]:hidden">
                  {lang === "en" ? "Book" : "ਬੁੱਕ"}
                </span>
                <span className="hidden min-[390px]:inline">{t.nav.book}</span>
              </button>

              <button
                type="button"
                onClick={() => setMobileMenuOpen((v) => !v)}
                aria-label={mobileMenuOpen ? t.nav.close : t.nav.menu}
                aria-expanded={mobileMenuOpen}
                className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-full border border-white/20 text-white/85 transition hover:border-[#DFB775] md:hidden"
              >
                {mobileMenuOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
              </button>
            </div>
          </div>
        </header>

        <AnimatePresence>
          {mobileMenuOpen && (
            <div className="fixed inset-0 z-50 md:hidden" role="dialog" aria-modal="true">
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                onClick={() => setMobileMenuOpen(false)}
                className="absolute inset-0 bg-black/75 backdrop-blur-sm"
              />
              <motion.div
                initial={{ y: "-100%" }}
                animate={{ y: 0 }}
                exit={{ y: "-100%" }}
                transition={{ type: "spring", stiffness: 320, damping: 32 }}
                className="safe-pt relative z-10 border-b border-[#DFB775]/30 bg-[#0B0B0C] px-5 pb-6 pt-5"
              >
                <div className="flex items-center justify-between border-b border-white/10 pb-4">
                  <div>
                    <span className="font-display block text-lg font-bold tracking-[0.2em] text-[#DFB775]">
                      THE LOOKS
                    </span>
                    <span className="text-[10px] uppercase tracking-[0.2em] text-white/60">
                      by Sandeep Kamboj
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setMobileMenuOpen(false)}
                    aria-label={t.nav.close}
                    className="cursor-pointer rounded-full border border-white/20 p-2 text-white/80"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>

                <nav className="mt-4 flex flex-col gap-1 text-sm font-medium tracking-[0.1em] text-white/85">
                  <a
                    href="#looks"
                    onClick={() => setMobileMenuOpen(false)}
                    className="rounded-xl px-3 py-3 transition hover:bg-white/5 hover:text-[#DFB775]"
                  >
                    {t.nav.looks}
                  </a>
                  <a
                    href="#craft"
                    onClick={() => setMobileMenuOpen(false)}
                    className="rounded-xl px-3 py-3 transition hover:bg-white/5 hover:text-[#DFB775]"
                  >
                    {t.nav.craft}
                  </a>
                  <a
                    href="#services"
                    onClick={() => setMobileMenuOpen(false)}
                    className="rounded-xl px-3 py-3 transition hover:bg-white/5 hover:text-[#DFB775]"
                  >
                    {t.nav.services}
                  </a>
                  <Link
                    href="/links"
                    onClick={() => setMobileMenuOpen(false)}
                    className="rounded-xl px-3 py-3 transition hover:bg-white/5 hover:text-[#DFB775]"
                  >
                    {t.nav.links}
                  </Link>
                  <Link
                    href="/admin"
                    onClick={() => setMobileMenuOpen(false)}
                    className="flex items-center gap-2 rounded-xl px-3 py-3 transition hover:bg-white/5 hover:text-[#DFB775]"
                  >
                    <ShieldCheck className="h-4 w-4 text-[#DFB775]" />
                    {t.nav.admin}
                  </Link>
                </nav>

                <button
                  type="button"
                  onClick={() => openBooking()}
                  className="gold-btn mt-5 w-full cursor-pointer rounded-full py-3 text-xs font-bold uppercase tracking-[0.2em]"
                >
                  {t.nav.book}
                </button>
              </motion.div>
            </div>
          )}
        </AnimatePresence>

        <main>
          <HeroScroll
            lang={lang}
            announcement={announcement}
            onBookClick={() => openBooking()}
          />
          <DiagonalMarquee />
          <SignatureLooks lang={lang} looks={sortedLooks} />
          <StatsStrip
            lang={lang}
            stats={lang === "pa" ? salon.statsPa : salon.statsEn}
          />
          <CraftShowcase
            lang={lang}
            beforeImageUrl={salon.beforeImageUrl}
            afterImageUrl={salon.afterImageUrl}
            transformations={salon.transformations}
          />
          <ServicesMenu
            lang={lang}
            services={activeServices}
            salon={salon}
            onSelectService={(service) => openBooking(service)}
          />
        </main>

        <footer className="safe-pb border-t border-[#DFB775]/20 bg-[#070708] px-5 pt-12 sm:px-6 sm:pt-16">
          <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-8 text-center md:flex-row md:text-left">
            <div className="flex flex-col items-center gap-3 sm:flex-row sm:gap-4">
              <LooksLogo size={68} />
              <div>
                <h4 className="font-display text-lg font-bold tracking-[0.18em] text-[#DFB775]">
                  THE LOOKS
                </h4>
                <p className="text-[11px] uppercase tracking-[0.2em] text-white/70">
                  Salon by Sandeep Kamboj
                </p>
                <p className="mt-1 max-w-sm text-xs text-white/55">
                  {lang === "pa" ? salon.taglinePa : salon.taglineEn}
                </p>
              </div>
            </div>

            <div className="space-y-2 text-xs text-white/65">
              <p>{lang === "pa" ? salon.hoursPa : salon.hoursEn}</p>
              <a
                href={mapsUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center justify-center gap-1.5 transition hover:text-[#DFB775] md:justify-end"
              >
                <MapPin className="h-3.5 w-3.5 shrink-0 text-[#DFB775]" />
                <span>{lang === "pa" ? salon.addressPa : salon.addressEn}</span>
              </a>
              <p className="flex items-center justify-center gap-1.5 text-white/80 md:justify-end">
                <Phone className="h-3.5 w-3.5 shrink-0 text-[#DFB775]" />
                <a
                  href={formatTelHref(salon.phoneDisplay)}
                  className="transition hover:text-[#DFB775]"
                >
                  {salon.phoneDisplay}
                </a>
              </p>
              <div className="flex flex-wrap items-center justify-center gap-2 pt-2 md:justify-end">
                <a
                  href={mapsUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-full border border-white/15 px-3 py-1.5 text-[11px] text-white/80 hover:border-[#DFB775] hover:text-[#DFB775]"
                >
                  <MapPin className="h-3.5 w-3.5 text-[#DFB775]" />
                  {t.footer.directions}
                </a>
                <a
                  href={formatTelHref(salon.phoneDisplay)}
                  className="inline-flex items-center gap-1.5 rounded-full border border-white/15 px-3 py-1.5 text-[11px] text-white/80 hover:border-[#DFB775] hover:text-[#DFB775]"
                >
                  <Phone className="h-3.5 w-3.5 text-[#DFB775]" />
                  {t.footer.call}
                </a>
                <a
                  href={`https://wa.me/${normalizeWhatsAppDigits(salon.whatsappDigits)}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-full border border-[#DFB775]/40 px-3 py-1.5 text-[11px] text-[#DFB775] hover:bg-[#DFB775] hover:text-[#0B0B0C]"
                >
                  <MessageCircle className="h-3.5 w-3.5" />
                  {t.footer.whatsapp}
                </a>
                <Link
                  href="/links"
                  className="inline-flex items-center gap-1.5 rounded-full border border-white/15 px-3 py-1.5 text-[11px] text-white/80 hover:border-[#DFB775] hover:text-[#DFB775]"
                >
                  {t.footer.links}
                </Link>
                {!isAppInstalled && (
                  <button
                    type="button"
                    onClick={triggerInstallPopup}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-[#DFB775]/45 px-3 py-1.5 text-[11px] font-medium text-[#F6DCA7] hover:bg-[#DFB775] hover:text-[#0B0B0C]"
                  >
                    <Download className="h-3.5 w-3.5" />
                    {lang === "pa" ? "ਐਪ ਇੰਸਟਾਲ" : "Install App"}
                  </button>
                )}
                <Link
                  href="/admin"
                  className="inline-flex items-center gap-1.5 rounded-full border border-white/15 px-3 py-1.5 text-[11px] text-white/65 hover:border-[#DFB775] hover:text-white"
                >
                  <ShieldCheck className="h-3.5 w-3.5" />
                  {t.footer.admin}
                </Link>
              </div>
            </div>
          </div>
        </footer>

        <BookingDrawer
          open={drawerOpen}
          onClose={() => setDrawerOpen(false)}
          lang={lang}
          services={activeServices}
          salon={salon}
          dbReady={true}
          preselectedServiceId={selectedServiceId}
        />

        <InstallAppPrompt lang={lang} />
      </div>
    </MotionConfig>
  );
}
