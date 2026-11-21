import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { ShieldCheck, History, LogOut, Lock, User, LayoutDashboard } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useAuthSession, setAdminPrivilege, logout } from "@/lib/auth-session";
import { recordActivity } from "@/lib/activity-log";
import { AdminLoginDialog } from "./AdminLoginDialog";
import { HistoryDialog } from "./HistoryDialog";
import { toast } from "sonner";

export function UserBar() {
  const { userName, isAdmin } = useAuthSession();
  const [adminDialogOpen, setAdminDialogOpen] = useState(false);
  const [historyDialogOpen, setHistoryDialogOpen] = useState(false);

  const handleLogoutAdmin = () => {
    recordActivity(`${userName} logged out`).catch((err) => {
      console.error("Activity logging failed:", err);
    });
    setAdminPrivilege(false);
    toast.info("অ্যাডমিন থেকে লগআউট করা হয়েছে");
  };

  if (!userName) return null;

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-primary-foreground/10 px-3.5 py-2 text-xs backdrop-blur">
        <div className="flex items-center gap-1.5 font-medium text-primary-foreground">
          {isAdmin ? (
            <ShieldCheck className="size-4 text-emerald-300" />
          ) : (
            <User className="size-4 opacity-80" />
          )}
          <span>
            {userName}{" "}
            {isAdmin ? (
              <span className="rounded bg-emerald-400/20 px-1.5 py-0.5 text-[10px] font-bold text-emerald-200">
                অ্যাডমিন
              </span>
            ) : (
              <span className="opacity-75">(ভিউয়ার)</span>
            )}
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          {isAdmin ? (
            <>
              <Button
                asChild
                variant="ghost"
                size="sm"
                className="h-7 gap-1 rounded-full bg-emerald-500/20 px-2.5 text-xs text-primary-foreground hover:bg-emerald-500/30"
              >
                <Link to="/admin">
                  <LayoutDashboard className="size-3.5" />
                  <span>অ্যাডমিন প্যানেল</span>
                </Link>
              </Button>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setHistoryDialogOpen(true)}
                className="h-7 gap-1 rounded-full bg-primary-foreground/15 px-2.5 text-xs text-primary-foreground hover:bg-primary-foreground/25 hover:text-primary-foreground"
              >
                <History className="size-3.5" />
                <span>হিস্টোরি</span>
              </Button>
              <Button
                variant="ghost"
                size="sm"
                onClick={handleLogoutAdmin}
                className="h-7 gap-1 rounded-full bg-primary-foreground/15 px-2.5 text-xs text-primary-foreground hover:bg-destructive hover:text-destructive-foreground"
              >
                <LogOut className="size-3.5" />
                <span>লগআউট</span>
              </Button>
            </>
          ) : (
            <>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => {
                  logout();
                  toast.info("লগআউট সম্পন্ন হয়েছে");
                }}
                className="h-7 gap-1 rounded-full bg-primary-foreground/15 px-2.5 text-xs text-primary-foreground hover:bg-destructive hover:text-destructive-foreground"
              >
                <LogOut className="size-3.5" />
                <span>লগআউট</span>
              </Button>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setAdminDialogOpen(true)}
                className="h-7 gap-1 rounded-full bg-primary-foreground/15 px-2.5 text-xs font-semibold text-primary-foreground hover:bg-primary-foreground/25 hover:text-primary-foreground"
              >
                <Lock className="size-3.5" />
                <span>অ্যাডমিন লগইন</span>
              </Button>
            </>
          )}
        </div>
      </div>

      <AdminLoginDialog open={adminDialogOpen} onOpenChange={setAdminDialogOpen} />
      {isAdmin && <HistoryDialog open={historyDialogOpen} onOpenChange={setHistoryDialogOpen} />}
    </>
  );
}
