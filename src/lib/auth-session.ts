import { useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import type { Employee } from "@/lib/types";
import { requestAdminEmailCode, verifyAdminEmailCode } from "@/lib/admin-auth.functions";

export type UserSession = {
  name: string;
  isAdmin: boolean;
  employeeDbId?: string;
  employeeCode?: string;
  role: "admin" | "employee";
};

const STORAGE_KEY = "be_user_session";
const PENDING_EMP_KEY = "be_pending_employee";
const SESSION_EVENT = "be_auth_changed";

export type PendingEmployeeRequest = {
  employeeCode: string;
  name: string;
  status: "pending" | "rejected";
};

export function getPendingEmployee(): PendingEmployeeRequest | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(PENDING_EMP_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (parsed?.employeeCode && parsed?.name && (parsed.status === "pending" || parsed.status === "rejected")) {
      return parsed as PendingEmployeeRequest;
    }
  } catch {
    // ignore
  }
  return null;
}

export function savePendingEmployee(req: PendingEmployeeRequest | null) {
  if (typeof window === "undefined") return;
  try {
    if (req) {
      window.localStorage.setItem(PENDING_EMP_KEY, JSON.stringify(req));
    } else {
      window.localStorage.removeItem(PENDING_EMP_KEY);
    }
  } catch {
    // ignore
  }
}


// ── Storage helpers ─────────────────────────────────────────

export function getStoredSession(): UserSession | null {
  if (typeof window === "undefined") return null;
  try {
    let raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) raw = window.sessionStorage.getItem(STORAGE_KEY);
    if (!raw && typeof document !== "undefined") {
      const match = document.cookie.match(new RegExp(`(^| )${STORAGE_KEY}=([^;]+)`));
      if (match?.[2]) raw = decodeURIComponent(match[2]);
    }
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed.name === "string" && parsed.name.trim()) {
      return {
        name: parsed.name.trim(),
        isAdmin: Boolean(parsed.isAdmin),
        employeeDbId: parsed.employeeDbId,
        employeeCode: parsed.employeeCode,
        role: parsed.role || (parsed.isAdmin ? "admin" : "employee"),
      };
    }
  } catch {
    // ignore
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
  } catch {
    // ignore
  }
}

// ── Admin auth ──────────────────────────────────────────────

export async function authenticateAdmin(email: string, pass: string): Promise<boolean> {
  const normalizedEmail = email.trim().toLowerCase();
  const { challenge } = await requestAdminEmailCode({ data: { email: normalizedEmail, password: pass } });
  const code = window.prompt("ইমেইলে পাঠানো ৬ সংখ্যার কোড লিখুন");
  if (!code) return false;
  const { verified } = await verifyAdminEmailCode({
    data: { email: normalizedEmail, code: code.trim(), challenge },
  });
  return verified;
}

export function setAdminPrivilege(isAdmin: boolean): UserSession {
  const current = getStoredSession();
  const updated: UserSession = current
    ? { ...current, isAdmin, role: isAdmin ? "admin" : current.role }
    : { name: "Admin", isAdmin: true, role: "admin" };
  saveSession(updated);
  return updated;
}

export function loginAsAdmin(name: string): UserSession {
  const session: UserSession = {
    name: name.trim() || "Admin",
    isAdmin: true,
    role: "admin",
  };
  saveSession(session);
  return session;
}

// ── Employee auth ───────────────────────────────────────────

export type AuthResult = {
  success: boolean;
  status?: "approved" | "pending" | "rejected";
  message: string;
  session?: UserSession;
};

export async function authenticateEmployee(
  employeeCode: string,
  name: string,
): Promise<AuthResult> {
  const code = employeeCode.trim().toUpperCase();
  const empName = name.trim();

  if (!code || !empName) {
    return { success: false, message: "আইডি কোড এবং নাম দিন" };
  }

  try {
    // Check if employee exists
    const { data: existing, error: fetchErr } = await (supabase as any)
      .from("employees")
      .select("*")
      .eq("employee_id", code)
      .maybeSingle();

    if (fetchErr) throw fetchErr;

    if (existing) {
      const emp = existing as Employee;

      // Verify name matches (case-insensitive)
      if (emp.name.toLowerCase() !== empName.toLowerCase()) {
        return { success: false, message: "আইডি কোড বা নাম মিলছে না" };
      }

      if (emp.status === "approved") {
        savePendingEmployee(null);
        const session: UserSession = {
          name: emp.name,
          isAdmin: false,
          employeeDbId: emp.id,
          employeeCode: emp.employee_id,
          role: "employee",
        };
        saveSession(session);
        return { success: true, status: "approved", message: "সফলভাবে লগইন হয়েছে", session };
      }

      if (emp.status === "pending") {
        savePendingEmployee({ employeeCode: code, name: emp.name, status: "pending" });
        return {
          success: false,
          status: "pending",
          message: "আপনার রিকোয়েস্ট এখনও পেন্ডিং আছে। অ্যাডমিন অ্যাপ্রুভ করলে প্রবেশ করতে পারবেন।",
        };
      }

      // rejected
      savePendingEmployee({ employeeCode: code, name: emp.name, status: "rejected" });
      return {
        success: false,
        status: "rejected",
        message: "আপনার অ্যাক্সেস প্রত্যাখ্যান করা হয়েছে। অ্যাডমিনের সাথে যোগাযোগ করুন।",
      };
    }

    // Employee not found → create pending request
    const { error: insertErr } = await (supabase as any)
      .from("employees")
      .insert({ employee_id: code, name: empName, status: "pending" });

    if (insertErr) throw insertErr;

    savePendingEmployee({ employeeCode: code, name: empName, status: "pending" });
    return {
      success: false,
      status: "pending",
      message: "রিকোয়েস্ট পাঠানো হয়েছে! অ্যাডমিন অ্যাপ্রুভ করলে প্রবেশ করতে পারবেন।",
    };
  } catch (err) {
    console.error("Employee auth error:", err);
    return { success: false, message: "লগইন করতে সমস্যা হয়েছে, আবার চেষ্টা করুন।" };
  }
}

// Keep old setGuestUser for backward compat
export function setGuestUser(name: string): UserSession {
  const session: UserSession = {
    name: name.trim(),
    isAdmin: false,
    role: "employee",
  };
  saveSession(session);
  return session;
}

export function logout() {
  saveSession(null);
}

// ── React hook ──────────────────────────────────────────────

export function useAuthSession() {
  const [session, setSession] = useState<UserSession | null>(null);
  const [isReady, setIsReady] = useState(false);

  useEffect(() => {
    setSession(getStoredSession());
    setIsReady(true);

    const handleUpdate = () => setSession(getStoredSession());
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
    employeeDbId: session?.employeeDbId,
    employeeCode: session?.employeeCode,
    role: session?.role ?? "employee",
  };
}
