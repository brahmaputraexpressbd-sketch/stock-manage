import { describe, it, expect, beforeEach } from "vitest";
import {
  authenticateAdmin,
  getStoredSession,
  setGuestUser,
  setAdminPrivilege,
  saveSession,
} from "@/lib/auth-session";
import {
  filterRecentLogs,
  getResetRemaining,
  SEVEN_DAYS_MS,
  type ActivityLogEntry,
} from "@/lib/activity-log";

describe("Auth Session", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("authenticates default admin credentials properly", () => {
    expect(authenticateAdmin("admin@gmail.com", "#import#pyqt#")).toBe(true);
    expect(authenticateAdmin("ADMIN@GMAIL.COM", "#import#pyqt#")).toBe(true);
    expect(authenticateAdmin("admin@gmail.com", "wrongpass")).toBe(false);
    expect(authenticateAdmin("user@gmail.com", "#import#pyqt#")).toBe(false);
  });

  it("stores and retrieves guest user session", () => {
    expect(getStoredSession()).toBeNull();
    const session = setGuestUser("rony");
    expect(session.name).toBe("rony");
    expect(session.isAdmin).toBe(false);
    expect(getStoredSession()).toEqual({ name: "rony", isAdmin: false });
  });

  it("elevates user to admin and removes privilege on logout", () => {
    setGuestUser("rony");
    setAdminPrivilege(true);
    expect(getStoredSession()?.isAdmin).toBe(true);

    setAdminPrivilege(false);
    expect(getStoredSession()?.isAdmin).toBe(false);
    expect(getStoredSession()?.name).toBe("rony");
  });
});

describe("Activity Log & 7-Day Auto Reset", () => {
  it("filters out logs older than 7 days", () => {
    const now = Date.now();
    const logs: ActivityLogEntry[] = [
      {
        id: "1",
        timestamp: now - (2 * 24 * 60 * 60 * 1000), // 2 days old
        userName: "rony",
        text: "rony added product A",
      },
      {
        id: "2",
        timestamp: now - (8 * 24 * 60 * 60 * 1000), // 8 days old (should be purged)
        userName: "rony",
        text: "rony deleted product B",
      },
      {
        id: "3",
        timestamp: now - (6 * 24 * 60 * 60 * 1000), // 6 days old
        userName: "rony",
        text: "New user login: rony",
      },
    ];

    const recent = filterRecentLogs(logs);
    expect(recent.length).toBe(2);
    expect(recent.map((r) => r.id)).toEqual(["1", "3"]);
  });

  it("correctly calculates remaining time for next reset", () => {
    const now = Date.now();
    const fourDaysAgo = now - (4 * 24 * 60 * 60 * 1000) + 10000; // slightly more than 4 days remaining
    const logs: ActivityLogEntry[] = [
      {
        id: "1",
        timestamp: fourDaysAgo,
        userName: "rony",
        text: "rony accessed admin",
      },
    ];

    const remaining = getResetRemaining(logs);
    // Should have around 3 days remaining until 7-day cutoff
    expect(remaining.days).toBe(3);
    expect(remaining.totalMs).toBeGreaterThan(0);
  });
});
