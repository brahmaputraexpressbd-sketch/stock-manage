import { Link, Outlet, createFileRoute, useLocation } from "@tanstack/react-router";
import {
  LayoutDashboard,
  Package,
  FolderTree,
  Users,
  ShoppingCart,
  Warehouse,
  LogOut,
  ChevronLeft,
} from "lucide-react";
import { useAuthSession, logout } from "@/lib/auth-session";
import { Button } from "@/components/ui/button";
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
] as const;

function AdminLayout() {
  const { isAdmin, isReady, userName } = useAuthSession();
  const location = useLocation();

  if (!isReady) return null;

  if (!isAdmin) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background px-4">
        <div className="max-w-sm text-center">
          <h1 className="text-5xl font-bold text-destructive">🔒</h1>
          <h2 className="mt-4 text-xl font-semibold">অ্যাক্সেস নেই</h2>
          <p className="mt-2 text-sm text-muted-foreground">
            এই পেজ শুধুমাত্র অ্যাডমিনদের জন্য।
          </p>
          <Button asChild className="mt-6">
            <Link to="/">হোমে ফিরে যান</Link>
          </Button>
        </div>
      </div>
    );
  }

  const isActive = (to: string, exact?: boolean) => {
    if (exact) return location.pathname === to;
    return location.pathname.startsWith(to);
  };

  return (
    <div className="flex min-h-screen bg-background">
      {/* Desktop sidebar */}
      <aside className="hidden w-56 shrink-0 border-r bg-card md:flex md:flex-col">
        <div className="border-b px-4 py-4">
          <Link to="/" className="flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground">
            <ChevronLeft className="size-4" />
            <span>হোমে ফিরুন</span>
          </Link>
          <h1 className="mt-2 font-display text-lg font-bold text-primary">
            ব্রহ্মপুত্র Express
          </h1>
          <p className="text-[11px] text-muted-foreground">অ্যাডমিন প্যানেল</p>
        </div>

        <nav className="flex-1 space-y-0.5 p-2">
          {navItems.map((item) => (
            <Link
              key={item.to}
              to={item.to}
              className={cn(
                "flex items-center gap-2.5 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors",
                isActive(item.to, item.exact)
                  ? "bg-primary text-primary-foreground"
                  : "text-muted-foreground hover:bg-muted hover:text-foreground",
              )}
            >
              <item.icon className="size-4" />
              {item.label}
            </Link>
          ))}
        </nav>

        <div className="border-t p-3">
          <div className="mb-2 px-1 text-xs text-muted-foreground">
            👤 {userName} <span className="text-emerald-600 font-semibold">(অ্যাডমিন)</span>
          </div>
          <Button
            variant="ghost"
            size="sm"
            className="w-full justify-start gap-2 text-destructive hover:text-destructive"
            onClick={() => {
              logout();
              toast.info("লগআউট হয়েছে");
            }}
          >
            <LogOut className="size-4" /> লগআউট
          </Button>
        </div>
      </aside>

      {/* Main content */}
      <main className="flex-1 overflow-y-auto pb-20 md:pb-6">
        {/* Mobile header */}
        <div className="sticky top-0 z-10 flex items-center justify-between border-b bg-card/95 px-4 py-3 backdrop-blur md:hidden">
          <div>
            <h1 className="font-display text-lg font-bold text-primary">ব্রহ্মপুত্র Express</h1>
            <p className="text-[10px] text-muted-foreground">অ্যাডমিন প্যানেল</p>
          </div>
          <Button
            variant="ghost"
            size="icon"
            onClick={() => {
              logout();
              toast.info("লগআউট হয়েছে");
            }}
          >
            <LogOut className="size-4 text-destructive" />
          </Button>
        </div>

        <Outlet />

        {/* Mobile bottom nav */}
        <nav className="fixed inset-x-0 bottom-0 z-20 flex justify-around border-t bg-card/95 py-1.5 backdrop-blur md:hidden">
          {navItems.map((item) => (
            <Link
              key={item.to}
              to={item.to}
              className={cn(
                "flex flex-col items-center gap-0.5 px-2 py-1 text-[10px] font-medium transition-colors",
                isActive(item.to, item.exact)
                  ? "text-primary"
                  : "text-muted-foreground",
              )}
            >
              <item.icon className="size-5" />
              {item.label}
            </Link>
          ))}
        </nav>
      </main>
    </div>
  );
}
