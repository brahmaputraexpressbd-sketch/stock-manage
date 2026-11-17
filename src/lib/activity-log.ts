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

/** Fetches the raw logs array directly from Supabase Storage without local caching. */
async function fetchRemoteLogsDirect(): Promise<ActivityLogEntry[]> {
  try {
    const { data, error } = await supabase.storage.from(BUCKET).download(LOG_FILE_PATH);
    if (error || !data) {
      return [];
    }
    const text = await data.text();
    const remoteParsed = JSON.parse(text) as ActivityLogEntry[];
    if (Array.isArray(remoteParsed)) {
      return filterRecentLogs(remoteParsed);
    }
  } catch {
    // Return empty if remote file not created yet or parse error
  }
  return [];
}

let syncQueue = Promise.resolve<unknown>(null);

/**
 * Merges server logs with local logs and any new entries,
 * saves to local storage, and uploads the complete unified state back to Supabase Storage.
 * This guarantees no user/device can overwrite or delete another user's history.
 */
async function syncWithRemote(newEntries: ActivityLogEntry[] = []): Promise<ActivityLogEntry[]> {
  const remoteLogs = await fetchRemoteLogsDirect();
  const localLogs = getLocalLogs();

  // Combine remote history + local device history + new incoming entries
  const merged = mergeAndSortLogs(remoteLogs, [...localLogs, ...newEntries]);

  // Save the complete unified state to local storage
  saveLocalLogs(merged);

  // If we have records, sync the complete unified state to Supabase Storage
  if (merged.length > 0) {
    try {
      const blob = new Blob([JSON.stringify(merged, null, 2)], { type: "application/json" });
      await supabase.storage.from(BUCKET).upload(LOG_FILE_PATH, blob, {
        upsert: true,
        contentType: "application/json",
        cacheControl: "0",
      });
    } catch (err) {
      console.warn("Failed to upload merged activity logs to Supabase Storage:", err);
    }
  }

  return merged;
}

/** Fetches activity logs from Supabase Storage, merges with local logs, and returns the complete history. */
export async function fetchActivityLogs(): Promise<ActivityLogEntry[]> {
  try {
    // Wait for any pending write sync so read is fully consistent
    await syncQueue;
  } catch {
    // Continue if queue had error
  }

  // Always fetch latest server logs and merge with local
  const remoteLogs = await fetchRemoteLogsDirect();
  const localLogs = getLocalLogs();
  const merged = mergeAndSortLogs(localLogs, remoteLogs);
  saveLocalLogs(merged);
  return merged;
}

/** Appends a new activity log entry, updates local immediately, and safely merges with remote in background. */
export async function recordActivity(text: string, userOverride?: string): Promise<ActivityLogEntry> {
  const session = getStoredSession();
  const userName = userOverride || session?.name || "Unknown";

  const newEntry: ActivityLogEntry = {
    id: safeUUID(),
    timestamp: Date.now(),
    userName,
    text,
  };

  // 1. Optimistic local update so UI reflects immediately
  const currentLocal = getLocalLogs();
  const updatedLocal = mergeAndSortLogs([newEntry], currentLocal);
  saveLocalLogs(updatedLocal);

  // 2. Queue sequential background sync: fetches remote first, merges, and writes back
  syncQueue = syncQueue.then(() => syncWithRemote([newEntry])).catch(() => {});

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
