import { useCallback, useState } from "react";

export type AppSettings = {
  storeName: string;
  tagline: string;
  supportPhone: string;
  lowStockThreshold: number;
};

const SETTINGS_KEY = "brahmaputra_app_settings";

export const DEFAULT_SETTINGS: AppSettings = {
  storeName: "Brahmaputra Lifestyle",
  tagline: "Style for Life, Comfort for Home.",
  supportPhone: "",
  lowStockThreshold: 5,
};

export function readAppSettings(): AppSettings {
  if (typeof window === "undefined") return DEFAULT_SETTINGS;
  try {
    const raw = window.localStorage.getItem(SETTINGS_KEY);
    if (!raw) return DEFAULT_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<AppSettings>;
    return {
      storeName: parsed.storeName?.trim() || DEFAULT_SETTINGS.storeName,
      tagline: parsed.tagline?.trim() || DEFAULT_SETTINGS.tagline,
      supportPhone: parsed.supportPhone ?? DEFAULT_SETTINGS.supportPhone,
      lowStockThreshold:
        typeof parsed.lowStockThreshold === "number" && parsed.lowStockThreshold >= 0
          ? parsed.lowStockThreshold
          : DEFAULT_SETTINGS.lowStockThreshold,
    };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export function writeAppSettings(next: AppSettings) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(SETTINGS_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage errors
  }
}

export function useAppSettings() {
  const [settings, setSettings] = useState<AppSettings>(() => readAppSettings());

  const saveSettings = useCallback((next: AppSettings) => {
    writeAppSettings(next);
    setSettings(next);
  }, []);

  const resetSettings = useCallback(() => {
    writeAppSettings(DEFAULT_SETTINGS);
    setSettings(DEFAULT_SETTINGS);
  }, []);

  return { settings, saveSettings, resetSettings };
}
