import { useState, useEffect } from "react";

export type UserSession = {
  name: string;
  isAdmin: boolean;
};

const STORAGE_KEY = "ww_user_session";
const SESSION_EVENT = "ww_auth_changed";

const ADMIN_EMAIL = "admin@gmail.com";
const ADMIN_PASS = "#import#pyqt#";

export function getStoredSession(): UserSession | null {
  if (typeof window === "undefined") return null;
  try {
    let raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      raw = window.sessionStorage.getItem(STORAGE_KEY);
    }
    if (!raw && typeof document !== "undefined") {
      const match = document.cookie.match(new RegExp(`(^| )${STORAGE_KEY}=([^;]+)`));
      if (match && match[2]) {
        raw = decodeURIComponent(match[2]);
      }
    }
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed.name === "string" && parsed.name.trim()) {
      return {
        name: parsed.name.trim(),
        isAdmin: Boolean(parsed.isAdmin),
      };
    }
  } catch (e) {
    console.error("Failed to parse stored session:", e);
  }
  return null;
}

export function saveSession(session: UserSession | null) {
  if (typeof window === "undefined") return;
  try {
    if (session) {
      const serialized = JSON.stringify(session);
      window.localStorage.setItem(STORAGE_KEY, serialized);
      window.sessionStorage.setItem(STORAGE_KEY, serialized);
      document.cookie = `${STORAGE_KEY}=${encodeURIComponent(serialized)}; path=/; max-age=31536000; SameSite=Lax`;
    } else {
      window.localStorage.removeItem(STORAGE_KEY);
      window.sessionStorage.removeItem(STORAGE_KEY);
      document.cookie = `${STORAGE_KEY}=; path=/; max-age=0; SameSite=Lax`;
    }
    window.dispatchEvent(new Event(SESSION_EVENT));
  } catch (e) {
    console.error("Failed to save session:", e);
  }
}

export function authenticateAdmin(email: string, pass: string): boolean {
  return email.trim().toLowerCase() === ADMIN_EMAIL.toLowerCase() && pass === ADMIN_PASS;
}

export function setGuestUser(name: string): UserSession {
  const session: UserSession = {
    name: name.trim(),
    isAdmin: false,
  };
  saveSession(session);
  return session;
}

export function setAdminPrivilege(isAdmin: boolean): UserSession | null {
  const current = getStoredSession();
  if (!current) return null;
  const updated: UserSession = {
    ...current,
    isAdmin,
  };
  saveSession(updated);
  return updated;
}

export function useAuthSession() {
  const [session, setSession] = useState<UserSession | null>(null);
  const [isReady, setIsReady] = useState(false);

  useEffect(() => {
    // Read stored session on client mount to avoid SSR hydration mismatches
    setSession(getStoredSession());
    setIsReady(true);

    const handleUpdate = () => {
      setSession(getStoredSession());
    };

    window.addEventListener(SESSION_EVENT, handleUpdate);
    window.addEventListener("storage", handleUpdate);
    return () => {
      window.removeEventListener(SESSION_EVENT, handleUpdate);
      window.removeEventListener("storage", handleUpdate);
    };
  }, []);

  return {
    session,
    userName: session?.name ?? "",
    isAdmin: Boolean(session?.isAdmin),
    isLoggedIn: Boolean(session?.name),
    isReady,
  };
}
