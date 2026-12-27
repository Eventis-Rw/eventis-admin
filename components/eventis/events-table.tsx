"use client";

import { useMemo, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  CalendarDays,
  CheckCircle2,
  Eye,
  MapPin,
  RefreshCw,
  Search,
  Ticket,
  X,
} from "lucide-react";

import { PAGE_SIZE, Pagination } from "@/components/shared/pagination";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/states";
import { Table, Td, Th } from "@/components/ui/table";
import { fmtDate, fmtNumber } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { AdminEvent, EventStatus } from "@/types";

export interface OrganiserInfo {
  id: string;
  name: string;
  phone: string;
  email: string | null;
  avatarUrl?: string | null;
  suspended: boolean;
}

export interface EventMetricsEntry {
  orders: number;
  confirmedOrders: number;
  passes: number;
  checkedIn: number;
}

export type EventMetricsMap = Record<string, EventMetricsEntry>;

const STATUS_LABEL: Record<string, string> = {
  published: "Published",
  draft: "Draft",
  paused: "Paused",
  cancelled: "Cancelled",
};

export function EventStatusBadge({ status }: { status: EventStatus | "paused" | string }) {
  const normalized = status.toLowerCase();
  const tone =
    normalized === "published"
      ? "success"
      : normalized === "cancelled"
        ? "danger"
        : normalized === "paused"
          ? "warning"
          : "neutral";
  return (
    <Badge tone={tone} dot>
      {STATUS_LABEL[normalized] ?? status}
    </Badge>
  );
}

function EventThumbnail({ src, title }: { src: string | null; title: string }) {
  const [failed, setFailed] = useState(false);
  if (!src || failed) {
    return (
      <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary-soft text-primary">
        <CalendarDays className="h-4 w-4" aria-hidden />
      </span>
    );
  }
  return (
    // eslint-disable-next-line @next/next/no-img-element -- arbitrary remote event cover URLs
    <img
      src={src}
      alt={title}
      onError={() => setFailed(true)}
      className="h-10 w-10 shrink-0 rounded-xl border border-border/70 object-cover"
    />
  );
}

export function EventsTable({
  events,
  organisers,
  eventMetrics = {},
  bookingsAvailable = false,
  truncatedTotal,
}: {
  events: AdminEvent[];
  organisers: Record<string, OrganiserInfo>;
  eventMetrics?: EventMetricsMap;
  bookingsAvailable?: boolean;
  canManage: boolean;
  truncatedTotal?: number;
}) {
  const router = useRouter();
  const [refreshing, startRefresh] = useTransition();
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("all");
  const [category, setCategory] = useState("all");
  const [page, setPage] = useState(1);

  const stats = useMemo(() => {
    const published = events.filter((e) => e.status === "published").length;
    const draft = events.filter((e) => e.status === "draft").length;
    const paused = events.filter((e) => (e.status as string) === "paused").length;
    const cancelled = events.filter((e) => e.status === "cancelled").length;
    const totalViews = events.reduce((sum, e) => sum + (e.views_count || 0), 0);
    const totalOrders = Object.values(eventMetrics).reduce((sum, m) => sum + m.orders, 0);
    const totalCheckedIn = Object.values(eventMetrics).reduce((sum, m) => sum + m.checkedIn, 0);

    const catSet = new Set<string>();
    for (const ev of events) {
      catSet.add(ev.category?.trim() || "Uncategorized");
    }

    return {
      published,
      draft,
      paused,
      cancelled,
      totalViews,
      totalOrders,
      totalCheckedIn,
      categories: [...catSet].sort(),
    };
  }, [events, eventMetrics]);

  const needle = query.trim().toLowerCase();
  const filtered = useMemo(
    () =>
      events.filter((event) => {
        if (status !== "all" && event.status !== status) return false;
        const normalizedCat = event.category?.trim() || "Uncategorized";
        if (category !== "all" && normalizedCat !== category) return false;
        if (!needle) return true;
        return [
          event.title,
          event.location,
          event.category,
          organisers[event.poster_id]?.name,
        ].some((value) => value?.toLowerCase().includes(needle));
      }),
    [events, status, category, needle, organisers],
  );

  const pages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const current = Math.min(page, pages);
  const rows = filtered.slice((current - 1) * PAGE_SIZE, current * PAGE_SIZE);
  const publishedPct =
    events.length > 0 ? Math.round((stats.published / events.length) * 100) : 0;

  const statusTabs = [
    { id: "all", label: "All", count: events.length },
    { id: "published", label: "Published", count: stats.published },
    { id: "draft", label: "Draft", count: stats.draft },
    ...(stats.paused > 0 ? [{ id: "paused", label: "Paused", count: stats.paused }] : []),
    { id: "cancelled", label: "Cancelled", count: stats.cancelled },
  ];

  return (
    <div className="space-y-6">
      {/* Clean Header */}
      <section className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">Events</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Monitor event listings, engagement, ticketing activity, and moderation status.
          </p>
        </div>

        <button
          type="button"
          onClick={() => startRefresh(() => router.refresh())}
          disabled={refreshing}
          className="glass-panel inline-flex h-9 items-center gap-1.5 self-start rounded-full border px-3.5 text-xs font-semibold text-foreground transition-colors hover:border-primary/40 disabled:opacity-60 sm:self-auto"
        >
          <RefreshCw
            className={cn("h-3.5 w-3.5 text-primary", refreshing && "animate-spin")}
            aria-hidden
          />
          <span>{refreshing ? "Refreshing…" : "Refresh"}</span>
        </button>
      </section>

      {truncatedTotal ? (
        <p className="glass-panel rounded-2xl border border-primary/30 bg-primary-soft/40 px-4 py-2.5 text-xs font-medium text-primary">
          Showing the newest {fmtNumber(events.length)} of {fmtNumber(truncatedTotal)} events.
        </p>
      ) : null}

      {/* 4 Glass KPI Cards (Aggregate Across All Events) */}
      <section aria-label="All events summary" className="grid gap-3.5 sm:grid-cols-2 xl:grid-cols-4">
        <button
          type="button"
          onClick={() => {
            setStatus("all");
            setCategory("all");
            setPage(1);
          }}
          className="glass-panel rounded-2xl border border-primary/35 bg-gradient-to-br from-primary/15 via-card/75 to-card/65 p-4 text-left transition-colors hover:border-primary/60"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-foreground/90">All Events</span>
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-primary-soft text-primary">
              <CalendarDays className="h-4 w-4" aria-hidden />
            </span>
          </div>
          <p className="mt-2.5 text-2xl font-bold tabular-nums text-foreground">
            {fmtNumber(events.length)}
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            Across {stats.categories.length} categor{stats.categories.length === 1 ? "y" : "ies"}
          </p>
        </button>

        <button
          type="button"
          onClick={() => {
            setStatus("published");
            setPage(1);
          }}
          className="glass-panel rounded-2xl border p-4 text-left transition-colors hover:border-primary/45"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-muted-foreground">Published Events</span>
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-success-soft text-success">
              <CheckCircle2 className="h-4 w-4" aria-hidden />
            </span>
          </div>
          <p className="mt-2.5 text-2xl font-bold tabular-nums text-foreground">
            {fmtNumber(stats.published)}
          </p>
          <p className="mt-1 text-xs text-muted-foreground">{publishedPct}% of all events live</p>
        </button>

        <Card className="p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-muted-foreground">Combined Views</span>
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-surface text-primary">
              <Eye className="h-4 w-4" aria-hidden />
            </span>
          </div>
          <p className="mt-2.5 text-2xl font-bold tabular-nums text-foreground">
            {fmtNumber(stats.totalViews)}
          </p>
          <p className="mt-1 text-xs text-muted-foreground">Total views across all events</p>
        </Card>

        <Card className="p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-muted-foreground">
              {bookingsAvailable ? "Combined Bookings" : "Draft & Cancelled"}
            </span>
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-success-soft text-success">
              <Ticket className="h-4 w-4" aria-hidden />
            </span>
          </div>
          <p className="mt-2.5 text-2xl font-bold tabular-nums text-foreground">
            {bookingsAvailable
              ? fmtNumber(stats.totalOrders)
              : fmtNumber(stats.draft + stats.cancelled)}
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            {bookingsAvailable
              ? `Across all events · ${fmtNumber(stats.totalCheckedIn)} checked in`
              : `${stats.draft} draft · ${stats.cancelled} cancelled`}
          </p>
        </Card>
      </section>

      {/* Clean Paginated Table */}
      <Card className="overflow-hidden">
        <div className="space-y-3.5 border-b border-border/80 p-4 sm:p-5">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <div className="relative flex-1 lg:max-w-md">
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
                placeholder="Search title, venue, category, or organiser…"
                aria-label="Search events"
                className="h-10 w-full rounded-full border border-border bg-input pl-10 pr-9 text-sm text-foreground placeholder:text-muted-foreground outline-none transition-colors focus:border-primary/70 focus:outline-none"
              />
              {query ? (
                <button
                  type="button"
                  onClick={() => {
                    setQuery("");
                    setPage(1);
                  }}
                  aria-label="Clear search"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-full p-1 text-muted-foreground hover:bg-muted hover:text-foreground"
                >
                  <X className="h-3.5 w-3.5" aria-hidden />
                </button>
              ) : null}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <select
                aria-label="Filter by category"
                value={category}
                onChange={(event) => {
                  setCategory(event.target.value);
                  setPage(1);
                }}
                className="h-9 rounded-full border border-border bg-surface/80 px-3.5 text-xs font-semibold text-foreground outline-none transition-colors focus:border-primary/70"
              >
                <option value="all">All categories</option>
                {stats.categories.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>

              <p className="text-xs font-medium text-muted-foreground">
                Showing{" "}
                <strong className="font-semibold text-foreground">
                  {fmtNumber(filtered.length)}
                </strong>{" "}
                of {fmtNumber(events.length)}
              </p>
            </div>
          </div>

          <div
            role="tablist"
            aria-label="Filter by status"
            className="flex flex-wrap items-center gap-1.5"
          >
            {statusTabs.map((item) => {
              const active = status === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => {
                    setStatus(item.id);
                    setPage(1);
                  }}
                  className={cn(
                    "inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold transition-colors",
                    active
                      ? "bg-primary text-primary-foreground"
                      : "border border-border/80 bg-surface/70 text-muted-foreground hover:text-foreground",
                  )}
                >
                  <span>{item.label}</span>
                  <span
                    className={cn(
                      "rounded-full px-1.5 py-0.5 text-[10px] leading-none",
                      active ? "bg-black/15 text-primary-foreground" : "bg-muted",
                    )}
                  >
                    {item.count}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {rows.length === 0 ? (
          <div className="p-10">
            <EmptyState
              title={events.length === 0 ? "No events yet" : "No events match your filters"}
              description={
                events.length === 0
                  ? "Events created by organisers will appear here."
                  : "Try adjusting your search or clearing the status and category filters."
              }
            />
          </div>
        ) : (
          <Table>
            <thead>
              <tr>
                <Th>Event</Th>
                <Th>Organiser</Th>
                <Th>Date &amp; Time</Th>
                <Th>Category</Th>
                <Th className="text-right">Views</Th>
                {bookingsAvailable ? <Th className="text-right">Orders</Th> : null}
                <Th>Status</Th>
                <Th className="text-right">Action</Th>
              </tr>
            </thead>
            <tbody>
              {rows.map((event) => {
                const org = organisers[event.poster_id];
                const metrics = eventMetrics[event.id];
                return (
                  <tr key={event.id}>
                    <Td>
                      <div className="flex items-center gap-3">
                        <EventThumbnail src={event.cover_image} title={event.title} />
                        <div className="min-w-0">
                          <Link
                            href={`/eventis/events/${event.id}`}
                            className="block max-w-[230px] truncate font-semibold text-foreground hover:text-primary hover:underline"
                          >
                            {event.title}
                          </Link>
                          <p className="flex max-w-[230px] items-center gap-1 truncate text-xs text-muted-foreground">
                            <MapPin className="h-3 w-3 shrink-0" aria-hidden />
                            <span className="truncate">{event.location || "No venue"}</span>
                          </p>
                        </div>
                      </div>
                    </Td>
                    <Td>
                      {org ? (
                        <Link
                          href={`/eventis/users/${org.id}`}
                          className="block max-w-[160px] truncate text-xs font-semibold text-primary hover:underline"
                        >
                          {org.name}
                        </Link>
                      ) : (
                        <span className="text-xs text-muted-foreground">Unknown</span>
                      )}
                    </Td>
                    <Td className="whitespace-nowrap text-xs text-muted-foreground">
                      <span className="font-medium text-foreground">{fmtDate(event.start_date)}</span>
                      {event.time ? <span className="block text-[11px]">{event.time}</span> : null}
                    </Td>
                    <Td className="text-xs text-muted-foreground">
                      {event.category ? (
                        <Badge tone="neutral">{event.category}</Badge>
                      ) : (
                        "—"
                      )}
                    </Td>
                    <Td className="text-right text-xs font-semibold tabular-nums text-foreground">
                      {fmtNumber(event.views_count)}
                    </Td>
                    {bookingsAvailable ? (
                      <Td className="text-right text-xs tabular-nums text-muted-foreground">
                        <span className="font-semibold text-foreground">
                          {fmtNumber(metrics?.orders ?? 0)}
                        </span>
                        {metrics && metrics.checkedIn > 0 ? (
                          <span className="block text-[11px]">
                            {fmtNumber(metrics.checkedIn)} checked in
                          </span>
                        ) : null}
                      </Td>
                    ) : null}
                    <Td>
                      <EventStatusBadge status={event.status} />
                    </Td>
                    <Td className="text-right">
                      <Link
                        href={`/eventis/events/${event.id}`}
                        className="inline-flex items-center gap-1 rounded-full border border-border/80 bg-surface/70 px-3 py-1 text-xs font-semibold text-foreground transition-colors hover:border-primary/45 hover:text-primary"
                      >
                        <span>View</span>
                      </Link>
                    </Td>
                  </tr>
                );
              })}
            </tbody>
          </Table>
        )}

        <Pagination page={current} total={filtered.length} onPage={setPage} />
      </Card>
    </div>
  );
}
