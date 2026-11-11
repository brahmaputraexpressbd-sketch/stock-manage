import { useCallback, useEffect, useState } from "react";

export interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed"; platform: string }>;
}

const DISMISS_STORAGE_KEY = "pwa-install-dismissed-at";
const DISMISS_TTL_MS = 7 * 24 * 60 * 60 * 1000;

let deferredPromptState: BeforeInstallPromptEvent | null = null;
let dismissedState = true;
let iosState = false;
let standaloneState = false;
let initialized = false;

const listeners = new Set<() => void>();

function notify() {
  listeners.forEach((fn) => fn());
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

function isIosDevice(): boolean {
  if (typeof navigator === "undefined") return false;
  return (
    /iPad|iPhone|iPod/.test(navigator.userAgent) ||
    (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1)
  );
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

if (typeof window !== "undefined") {
  window.addEventListener("beforeinstallprompt", (event) => {
    event.preventDefault();
    deferredPromptState = event as BeforeInstallPromptEvent;
    notify();
  });
  window.addEventListener("appinstalled", () => {
    deferredPromptState = null;
    standaloneState = true;
    notify();
  });
}

function initClientState() {
  if (initialized || typeof window === "undefined") return;
  initialized = true;
  standaloneState = isStandaloneMode();
  iosState = !standaloneState && isIosDevice();
  dismissedState = standaloneState || isRecentlyDismissed();
}

export function usePwaInstall() {
  const [, setTick] = useState(0);
  const [installing, setInstalling] = useState(false);

  useEffect(() => {
    initClientState();
    const onChange = () => setTick((n) => n + 1);
    listeners.add(onChange);
    // Sync immediately after mount so SSR and initial hydration always match.
    onChange();
    return () => {
      listeners.delete(onChange);
    };
  }, []);

  const dismiss = useCallback(() => {
    dismissedState = true;
    try {
      window.localStorage.setItem(DISMISS_STORAGE_KEY, String(Date.now()));
    } catch {
      // Ignore storage errors in private browsing.
    }
    notify();
  }, []);

  const install = useCallback(async () => {
    if (deferredPromptState) {
      if (installing) return;
      setInstalling(true);
      try {
        await deferredPromptState.prompt();
        const { outcome } = await deferredPromptState.userChoice;
        if (outcome === "accepted") {
          deferredPromptState = null;
        }
      } finally {
        setInstalling(false);
        notify();
      }
      return;
    }

    // On iOS Safari there is no native prompt — reopen the guide banner.
    if (iosState) {
      dismissedState = false;
      try {
        window.localStorage.removeItem(DISMISS_STORAGE_KEY);
      } catch {
        // Ignore storage errors.
      }
      notify();
    }
  }, [installing]);

  const canInstall = initialized && !standaloneState && (Boolean(deferredPromptState) || iosState);

  return {
    canInstall,
    hasNativePrompt: Boolean(deferredPromptState),
    isIos: iosState,
    dismissed: dismissedState,
    installing,
    install,
    dismiss,
  };
}
