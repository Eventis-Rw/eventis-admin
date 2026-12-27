"use client";

import { useState } from "react";

import { cn } from "@/lib/utils";

export function Avatar({
  name,
  src,
  fallbackSrc,
  className,
}: {
  name: string;
  src?: string | null;
  fallbackSrc?: string | null;
  className?: string;
}) {
  const [failedUrls, setFailedUrls] = useState<string[]>([]);
  const initials =
    name
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase())
      .join("") || "?";

  const candidates = [src, fallbackSrc].filter(
    (url): url is string => Boolean(url && url.trim()),
  );
  const activeSrc = candidates.find((url) => !failedUrls.includes(url)) ?? null;

  return (
    <span
      className={cn(
        "inline-flex aspect-square h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-full bg-info-soft text-xs font-bold text-primary ring-1 ring-inset ring-border/70",
        className,
      )}
    >
      {activeSrc ? (
        // eslint-disable-next-line @next/next/no-img-element -- remote avatar URLs are arbitrary
        <img
          src={activeSrc}
          alt=""
          className="h-full w-full rounded-full object-cover"
          onError={() =>
            setFailedUrls((prev) =>
              prev.includes(activeSrc) ? prev : [...prev, activeSrc],
            )
          }
        />
      ) : (
        initials
      )}
    </span>
  );
}
