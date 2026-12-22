import { cn } from "@/lib/utils";
import { Logo } from "@/components/Logo";

type BrandLogoProps = {
  className?: string;
  showTagline?: boolean;
  size?: "sm" | "md" | "lg";
};

export function BrandLogo({ className, showTagline = false, size = "md" }: BrandLogoProps) {
  const logoPx = size === "sm" ? 32 : size === "lg" ? 56 : 44;
  const titleSize = size === "sm" ? "text-base" : size === "lg" ? "text-2xl" : "text-lg";

  return (
    <div className={cn("inline-flex items-center gap-2.5", className)}>
      <Logo width={logoPx} height={logoPx} />

      <div className="leading-none">
        <div className={cn("font-display font-bold tracking-tight flex items-baseline gap-1.5", titleSize)}>
          <span>Brahmaputra</span>
          <span className="font-sans text-[0.7em] font-semibold tracking-normal text-[#FDE047]">
            Lifestyle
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
