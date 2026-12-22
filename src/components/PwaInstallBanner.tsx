import { Download, Share, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { usePwaInstall } from "@/hooks/use-pwa-install";

export function PwaInstallBanner() {
  const { canInstall, hasNativePrompt, dismissed, installing, install, dismiss } = usePwaInstall();

  if (!canInstall || dismissed) {
    return null;
  }

  return (
    <div className="mx-auto max-w-md px-3 py-1.5">
      <div className="flex items-center gap-2.5 rounded-xl border border-[#E7E3D8] bg-white px-2.5 py-1.5 shadow-xs">
        <img
          src="/main_logo.png"
          alt="Brahmaputra Lifestyle"
          width={32}
          height={32}
          className="size-8 shrink-0 rounded-lg object-contain"
        />
        <div className="min-w-0 flex-1">
          <p className="truncate text-xs font-bold text-slate-800">
            Brahmaputra Lifestyle অ্যাপ
          </p>
          {!hasNativePrompt && (
            <p className="flex items-center gap-1 text-[10px] text-slate-500 truncate">
              <Share className="inline size-3 text-[#0B462B]" />
              <span>Share → Add to Home Screen</span>
            </p>
          )}
        </div>
        {hasNativePrompt && (
          <Button
            size="sm"
            onClick={install}
            disabled={installing}
            className="h-7 shrink-0 rounded-lg bg-[#0B462B] hover:bg-[#135F3B] px-2.5 text-xs font-semibold text-white"
          >
            <Download className="size-3.5" />
            ইনস্টল
          </Button>
        )}
        <button
          type="button"
          onClick={dismiss}
          aria-label="বন্ধ করুন"
          className="shrink-0 rounded-md p-1 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-600"
        >
          <X className="size-3.5" />
        </button>
      </div>
    </div>
  );
}
