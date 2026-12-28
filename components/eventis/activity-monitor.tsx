"use client";

import { useMemo, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Activity,
  ArrowUpRight,
  Building2,
  CalendarDays,
  CreditCard,
  Flag,
  LayoutList,
  MessageCircle,
  Radio,
  RefreshCw,
  ScanLine,
  ScrollText,
  Search,
  Sparkles,
  Table2,
  Ticket,
  UserCheck,
  Users,
  X,
  type LucideIcon,
} from "lucide-react";

import { PAGE_SIZE, Pagination } from "@/components/shared/pagination";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/states";
import { Table, Td, Th } from "@/components/ui/table";
import type { PlatformActivityItem } from "@/lib/eventis/platform-data";
import { fmtDateTime, fmtNumber } from "@/lib/format";
import { cn } from "@/lib/utils";

interface CategoryMeta {
  label: string;
  icon: LucideIcon;
  tone: "info" | "success" | "warning" | "danger" | "neutral";
  chipBg: string;
}

const CATEGORY_META: Record<string, CategoryMeta> = {
  auth: {
    label: "Auth",
    icon: UserCheck,
    tone: "info",
    chipBg: "bg-primary-soft text-primary",
  },
  organisers: {
    label: "Organisers",
    icon: Building2,
    tone: "info",
    chipBg: "bg-primary-soft text-primary",
  },
  events: {
    label: "Events",
    icon: CalendarDays,
    tone: "info",
    chipBg: "bg-primary-soft text-primary",
  },
  bookings: {
    label: "Bookings",
    icon: Ticket,
    tone: "success",
    chipBg: "bg-success-soft text-success",
  },
  checkins: {
    label: "Check-Ins",
    icon: ScanLine,
    tone: "success",
    chipBg: "bg-success-soft text-success",
  },
  stories: {
    label: "Stories",
    icon: Sparkles,
    tone: "warning",
    chipBg: "bg-warning-soft text-warning",
  },
  live: {
    label: "Live",
    icon: Radio,
    tone: "warning",
    chipBg: "bg-warning-soft text-warning",
  },
  chat: {
    label: "Chat",
    icon: MessageCircle,
    tone: "neutral",
    chipBg: "bg-muted text-foreground",
  },
  payments: {
    label: "Payments",
    icon: CreditCard,
    tone: "success",
    chipBg: "bg-success-soft text-success",
  },
  reports: {
    label: "Moderation",
    icon: Flag,
    tone: "danger",
    chipBg: "bg-destructive-soft text-destructive",
  },
  admin: {
    label: "Audit",
    icon: ScrollText,
    tone: "neutral",
    chipBg: "bg-muted text-foreground",
  },
};

function getCategoryMeta(category: string): CategoryMeta {
  return (
    CATEGORY_META[category] ?? {
      label: category.replace(/_/g, " "),
      icon: Activity,
      tone: "neutral",
      chipBg: "bg-muted text-foreground",
    }
  );
}

function statusTone(status?: string): "success" | "warning" | "danger" | "neutral" {
  if (!status) return "neutral";
  const value = status.toUpperCase();
  if (
    value.includes("CONFIRMED") ||
    value.includes("ACTIVE") ||
    value.includes("APPROVED") ||
    value.includes("PUBLISHED") ||
    value.includes("SUCCESS") ||
    value.includes("CHECKED_IN") ||
    value.includes("RESOLVED")
  ) {
    return "success";
  }
  if (
    value.includes("FAIL") ||
    value.includes("CANCEL") ||
    value.includes("REJECT") ||
    value.includes("SUSPEND") ||
    value.includes("BAN") ||
    value.includes("DELETE") ||
    value.includes("REVOK")
  ) {
    return "danger";
  }
  if (value.includes("PENDING") || value.includes("DRAFT") || value.includes("OPEN")) {
    return "warning";
  }
  return "neutral";
}

function formatDayGroup(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "Recent";
  const formatter = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Africa/Kigali",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });
  const now = new Date();
  const yesterday = new Date(now.getTime() - 86_400_000);
  const targetKey = formatter.format(date);
  if (targetKey === formatter.format(now)) return "Today";
  if (targetKey === formatter.format(yesterday)) return "Yesterday";
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: "Africa/Kigali",
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(date);
}

function formatTimeOnly(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: "Africa/Kigali",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(date);
}

export function ActivityMonitor({
  items,
  filteredUserId,
  initialCategory,
}: {
  items: PlatformActivityItem[];
  filteredUserId?: string;
  initialCategory?: string;
}) {
  const router = useRouter();
  const [refreshing, startRefresh] = useTransition();
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState(initialCategory || "all");
  const [viewMode, setViewMode] = useState<"timeline" | "table">("timeline");
  const [page, setPage] = useState(1);
  const [selectedItem, setSelectedItem] = useState<PlatformActivityItem | null>(null);

  const categoryCounts = useMemo(() => {
    const map = new Map<string, number>();
    for (const item of items) {
      map.set(item.category, (map.get(item.category) ?? 0) + 1);
    }
    return map;
  }, [items]);

  const availableCategories = useMemo(() => {
    const ordered = Object.keys(CATEGORY_META).filter((key) => (categoryCounts.get(key) ?? 0) > 0);
    for (const key of categoryCounts.keys()) {
      if (!ordered.includes(key)) ordered.push(key);
    }
    return ordered;
  }, [categoryCounts]);

  const summary = useMemo(() => {
    const todayCount = items.filter((item) => formatDayGroup(item.at) === "Today").length;
    const uniqueActors = new Set(
      items.map((item) => item.actorId ?? item.actorName).filter(Boolean),
    ).size;
    const commerceAndEvents = items.filter((item) =>
      ["events", "bookings", "checkins", "payments"].includes(item.category),
    ).length;
    const trustAndAudit = items.filter((item) =>
      ["reports", "admin"].includes(item.category),
    ).length;
    return { todayCount, uniqueActors, commerceAndEvents, trustAndAudit };
  }, [items]);

  const filteredActorName = useMemo(() => {
    if (!filteredUserId) return null;
    const match = items.find((item) => item.actorId === filteredUserId);
    return match?.actorName ?? null;
  }, [filteredUserId, items]);

  const needle = query.trim().toLowerCase();
  const filtered = useMemo(
    () =>
      items.filter((item) => {
        if (category !== "all" && item.category !== category) return false;
        if (!needle) return true;
        return [item.action, item.actorName, item.target, item.detail, item.status, item.category].some(
          (value) => value?.toLowerCase().includes(needle),
        );
      }),
    [items, category, needle],
  );

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  const pageRows = filtered.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);

  const groupedByDay = useMemo(() => {
    const groups: { label: string; rows: PlatformActivityItem[] }[] = [];
    for (const row of pageRows) {
      const label = formatDayGroup(row.at);
      const last = groups[groups.length - 1];
      if (last && last.label === label) {
        last.rows.push(row);
      } else {
        groups.push({ label, rows: [row] });
      }
    }
    return groups;
  }, [pageRows]);

  return (
    <div className="space-y-6">
      {/* Clean Page Header */}
      <section className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">Activity</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Real-time stream of user, organiser, event, booking, live, and moderation actions across Eventis.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div
            role="tablist"
            aria-label="Activity view mode"
            className="glass-panel inline-flex rounded-full border p-1"
          >
            <button
              type="button"
              role="tab"
              aria-selected={viewMode === "timeline"}
              onClick={() => setViewMode("timeline")}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold transition-colors",
                viewMode === "timeline"
                  ? "bg-primary text-primary-foreground"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              <LayoutList className="h-3.5 w-3.5" aria-hidden />
              <span>Timeline</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={viewMode === "table"}
              onClick={() => setViewMode("table")}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold transition-colors",
                viewMode === "table"
                  ? "bg-primary text-primary-foreground"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              <Table2 className="h-3.5 w-3.5" aria-hidden />
              <span>Table</span>
            </button>
          </div>

          <button
            type="button"
            onClick={() => startRefresh(() => router.refresh())}
            disabled={refreshing}
            className="glass-panel inline-flex h-9 items-center gap-1.5 rounded-full border px-3.5 text-xs font-semibold text-foreground transition-colors hover:border-primary/40 disabled:opacity-60"
          >
            <RefreshCw
              className={cn("h-3.5 w-3.5 text-primary", refreshing && "animate-spin")}
              aria-hidden
            />
            <span>{refreshing ? "Refreshing…" : "Refresh"}</span>
          </button>
        </div>
      </section>

      {filteredUserId ? (
        <div className="glass-panel flex items-center justify-between gap-3 rounded-2xl border border-primary/35 bg-primary-soft/40 px-4 py-3 text-xs font-medium text-foreground">
          <span>
            Filtered to{" "}
            <strong className="font-semibold text-primary">
              {filteredActorName ?? "selected user"}
            </strong>
          </span>
          <Link
            href="/eventis/activity"
            className="inline-flex items-center gap-1 font-semibold text-primary hover:underline"
          >
            <span>Clear user filter</span>
            <X className="h-3.5 w-3.5" aria-hidden />
          </Link>
        </div>
      ) : null}

      {/* Compact 4-Card Summary */}
      <section aria-label="Activity summary" className="grid gap-3.5 sm:grid-cols-2 xl:grid-cols-4">
        <Card className="p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-muted-foreground">Captured Events</span>
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-primary-soft text-primary">
              <Activity className="h-4 w-4" aria-hidden />
            </span>
          </div>
          <p className="mt-2.5 text-2xl font-bold tabular-nums text-foreground">
            {fmtNumber(items.length)}
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            {fmtNumber(summary.todayCount)} recorded today
          </p>
        </Card>

        <Card className="p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-muted-foreground">Active Actors</span>
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-surface text-foreground">
              <Users className="h-4 w-4 text-primary" aria-hidden />
            </span>
          </div>
          <p className="mt-2.5 text-2xl font-bold tabular-nums text-foreground">
            {fmtNumber(summary.uniqueActors)}
          </p>
          <p className="mt-1 text-xs text-muted-foreground">Distinct users &amp; admins</p>
        </Card>

        <Card className="p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-muted-foreground">Events &amp; Ticketing</span>
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-success-soft text-success">
              <Ticket className="h-4 w-4" aria-hidden />
            </span>
          </div>
          <p className="mt-2.5 text-2xl font-bold tabular-nums text-foreground">
            {fmtNumber(summary.commerceAndEvents)}
          </p>
          <p className="mt-1 text-xs text-muted-foreground">Events, bookings &amp; scans</p>
        </Card>

        <Card className="p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-muted-foreground">Moderation &amp; Audit</span>
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-destructive-soft text-destructive">
              <Flag className="h-4 w-4" aria-hidden />
            </span>
          </div>
          <p className="mt-2.5 text-2xl font-bold tabular-nums text-foreground">
            {fmtNumber(summary.trustAndAudit)}
          </p>
          <p className="mt-1 text-xs text-muted-foreground">Safety &amp; admin logs</p>
        </Card>
      </section>

      {/* Main Glass Container: Filter Bar + Stream */}
      <Card className="overflow-hidden">
        <div className="space-y-3 border-b border-border/80 p-4 sm:p-5">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="relative flex-1 sm:max-w-md">
              <Search
                className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
                aria-hidden
              />
              <input
                type="text"
                value={query}
                onChange={(event) => {
                  setQuery(event.target.value);
                  setPage(1);
                }}
                placeholder="Filter by actor, action, event, or status…"
                aria-label="Filter platform activity"
                className="h-10 w-full rounded-full border border-border bg-input pl-10 pr-9 text-sm text-foreground placeholder:text-muted-foreground outline-none transition-colors focus:border-primary/70 focus:outline-none"
              />
              {query ? (
                <button
                  type="button"
                  onClick={() => {
                    setQuery("");
                    setPage(1);
                  }}
                  aria-label="Clear filter"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-full p-1 text-muted-foreground hover:bg-muted hover:text-foreground"
                >
                  <X className="h-3.5 w-3.5" aria-hidden />
                </button>
              ) : null}
            </div>

            <p className="text-xs font-medium text-muted-foreground">
              Showing{" "}
              <strong className="font-semibold text-foreground">{fmtNumber(filtered.length)}</strong>{" "}
              of {fmtNumber(items.length)} events
            </p>
          </div>

          {/* Interactive Category Pills */}
          <div className="flex flex-wrap items-center gap-1.5" role="tablist" aria-label="Filter by category">
            <button
              type="button"
              role="tab"
              aria-selected={category === "all"}
              onClick={() => {
                setCategory("all");
                setPage(1);
              }}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold transition-colors",
                category === "all"
                  ? "bg-primary text-primary-foreground"
                  : "border border-border/80 bg-surface/70 text-muted-foreground hover:text-foreground",
              )}
            >
              <span>All</span>
              <span
                className={cn(
                  "rounded-full px-1.5 py-0.5 text-[10px] leading-none",
                  category === "all" ? "bg-black/15 text-primary-foreground" : "bg-muted",
                )}
              >
                {items.length}
              </span>
            </button>

            {availableCategories.map((key) => {
              const meta = getCategoryMeta(key);
              const Icon = meta.icon;
              const count = categoryCounts.get(key) ?? 0;
              const active = category === key;
              return (
                <button
                  key={key}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => {
                    setCategory(key);
                    setPage(1);
                  }}
                  className={cn(
                    "inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold transition-colors",
                    active
                      ? "bg-primary text-primary-foreground"
                      : "border border-border/80 bg-surface/70 text-muted-foreground hover:text-foreground",
                  )}
                >
                  <Icon className="h-3.5 w-3.5" aria-hidden />
                  <span>{meta.label}</span>
                  <span
                    className={cn(
                      "rounded-full px-1.5 py-0.5 text-[10px] leading-none",
                      active ? "bg-black/15 text-primary-foreground" : "bg-muted",
                    )}
                  >
                    {count}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {pageRows.length === 0 ? (
          <div className="p-10">
            <EmptyState
              title="No matching activity"
              description="Try selecting a different category or clearing your search."
            />
          </div>
        ) : viewMode === "timeline" ? (
          <div className="divide-y divide-border/70">
            {groupedByDay.map((group) => (
              <div key={group.label}>
                <div className="bg-surface/60 px-5 py-2 text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">
                  {group.label}
                </div>
                <ol className="divide-y divide-border/60">
                  {group.rows.map((item) => {
                    const meta = getCategoryMeta(item.category);
                    const Icon = meta.icon;
                    return (
                      <li
                        key={item.id}
                        onClick={() => setSelectedItem(item)}
                        className="group flex cursor-pointer items-start justify-between gap-4 px-5 py-3.5 transition-colors hover:bg-muted/35"
                      >
                        <div className="flex min-w-0 items-start gap-3.5">
                          <span
                            className={cn(
                              "mt-0.5 inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl",
                              meta.chipBg,
                            )}
                          >
                            <Icon className="h-4 w-4" aria-hidden />
                          </span>

                          <div className="min-w-0 space-y-1">
                            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[13.5px]">
                              {item.actorId ? (
                                <Link
                                  href={`/eventis/users/${item.actorId}`}
                                  onClick={(event) => event.stopPropagation()}
                                  className="font-semibold text-foreground hover:text-primary hover:underline"
                                >
                                  {item.actorName}
                                </Link>
                              ) : (
                                <span className="font-semibold text-foreground">
                                  {item.actorName}
                                </span>
                              )}
                              <span className="font-medium text-primary">{item.action}</span>
                              {item.target ? (
                                <span className="truncate font-medium text-foreground/85">
                                  · {item.target}
                                </span>
                              ) : null}
                            </div>

                            {item.detail ? (
                              <p className="line-clamp-1 text-xs text-muted-foreground">
                                {item.detail}
                              </p>
                            ) : null}

                            <div className="flex flex-wrap items-center gap-2 pt-0.5 text-[11px] text-muted-foreground">
                              <span className="rounded-md bg-surface/90 px-1.5 py-0.5 font-medium">
                                {meta.label}
                              </span>
                              <span className="capitalize">
                                {item.actorRole.replace(/_/g, " ")}
                              </span>
                            </div>
                          </div>
                        </div>

                        <div className="flex shrink-0 flex-col items-end gap-1.5">
                          <span className="whitespace-nowrap text-xs font-medium tabular-nums text-muted-foreground">
                            {formatTimeOnly(item.at) || fmtDateTime(item.at)}
                          </span>
                          {item.status ? (
                            <Badge tone={statusTone(item.status)} dot>
                              {item.status.replace(/_/g, " ")}
                            </Badge>
                          ) : null}
                        </div>
                      </li>
                    );
                  })}
                </ol>
              </div>
            ))}
          </div>
        ) : (
          <Table>
            <thead>
              <tr>
                <Th>When</Th>
                <Th>Category</Th>
                <Th>Action</Th>
                <Th>Actor</Th>
                <Th>Target &amp; Details</Th>
                <Th>Status</Th>
              </tr>
            </thead>
            <tbody>
              {pageRows.map((item) => {
                const meta = getCategoryMeta(item.category);
                return (
                  <tr
                    key={item.id}
                    onClick={() => setSelectedItem(item)}
                    className="cursor-pointer hover:bg-muted/35"
                  >
                    <Td className="whitespace-nowrap text-xs text-muted-foreground">
                      {fmtDateTime(item.at)}
                    </Td>
                    <Td>
                      <Badge tone={meta.tone}>{meta.label}</Badge>
                    </Td>
                    <Td className="font-semibold text-foreground">{item.action}</Td>
                    <Td>
                      {item.actorId ? (
                        <Link
                          href={`/eventis/users/${item.actorId}`}
                          onClick={(event) => event.stopPropagation()}
                          className="inline-flex items-center gap-1 font-medium text-primary hover:underline"
                        >
                          <span className="max-w-[140px] truncate">{item.actorName}</span>
                          <ArrowUpRight className="h-3 w-3 shrink-0" aria-hidden />
                        </Link>
                      ) : (
                        <span className="text-muted-foreground">{item.actorName}</span>
                      )}
                      <span className="block text-[11px] capitalize text-muted-foreground">
                        {item.actorRole.replace(/_/g, " ")}
                      </span>
                    </Td>
                    <Td>
                      <span className="block max-w-[260px] truncate font-medium">
                        {item.target}
                      </span>
                      <span className="block max-w-[260px] truncate text-xs text-muted-foreground">
                        {item.detail}
                      </span>
                    </Td>
                    <Td>
                      {item.status ? (
                        <Badge tone={statusTone(item.status)} dot>
                          {item.status.replace(/_/g, " ")}
                        </Badge>
                      ) : (
                        <span className="text-xs text-muted-foreground">—</span>
                      )}
                    </Td>
                  </tr>
                );
              })}
            </tbody>
          </Table>
        )}

        <Pagination
          page={currentPage}
          total={filtered.length}
          onPage={setPage}
        />
      </Card>

      {/* Slide-Over Detail Modal */}
      {selectedItem ? (
        <ActivityDetailModal item={selectedItem} onClose={() => setSelectedItem(null)} />
      ) : null}
    </div>
  );
}

function ActivityDetailModal({
  item,
  onClose,
}: {
  item: PlatformActivityItem;
  onClose: () => void;
}) {
  const meta = getCategoryMeta(item.category);
  const Icon = meta.icon;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="activity-detail-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-overlay px-4 backdrop-blur-[2px]"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className="glass-panel w-full max-w-lg overflow-hidden rounded-2xl border shadow-2xl">
        <div className="flex items-start justify-between gap-3 border-b border-border/80 px-5 py-4">
          <div className="flex items-center gap-3">
            <span
              className={cn(
                "inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl",
                meta.chipBg,
              )}
            >
              <Icon className="h-5 w-5" aria-hidden />
            </span>
            <div>
              <h2
                id="activity-detail-title"
                className="text-base font-bold text-foreground"
              >
                {item.action}
              </h2>
              <p className="text-xs text-muted-foreground">{fmtDateTime(item.at)}</p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close activity details"
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground"
          >
            <X className="h-4 w-4" aria-hidden />
          </button>
        </div>

        <div className="space-y-4 p-5 text-sm">
          <div className="flex items-center justify-between gap-3 rounded-xl border border-border/70 bg-surface/60 px-3.5 py-3">
            <div className="flex min-w-0 items-center gap-2.5">
              <Avatar name={item.actorName} className="h-9 w-9" />
              <div className="min-w-0">
                <p className="truncate font-semibold text-foreground">{item.actorName}</p>
                <p className="text-xs capitalize text-muted-foreground">
                  {item.actorRole.replace(/_/g, " ")}
                </p>
              </div>
            </div>
            {item.actorId ? (
              <Link
                href={`/eventis/users/${item.actorId}`}
                onClick={onClose}
                className="inline-flex shrink-0 items-center gap-1 rounded-full bg-primary-soft px-3 py-1.5 text-xs font-semibold text-primary hover:opacity-90"
              >
                <span>Open profile</span>
                <ArrowUpRight className="h-3.5 w-3.5" aria-hidden />
              </Link>
            ) : null}
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="rounded-xl border border-border/70 bg-surface/50 p-3">
              <p className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
                Category
              </p>
              <div className="mt-1.5">
                <Badge tone={meta.tone}>{meta.label}</Badge>
              </div>
            </div>

            <div className="rounded-xl border border-border/70 bg-surface/50 p-3">
              <p className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
                Status
              </p>
              <div className="mt-1.5">
                {item.status ? (
                  <Badge tone={statusTone(item.status)} dot>
                    {item.status.replace(/_/g, " ")}
                  </Badge>
                ) : (
                  <span className="text-xs text-muted-foreground">Recorded</span>
                )}
              </div>
            </div>
          </div>

          {item.target ? (
            <div className="space-y-1">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                Target
              </p>
              <p className="rounded-xl border border-border/70 bg-surface/50 px-3.5 py-2.5 text-xs font-medium text-foreground">
                {item.target}
              </p>
            </div>
          ) : null}

          {item.detail ? (
            <div className="space-y-1">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                Details
              </p>
              <p className="rounded-xl border border-border/70 bg-surface/50 px-3.5 py-2.5 text-xs leading-relaxed text-foreground/90">
                {item.detail}
              </p>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}
