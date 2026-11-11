import { Download, Share, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { usePwaInstall } from "@/hooks/use-pwa-install";

export function PwaInstallBanner() {
  const { canInstall, hasNativePrompt, dismissed, installing, install, dismiss } = usePwaInstall();

  if (!canInstall || dismissed) {
    return null;
  }

  return (
    <div className="mx-auto max-w-2xl px-4 py-2">
      <div className="flex items-center gap-3 rounded-2xl border bg-card p-3 shadow-card">
        <img
          src="/icon-72.png"
          alt="Worny's World"
          width={40}
          height={40}
          className="size-10 shrink-0 rounded-xl object-cover"
        />
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold leading-tight text-foreground">
            Worny's World অ্যাপ ইনস্টল করুন
          </p>
          {hasNativePrompt ? (
            <p className="mt-0.5 text-xs text-muted-foreground">
              ফোনের হোম স্ক্রিন থেকে এক ট্যাপে খুলতে পারবেন।
            </p>
          ) : (
            <p className="mt-0.5 flex flex-wrap items-center gap-1 text-xs text-muted-foreground">
              <span>নিচে</span>
              <Share className="inline size-3.5 text-primary" />
              <span>Share চেপে “Add to Home Screen” দিন।</span>
            </p>
          )}
        </div>
        {hasNativePrompt && (
          <Button size="sm" onClick={install} disabled={installing} className="shrink-0 rounded-xl">
            <Download className="size-4" />
            ইনস্টল
          </Button>
        )}
        <button
          type="button"
          onClick={dismiss}
          aria-label="বন্ধ করুন"
          className="shrink-0 rounded-lg p-1.5 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
        >
          <X className="size-4" />
        </button>
      </div>
    </div>
  );
}
