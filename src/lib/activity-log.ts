import { supabase } from "@/integrations/supabase/client";
import { BUCKET, safeUUID } from "@/lib/products";
import { getStoredSession } from "@/lib/auth-session";

export type ActivityLogEntry = {
  id: string;
  timestamp: number;
  userName: string;
  text: string;
};

const LOG_STORAGE_KEY = "ww_activity_logs";
const LOG_FILE_PATH = "activity_logs/logs.json";
export const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;
export const activityLogsQueryKey = ["activity-logs"] as const;

export function filterRecentLogs(logs: ActivityLogEntry[]): ActivityLogEntry[] {
  const cutoff = Date.now() - SEVEN_DAYS_MS;
  return logs.filter((log) => log.timestamp >= cutoff);
}

function getLocalLogs(): ActivityLogEntry[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(LOG_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as ActivityLogEntry[];
    if (Array.isArray(parsed)) {
      return filterRecentLogs(parsed);
    }
  } catch {
    // Ignore corrupt storage
  }
  return [];
}

function saveLocalLogs(logs: ActivityLogEntry[]) {
  if (typeof window === "undefined") return;
  try {
    const valid = filterRecentLogs(logs);
    window.localStorage.setItem(LOG_STORAGE_KEY, JSON.stringify(valid));
  } catch {
    // Ignore quota errors
  }
}

/** Merges two log lists, removes duplicates by id, filters older than 7 days, sorts newest first. */
function mergeAndSortLogs(a: ActivityLogEntry[], b: ActivityLogEntry[]): ActivityLogEntry[] {
  const map = new Map<string, ActivityLogEntry>();
  for (const item of [...a, ...b]) {
    if (item && item.id && item.timestamp && item.text) {
      map.set(item.id, item);
    }
  }
  const merged = Array.from(map.values());
  const filtered = filterRecentLogs(merged);
  return filtered.sort((x, y) => y.timestamp - x.timestamp);
}

/** Fetches activity logs from Supabase Storage and merges with local logs. */
export async function fetchActivityLogs(): Promise<ActivityLogEntry[]> {
  const localLogs = getLocalLogs();
  try {
    const { data, error } = await supabase.storage.from(BUCKET).download(LOG_FILE_PATH);
    if (error || !data) {
      return localLogs;
    }
    const text = await data.text();
    const remoteParsed = JSON.parse(text) as ActivityLogEntry[];
    if (Array.isArray(remoteParsed)) {
      const merged = mergeAndSortLogs(localLogs, remoteParsed);
      saveLocalLogs(merged);
      return merged;
    }
  } catch {
    // Return local logs if remote sync fails or is offline
  }
  return localLogs;
}

/** Saves updated logs to local storage and syncs to Supabase Storage. */
async function syncLogsToRemote(logs: ActivityLogEntry[]) {
  const valid = filterRecentLogs(logs);
  saveLocalLogs(valid);
  try {
    const blob = new Blob([JSON.stringify(valid, null, 2)], { type: "application/json" });
    await supabase.storage.from(BUCKET).upload(LOG_FILE_PATH, blob, {
      upsert: true,
      contentType: "application/json",
      cacheControl: "60",
    });
  } catch {
    // Silently continue if offline
  }
}

/** Appends a new activity log entry. */
export async function recordActivity(text: string, userOverride?: string): Promise<ActivityLogEntry> {
  const session = getStoredSession();
  const userName = userOverride || session?.name || "Unknown";

  const newEntry: ActivityLogEntry = {
    id: safeUUID(),
    timestamp: Date.now(),
    userName,
    text,
  };

  const currentLocal = getLocalLogs();
  const updated = mergeAndSortLogs([newEntry], currentLocal);
  saveLocalLogs(updated);

  // Sync to remote in background
  syncLogsToRemote(updated).catch(() => {});

  return newEntry;
}

/**
 * Calculates remaining time until the oldest log expires (or next 7-day reset countdown).
 */
export function getResetRemaining(logs: ActivityLogEntry[]) {
  if (logs.length === 0) {
    return { days: 7, hours: 0, minutes: 0, totalMs: SEVEN_DAYS_MS };
  }
  // Find oldest log
  const oldestTimestamp = logs.reduce((min, log) => Math.min(min, log.timestamp), logs[0].timestamp);
  const expiryTime = oldestTimestamp + SEVEN_DAYS_MS;
  const remainingMs = Math.max(0, expiryTime - Date.now());

  const days = Math.floor(remainingMs / (24 * 60 * 60 * 1000));
  const hours = Math.floor((remainingMs % (24 * 60 * 60 * 1000)) / (60 * 60 * 1000));
  const minutes = Math.floor((remainingMs % (60 * 60 * 1000)) / (60 * 1000));

  return { days, hours, minutes, totalMs: remainingMs };
}
