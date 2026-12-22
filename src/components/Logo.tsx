import type { CSSProperties } from "react";

export type LogoProps = {
  width?: number;
  height?: number;
  className?: string;
  style?: CSSProperties;
};

/**
 * Reusable brand logo for Brahmaputra Lifestyle.
 */
export function Logo({ width = 40, height, className = "", style }: LogoProps) {
  const size = height ?? width;

  return (
    <div
      className={className}
      style={{
        width: `${width}px`,
        height: `${size}px`,
        aspectRatio: "1 / 1",
        borderRadius: "12%",
        overflow: "hidden",
        flexShrink: 0,
        display: "inline-flex",
        alignItems: "center",
        justifyContent: "center",
        ...style,
      }}
    >
      <img
        src="/main_logo.png"
        alt="Brahmaputra Lifestyle"
        width={width}
        height={size}
        style={{
          width: "100%",
          height: "100%",
          objectFit: "contain",
          borderRadius: "12%",
          display: "block",
        }}
      />
    </div>
  );
}
