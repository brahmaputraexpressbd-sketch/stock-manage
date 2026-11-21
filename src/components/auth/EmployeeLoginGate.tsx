import { useState, useEffect } from "react";
import { Lock, ShieldCheck, User, ArrowRight, Eye, EyeOff, Loader2, IdCard } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  authenticateAdmin,
  authenticateEmployee,
  loginAsAdmin,
  useAuthSession,
} from "@/lib/auth-session";
import { toast } from "sonner";

type TabId = "employee" | "admin";

export function EmployeeLoginGate() {
  const { session, isReady } = useAuthSession();
  const isBlocked = isReady && !session?.name;

  const [tab, setTab] = useState<TabId>("employee");
  // Employee fields
  const [empCode, setEmpCode] = useState("");
  const [empName, setEmpName] = useState("");
  const [empLoading, setEmpLoading] = useState(false);
  const [empMsg, setEmpMsg] = useState("");
  const [empMsgType, setEmpMsgType] = useState<"error" | "info">("error");
  // Admin fields
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [adminError, setAdminError] = useState("");
  const [adminLoading, setAdminLoading] = useState(false);

  useEffect(() => {
    if (isBlocked) {
      document.body.style.overflow = "hidden";
    } else {
      document.body.style.overflow = "";
    }
    return () => {
      document.body.style.overflow = "";
    };
  }, [isBlocked]);

  if (!isBlocked) return null;

  const handleEmployeeSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setEmpMsg("");
    setEmpLoading(true);
    try {
      const result = await authenticateEmployee(empCode, empName);
      if (result.success) {
        toast.success("সফলভাবে লগইন হয়েছে!");
      } else {
        setEmpMsg(result.message);
        setEmpMsgType(result.message.includes("পাঠানো হয়েছে") || result.message.includes("পেন্ডিং") ? "info" : "error");
      }
    } finally {
      setEmpLoading(false);
    }
  };

  const handleAdminSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAdminError("");
    setAdminLoading(true);
    try {
      if (!authenticateAdmin(email, password)) {
        setAdminError("ভুল ইমেইল অথবা পাসওয়ার্ড!");
        return;
      }
      loginAsAdmin("Admin");
      toast.success("অ্যাডমিন হিসেবে লগইন হয়েছে!");
    } finally {
      setAdminLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-background/95 text-foreground backdrop-blur-sm p-4 sm:p-6">
      <div className="w-full max-w-sm rounded-3xl border border-border bg-card text-card-foreground p-6 shadow-2xl sm:p-8">
        {/* Header */}
        <div className="text-center">
          <div className="mx-auto mb-2 flex size-14 items-center justify-center rounded-2xl bg-primary/10 text-primary">
            <ShieldCheck className="size-7" />
          </div>
          <h1 className="font-display text-2xl font-bold text-foreground">
            ব্রহ্মপুত্র Express
          </h1>
          <p className="mt-0.5 text-xs text-muted-foreground italic">
            Style for Life, Comfort for Home.
          </p>
        </div>

        {/* Tabs */}
        <div className="mt-5 flex gap-1 rounded-xl bg-muted p-1">
          <button
            type="button"
            onClick={() => setTab("employee")}
            className={`flex-1 rounded-lg py-2 text-sm font-medium transition-colors ${
              tab === "employee"
                ? "bg-card text-foreground shadow-sm"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            <User className="inline size-3.5 mr-1" />
            এমপ্লয়ী
          </button>
          <button
            type="button"
            onClick={() => setTab("admin")}
            className={`flex-1 rounded-lg py-2 text-sm font-medium transition-colors ${
              tab === "admin"
                ? "bg-card text-foreground shadow-sm"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            <Lock className="inline size-3.5 mr-1" />
            অ্যাডমিন
          </button>
        </div>

        {/* Employee Tab */}
        {tab === "employee" && (
          <form onSubmit={handleEmployeeSubmit} className="mt-5 space-y-3.5">
            <div className="space-y-1.5">
              <label htmlFor="emp-code" className="text-xs font-semibold text-foreground">
                আইডি কোড
              </label>
              <div className="relative">
                <IdCard className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  id="emp-code"
                  autoFocus
                  value={empCode}
                  onChange={(e) => {
                    setEmpCode(e.target.value.toUpperCase());
                    setEmpMsg("");
                  }}
                  placeholder="যেমন: EMP001"
                  className="h-12 rounded-xl pl-10 text-base bg-background"
                />
              </div>
            </div>
            <div className="space-y-1.5">
              <label htmlFor="emp-name" className="text-xs font-semibold text-foreground">
                আপনার নাম
              </label>
              <Input
                id="emp-name"
                value={empName}
                onChange={(e) => {
                  setEmpName(e.target.value);
                  setEmpMsg("");
                }}
                placeholder="আপনার পুরো নাম"
                className="h-12 rounded-xl text-base bg-background"
              />
            </div>

            {empMsg && (
              <p
                className={`rounded-lg px-3 py-2 text-xs font-medium ${
                  empMsgType === "info"
                    ? "bg-primary/10 text-primary"
                    : "bg-destructive/10 text-destructive"
                }`}
              >
                {empMsg}
              </p>
            )}

            <Button
              type="submit"
              disabled={empLoading}
              className="h-12 w-full gap-2 rounded-xl text-base font-semibold"
            >
              {empLoading ? (
                <Loader2 className="size-4 animate-spin" />
              ) : (
                <ArrowRight className="size-4" />
              )}
              প্রবেশ করুন
            </Button>

            <p className="text-center text-[11px] text-muted-foreground">
              নতুন হলে আইডি ও নাম দিয়ে রিকোয়েস্ট পাঠান, অ্যাডমিন অ্যাপ্রুভ করবে।
            </p>
          </form>
        )}

        {/* Admin Tab */}
        {tab === "admin" && (
          <form onSubmit={handleAdminSubmit} className="mt-5 space-y-3.5">
            <div className="space-y-1.5">
              <label htmlFor="admin-email-lg" className="text-xs font-semibold text-foreground">
                অ্যাডমিন ইমেইল
              </label>
              <Input
                id="admin-email-lg"
                autoFocus
                type="email"
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  setAdminError("");
                }}
                placeholder="admin@gmail.com"
                required
                className="h-12 rounded-xl text-base bg-background"
              />
            </div>
            <div className="space-y-1.5">
              <label htmlFor="admin-pass-lg" className="text-xs font-semibold text-foreground">
                পাসওয়ার্ড
              </label>
              <div className="relative">
                <Input
                  id="admin-pass-lg"
                  type={showPassword ? "text" : "password"}
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    setAdminError("");
                  }}
                  placeholder="পাসওয়ার্ড"
                  required
                  className="h-12 rounded-xl pr-11 text-base bg-background"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-muted-foreground hover:text-foreground"
                >
                  {showPassword ? <EyeOff className="size-5" /> : <Eye className="size-5" />}
                </button>
              </div>
            </div>

            {adminError && (
              <p className="text-xs font-medium text-destructive">{adminError}</p>
            )}

            <Button
              type="submit"
              disabled={adminLoading}
              className="h-12 w-full gap-2 rounded-xl text-base font-semibold"
            >
              {adminLoading ? (
                <Loader2 className="size-4 animate-spin" />
              ) : (
                <ShieldCheck className="size-4" />
              )}
              অ্যাডমিন লগইন
            </Button>
          </form>
        )}
      </div>
    </div>
  );
}
