import { useState } from "react";
import { cn } from "@/lib/utils";

/**
 * Ảnh đại diện tròn. Chưa có ảnh hoặc ảnh lỗi thì hiện ảnh mặc định theo
 * component Figma "Avatar mặc định" (hình người trên nền tròn).
 */
export function Avatar({
  src,
  size,
  className,
}: {
  src?: string;
  size: number;
  className?: string;
}) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const style = { width: size, height: size };

  if (src && failedSrc !== src) {
    return (
      <img
        src={src}
        alt=""
        style={style}
        onError={() => setFailedSrc(src)}
        className={cn("shrink-0 rounded-full object-cover", className)}
      />
    );
  }

  return (
    <svg
      viewBox="0 0 120 120"
      style={style}
      aria-hidden
      className={cn("shrink-0 rounded-full", className)}
    >
      <circle cx="60" cy="60" r="60" fill="#e2dccb" />
      <g transform="translate(18 18) scale(0.105)" fill="#2e3436">
        <circle cx="400" cy="200" r="150" />
        <path d="M100 625a225 225 0 0 1 225-225h150a225 225 0 0 1 225 225v25a100 100 0 0 1-100 100H200a100 100 0 0 1-100-100z" />
      </g>
    </svg>
  );
}
