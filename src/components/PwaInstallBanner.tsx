import { useEffect, useState } from "react";
import { Download, Share, X } from "lucide-react";
import { Button } from "@/components/ui/button";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed"; platform: string }>;
}

const DISMISS_STORAGE_KEY = "pwa-install-dismissed-at";
const DISMISS_TTL_MS = 7 * 24 * 60 * 60 * 1000;

let earlyDeferredPrompt: BeforeInstallPromptEvent | null = null;
const promptListeners = new Set<(e: BeforeInstallPromptEvent | null) => void>();

if (typeof window !== "undefined") {
  window.addEventListener("beforeinstallprompt", (event) => {
    event.preventDefault();
    earlyDeferredPrompt = event as BeforeInstallPromptEvent;
    promptListeners.forEach((fn) => fn(earlyDeferredPrompt));
  });
  window.addEventListener("appinstalled", () => {
    earlyDeferredPrompt = null;
    promptListeners.forEach((fn) => fn(null));
  });
}

function isStandaloneMode(): boolean {
  if (typeof window === "undefined") return false;
  const nav = navigator as Navigator & { standalone?: boolean };
  return (
    window.matchMedia("(display-mode: standalone)").matches ||
    window.matchMedia("(display-mode: minimal-ui)").matches ||
    nav.standalone === true
  );
}

function isIosBrowser(): boolean {
  if (typeof navigator === "undefined") return false;
  const ua = navigator.userAgent;
  const isIosDevice =
    /iPad|iPhone|iPod/.test(ua) ||
    (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  // Show iOS guide on Safari (exclude in-app Chrome/Firefox/Edge wrappers if desired, or show for all iOS since iOS requires Share -> Add to Home Screen)
  return isIosDevice;
}

function isRecentlyDismissed(): boolean {
  try {
    const raw = window.localStorage.getItem(DISMISS_STORAGE_KEY);
    if (!raw) return false;
    const ts = Number(raw);
    return Number.isFinite(ts) && Date.now() - ts < DISMISS_TTL_MS;
  } catch {
    return false;
  }
}

export function PwaInstallBanner() {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [showIosGuide, setShowIosGuide] = useState(false);
  const [dismissed, setDismissed] = useState(true);
  const [installing, setInstalling] = useState(false);

  useEffect(() => {
    if (isStandaloneMode() || isRecentlyDismissed()) {
      setDismissed(true);
      return;
    }

    setDismissed(false);
    if (earlyDeferredPrompt) {
      setDeferredPrompt(earlyDeferredPrompt);
    } else if (isIosBrowser()) {
      setShowIosGuide(true);
    }

    const onPrompt = (e: BeforeInstallPromptEvent | null) => {
      setDeferredPrompt(e);
      if (e) setShowIosGuide(false);
    };
    promptListeners.add(onPrompt);
    return () => {
      promptListeners.delete(onPrompt);
    };
  }, []);

  if (dismissed || (!deferredPrompt && !showIosGuide)) {
    return null;
  }

  const dismiss = () => {
    setDismissed(true);
    try {
      window.localStorage.setItem(DISMISS_STORAGE_KEY, String(Date.now()));
    } catch {
      // Ignore storage errors in private browsing.
    }
  };

  const handleInstall = async () => {
    if (!deferredPrompt || installing) return;
    setInstalling(true);
    try {
      await deferredPrompt.prompt();
      const { outcome } = await deferredPrompt.userChoice;
      if (outcome === "accepted") {
        earlyDeferredPrompt = null;
        setDeferredPrompt(null);
      }
    } finally {
      setInstalling(false);
    }
  };

  return (
    <div className="mx-auto max-w-2xl px-4 py-2">
      <div className="flex items-center gap-3 rounded-2xl border bg-card p-3 shadow-card">
        <img
          src="/icon-72.png"
          alt="Worny's World"
          width={40}
          height={40}
          className="size-10 shrink-0 rounded-xl object-cover"
        />
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold leading-tight text-foreground">
            Worny's World অ্যাপ ইনস্টল করুন
          </p>
          {deferredPrompt ? (
            <p className="mt-0.5 text-xs text-muted-foreground">
              ফোনের হোম স্ক্রিন থেকে এক ট্যাপে খুলতে পারবেন।
            </p>
          ) : (
            <p className="mt-0.5 flex flex-wrap items-center gap-1 text-xs text-muted-foreground">
              <span>নিচে</span>
              <Share className="inline size-3.5 text-primary" />
              <span>Share চেপে “Add to Home Screen” দিন।</span>
            </p>
          )}
        </div>
        {deferredPrompt && (
          <Button
            size="sm"
            onClick={handleInstall}
            disabled={installing}
            className="shrink-0 rounded-xl"
          >
            <Download className="size-4" />
            ইনস্টল
          </Button>
        )}
        <button
          type="button"
          onClick={dismiss}
          aria-label="বন্ধ করুন"
          className="shrink-0 rounded-lg p-1.5 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
        >
          <X className="size-4" />
        </button>
      </div>
    </div>
  );
}
