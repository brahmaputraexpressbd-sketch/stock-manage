import { useState, useEffect } from "react";
import { User, ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { setGuestUser, useAuthSession } from "@/lib/auth-session";
import { recordActivity } from "@/lib/activity-log";

export function NameEntryModal() {
  const { session, isReady } = useAuthSession();
  const [name, setName] = useState("");
  const [error, setError] = useState("");

  // Only consider blocked once client has hydrated and verified there is no saved session
  const isBlocked = isReady && !session?.name;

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

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) {
      setError("দয়া করে আপনার নাম লিখুন");
      return;
    }
    if (trimmed.length < 2) {
      setError("নাম কমপক্ষে ২ অক্ষরের হতে হবে");
      return;
    }

    // Immediately save guest session (updates state synchronously)
    setGuestUser(trimmed);
    setName("");
    setError("");

    // Record activity in background without blocking UI
    recordActivity(`New user login: ${trimmed}`, trimmed).catch((err) => {
      console.error("Activity logging failed:", err);
    });
  };

  return (
    <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-background/95 text-foreground backdrop-blur-sm p-4 sm:p-6">
      <div className="w-full max-w-sm rounded-3xl border border-border bg-card text-card-foreground p-6 shadow-2xl sm:p-8">
        <div className="text-center">
          <div className="mx-auto mb-3 flex size-12 items-center justify-center rounded-2xl bg-primary/10 text-primary">
            <User className="size-6" />
          </div>
          <h2 className="font-display text-2xl font-bold text-foreground">
            আপনার নাম দিন
          </h2>
          <p className="mt-1 text-xs text-muted-foreground">
            প্রবেশ করতে নিচে আপনার নাম লিখে এগিয়ে যান
          </p>
        </div>

        <form onSubmit={handleSubmit} className="mt-6 space-y-4">
          <div className="space-y-1.5">
            <label htmlFor="user-name-input" className="text-xs font-semibold text-foreground">
              নাম
            </label>
            <Input
              id="user-name-input"
              autoFocus
              type="text"
              placeholder="যেমন: রনি"
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                if (error) setError("");
              }}
              className="h-12 rounded-xl text-base text-foreground bg-background border-input placeholder:text-muted-foreground"
            />
            {error && <p className="text-xs font-medium text-destructive">{error}</p>}
          </div>

          <Button type="submit" className="h-12 w-full gap-2 rounded-xl text-base font-semibold">
            <span>প্রবেশ করুন</span>
            <ArrowRight className="size-4" />
          </Button>
        </form>
      </div>
    </div>
  );
}
