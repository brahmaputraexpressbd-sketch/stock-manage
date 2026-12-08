import { useCallback, useEffect, useState } from "react";
import { useAuthSession } from "./auth-session";

export type UserProfile = {
  displayName: string;
  phone: string;
  address: string;
  bio: string;
  avatarDataUrl: string | null;
};

const PROFILE_PREFIX = "brahmaputra_user_profile_";
const PROFILE_EVENT = "brahmaputra:profile-changed";

function getProfileKey(role: string | undefined, employeeCode?: string, name?: string) {
  if (role === "admin") return `${PROFILE_PREFIX}admin`;
  const id = (employeeCode || name || "employee").trim().toLowerCase();
  return `${PROFILE_PREFIX}emp_${id}`;
}

function readProfile(key: string, fallbackName: string): UserProfile {
  if (typeof window === "undefined") {
    return {
      displayName: fallbackName,
      phone: "",
      address: "",
      bio: "",
      avatarDataUrl: null,
    };
  }
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) {
      return {
        displayName: fallbackName,
        phone: "",
        address: "",
        bio: "",
        avatarDataUrl: null,
      };
    }
    const parsed = JSON.parse(raw) as Partial<UserProfile>;
    return {
      displayName: parsed.displayName?.trim() || fallbackName,
      phone: parsed.phone ?? "",
      address: parsed.address ?? "",
      bio: parsed.bio ?? "",
      avatarDataUrl: parsed.avatarDataUrl ?? null,
    };
  } catch {
    return {
      displayName: fallbackName,
      phone: "",
      address: "",
      bio: "",
      avatarDataUrl: null,
    };
  }
}

export function useUserProfile() {
  const { session, isAdmin, userName } = useAuthSession();
  const fallbackName = userName || (isAdmin ? "Admin" : "ব্যবহারকারী");
  const storageKey = getProfileKey(session?.role, session?.employeeCode, session?.name);

  const [profile, setProfile] = useState<UserProfile>(() =>
    readProfile(storageKey, fallbackName),
  );

  useEffect(() => {
    setProfile(readProfile(storageKey, fallbackName));
  }, [storageKey, fallbackName]);

  useEffect(() => {
    const onChanged = () => {
      setProfile(readProfile(storageKey, fallbackName));
    };
    window.addEventListener(PROFILE_EVENT, onChanged);
    return () => window.removeEventListener(PROFILE_EVENT, onChanged);
  }, [storageKey, fallbackName]);

  const saveProfile = useCallback(
    (next: UserProfile) => {
      if (typeof window === "undefined") return;
      try {
        window.localStorage.setItem(storageKey, JSON.stringify(next));
        window.dispatchEvent(new CustomEvent(PROFILE_EVENT));
        setProfile(next);
      } catch {
        // Ignore quota errors
      }
    },
    [storageKey],
  );

  return { profile, saveProfile };
}
