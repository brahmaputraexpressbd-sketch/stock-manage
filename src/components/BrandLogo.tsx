import { cn } from "@/lib/utils";

type BrandLogoProps = {
  className?: string;
  showTagline?: boolean;
  size?: "sm" | "md" | "lg";
};

export function BrandLogo({ className, showTagline = false, size = "md" }: BrandLogoProps) {
  const iconSize = size === "sm" ? "size-7" : size === "lg" ? "size-11" : "size-8";
  const titleSize = size === "sm" ? "text-base" : size === "lg" ? "text-2xl" : "text-lg";

  return (
    <div className={cn("inline-flex items-center gap-2", className)}>
      {/* Leaf + Gold Swoosh SVG matching Brahmaputra Express brand */}
      <svg
        viewBox="0 0 48 48"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className={cn(iconSize, "shrink-0")}
        aria-hidden="true"
      >
        {/* Left lighter green leaf */}
        <path
          d="M23 28C16 25 11 19 10 10C18 11 23 17 24 26"
          fill="#65A30D"
          stroke="#ECFCCB"
          strokeWidth="1.2"
          strokeLinejoin="round"
        />
        {/* Right golden-amber leaf */}
        <path
          d="M24 27C25 16 30 9 39 7C38 17 33 24 24 27Z"
          fill="#EAB308"
          stroke="#FEF9C3"
          strokeWidth="1.2"
          strokeLinejoin="round"
        />
        {/* Leaf stem */}
        <path
          d="M24 26V33"
          stroke="#FDE047"
          strokeWidth="2"
          strokeLinecap="round"
        />
        {/* Golden swoosh underline */}
        <path
          d="M7 37C16 33 31 32 42 35C32 36.5 18 37.5 7 37Z"
          fill="url(#brand-gold-swoosh)"
        />
        <defs>
          <linearGradient id="brand-gold-swoosh" x1="7" y1="35" x2="42" y2="35" gradientUnits="userSpaceOnUse">
            <stop stopColor="#CA8A04" />
            <stop offset="0.5" stopColor="#FACC15" />
            <stop offset="1" stopColor="#A16207" />
          </linearGradient>
        </defs>
      </svg>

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
