"use client";

import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  Download,
  ExternalLink,
  PlusSquare,
  Share,
  Smartphone,
  Sparkles,
  X,
} from "lucide-react";
import type { Lang } from "@/lib/types";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

interface InstallAppPromptProps {
  lang: Lang;
}

const DISMISS_KEY = "thelooks_install_popup_dismissed";
const INSTALLED_KEY = "thelooks_app_installed";
const APP_INSTALLED_EVENT = "thelooks:app-installed";

function detectStandalone(): boolean {
  if (typeof window === "undefined") return false;
  const nav = window.navigator as Navigator & { standalone?: boolean };
  const win = window as Window & {
    Capacitor?: { isNativePlatform?: () => boolean };
  };

  if (win.Capacitor?.isNativePlatform?.()) return true;
  if (nav.standalone === true) return true;
  if (
    window.matchMedia("(display-mode: standalone)").matches ||
    window.matchMedia("(display-mode: fullscreen)").matches ||
    window.matchMedia("(display-mode: minimal-ui)").matches
  ) {
    return true;
  }
  if (document.referrer?.startsWith("android-app://")) return true;

  try {
    if (window.localStorage.getItem(INSTALLED_KEY) === "1") return true;
  } catch {
    // Ignore storage errors in restricted contexts
  }

  return false;
}

function markAppInstalled() {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(INSTALLED_KEY, "1");
  } catch {
    // Ignore storage errors
  }
  window.dispatchEvent(new CustomEvent(APP_INSTALLED_EVENT));
}

export function triggerInstallPopup() {
  if (typeof window !== "undefined") {
    if (detectStandalone()) return;
    window.dispatchEvent(new CustomEvent("thelooks:open-install"));
  }
}

/**
 * Returns true when running inside the installed PWA/native app (or after install),
 * and defaults to true during SSR/initial mount so installed users never see a flash
 * of "Install App" links.
 */
export function useIsAppInstalled(): boolean {
  const [installed, setInstalled] = useState(true);

  useEffect(() => {
    const sync = () => setInstalled(detectStandalone());
    sync();

    const mq = window.matchMedia("(display-mode: standalone)");
    const onMqChange = () => sync();
    const onInstalled = () => setInstalled(true);

    mq.addEventListener?.("change", onMqChange);
    window.addEventListener("appinstalled", onInstalled);
    window.addEventListener(APP_INSTALLED_EVENT, onInstalled);

    return () => {
      mq.removeEventListener?.("change", onMqChange);
      window.removeEventListener("appinstalled", onInstalled);
      window.removeEventListener(APP_INSTALLED_EVENT, onInstalled);
    };
  }, []);

  return installed;
}

export function InstallAppPrompt({ lang }: InstallAppPromptProps) {
  const isInstalled = useIsAppInstalled();
  const [deferredPrompt, setDeferredPrompt] =
    useState<BeforeInstallPromptEvent | null>(null);
  const [open, setOpen] = useState(false);
  const [showSteps, setShowSteps] = useState(false);
  const [isIos, setIsIos] = useState(false);
  const [isInAppBrowser, setIsInAppBrowser] = useState(false);
  const [installing, setInstalling] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined") return;
    if (detectStandalone()) return;

    const nav = window.navigator as Navigator & { standalone?: boolean };
    const ua = nav.userAgent || "";
    const iosDevice =
      /iPad|iPhone|iPod/.test(ua) ||
      (nav.platform === "MacIntel" && nav.maxTouchPoints > 1);
    setIsIos(iosDevice);
    setIsInAppBrowser(/Instagram|FBAN|FBAV|Line|Twitter|Snapchat/i.test(ua));

    const handleBeforeInstall = (e: Event) => {
      e.preventDefault();
      if (detectStandalone()) return;
      setDeferredPrompt(e as BeforeInstallPromptEvent);
      if (!sessionStorage.getItem(DISMISS_KEY)) {
        setOpen(true);
      }
    };

    const handleManualOpen = () => {
      if (detectStandalone()) return;
      setOpen(true);
      setShowSteps(true);
    };

    const handleAppInstalled = () => {
      setDeferredPrompt(null);
      setOpen(false);
      setShowSteps(false);
      markAppInstalled();
    };

    window.addEventListener("beforeinstallprompt", handleBeforeInstall);
    window.addEventListener("thelooks:open-install", handleManualOpen);
    window.addEventListener("appinstalled", handleAppInstalled);

    // Show the sleek top notification banner shortly after splash clears
    const timer = window.setTimeout(() => {
      if (!detectStandalone() && !sessionStorage.getItem(DISMISS_KEY)) {
        setOpen(true);
      }
    }, 2100);

    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("beforeinstallprompt", handleBeforeInstall);
      window.removeEventListener("thelooks:open-install", handleManualOpen);
      window.removeEventListener("appinstalled", handleAppInstalled);
    };
  }, []);

  if (isInstalled) return null;

  const dismiss = () => {
    setOpen(false);
    setShowSteps(false);
    try {
      sessionStorage.setItem(DISMISS_KEY, "1");
    } catch {
      // Ignore storage errors in private browsing
    }
  };

  const handleInstallClick = async () => {
    if (deferredPrompt) {
      setInstalling(true);
      try {
        await deferredPrompt.prompt();
        const choice = await deferredPrompt.userChoice;
        if (choice.outcome === "accepted") {
          setDeferredPrompt(null);
          setOpen(false);
          setShowSteps(false);
          markAppInstalled();
        }
      } finally {
        setInstalling(false);
      }
      return;
    }
    setShowSteps((prev) => !prev);
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.aside
          key="install-app-top-banner"
          initial={{ opacity: 0, y: -72, scale: 0.98 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: -64, scale: 0.98 }}
          transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
          aria-label={lang === "pa" ? "ਐਪ ਇੰਸਟਾਲ ਕਰੋ" : "Install THE LOOKS App"}
          className="safe-pt fixed left-2.5 right-2.5 top-2 z-[60] mx-auto max-w-lg sm:left-4 sm:right-4 sm:top-3"
        >
          <div className="overflow-hidden rounded-2xl border border-[#DFB775]/55 bg-[#111013]/95 shadow-[0_18px_48px_rgba(0,0,0,0.88),0_0_24px_-8px_rgba(223,183,117,0.35)] backdrop-blur-2xl">
            <div className="h-[2px] w-full bg-gradient-to-r from-transparent via-[#DFB775] to-transparent" />

            <div className="flex items-center gap-3 px-3 py-2.5 sm:px-3.5">
              <div className="relative shrink-0">
                <img
                  src="/icons/icon-192.png"
                  alt="THE LOOKS App"
                  width={44}
                  height={44}
                  className="h-11 w-11 rounded-xl border border-[#DFB775]/45 object-cover shadow-md"
                />
                <span
                  aria-hidden="true"
                  className="absolute -bottom-0.5 -right-0.5 flex h-4 w-4 items-center justify-center rounded-full border border-[#111013] bg-[#DFB775] text-[#0B0B0C]"
                >
                  <Sparkles className="h-2.5 w-2.5" />
                </span>
              </div>

              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5">
                  <h3 className="truncate font-display text-xs font-bold tracking-wider text-white sm:text-sm">
                    THE LOOKS
                  </h3>
                  <span className="shrink-0 rounded-full border border-[#DFB775]/35 bg-[#DFB775]/15 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-[0.14em] text-[#F6DCA7]">
                    {lang === "pa" ? "ਐਪ" : "APP"}
                  </span>
                </div>
                <p className="truncate text-[11px] text-white/70">
                  {lang === "pa"
                    ? "ਤੇਜ਼ ਬੁਕਿੰਗ ਲਈ ਇੰਸਟਾਲ ਕਰੋ"
                    : "Fast booking • Pro app feel"}
                </p>
              </div>

              <div className="flex shrink-0 items-center gap-1.5">
                <button
                  type="button"
                  disabled={installing}
                  onClick={handleInstallClick}
                  className="gold-btn inline-flex cursor-pointer items-center justify-center gap-1 rounded-full px-3 py-1.5 text-[10px] font-bold uppercase tracking-[0.12em] transition active:scale-[0.97] disabled:opacity-60 sm:px-3.5 sm:text-[11px]"
                >
                  <Download className="h-3 w-3" aria-hidden="true" />
                  {installing
                    ? lang === "pa"
                      ? "..."
                      : "..."
                    : lang === "pa"
                    ? "ਇੰਸਟਾਲ"
                    : "Install"}
                </button>
                <button
                  type="button"
                  onClick={dismiss}
                  aria-label={lang === "pa" ? "ਬੰਦ ਕਰੋ" : "Close install prompt"}
                  className="cursor-pointer rounded-full border border-white/15 p-1.5 text-white/60 transition hover:border-[#DFB775] hover:text-white"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>

            <AnimatePresence initial={false}>
              {showSteps && !deferredPrompt && (
                <motion.div
                  key="install-steps"
                  initial={{ height: 0, opacity: 0 }}
                  animate={{ height: "auto", opacity: 1 }}
                  exit={{ height: 0, opacity: 0 }}
                  transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
                  className="overflow-hidden border-t border-[#DFB775]/20 bg-black/45"
                >
                  <div className="space-y-1.5 px-3.5 py-2.5 text-[11px] text-white/85">
                    {isInAppBrowser ? (
                      <>
                        <p className="flex items-center gap-2">
                          <ExternalLink className="h-3.5 w-3.5 shrink-0 text-[#DFB775]" />
                          <span>
                            {lang === "pa"
                              ? "1. ਉੱਪਰ ⋮ ਮੇਨੂ ਦਬਾ ਕੇ Chrome / Safari ਵਿੱਚ ਖੋਲ੍ਹੋ"
                              : "1. Tap ⋮ menu above → Open in Chrome / Safari"}
                          </span>
                        </p>
                        <p className="flex items-center gap-2">
                          <Download className="h-3.5 w-3.5 shrink-0 text-[#DFB775]" />
                          <span>
                            {lang === "pa"
                              ? '2. ਫਿਰ "Install app" / "Add to Home Screen" ਦਬਾਓ'
                              : '2. Then tap "Install app" or "Add to Home Screen"'}
                          </span>
                        </p>
                      </>
                    ) : isIos ? (
                      <>
                        <p className="flex items-center gap-2">
                          <Share className="h-3.5 w-3.5 shrink-0 text-[#DFB775]" />
                          <span>
                            {lang === "pa"
                              ? "1. Safari ਵਿੱਚ Share ਬਟਨ ਦਬਾਓ"
                              : "1. Tap Share in Safari"}
                          </span>
                        </p>
                        <p className="flex items-center gap-2">
                          <PlusSquare className="h-3.5 w-3.5 shrink-0 text-[#DFB775]" />
                          <span>
                            {lang === "pa"
                              ? '2. "Add to Home Screen" ਚੁਣੋ'
                              : '2. Tap "Add to Home Screen"'}
                          </span>
                        </p>
                      </>
                    ) : (
                      <>
                        <p className="flex items-center gap-2">
                          <Smartphone className="h-3.5 w-3.5 shrink-0 text-[#DFB775]" />
                          <span>
                            {lang === "pa"
                              ? 'Chrome ਵਿੱਚ ⋮ ਮੇਨੂ → "Install app" ਦਬਾਓ'
                              : 'In Chrome tap ⋮ menu → "Install app"'}
                          </span>
                        </p>
                        <p className="flex items-center gap-2">
                          <Share className="h-3.5 w-3.5 shrink-0 text-[#DFB775]" />
                          <span>
                            {lang === "pa"
                              ? 'iPhone Safari ਵਿੱਚ Share → "Add to Home Screen"'
                              : 'In iPhone Safari tap Share → "Add to Home Screen"'}
                          </span>
                        </p>
                      </>
                    )}
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </motion.aside>
      )}
    </AnimatePresence>
  );
}
