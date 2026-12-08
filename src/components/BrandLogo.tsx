import { cn } from "@/lib/utils";

type BrandLogoProps = {
  className?: string;
  showTagline?: boolean;
  size?: "sm" | "md" | "lg";
};

export function BrandLogo({ className, showTagline = false, size = "md" }: BrandLogoProps) {
  const iconSize = size === "sm" ? "size-7" : size === "lg" ? "size-12" : "size-8";
  const titleSize = size === "sm" ? "text-base" : size === "lg" ? "text-2xl" : "text-lg";

  return (
    <div className={cn("inline-flex items-center gap-2.5", className)}>
      <img
        src="/icon-192.png"
        alt="ব্রহ্মপুত্র Express"
        className={cn(iconSize, "shrink-0 rounded-full object-cover ring-1 ring-amber-300/40 shadow-xs")}
      />

      <div className="leading-none">
        <div className={cn("font-display font-bold tracking-tight flex items-baseline gap-1.5", titleSize)}>
          <span>ব্রহ্মপুত্র</span>
          <span className="font-sans text-[0.7em] font-semibold tracking-normal text-[#FDE047]">
            - Express
          </span>
        </div>
        {showTagline && (
          <p className="mt-0.5 text-[9px] font-medium tracking-wide text-emerald-100/85">
            Style for Life, Comfort for Home.
          </p>
        )}
      </div>
    </div>
  );
}
