import { useState, useMemo, useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import { ChevronLeft, ChevronRight, RotateCcw, ArrowLeft, X } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import {
  fetchActivityLogs,
  activityLogsQueryKey,
  getResetRemaining,
  type ActivityLogEntry,
} from "@/lib/activity-log";

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
};

const ITEMS_PER_PAGE = 50; // Load 50 items per page as requested

function formatTimeAgo(timestamp: number): string {
  const diffMs = Math.max(0, Date.now() - timestamp);
  const diffSec = Math.floor(diffMs / 1000);
  const diffMin = Math.floor(diffSec / 60);
  const diffHour = Math.floor(diffMin / 60);
  const diffDay = Math.floor(diffHour / 24);

  if (diffSec < 60) return "just now";
  if (diffMin < 60) return `${diffMin}m ago`;
  if (diffHour < 24) return `${diffHour}h ago`;
  return `${diffDay}d ago`;
}

function formatFullDateTime(timestamp: number): string {
  const d = new Date(timestamp);
  return d.toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  });
}

function getPaginationItems(current: number, total: number): (number | "ellipsis")[] {
  if (total <= 7) {
    return Array.from({ length: total }, (_, i) => i + 1);
  }

  const items: (number | "ellipsis")[] = [];
  items.push(1);

  const start = Math.max(2, current - 2);
  const end = Math.min(total - 1, current + 2);

  if (start > 2) {
    items.push("ellipsis");
  }

  for (let i = start; i <= end; i++) {
    items.push(i);
  }

  if (end < total - 1) {
    items.push("ellipsis");
  }

  items.push(total);
  return items;
}

export function HistoryDialog({ open, onOpenChange }: Props) {
  const [currentPage, setCurrentPage] = useState(1);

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

  const {
    data: logs = [],
    isLoading,
    refetch,
    isRefetching,
  } = useQuery({
    queryKey: activityLogsQueryKey,
    queryFn: fetchActivityLogs,
    enabled: open,
    staleTime: 0,
    refetchOnWindowFocus: true,
  });

  const remaining = useMemo(() => getResetRemaining(logs), [logs]);

  const totalPages = Math.max(1, Math.ceil(logs.length / ITEMS_PER_PAGE));
  const currentLogs = useMemo(() => {
    const start = (currentPage - 1) * ITEMS_PER_PAGE;
    return logs.slice(start, start + ITEMS_PER_PAGE);
  }, [logs, currentPage]);

  const paginationItems = useMemo(
    () => getPaginationItems(currentPage, totalPages),
    [currentPage, totalPages],
  );

  const handlePrev = () => setCurrentPage((p) => Math.max(1, p - 1));
  const handleNext = () => setCurrentPage((p) => Math.min(totalPages, p + 1));

  if (!open) return null;

  const startRecord = logs.length === 0 ? 0 : (currentPage - 1) * ITEMS_PER_PAGE + 1;
  const endRecord = Math.min(currentPage * ITEMS_PER_PAGE, logs.length);

  return (
    <div className="fixed inset-0 z-[9999] flex flex-col bg-background text-foreground overflow-hidden">
      {/* Clean, minimalist top header (no heavy navbar) */}
      <div className="flex items-center justify-between border-b border-border/50 bg-background px-4 py-2.5 sm:px-6 max-w-4xl w-full mx-auto">
        <button
          type="button"
          onClick={() => onOpenChange(false)}
          className="flex items-center gap-1.5 text-sm font-medium text-muted-foreground hover:text-foreground transition-colors p-1"
        >
          <ArrowLeft className="size-4" />
          <span>ফিরে যান</span>
        </button>

        <div className="text-center">
          <h2 className="text-base sm:text-lg font-bold text-foreground">
            অ্যাক্টিভিটি হিস্টোরি
          </h2>
          <p className="text-[11px] sm:text-xs text-muted-foreground">
            রিসেট বাকি: {remaining.days} দিন {remaining.hours} ঘণ্টা • মোট {logs.length}টি
          </p>
        </div>

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => refetch()}
            disabled={isLoading || isRefetching}
            className="p-2 rounded-full text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
            title="রিফ্রেশ"
          >
            <RotateCcw className={`size-4 ${isRefetching ? "animate-spin" : ""}`} />
          </button>
          <button
            type="button"
            onClick={() => onOpenChange(false)}
            className="p-2 rounded-full text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
            title="বন্ধ করুন"
          >
            <X className="size-5" />
          </button>
        </div>
      </div>

      {/* Main Content Area - Natural, borderless list */}
      <main className="flex-1 overflow-hidden flex flex-col max-w-4xl w-full mx-auto px-4 sm:px-6">
        <div className="flex-1 overflow-y-auto py-2">
          {isLoading ? (
            <div className="space-y-3 py-2">
              {Array.from({ length: 8 }).map((_, i) => (
                <div
                  key={i}
                  className="py-3 border-b border-border/30 last:border-b-0 space-y-2 px-1"
                >
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <Skeleton className="size-4 rounded-full" />
                      <Skeleton className="h-3.5 w-20 rounded-md" />
                    </div>
                    <Skeleton className="h-3 w-14 rounded-md" />
                  </div>
                  <Skeleton
                    className="h-4 rounded-md"
                    style={{ width: `${55 + ((i * 13) % 40)}%` }}
                  />
                </div>
              ))}
            </div>
          ) : currentLogs.length === 0 ? (
            <div className="flex h-64 flex-col items-center justify-center gap-2 text-sm text-muted-foreground">
              <p className="font-medium">এখনও কোনো হিস্টোরি রেকর্ড নেই।</p>
            </div>
          ) : (
            currentLogs.map((log: ActivityLogEntry, idx: number) => (
              <div
                key={log.id || idx}
                className="py-2.5 border-b border-border/30 last:border-b-0 hover:bg-muted/20 transition-colors px-1"
              >
                <div className="flex items-center justify-between text-xs text-muted-foreground">
                  <span className="font-semibold text-primary flex items-center gap-1">
                    <span>👤</span>
                    <span>{log.userName}</span>
                  </span>
                  <span
                    className="font-mono text-[11px] sm:text-xs font-semibold text-muted-foreground/80 hover:text-foreground transition-colors cursor-default"
                    title={formatFullDateTime(log.timestamp)}
                  >
                    {formatTimeAgo(log.timestamp)}
                  </span>
                </div>
                <p className="mt-1 text-sm text-foreground break-words leading-relaxed font-sans">
                  {log.text}
                </p>
              </div>
            ))
          )}
        </div>

        {/* Numbered Pagination matching exact reference: < 1 ... 4 5 6 [ 7 ] 8 9 ... 28 > */}
        <div className="flex flex-col sm:flex-row items-center justify-between gap-3 border-t border-border/50 py-3 text-xs sm:text-sm text-muted-foreground">
          <div className="text-xs">
            {logs.length > 0 ? (
              <span>
                রেকর্ড <strong>{startRecord}–{endRecord}</strong> (মোট {logs.length}টি)
              </span>
            ) : (
              <span>কোনো রেকর্ড নেই</span>
            )}
          </div>

          {totalPages > 1 && (
            <nav className="flex items-center gap-1" aria-label="হিস্টোরি পেজিনেশন">
              {/* Previous Button */}
              <button
                type="button"
                onClick={handlePrev}
                disabled={currentPage <= 1}
                className="flex size-8 items-center justify-center rounded-lg border border-border/70 bg-card text-foreground transition-all hover:bg-muted disabled:cursor-not-allowed disabled:opacity-30 shadow-xs"
                aria-label="Previous Page"
              >
                <ChevronLeft className="size-4" />
              </button>

              {/* Number Buttons & Ellipsis */}
              {paginationItems.map((item, index) => {
                if (item === "ellipsis") {
                  return (
                    <span
                      key={`ellipsis-${index}`}
                      className="flex size-7 items-center justify-center text-xs text-muted-foreground font-semibold"
                    >
                      ...
                    </span>
                  );
                }

                const isActive = item === currentPage;
                return (
                  <button
                    key={item}
                    type="button"
                    onClick={() => setCurrentPage(item)}
                    aria-current={isActive ? "page" : undefined}
                    className={`flex size-8 items-center justify-center rounded-lg text-xs font-semibold tabular-nums transition-all ${
                      isActive
                        ? "border border-border/90 bg-card text-foreground shadow-xs font-bold ring-1 ring-border/50"
                        : "text-muted-foreground hover:bg-muted/70 hover:text-foreground"
                    }`}
                  >
                    {item}
                  </button>
                );
              })}

              {/* Next Button */}
              <button
                type="button"
                onClick={handleNext}
                disabled={currentPage >= totalPages}
                className="flex size-8 items-center justify-center rounded-lg border border-border/70 bg-card text-foreground transition-all hover:bg-muted disabled:cursor-not-allowed disabled:opacity-30 shadow-xs"
                aria-label="Next Page"
              >
                <ChevronRight className="size-4" />
              </button>
            </nav>
          )}
        </div>
      </main>
    </div>
  );
}
