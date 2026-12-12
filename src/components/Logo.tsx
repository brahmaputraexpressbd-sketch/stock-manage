import type { CSSProperties } from "react";

export type LogoProps = {
  width?: number;
  height?: number;
  className?: string;
  style?: CSSProperties;
};

/**
 * Reusable circular brand logo for ব্রহ্মপুত্র Express.
 * Enforces a square 1:1 container and object-fit: contain so edges are never cropped.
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
        borderRadius: "50%",
        overflow: "hidden",
        flexShrink: 0,
        display: "inline-flex",
        alignItems: "center",
        justifyContent: "center",
        ...style,
      }}
    >
      <img
        src="/icons/logo.png"
        alt="ব্রহ্মপুত্র Express"
        width={width}
        height={size}
        style={{
          width: "100%",
          height: "100%",
          objectFit: "contain",
          borderRadius: "50%",
          display: "block",
        }}
      />
    </div>
  );
}
