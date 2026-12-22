import { useState, useEffect } from "react";
import {
  Lock,
  ShieldCheck,
  User,
  ArrowRight,
  Eye,
  EyeOff,
  Loader2,
  IdCard,
  Clock,
  XCircle,
  RefreshCw,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  authenticateAdmin,
  authenticateEmployee,
  getPendingEmployee,
  loginAsAdmin,
  savePendingEmployee,
  useAuthSession,
  type PendingEmployeeRequest,
} from "@/lib/auth-session";
import { Logo } from "@/components/Logo";
import { toast } from "sonner";

type TabId = "employee" | "admin";

export function EmployeeLoginGate() {
  const { session, isReady } = useAuthSession();
  const isBlocked = isReady && !session?.name;

  const [tab, setTab] = useState<TabId>("employee");
  const [pendingReq, setPendingReq] = useState<PendingEmployeeRequest | null>(() =>
    getPendingEmployee(),
  );
  const [checkingStatus, setCheckingStatus] = useState(false);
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

  // Auto-check pending employee request status every 5 seconds
  useEffect(() => {
    if (!isBlocked || !pendingReq || pendingReq.status !== "pending") return;

    const checkOnce = async () => {
      try {
        const res = await authenticateEmployee(pendingReq.employeeCode, pendingReq.name);
        if (res.success) {
          setPendingReq(null);
          toast.success("অ্যাডমিন আপনার অ্যাক্সেস অ্যাপ্রুভ করেছেন!");
        } else if (res.status === "rejected") {
          setPendingReq({ ...pendingReq, status: "rejected" });
        }
      } catch {
        // ignore network errors during background poll
      }
    };

    const timer = setInterval(checkOnce, 5000);
    return () => clearInterval(timer);
  }, [isBlocked, pendingReq]);

  if (!isBlocked) return null;

  const handleManualStatusCheck = async () => {
    if (!pendingReq) return;
    setCheckingStatus(true);
    try {
      const res = await authenticateEmployee(pendingReq.employeeCode, pendingReq.name);
      if (res.success) {
        setPendingReq(null);
        toast.success("অ্যাডমিন আপনার অ্যাক্সেস অ্যাপ্রুভ করেছেন!");
      } else if (res.status === "rejected") {
        setPendingReq({ ...pendingReq, status: "rejected" });
        toast.error("আপনার রিকোয়েস্টটি বাতিল করা হয়েছে।");
      } else {
        toast.info("অ্যাডমিন এখনও অ্যাপ্রুভ করেননি।");
      }
    } finally {
      setCheckingStatus(false);
    }
  };

  const handleEmployeeSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setEmpMsg("");
    setEmpLoading(true);
    try {
      const result = await authenticateEmployee(empCode, empName);
      if (result.success) {
        setPendingReq(null);
        toast.success("সফলভাবে লগইন হয়েছে!");
      } else if (result.status === "pending" || result.status === "rejected") {
        setPendingReq({
          employeeCode: empCode.trim().toUpperCase(),
          name: empName.trim(),
          status: result.status,
        });
      } else {
        setEmpMsg(result.message);
        setEmpMsgType("error");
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
      if (!(await authenticateAdmin(email, password))) {
        setAdminError("ভুল ইমেইল অথবা পাসওয়ার্ড!");
        return;
      }
      loginAsAdmin("Admin");
      toast.success("অ্যাডমিন হিসেবে লগইন হয়েছে!");
    } catch (error) {
      setAdminError(error instanceof Error ? error.message : "লগইন করা যায়নি");
    } finally {
      setAdminLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[9999] flex flex-col items-center justify-center bg-[#F7F5EE] text-slate-800 p-4 sm:p-6 overflow-y-auto">
      <div className="w-full max-w-sm rounded-3xl border border-[#E7E3D8] bg-white overflow-hidden shadow-2xl">
        {/* Branded Deep Green Header */}
        <div className="bg-[#022a1e] px-6 py-6 text-center text-white">
          <div className="flex flex-col items-center justify-center">
            <Logo width={160} height={160} />
            <p className="mt-3 font-display text-lg font-bold tracking-tight text-white">
              Brahmaputra <span className="font-sans text-xs font-semibold text-[#FDE047]">Lifestyle</span>
            </p>
            <p className="mt-0.5 text-[10px] font-medium tracking-wide text-emerald-100/85">
              Style for Life, Comfort for Home.
            </p>
          </div>
        </div>

        <div className="p-6 sm:p-7">
        {pendingReq ? (
          <div className="space-y-4 text-center">
            {pendingReq.status === "pending" ? (
              <>
                <div className="mx-auto flex size-14 items-center justify-center rounded-2xl bg-amber-100 text-amber-600">
                  <Clock className="size-7" />
                </div>
                <div className="space-y-1">
                  <h2 className="font-display text-lg font-bold text-slate-900">
                    অ্যাডমিন অনুমোদনের অপেক্ষায়
                  </h2>
                  <p className="text-xs font-semibold text-[#0B462B]">
                    {pendingReq.name} ({pendingReq.employeeCode})
                  </p>
                  <p className="text-xs text-slate-600 leading-relaxed pt-1">
                    আপনার রিকোয়েস্ট পাঠানো হয়েছে। অ্যাডমিন এখনও অ্যাপ্রুভ করেননি—অ্যাপ্রুভ
                    করার সাথে সাথেই আপনি সরাসরি প্রবেশ করতে পারবেন।
                  </p>
                </div>
                <Button
                  type="button"
                  onClick={handleManualStatusCheck}
                  disabled={checkingStatus}
                  className="h-11 w-full gap-2 rounded-xl bg-[#0B462B] hover:bg-[#135F3B] text-white text-sm font-semibold"
                >
                  {checkingStatus ? (
                    <Loader2 className="size-4 animate-spin" />
                  ) : (
                    <RefreshCw className="size-4" />
                  )}
                  স্ট্যাটাস চেক করুন
                </Button>
              </>
            ) : (
              <>
                <div className="mx-auto flex size-14 items-center justify-center rounded-2xl bg-rose-100 text-[#DC2626]">
                  <XCircle className="size-7" />
                </div>
                <div className="space-y-1">
                  <h2 className="font-display text-lg font-bold text-[#DC2626]">
                    অ্যাক্সেস বাতিল করা হয়েছে
                  </h2>
                  <p className="text-xs font-semibold text-slate-700">
                    {pendingReq.name} ({pendingReq.employeeCode})
                  </p>
                  <p className="text-xs text-slate-600 leading-relaxed pt-1">
                    দুঃখিত, অ্যাডমিন আপনার অ্যাক্সেস রিকোয়েস্টটি বাতিল (Reject) করেছেন। অনুগ্রহ
                    করে অ্যাডমিনের সাথে যোগাযোগ করুন।
                  </p>
                </div>
              </>
            )}

            <div className="pt-2 border-t border-slate-100 flex items-center justify-between gap-2 text-xs">
              <button
                type="button"
                onClick={() => {
                  savePendingEmployee(null);
                  setPendingReq(null);
                  setTab("employee");
                }}
                className="font-semibold text-slate-600 hover:text-slate-900 hover:underline"
              >
                অন্য আইডি দিয়ে চেষ্টা করুন
              </button>
              <button
                type="button"
                onClick={() => {
                  savePendingEmployee(null);
                  setPendingReq(null);
                  setTab("admin");
                }}
                className="font-semibold text-[#0B462B] hover:underline"
              >
                অ্যাডমিন লগইন
              </button>
            </div>
          </div>
        ) : (
          <>
        {/* Tabs */}
        <div className="flex gap-1 rounded-xl bg-[#F7F5EE] p-1 border border-[#E7E3D8]">
          <button
            type="button"
            onClick={() => setTab("employee")}
            className={`flex-1 rounded-lg py-2 text-sm font-semibold transition-colors ${
              tab === "employee"
                ? "bg-[#0B462B] text-white shadow-xs"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            <User className="inline size-3.5 mr-1" />
            এমপ্লয়ী
          </button>
          <button
            type="button"
            onClick={() => setTab("admin")}
            className={`flex-1 rounded-lg py-2 text-sm font-semibold transition-colors ${
              tab === "admin"
                ? "bg-[#0B462B] text-white shadow-xs"
                : "text-slate-600 hover:text-slate-900"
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
                  placeholder="admin"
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
          </>
        )}
        </div>
      </div>
    </div>
  );
}
