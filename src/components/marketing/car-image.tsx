"use client";

import Image from "next/image";
import { useState } from "react";

import { carImageUrl } from "@/lib/storage";

const DEFAULT_SIZES = "(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw";

/**
 * Car photo with Next.js Image optimization and a graceful fallback.
 *
 * Routes Supabase Storage vehicle images through `/_next/image` (WebP/AVIF)
 * with responsive `sizes` and falls back to `default.png` when missing.
 */
export function CarImage({
  src,
  alt,
  className,
  width,
  height,
  fill = false,
  sizes,
  priority = false,
}: {
  src: string;
  alt: string;
  className?: string;
  width?: number;
  height?: number;
  fill?: boolean;
  sizes?: string;
  priority?: boolean;
}) {
  const fallback = carImageUrl("default.png");
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const resolvedSrc = (failedSrc === src ? fallback : src) || fallback;

  if (!resolvedSrc) {
    return null;
  }

  const resolvedSizes =
    sizes ?? (fill || width === undefined ? DEFAULT_SIZES : undefined);

  return (
    <Image
      src={resolvedSrc}
      alt={alt}
      {...(fill
        ? { fill: true }
        : { width: width ?? 640, height: height ?? 360 })}
      sizes={resolvedSizes}
      preload={priority}
      loading={priority ? "eager" : "lazy"}
      fetchPriority={priority ? "high" : undefined}
      decoding="async"
      className={className}
      onError={() => {
        setFailedSrc(src);
      }}
    />
  );
}
