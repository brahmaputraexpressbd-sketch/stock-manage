import { useState } from "react";
import { Link, Outlet, createFileRoute, useLocation } from "@tanstack/react-router";
import {
  LayoutDashboard,
  Package,
  FolderTree,
  Users,
  ShoppingCart,
  Warehouse,
  Settings,
  LogOut,
  ChevronLeft,
  Lock,
  Eye,
  EyeOff,
  ShieldCheck,
  Loader2,
} from "lucide-react";
import { useAuthSession, logout, authenticateAdmin, loginAsAdmin } from "@/lib/auth-session";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { toast } from "sonner";

export const Route = createFileRoute("/admin")({
  component: AdminLayout,
});

const navItems = [
  { to: "/admin", label: "ড্যাশবোর্ড", icon: LayoutDashboard, exact: true },
  { to: "/admin/products", label: "পণ্য", icon: Package },
  { to: "/admin/categories", label: "ক্যাটাগরি", icon: FolderTree },
  { to: "/admin/employees", label: "এমপ্লয়ী", icon: Users },
  { to: "/admin/orders", label: "অর্ডার", icon: ShoppingCart },
  { to: "/admin/inventory", label: "ইনভেন্টরি", icon: Warehouse },
  { to: "/admin/settings", label: "সেটিংস", icon: Settings },
] as const;

function AdminLayout() {
  const { isAdmin, isReady, userName } = useAuthSession();
  const location = useLocation();

  // Login form state for unauthorized visitors
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loginError, setLoginError] = useState("");
  const [loading, setLoading] = useState(false);

  if (!isReady) return null;

  const handleInlineLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginError("");
    setLoading(true);
    try {
      if (!(await authenticateAdmin(email, password))) {
        setLoginError("ভুল ইমেইল অথবা পাসওয়ার্ড!");
        return;
      }
      loginAsAdmin("Admin");
      toast.success("অ্যাডমিন হিসেবে সফলভাবে প্রবেশ করেছেন!");
    } catch (error) {
      setLoginError(error instanceof Error ? error.message : "লগইন করা যায়নি");
    } finally {
      setLoading(false);
    }
  };

  if (!isAdmin) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#f6f9f7] px-4 py-8">
        <div className="w-full max-w-sm rounded-3xl border border-slate-200 bg-white p-6 shadow-xl sm:p-8">
          <div className="text-center">
            <div className="mx-auto mb-3 flex size-14 items-center justify-center rounded-2xl bg-[#0d4a2d]/10 text-[#0d4a2d]">
              <Lock className="size-7" />
            </div>
            <h1 className="font-display text-2xl font-bold text-slate-800">
              অ্যাডমিন প্যানেল
            </h1>
            <p className="mt-1 text-xs text-slate-500">
              প্রবেশ করতে অ্যাডমিন ইমেইল ও পাসওয়ার্ড দিন
            </p>
          </div>

          <form onSubmit={handleInlineLogin} className="mt-6 space-y-4">
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-slate-700">অ্যাডমিন ইমেইল</label>
              <Input
                type="email"
                autoFocus
                placeholder="admin@gmail.com"
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  setLoginError("");
                }}
                required
                className="h-11 rounded-xl bg-slate-50"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-slate-700">পাসওয়ার্ড</label>
              <div className="relative">
                <Input
                  type={showPassword ? "text" : "password"}
                  placeholder="admin"
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    setLoginError("");
                  }}
                  required
                  className="h-11 rounded-xl bg-slate-50 pr-10"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                >
                  {showPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                </button>
              </div>
            </div>

            {loginError && (
              <p className="rounded-lg bg-rose-50 p-2 text-xs font-medium text-rose-600">
                {loginError}
              </p>
            )}

            <Button
              type="submit"
              disabled={loading}
              className="h-11 w-full gap-2 rounded-xl bg-[#0d4a2d] hover:bg-[#155d3a] text-white font-semibold shadow-md"
            >
              {loading ? <Loader2 className="size-4 animate-spin" /> : <ShieldCheck className="size-4" />}
              লগইন করুন
            </Button>

            <Button asChild variant="ghost" className="w-full text-xs text-slate-500">
              <Link to="/">হোমে ফিরে যান</Link>
            </Button>
          </form>
        </div>
      </div>
    );
  }

  const isActive = (to: string, exact?: boolean) => {
    if (exact) return location.pathname === to;
    return location.pathname.startsWith(to);
  };

  return (
    <div className="flex min-h-screen bg-[#f8faf9]">
      {/* Desktop sidebar */}
      <aside className="hidden w-60 shrink-0 border-r bg-white md:flex md:flex-col shadow-xs">
        <div className="border-b px-4 py-4 bg-[#0d4a2d] text-white">
          <Link to="/" className="flex items-center gap-1.5 text-xs text-emerald-200 hover:text-white transition">
            <ChevronLeft className="size-4" />
            <span>ওয়েবসাইটে ফিরে যান</span>
          </Link>
          <h1 className="mt-2 font-display text-lg font-bold flex items-center gap-1.5 text-white">
            <span>🌿 Brahmaputra</span>
            <span className="text-[10px] bg-amber-500 text-white px-1.5 py-0.5 rounded uppercase font-bold">
              Lifestyle
            </span>
          </h1>
          <p className="text-[10px] text-emerald-200">অ্যাডমিন ম্যানেজমেন্ট প্যানেল</p>
        </div>

        <nav className="flex-1 space-y-1 p-3">
          {navItems.map((item) => (
            <Link
              key={item.to}
              to={item.to}
              className={cn(
                "flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-xs font-semibold transition-all",
                isActive(item.to, item.exact)
                  ? "bg-[#0d4a2d] text-white shadow-xs"
                  : "text-slate-600 hover:bg-slate-100 hover:text-slate-900",
              )}
            >
              <item.icon className="size-4" />
              {item.label}
            </Link>
          ))}
        </nav>

        <div className="border-t p-3 bg-slate-50/50">
          <div className="mb-2 px-1 text-xs text-slate-600 flex items-center gap-1">
            <span>👤</span>
            <span className="font-bold text-slate-800">{userName || "Admin"}</span>
            <span className="text-emerald-700 text-[10px] font-bold bg-emerald-100 px-1.5 py-0.5 rounded">
              Super Admin
            </span>
          </div>
          <Button
            variant="ghost"
            size="sm"
            className="w-full justify-start gap-2 text-rose-600 hover:text-rose-700 hover:bg-rose-50 text-xs"
            onClick={() => {
              logout();
              toast.info("লগআউট সম্পন্ন হয়েছে");
            }}
          >
            <LogOut className="size-3.5" /> লগআউট করুন
          </Button>
        </div>
      </aside>

      {/* Main content */}
      <main className="flex-1 overflow-y-auto pb-20 md:pb-6">
        {/* Mobile header */}
        <div
          className="sticky top-0 z-20 flex items-center justify-between border-b bg-[#0d4a2d] px-4 py-3 text-white shadow-sm md:hidden"
          style={{ paddingTop: "max(0.75rem, env(safe-area-inset-top))" }}
        >
          <div className="flex items-center gap-2">
            <Link to="/" className="text-emerald-200">
              <ChevronLeft className="size-5" />
            </Link>
            <div>
              <h1 className="font-display text-base font-bold text-white flex items-center gap-1">
                <span>Brahmaputra Lifestyle</span>
              </h1>
              <p className="text-[10px] text-emerald-200">অ্যাডমিন প্যানেল</p>
            </div>
          </div>
          <Button
            variant="ghost"
            size="icon"
            className="text-white hover:bg-white/10"
            onClick={() => {
              logout();
              toast.info("লগআউট সম্পন্ন হয়েছে");
            }}
          >
            <LogOut className="size-4" />
          </Button>
        </div>

        <Outlet />

        {/* Mobile bottom nav */}
        <nav
          className="fixed inset-x-0 bottom-0 z-30 flex justify-around border-t bg-white py-2 shadow-lg md:hidden"
          style={{ paddingBottom: "max(0.5rem, env(safe-area-inset-bottom))" }}
        >
          {navItems.map((item) => (
            <Link
              key={item.to}
              to={item.to}
              className={cn(
                "flex flex-col items-center gap-0.5 px-2 py-0.5 text-[10px] font-semibold transition-colors",
                isActive(item.to, item.exact)
                  ? "text-[#0d4a2d]"
                  : "text-slate-400 hover:text-slate-600",
              )}
            >
              <item.icon className="size-4.5" />
              {item.label}
            </Link>
          ))}
        </nav>
      </main>
    </div>
  );
}
export default AdminLayout;
