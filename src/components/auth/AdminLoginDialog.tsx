import { useState, useEffect } from "react";
import { useNavigate } from "@tanstack/react-router";
import { Lock, ShieldCheck, X, ArrowLeft, Eye, EyeOff, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { authenticateAdmin, setAdminPrivilege, useAuthSession } from "@/lib/auth-session";
import { recordActivity } from "@/lib/activity-log";
import { toast } from "sonner";

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
};

export function AdminLoginDialog({ open, onOpenChange }: Props) {
  const navigate = useNavigate();
  const { userName } = useAuthSession();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (open) {
      document.body.style.overflow = "hidden";
    } else {
      document.body.style.overflow = "";
    }
    return () => {
      document.body.style.overflow = "";
    };
  }, [open]);

  if (!open) return null;

  const handleClose = () => {
    setEmail("");
    setPassword("");
    setShowPassword(false);
    setError("");
    onOpenChange(false);
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setLoading(true);

    try {
      const isValid = await authenticateAdmin(email, password);
      if (!isValid) {
        setError("ভুল ইমেইল অথবা পাসওয়ার্ড প্রদান করেছেন!");
        setLoading(false);
        return;
      }

      setAdminPrivilege(true);
      toast.success("অ্যাডমিন হিসেবে সফলভাবে অ্যাক্সেস পেয়েছেন!");
      handleClose();
      navigate({ to: "/admin" });

      recordActivity(`${userName || "Admin"} accessed admin`).catch((err) => {
        console.error("Activity logging failed:", err);
      });
    } catch {
      setError("লগইন করতে সমস্যা হয়েছে। আবার চেষ্টা করুন।");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-background/95 text-foreground backdrop-blur-sm p-4 sm:p-6">
      <div className="relative w-full max-w-sm rounded-3xl border border-border bg-card text-card-foreground p-6 shadow-2xl sm:p-8">
        <button
          type="button"
          onClick={handleClose}
          className="absolute right-4 top-4 rounded-full p-2 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
          aria-label="বন্ধ করুন"
        >
          <X className="size-5" />
        </button>

        <div className="text-center">
          <div className="mx-auto mb-3 flex size-12 items-center justify-center rounded-2xl bg-primary/10 text-primary">
            <Lock className="size-6" />
          </div>
          <h2 className="font-display text-2xl font-bold text-foreground">
            অ্যাডমিন লগইন
          </h2>
          <p className="mt-1 text-xs text-muted-foreground">
            স্টক ও প্রোডাক্ট পরিবর্তনের জন্য অ্যাডমিন তথ্য দিন
          </p>
        </div>

        <form onSubmit={handleLogin} className="mt-6 space-y-4">
          <div className="space-y-1.5">
            <label htmlFor="admin-email" className="text-xs font-semibold text-foreground">
              অ্যাডমিন ইমেইল
            </label>
            <Input
              id="admin-email"
              autoFocus
              type="email"
              placeholder="admin@gmail.com"
              value={email}
              onChange={(e) => {
                setEmail(e.target.value);
                if (error) setError("");
              }}
              required
              className="h-12 rounded-xl text-base text-foreground bg-background border-input placeholder:text-muted-foreground"
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="admin-password" className="text-xs font-semibold text-foreground">
              অ্যাডমিন পাসওয়ার্ড
            </label>
            <div className="relative">
              <Input
                id="admin-password"
                type={showPassword ? "text" : "password"}
                placeholder="পাসওয়ার্ড লিখুন"
                value={password}
                onChange={(e) => {
                  setPassword(e.target.value);
                  if (error) setError("");
                }}
                required
                className="h-12 rounded-xl pr-11 text-base text-foreground bg-background border-input placeholder:text-muted-foreground"
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground p-1 transition-colors"
                aria-label={showPassword ? "পাসওয়ার্ড লুকান" : "পাসওয়ার্ড দেখুন"}
              >
                {showPassword ? <EyeOff className="size-5" /> : <Eye className="size-5" />}
              </button>
            </div>
          </div>

          {error && <p className="text-xs font-medium text-destructive">{error}</p>}

          <Button
            type="submit"
            disabled={loading}
            className="h-12 w-full gap-2 rounded-xl text-base font-semibold"
          >
            {loading ? (
              <>
                <Loader2 className="size-4 animate-spin" />
                <span>যাচাই করা হচ্ছে...</span>
              </>
            ) : (
              <>
                <ShieldCheck className="size-4" />
                <span>অ্যাডমিন অ্যাক্সেস নিন</span>
              </>
            )}
          </Button>

          <Button
            type="button"
            variant="ghost"
            onClick={handleClose}
            className="h-10 w-full gap-1.5 rounded-xl text-sm text-muted-foreground hover:text-foreground"
          >
            <ArrowLeft className="size-4" />
            <span>ফিরে যান</span>
          </Button>
        </form>
      </div>
    </div>
  );
}
