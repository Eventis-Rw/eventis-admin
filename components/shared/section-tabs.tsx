"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

import { fmtNumber } from "@/lib/format";
import { cn } from "@/lib/utils";

export interface SectionTabItem {
  label: string;
  href: string;
  count?: number;
  highlight?: boolean;
}

export function SectionTabs({
  tabs,
  ariaLabel,
}: {
  tabs: SectionTabItem[];
  ariaLabel: string;
}) {
  const pathname = usePathname();

  return (
    <nav
      aria-label={ariaLabel}
      className="flex items-center gap-6 overflow-x-auto border-b border-border"
    >
      {tabs.map((tab) => {
        const active = pathname === tab.href;
        return (
          <Link
            key={tab.href}
            href={tab.href}
            aria-current={active ? "page" : undefined}
            className={cn(
              "relative inline-flex shrink-0 items-center gap-2 whitespace-nowrap pb-3 text-sm font-semibold transition-colors",
              active
                ? "text-foreground"
                : "text-muted-foreground hover:text-foreground",
            )}
          >
            <span>{tab.label}</span>
            {tab.count !== undefined && tab.count > 0 ? (
              <span
                className={cn(
                  "rounded-md px-1.5 py-0.5 text-[11px] font-bold leading-none tabular-nums",
                  tab.highlight
                    ? "bg-primary text-primary-foreground"
                    : active
                      ? "bg-surface text-foreground"
                      : "bg-surface/60 text-muted-foreground",
                )}
              >
                {tab.count > 99 ? "99+" : fmtNumber(tab.count)}
              </span>
            ) : null}
            {active ? (
              <span className="absolute inset-x-0 -bottom-px h-0.5 rounded-full bg-primary" />
            ) : null}
          </Link>
        );
      })}
    </nav>
  );
}
