"use client";

import { useMemo, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  Bookmark,
  CalendarDays,
  CheckCircle2,
  Clock,
  Eye,
  Flag,
  Heart,
  MapPin,
  MessageSquare,
  RefreshCw,
  ScanLine,
  Search,
  Share2,
  ShieldAlert,
  Sparkles,
  Star,
  Trash2,
  Users,
  X,
} from "lucide-react";

import { EventStatusBadge, type OrganiserInfo } from "@/components/eventis/events-table";
import {
  AreaTrendChart,
  HorizontalBarChart,
  InteractiveDonutChart,
  SemiCircleGauge,
  type CategoryBar,
  type SeriesPoint,
} from "@/components/eventis/overview-charts";
import { PAGE_SIZE, Pagination } from "@/components/shared/pagination";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardHeader } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Dialog } from "@/components/ui/overlay";
import { EmptyState } from "@/components/ui/states";
import { Table, Td, Th } from "@/components/ui/table";
import {
  deleteEventAction,
  deleteEventCommentAction,
  updateEventStatusAction,
} from "@/lib/eventis/platform-actions";
import type {
  AdminBookingsPayload,
  AdminEventComment,
  AdminEventInsights,
  AdminStoriesPayload,
} from "@/lib/eventis/platform-data";
import { fmtDate, fmtDateTime, fmtNumber } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { AdminEvent } from "@/types";

type EventOrder = AdminBookingsPayload["orders"][number];
type EventCheckIn = AdminBookingsPayload["recentCheckIns"][number];
type EventScanner = AdminBookingsPayload["scannerStaff"][number];
type EventStory = AdminStoriesPayload["items"][number];

type ActivityTab =
  | "contributors"
  | "comments"
  | "likes"
  | "shares"
  | "saves"
  | "orders"
  | "stories_staff"
  | "feedback";

type DailyMetric = "views" | "impressions" | "clicks" | "saves" | "shares";

interface ContributorRecord {
  key: string;
  userId: string | null;
  name: string;
  avatarUrl: string | null;
  roles: string[];
  actionsCount: number;
  lastActionAt: string;
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

function orderTone(status: string): "success" | "warning" | "danger" | "neutral" {
  const s = status.toUpperCase();
  if (s === "CONFIRMED" || s === "RESOLVED" || s === "ACTIVE") return "success";
  if (s === "CANCELLED" || s === "FAILED" || s === "EXPIRED" || s === "OPEN") return "danger";
  if (s === "PENDING_PAYMENT" || s === "REFUNDED" || s === "UNDER_REVIEW") return "warning";
  return "neutral";
}

function roleBadgeTone(role: string): "info" | "success" | "warning" | "danger" | "neutral" {
  if (role === "Organiser" || role === "Story Author") return "info";
  if (role === "Ticket Buyer" || role === "Attendee" || role === "Scanner Staff") return "success";
  if (role === "Shared" || role === "Received Share" || role === "Reviewed") return "warning";
  if (role === "Reported") return "danger";
  return "neutral";
}

function formatStatusLabel(raw: string): string {
  return raw
    .replace(/_/g, " ")
    .toLowerCase()
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

function formatShortDate(isoDate: string): { short: string; full: string } {
  const d = new Date(`${isoDate}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) return { short: isoDate, full: isoDate };
  const day = d.getUTCDate();
  const month = MONTHS[d.getUTCMonth()] ?? "";
  return { short: `${day} ${month}`, full: `${day} ${month} ${d.getUTCFullYear()}` };
}

export function EventDetailView({
  event,
  organiser,
  orders,
  checkIns,
  scanners,
  stories,
  insights,
  canManage,
}: {
  event: AdminEvent;
  organiser: OrganiserInfo | null;
  orders: EventOrder[];
  checkIns: EventCheckIn[];
  scanners: EventScanner[];
  stories: EventStory[];
  insights: AdminEventInsights;
  canManage: boolean;
}) {
  const router = useRouter();
  const [refreshing, startRefresh] = useTransition();
  const [pending, startTransition] = useTransition();
  const [coverFailed, setCoverFailed] = useState(false);
  const [reason, setReason] = useState("");
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [notice, setNotice] = useState<{ ok: boolean; message: string } | null>(null);
  const [comments, setComments] = useState<AdminEventComment[]>(insights.comments);

  const [tab, setTab] = useState<ActivityTab>("contributors");
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  const [dailyMetric, setDailyMetric] = useState<DailyMetric>("views");

  const storyViews = useMemo(
    () => stories.reduce((sum, s) => sum + (s.viewsCount || 0), 0),
    [stories],
  );

  const metrics = useMemo(() => {
    const confirmedOrders = orders.filter((o) => o.status === "CONFIRMED").length;
    const pendingOrders = orders.filter((o) => o.status === "PENDING_PAYMENT").length;
    const cancelledOrders = orders.filter(
      (o) => o.status === "CANCELLED" || o.status === "FAILED" || o.status === "EXPIRED",
    ).length;
    const refundedOrders = orders.filter((o) => o.status === "REFUNDED").length;

    const allTickets = orders.flatMap((o) => o.tickets);
    const totalPasses =
      allTickets.length > 0
        ? allTickets.length
        : orders.reduce((sum, o) => sum + (o.quantity || 0), 0);
    const checkedInPasses = allTickets.filter((t) => t.status === "CHECKED_IN").length;
    const insideVenue = allTickets.filter((t) => t.isInside).length;

    const checkInRate =
      totalPasses > 0 ? Math.round((checkedInPasses / totalPasses) * 100) : 0;
    const confirmRate =
      orders.length > 0 ? Math.round((confirmedOrders / orders.length) * 100) : 0;
    const insideRate =
      checkedInPasses > 0 ? Math.round((insideVenue / checkedInPasses) * 100) : 0;

    const tierMap = new Map<string, number>();
    for (const order of orders) {
      const label = order.tierName?.trim() || "General";
      tierMap.set(label, (tierMap.get(label) ?? 0) + (order.quantity || 1));
    }
    const palette = ["var(--primary)", "var(--success)", "#38bdf8", "#a855f7", "#ff1f6b"];
    const tierBars: CategoryBar[] = [...tierMap.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 6)
      .map(([label, value], index) => ({
        label,
        value,
        color: palette[index % palette.length],
      }));

    return {
      confirmedOrders,
      pendingOrders,
      cancelledOrders,
      refundedOrders,
      totalPasses,
      checkedInPasses,
      insideVenue,
      checkInRate,
      confirmRate,
      insideRate,
      tierBars,
    };
  }, [orders]);

  // Unified roster of EVERY person who contributed to or interacted with this event.
  const allContributors = useMemo<ContributorRecord[]>(() => {
    const map = new Map<string, ContributorRecord>();

    function record(input: {
      userId: string | null;
      name: string;
      avatarUrl?: string | null;
      role: string;
      at: string;
    }) {
      const cleanName = input.name.trim();
      if (!cleanName) return;
      const key = input.userId ? `u:${input.userId}` : `n:${cleanName.toLowerCase()}`;
      const existing = map.get(key);
      if (existing) {
        if (!existing.roles.includes(input.role)) existing.roles.push(input.role);
        existing.actionsCount += 1;
        if (!existing.avatarUrl && input.avatarUrl) existing.avatarUrl = input.avatarUrl;
        if (Date.parse(input.at) > Date.parse(existing.lastActionAt)) {
          existing.lastActionAt = input.at;
        }
      } else {
        map.set(key, {
          key,
          userId: input.userId,
          name: cleanName,
          avatarUrl: input.avatarUrl ?? null,
          roles: [input.role],
          actionsCount: 1,
          lastActionAt: input.at,
        });
      }
    }

    if (organiser) {
      record({
        userId: organiser.id,
        name: organiser.name,
        avatarUrl: organiser.avatarUrl,
        role: "Organiser",
        at: event.created_at,
      });
    }

    for (const story of stories) {
      record({
        userId: story.userId,
        name: story.authorName,
        avatarUrl: story.authorAvatarUrl,
        role: "Story Author",
        at: story.createdAt,
      });
    }

    for (const scanner of scanners) {
      record({
        userId: null,
        name: scanner.name || scanner.email,
        role: "Scanner Staff",
        at: scanner.lastLoginAt ?? event.updated_at,
      });
    }

    for (const ci of checkIns) {
      if (ci.staffName) {
        record({
          userId: null,
          name: ci.staffName,
          role: "Scanner Staff",
          at: ci.scannedAt,
        });
      }
    }

    for (const order of orders) {
      record({
        userId: order.userId,
        name: order.userName,
        role: "Ticket Buyer",
        at: order.createdAt,
      });
      for (const pass of order.tickets) {
        if (
          pass.attendeeName &&
          pass.attendeeName.trim().toLowerCase() !== order.userName.trim().toLowerCase()
        ) {
          record({
            userId: null,
            name: pass.attendeeName,
            role: "Attendee",
            at: pass.checkedInAt ?? order.createdAt,
          });
        }
      }
    }

    for (const comment of comments) {
      record({
        userId: comment.userId,
        name: comment.authorName,
        avatarUrl: comment.authorAvatarUrl,
        role: "Commented",
        at: comment.createdAt,
      });
    }

    for (const like of insights.likes) {
      record({
        userId: like.userId,
        name: like.name,
        avatarUrl: like.avatarUrl,
        role: "Liked",
        at: like.createdAt,
      });
    }

    for (const share of insights.shares) {
      record({
        userId: share.sharerId,
        name: share.sharerName,
        avatarUrl: share.sharerAvatarUrl,
        role: "Shared",
        at: share.createdAt,
      });
      if (share.sharedWithType === "USER" && share.sharedWithId) {
        record({
          userId: share.sharedWithId,
          name: share.sharedWithName,
          role: "Received Share",
          at: share.createdAt,
        });
      }
    }

    for (const save of insights.saves) {
      record({
        userId: save.userId,
        name: save.name,
        avatarUrl: save.avatarUrl,
        role: "Saved",
        at: save.createdAt,
      });
    }

    for (const review of insights.reviews) {
      record({
        userId: review.userId,
        name: review.authorName,
        avatarUrl: review.authorAvatarUrl,
        role: "Reviewed",
        at: review.createdAt,
      });
    }

    for (const report of insights.reports) {
      record({
        userId: report.reporterId,
        name: report.reporterName,
        role: "Reported",
        at: report.createdAt,
      });
    }

    return [...map.values()].sort(
      (a, b) => Date.parse(b.lastActionAt) - Date.parse(a.lastActionAt),
    );
  }, [organiser, event, stories, scanners, checkIns, orders, comments, insights]);

  const activeCommentsCount = useMemo(
    () => comments.filter((c) => !c.deletedAt).length,
    [comments],
  );

  const dailySeries = useMemo<SeriesPoint[]>(
    () =>
      insights.daily.map((row) => {
        const formatted = formatShortDate(row.date);
        return {
          key: `${row.date}:${dailyMetric}`,
          label: formatted.short,
          fullLabel: formatted.full,
          value: row[dailyMetric],
        };
      }),
    [insights.daily, dailyMetric],
  );

  const engagementBars = useMemo<CategoryBar[]>(
    () => [
      { label: "Views", value: Math.max(event.views_count, insights.totals.views), color: "var(--primary)" },
      { label: "Likes", value: insights.totals.likes, color: "#ff1f6b" },
      { label: "Comments", value: activeCommentsCount, color: "#38bdf8" },
      { label: "Saves", value: insights.totals.saves, color: "#a855f7" },
      { label: "Shares", value: insights.totals.shares, color: "var(--success)" },
      { label: "Ticket Orders", value: orders.length, color: "#f59e0b" },
    ],
    [event.views_count, insights.totals, activeCommentsCount, orders.length],
  );

  const needle = query.trim().toLowerCase();

  const filteredContributors = useMemo(
    () =>
      needle
        ? allContributors.filter((c) =>
            [c.name, ...c.roles].some((v) => v.toLowerCase().includes(needle)),
          )
        : allContributors,
    [allContributors, needle],
  );

  const filteredComments = useMemo(
    () =>
      needle
        ? comments.filter((c) =>
            [c.authorName, c.body].some((v) => v?.toLowerCase().includes(needle)),
          )
        : comments,
    [comments, needle],
  );

  const filteredLikes = useMemo(
    () =>
      needle
        ? insights.likes.filter((l) =>
            [l.name, l.username].some((v) => v?.toLowerCase().includes(needle)),
          )
        : insights.likes,
    [insights.likes, needle],
  );

  const filteredShares = useMemo(
    () =>
      needle
        ? insights.shares.filter((s) =>
            [s.sharerName, s.sharedWithName, s.source].some((v) =>
              v?.toLowerCase().includes(needle),
            ),
          )
        : insights.shares,
    [insights.shares, needle],
  );

  const filteredSaves = useMemo(
    () =>
      needle
        ? insights.saves.filter((s) =>
            [s.name, s.username].some((v) => v?.toLowerCase().includes(needle)),
          )
        : insights.saves,
    [insights.saves, needle],
  );

  const filteredOrders = useMemo(
    () =>
      needle
        ? orders.filter((o) =>
            [
              o.reference,
              o.userName,
              o.tierName,
              o.status,
              ...o.tickets.map((t) => t.attendeeName),
            ].some((v) => v?.toLowerCase().includes(needle)),
          )
        : orders,
    [orders, needle],
  );

  const storiesAndStaffRows = useMemo(() => {
    const storyItems = stories.map((s) => ({
      kind: "story" as const,
      id: `story:${s.id}`,
      userId: s.userId,
      name: s.authorName,
      avatarUrl: s.authorAvatarUrl,
      summary: s.caption || `${s.mediaType} story`,
      meta: `${fmtNumber(s.viewsCount)} views`,
      status: s.isExpired ? "EXPIRED" : "ACTIVE",
      at: s.createdAt,
    }));
    const staffItems = scanners.map((sc) => ({
      kind: "scanner" as const,
      id: `scan:${sc.id}`,
      userId: null as string | null,
      name: sc.name || sc.email,
      avatarUrl: null as string | null,
      summary: `Gate scanner (${sc.email})`,
      meta: `${fmtNumber(sc.scansCount)} scans`,
      status: sc.status,
      at: sc.lastLoginAt ?? event.updated_at,
    }));
    const checkInItems = checkIns.map((ci) => ({
      kind: "checkin" as const,
      id: `ci:${ci.id}`,
      userId: null as string | null,
      name: ci.staffName,
      avatarUrl: null as string | null,
      summary: `Scanned ${ci.ticketCode ?? "pass"} at ${ci.gateName}`,
      meta: ci.action,
      status: "CONFIRMED",
      at: ci.scannedAt,
    }));
    const combined = [...storyItems, ...staffItems, ...checkInItems].sort(
      (a, b) => Date.parse(b.at) - Date.parse(a.at),
    );
    if (!needle) return combined;
    return combined.filter((row) =>
      [row.name, row.summary, row.meta, row.status].some((v) =>
        v?.toLowerCase().includes(needle),
      ),
    );
  }, [stories, scanners, checkIns, event.updated_at, needle]);

  const feedbackItems = useMemo(() => {
    const reviewRows = insights.reviews.map((r) => ({
      kind: "review" as const,
      id: `rev:${r.id}`,
      userId: r.userId,
      name: r.authorName,
      avatarUrl: r.authorAvatarUrl,
      summary: `${r.rating} / 5 stars`,
      detail: r.comment || "Rated without written comment",
      status: "PUBLISHED",
      createdAt: r.createdAt,
    }));
    const reportRows = insights.reports.map((r) => ({
      kind: "report" as const,
      id: `rep:${r.id}`,
      userId: r.reporterId,
      name: r.reporterName,
      avatarUrl: null as string | null,
      summary: r.reason,
      detail: r.details || "Reported event",
      status: r.status,
      createdAt: r.createdAt,
    }));
    const combined = [...reportRows, ...reviewRows].sort(
      (a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt),
    );
    if (!needle) return combined;
    return combined.filter((row) =>
      [row.name, row.summary, row.detail, row.status].some((v) =>
        v?.toLowerCase().includes(needle),
      ),
    );
  }, [insights.reviews, insights.reports, needle]);

  const activeListLength =
    tab === "contributors"
      ? filteredContributors.length
      : tab === "comments"
        ? filteredComments.length
        : tab === "likes"
          ? filteredLikes.length
          : tab === "shares"
            ? filteredShares.length
            : tab === "saves"
              ? filteredSaves.length
              : tab === "orders"
                ? filteredOrders.length
                : tab === "stories_staff"
                  ? storiesAndStaffRows.length
                  : feedbackItems.length;

  const totalPages = Math.max(1, Math.ceil(activeListLength / PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  const startIdx = (currentPage - 1) * PAGE_SIZE;

  function switchTab(next: ActivityTab) {
    setTab(next);
    setPage(1);
    setQuery("");
  }

  function changeStatus(nextStatus: "published" | "draft" | "paused" | "cancelled") {
    startTransition(async () => {
      const res = await updateEventStatusAction(
        event.id,
        nextStatus,
        reason.trim() || `Status updated to ${nextStatus} by admin`,
      );
      setNotice(res);
      if (res.ok) {
        setReason("");
        router.refresh();
      }
    });
  }

  function removeEvent() {
    startTransition(async () => {
      const res = await deleteEventAction(
        event.id,
        reason.trim() || "Removed by administrator",
      );
      setNotice(res);
      setConfirmDelete(false);
      if (res.ok) {
        router.push("/eventis/events");
        router.refresh();
      }
    });
  }

  function removeComment(commentId: string) {
    startTransition(async () => {
      const res = await deleteEventCommentAction(
        event.id,
        commentId,
        "Removed by moderator",
      );
      setNotice(res);
      if (res.ok) {
        setComments((prev) =>
          prev.map((c) => (c.id === commentId ? { ...c, deletedAt: new Date().toISOString() } : c)),
        );
      }
    });
  }

  const activityTabs: { id: ActivityTab; label: string; count: number }[] = [
    { id: "contributors", label: "All Contributors", count: allContributors.length },
    { id: "comments", label: "Comments", count: comments.length },
    { id: "likes", label: "Likes", count: insights.totals.likes },
    { id: "shares", label: "Shares", count: insights.totals.shares },
    { id: "saves", label: "Saves", count: insights.totals.saves },
    { id: "orders", label: "Ticket Orders", count: orders.length },
    {
      id: "stories_staff",
      label: "Stories & Gate Staff",
      count: stories.length + scanners.length + checkIns.length,
    },
    {
      id: "feedback",
      label: "Reviews & Reports",
      count: insights.reviews.length + insights.reports.length,
    },
  ];

  const dailyMetricConfig: Record<DailyMetric, { label: string; unit: string; color: string }> = {
    views: { label: "Views", unit: "views", color: "var(--primary)" },
    impressions: { label: "Impressions", unit: "impressions", color: "#38bdf8" },
    clicks: { label: "Clicks", unit: "clicks", color: "var(--success)" },
    saves: { label: "Saves", unit: "saves", color: "#a855f7" },
    shares: { label: "Shares", unit: "shares", color: "#ff1f6b" },
  };

  return (
    <div className="space-y-6">
      {/* Top Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          href="/eventis/events"
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-muted-foreground transition-colors hover:text-foreground"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden />
          <span>Back to Events</span>
        </Link>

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

      {notice ? (
        <div
          role="status"
          className={cn(
            "glass-panel flex items-center justify-between gap-3 rounded-2xl border px-4 py-3 text-sm font-medium",
            notice.ok
              ? "border-success/35 bg-success-soft/60 text-success"
              : "border-destructive/35 bg-destructive-soft/60 text-destructive",
          )}
        >
          <span className="flex items-center gap-2">
            {notice.ok ? (
              <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden />
            ) : (
              <ShieldAlert className="h-4 w-4 shrink-0" aria-hidden />
            )}
            {notice.message}
          </span>
          <button
            type="button"
            className="text-xs font-semibold underline"
            onClick={() => setNotice(null)}
          >
            Dismiss
          </button>
        </div>
      ) : null}

      {/* Visual Cover Hero Card */}
      <Card className="overflow-hidden">
        <div className="relative min-h-[190px] w-full overflow-hidden border-b border-border/70 bg-gradient-to-br from-primary/20 via-surface to-card">
          {event.cover_image && !coverFailed ? (
            // eslint-disable-next-line @next/next/no-img-element -- arbitrary remote event cover URL
            <img
              src={event.cover_image}
              alt={event.title}
              onError={() => setCoverFailed(true)}
              className="absolute inset-0 h-full w-full object-cover opacity-35"
            />
          ) : null}
          <div className="absolute inset-0 bg-gradient-to-t from-card via-card/75 to-transparent" />

          <div className="relative flex flex-col justify-end gap-4 p-5 pt-14 sm:flex-row sm:items-end sm:justify-between sm:p-6 sm:pt-16">
            <div className="min-w-0 space-y-2">
              <div className="flex flex-wrap items-center gap-2">
                <EventStatusBadge status={event.status} />
                {event.category ? <Badge tone="info">{event.category}</Badge> : null}
                {insights.totals.ratingAvg > 0 ? (
                  <Badge tone="warning">
                    ★ {insights.totals.ratingAvg.toFixed(1)} ({insights.totals.reviews})
                  </Badge>
                ) : null}
              </div>
              <h1 className="text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
                {event.title}
              </h1>
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs font-medium text-muted-foreground">
                <span className="inline-flex items-center gap-1.5">
                  <CalendarDays className="h-3.5 w-3.5 text-primary" aria-hidden />
                  {fmtDate(event.start_date)}
                </span>
                {event.time ? (
                  <span className="inline-flex items-center gap-1.5">
                    <Clock className="h-3.5 w-3.5 text-primary" aria-hidden />
                    {event.time}
                  </span>
                ) : null}
                {event.location ? (
                  <span className="inline-flex items-center gap-1.5">
                    <MapPin className="h-3.5 w-3.5 text-primary" aria-hidden />
                    {event.location}
                  </span>
                ) : null}
              </div>
            </div>

            {organiser ? (
              <Link
                href={`/eventis/users/${organiser.id}`}
                className="glass-panel inline-flex shrink-0 items-center gap-2.5 self-start rounded-full border py-1.5 pl-1.5 pr-3.5 transition-colors hover:border-primary/45 sm:self-auto"
              >
                <Avatar name={organiser.name} src={organiser.avatarUrl} className="h-8 w-8" />
                <div className="min-w-0 text-left leading-tight">
                  <p className="max-w-[160px] truncate text-xs font-semibold text-foreground">
                    {organiser.name}
                  </p>
                  <p className="text-[10.5px] text-muted-foreground">Organiser</p>
                </div>
                <ArrowUpRight className="h-3.5 w-3.5 text-primary" aria-hidden />
              </Link>
            ) : null}
          </div>
        </div>

        {/* 6 Complete Engagement KPIs */}
        <div className="grid grid-cols-2 gap-3 p-5 sm:grid-cols-3 xl:grid-cols-6">
          <div className="rounded-xl border border-border/70 bg-surface/55 p-3">
            <div className="flex items-center justify-between text-xs text-muted-foreground">
              <span>Views</span>
              <Eye className="h-3.5 w-3.5 text-primary" aria-hidden />
            </div>
            <p className="mt-1.5 text-xl font-bold tabular-nums text-foreground">
              {fmtNumber(Math.max(event.views_count, insights.totals.views))}
            </p>
          </div>

          <button
            type="button"
            onClick={() => switchTab("likes")}
            className="rounded-xl border border-border/70 bg-surface/55 p-3 text-left transition-colors hover:border-primary/45"
          >
            <div className="flex items-center justify-between text-xs text-muted-foreground">
              <span>Likes</span>
              <Heart className="h-3.5 w-3.5 text-[#ff1f6b]" aria-hidden />
            </div>
            <p className="mt-1.5 text-xl font-bold tabular-nums text-foreground">
              {fmtNumber(insights.totals.likes)}
            </p>
          </button>

          <button
            type="button"
            onClick={() => switchTab("comments")}
            className="rounded-xl border border-border/70 bg-surface/55 p-3 text-left transition-colors hover:border-primary/45"
          >
            <div className="flex items-center justify-between text-xs text-muted-foreground">
              <span>Comments</span>
              <MessageSquare className="h-3.5 w-3.5 text-[#38bdf8]" aria-hidden />
            </div>
            <p className="mt-1.5 text-xl font-bold tabular-nums text-foreground">
              {fmtNumber(activeCommentsCount)}
            </p>
          </button>

          <button
            type="button"
            onClick={() => switchTab("shares")}
            className="rounded-xl border border-border/70 bg-surface/55 p-3 text-left transition-colors hover:border-primary/45"
          >
            <div className="flex items-center justify-between text-xs text-muted-foreground">
              <span>Shares</span>
              <Share2 className="h-3.5 w-3.5 text-success" aria-hidden />
            </div>
            <p className="mt-1.5 text-xl font-bold tabular-nums text-foreground">
              {fmtNumber(insights.totals.shares)}
            </p>
          </button>

          <button
            type="button"
            onClick={() => switchTab("saves")}
            className="rounded-xl border border-border/70 bg-surface/55 p-3 text-left transition-colors hover:border-primary/45"
          >
            <div className="flex items-center justify-between text-xs text-muted-foreground">
              <span>Saves</span>
              <Bookmark className="h-3.5 w-3.5 text-[#a855f7]" aria-hidden />
            </div>
            <p className="mt-1.5 text-xl font-bold tabular-nums text-foreground">
              {fmtNumber(insights.totals.saves)}
            </p>
          </button>

          <button
            type="button"
            onClick={() => switchTab("contributors")}
            className="rounded-xl border border-border/70 bg-surface/55 p-3 text-left transition-colors hover:border-primary/45"
          >
            <div className="flex items-center justify-between text-xs text-muted-foreground">
              <span>Contributors</span>
              <Users className="h-3.5 w-3.5 text-primary" aria-hidden />
            </div>
            <p className="mt-1.5 text-xl font-bold tabular-nums text-foreground">
              {fmtNumber(allContributors.length)}
            </p>
            <p className="mt-0.5 text-[10.5px] text-muted-foreground">
              {fmtNumber(orders.length)} orders
            </p>
          </button>
        </div>
      </Card>

      {/* Event Insights Visuals Row */}
      <section className="grid gap-4 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          {dailySeries.length > 0 ? (
            <>
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-5 py-4">
                <div>
                  <h2 className="text-[15px] font-semibold tracking-tight text-foreground">
                    Daily Event Insights
                  </h2>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    Daily {dailyMetricConfig[dailyMetric].label.toLowerCase()} trend for this event
                  </p>
                </div>
                <div
                  role="tablist"
                  aria-label="Select insight metric"
                  className="inline-flex flex-wrap rounded-xl border border-border bg-surface p-0.5"
                >
                  {(["views", "impressions", "clicks", "saves", "shares"] as DailyMetric[]).map(
                    (key) => (
                      <button
                        key={key}
                        type="button"
                        role="tab"
                        aria-selected={dailyMetric === key}
                        onClick={() => setDailyMetric(key)}
                        className={cn(
                          "rounded-lg px-2.5 py-1 text-xs font-semibold transition-colors",
                          dailyMetric === key
                            ? "bg-card text-foreground shadow-sm"
                            : "text-muted-foreground hover:text-foreground",
                        )}
                      >
                        {dailyMetricConfig[key].label}
                      </button>
                    ),
                  )}
                </div>
              </div>
              <div className="p-5">
                <AreaTrendChart
                  series={dailySeries}
                  accentColor={dailyMetricConfig[dailyMetric].color}
                  unitLabel={dailyMetricConfig[dailyMetric].unit}
                  ariaLabel={`Daily ${dailyMetric} for ${event.title}`}
                />
              </div>
            </>
          ) : (
            <>
              <CardHeader
                title="Engagement Breakdown"
                description="Combined reach, interactions, shares, saves, and ticket orders"
              />
              <div className="p-5">
                <HorizontalBarChart
                  items={engagementBars}
                  emptyLabel="No engagement recorded for this event yet."
                />
              </div>
            </>
          )}
        </Card>

        <Card>
          <CardHeader
            title="Check-In & Order Health"
            description="Gate attendance and booking conversion"
          />
          <div className="p-5">
            <SemiCircleGauge
              percentage={metrics.checkInRate}
              label="Gate check-in rate"
              sublabel="Checked in"
              metrics={[
                {
                  label: "Order confirmation rate",
                  value: metrics.confirmRate,
                  color: "var(--success)",
                },
                {
                  label: "Currently inside venue",
                  value: metrics.insideRate,
                  color: "#38bdf8",
                },
              ]}
            />
          </div>
        </Card>
      </section>

      {/* Secondary Visuals + Event Details / Moderation */}
      <section className="grid gap-4 lg:grid-cols-3">
        <Card>
          <CardHeader title="Tickets by Tier" description="Pass quantities booked per tier" />
          <div className="p-5">
            <HorizontalBarChart
              items={metrics.tierBars}
              emptyLabel="No ticket tiers booked yet."
            />
          </div>
        </Card>

        <Card>
          <CardHeader title="Order Status Mix" description="Order breakdown for this event" />
          <div className="p-5">
            <InteractiveDonutChart
              centerLabel="orders"
              ariaLabel="Event order statuses"
              slices={[
                { label: "Confirmed", value: metrics.confirmedOrders, color: "var(--success)" },
                { label: "Pending", value: metrics.pendingOrders, color: "var(--primary)" },
                { label: "Refunded", value: metrics.refundedOrders, color: "#38bdf8" },
                { label: "Cancelled", value: metrics.cancelledOrders, color: "var(--destructive)" },
              ]}
            />
          </div>
        </Card>

        <Card>
          <CardHeader title="Event Info & Moderation" description="Schedule, stories, and controls" />
          <div className="space-y-4 p-5">
            <dl className="grid grid-cols-[96px_1fr] gap-x-3 gap-y-2 text-xs">
              <DetailRow label="Created" value={fmtDateTime(event.created_at)} />
              <DetailRow label="Updated" value={fmtDateTime(event.updated_at)} />
              <DetailRow
                label="Stories"
                value={`${stories.length} linked (${fmtNumber(storyViews)} views)`}
              />
              {insights.totals.impressions > 0 ? (
                <DetailRow label="Impressions" value={fmtNumber(insights.totals.impressions)} />
              ) : null}
              {insights.totals.clicks > 0 ? (
                <DetailRow label="Clicks" value={fmtNumber(insights.totals.clicks)} />
              ) : null}
              {event.description ? <DetailRow label="About" value={event.description} /> : null}
            </dl>

            {canManage ? (
              <div className="space-y-2.5 border-t border-border/70 pt-4">
                <Input
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder="Optional moderation reason…"
                  maxLength={500}
                />
                <div className="flex flex-wrap gap-2">
                  {event.status !== "published" ? (
                    <Button
                      size="sm"
                      variant="success"
                      disabled={pending}
                      onClick={() => changeStatus("published")}
                    >
                      Publish
                    </Button>
                  ) : null}
                  {event.status === "published" ? (
                    <Button
                      size="sm"
                      variant="secondary"
                      disabled={pending}
                      onClick={() => changeStatus("paused")}
                    >
                      Pause
                    </Button>
                  ) : null}
                  {event.status !== "cancelled" ? (
                    <Button
                      size="sm"
                      variant="secondary"
                      disabled={pending}
                      onClick={() => changeStatus("cancelled")}
                    >
                      Cancel
                    </Button>
                  ) : null}
                  <Button
                    size="sm"
                    variant="destructive"
                    disabled={pending}
                    onClick={() => setConfirmDelete(true)}
                  >
                    <Trash2 className="h-3.5 w-3.5" /> Delete
                  </Button>
                </div>
              </div>
            ) : null}
          </div>
        </Card>
      </section>

      {/* Unified Tabbed All Event Actions & People Table */}
      <Card className="overflow-hidden">
        <div className="space-y-3.5 border-b border-border/80 p-4 sm:p-5">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <div>
              <h2 className="text-[15px] font-semibold tracking-tight text-foreground">
                Event Contributors &amp; Engagement
              </h2>
              <p className="mt-0.5 text-xs text-muted-foreground">
                Every person who organized, liked, commented, shared, saved, booked, scanned, posted stories, or reviewed this event.
              </p>
            </div>

            <div className="relative w-full lg:max-w-xs">
              <Search
                className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
                aria-hidden
              />
              <input
                type="text"
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setPage(1);
                }}
                placeholder="Filter by name, role, or detail…"
                aria-label="Filter event engagement"
                className="h-9 w-full rounded-full border border-border bg-input pl-9 pr-8 text-xs text-foreground placeholder:text-muted-foreground outline-none transition-colors focus:border-primary/70 focus:outline-none"
              />
              {query ? (
                <button
                  type="button"
                  onClick={() => {
                    setQuery("");
                    setPage(1);
                  }}
                  aria-label="Clear filter"
                  className="absolute right-2 top-1/2 -translate-y-1/2 rounded-full p-1 text-muted-foreground hover:bg-muted hover:text-foreground"
                >
                  <X className="h-3 w-3" aria-hidden />
                </button>
              ) : null}
            </div>
          </div>

          <div
            role="tablist"
            aria-label="Event engagement tabs"
            className="flex flex-wrap items-center gap-1.5"
          >
            {activityTabs.map((item) => {
              const active = tab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => switchTab(item.id)}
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
                    {fmtNumber(item.count)}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* All Contributors Tab */}
        {tab === "contributors" ? (
          filteredContributors.length === 0 ? (
            <div className="p-10">
              <EmptyState title="No contributors found" />
            </div>
          ) : (
            <Table>
              <thead>
                <tr>
                  <Th>Person</Th>
                  <Th>Contributions</Th>
                  <Th className="text-right">Actions</Th>
                  <Th>Latest Activity</Th>
                  <Th className="text-right">Action</Th>
                </tr>
              </thead>
              <tbody>
                {filteredContributors.slice(startIdx, startIdx + PAGE_SIZE).map((person) => (
                  <tr key={person.key}>
                    <Td>
                      <div className="flex items-center gap-2.5">
                        <Avatar
                          name={person.name}
                          src={person.avatarUrl}
                          className="h-8 w-8 text-[11px]"
                        />
                        {person.userId ? (
                          <Link
                            href={`/eventis/users/${person.userId}`}
                            className="font-semibold text-foreground hover:text-primary hover:underline"
                          >
                            {person.name}
                          </Link>
                        ) : (
                          <span className="font-semibold text-foreground">{person.name}</span>
                        )}
                      </div>
                    </Td>
                    <Td>
                      <div className="flex flex-wrap gap-1">
                        {person.roles.map((roleLabel) => (
                          <Badge key={roleLabel} tone={roleBadgeTone(roleLabel)}>
                            {roleLabel}
                          </Badge>
                        ))}
                      </div>
                    </Td>
                    <Td className="text-right text-xs font-semibold tabular-nums text-foreground">
                      {fmtNumber(person.actionsCount)}
                    </Td>
                    <Td className="whitespace-nowrap text-xs text-muted-foreground">
                      {fmtDateTime(person.lastActionAt)}
                    </Td>
                    <Td className="text-right">
                      {person.userId ? (
                        <Link
                          href={`/eventis/users/${person.userId}`}
                          className="inline-flex items-center gap-1 rounded-full border border-border/80 bg-surface/70 px-3 py-1 text-xs font-semibold text-foreground hover:border-primary/45 hover:text-primary"
                        >
                          <span>View</span>
                        </Link>
                      ) : (
                        <span className="text-xs text-muted-foreground">—</span>
                      )}
                    </Td>
                  </tr>
                ))}
              </tbody>
            </Table>
          )
        ) : null}

        {/* Comments Tab */}
        {tab === "comments" ? (
          filteredComments.length === 0 ? (
            <div className="p-10">
              <EmptyState title="No comments on this event" />
            </div>
          ) : (
            <Table>
              <thead>
                <tr>
                  <Th>Commenter</Th>
                  <Th>Comment</Th>
                  <Th>Posted</Th>
                  <Th>Status</Th>
                  <Th className="text-right">Action</Th>
                </tr>
              </thead>
              <tbody>
                {filteredComments.slice(startIdx, startIdx + PAGE_SIZE).map((comment) => (
                  <tr key={comment.id}>
                    <Td>
                      <div className="flex items-center gap-2.5">
                        <Avatar
                          name={comment.authorName}
                          src={comment.authorAvatarUrl}
                          className="h-8 w-8 text-[11px]"
                        />
                        <Link
                          href={`/eventis/users/${comment.userId}`}
                          className="max-w-[160px] truncate text-xs font-semibold text-primary hover:underline"
                        >
                          {comment.authorName}
                        </Link>
                      </div>
                    </Td>
                    <Td className="max-w-[360px]">
                      <p
                        className={cn(
                          "text-xs leading-relaxed",
                          comment.deletedAt
                            ? "italic text-muted-foreground line-through"
                            : "text-foreground",
                        )}
                      >
                        {comment.body}
                      </p>
                    </Td>
                    <Td className="whitespace-nowrap text-xs text-muted-foreground">
                      {fmtDateTime(comment.createdAt)}
                    </Td>
                    <Td>
                      <Badge tone={comment.deletedAt ? "danger" : "success"} dot>
                        {comment.deletedAt ? "Removed" : "Visible"}
                      </Badge>
                    </Td>
                    <Td className="text-right">
                      <div className="inline-flex items-center justify-end gap-1.5">
                        <Link
                          href={`/eventis/users/${comment.userId}`}
                          className="inline-flex items-center gap-1 rounded-full border border-border/80 bg-surface/70 px-2.5 py-1 text-xs font-semibold text-foreground hover:border-primary/45 hover:text-primary"
                        >
                          <span>Profile</span>
                          <ArrowUpRight className="h-3 w-3" aria-hidden />
                        </Link>
                        {canManage && !comment.deletedAt ? (
                          <button
                            type="button"
                            disabled={pending}
                            onClick={() => removeComment(comment.id)}
                            className="inline-flex items-center gap-1 rounded-full border border-destructive/30 bg-destructive-soft/50 px-2.5 py-1 text-xs font-semibold text-destructive hover:bg-destructive-soft disabled:opacity-50"
                          >
                            Remove
                          </button>
                        ) : null}
                      </div>
                    </Td>
                  </tr>
                ))}
              </tbody>
            </Table>
          )
        ) : null}

        {/* Likes Tab */}
        {tab === "likes" ? (
          filteredLikes.length === 0 ? (
            <div className="p-10">
              <EmptyState title="No likes on this event yet" />
            </div>
          ) : (
            <Table>
              <thead>
                <tr>
                  <Th>User</Th>
                  <Th>Username</Th>
                  <Th>Liked On</Th>
                  <Th className="text-right">Action</Th>
                </tr>
              </thead>
              <tbody>
                {filteredLikes.slice(startIdx, startIdx + PAGE_SIZE).map((like) => (
                  <tr key={like.id}>
                    <Td>
                      <div className="flex items-center gap-2.5">
                        <Avatar
                          name={like.name}
                          src={like.avatarUrl}
                          className="h-8 w-8 text-[11px]"
                        />
                        <Link
                          href={`/eventis/users/${like.userId}`}
                          className="font-semibold text-foreground hover:text-primary hover:underline"
                        >
                          {like.name}
                        </Link>
                      </div>
                    </Td>
                    <Td className="text-xs text-muted-foreground">
                      {like.username ? `@${like.username}` : "—"}
                    </Td>
                    <Td className="whitespace-nowrap text-xs text-muted-foreground">
                      {fmtDateTime(like.createdAt)}
                    </Td>
                    <Td className="text-right">
                      <Link
                        href={`/eventis/users/${like.userId}`}
                        className="inline-flex items-center gap-1 rounded-full border border-border/80 bg-surface/70 px-3 py-1 text-xs font-semibold text-foreground hover:border-primary/45 hover:text-primary"
                      >
                        <span>View</span>
                      </Link>
                    </Td>
                  </tr>
                ))}
              </tbody>
            </Table>
          )
        ) : null}

        {/* Shares Tab (Sharer + Who They Shared To!) */}
        {tab === "shares" ? (
          filteredShares.length === 0 ? (
            <div className="p-10">
              <EmptyState
                title="No shares recorded yet"
                description={
                  insights.fullInsightsAvailable
                    ? "In-app chat shares (sharer and recipient) and external shares appear here."
                    : "Deploy the latest Eventis API build to enable detailed sharer and recipient tracking."
                }
              />
            </div>
          ) : (
            <Table>
              <thead>
                <tr>
                  <Th>Shared By</Th>
                  <Th>Shared With</Th>
                  <Th>Channel</Th>
                  <Th>When</Th>
                </tr>
              </thead>
              <tbody>
                {filteredShares.slice(startIdx, startIdx + PAGE_SIZE).map((share) => (
                  <tr key={share.id}>
                    <Td>
                      <div className="flex items-center gap-2.5">
                        <Avatar
                          name={share.sharerName}
                          src={share.sharerAvatarUrl}
                          className="h-8 w-8 text-[11px]"
                        />
                        {share.sharerId ? (
                          <Link
                            href={`/eventis/users/${share.sharerId}`}
                            className="font-semibold text-primary hover:underline"
                          >
                            {share.sharerName}
                          </Link>
                        ) : (
                          <span className="text-xs text-muted-foreground">{share.sharerName}</span>
                        )}
                      </div>
                    </Td>
                    <Td>
                      <div className="flex items-center gap-2 text-xs">
                        <ArrowRight className="h-3.5 w-3.5 shrink-0 text-muted-foreground" aria-hidden />
                        {share.sharedWithType === "USER" && share.sharedWithId ? (
                          <Link
                            href={`/eventis/users/${share.sharedWithId}`}
                            className="font-semibold text-foreground hover:text-primary hover:underline"
                          >
                            {share.sharedWithName}
                          </Link>
                        ) : share.sharedWithType === "GROUP" ? (
                          <span className="inline-flex items-center gap-1.5 font-semibold text-foreground">
                            <Users className="h-3.5 w-3.5 text-primary" aria-hidden />
                            {share.sharedWithName}
                          </span>
                        ) : (
                          <span className="text-muted-foreground">{share.sharedWithName}</span>
                        )}
                      </div>
                    </Td>
                    <Td>
                      <Badge
                        tone={
                          share.channel === "DIRECT_CHAT"
                            ? "info"
                            : share.channel === "GROUP_CHAT"
                              ? "success"
                              : "neutral"
                        }
                      >
                        {share.channel === "DIRECT_CHAT"
                          ? "Direct chat"
                          : share.channel === "GROUP_CHAT"
                            ? "Group chat"
                            : "External"}
                      </Badge>
                    </Td>
                    <Td className="whitespace-nowrap text-xs text-muted-foreground">
                      {fmtDateTime(share.createdAt)}
                    </Td>
                  </tr>
                ))}
              </tbody>
            </Table>
          )
        ) : null}

        {/* Saves Tab */}
        {tab === "saves" ? (
          filteredSaves.length === 0 ? (
            <div className="p-10">
              <EmptyState
                title="No saves recorded yet"
                description={
                  insights.fullInsightsAvailable
                    ? "Users who bookmarked this event will appear here."
                    : "Deploy the latest Eventis API build to view individual users who saved this event."
                }
              />
            </div>
          ) : (
            <Table>
              <thead>
                <tr>
                  <Th>User</Th>
                  <Th>Username</Th>
                  <Th>Saved On</Th>
                  <Th className="text-right">Action</Th>
                </tr>
              </thead>
              <tbody>
                {filteredSaves.slice(startIdx, startIdx + PAGE_SIZE).map((save) => (
                  <tr key={save.userId}>
                    <Td>
                      <div className="flex items-center gap-2.5">
                        <Avatar
                          name={save.name}
                          src={save.avatarUrl}
                          className="h-8 w-8 text-[11px]"
                        />
                        <Link
                          href={`/eventis/users/${save.userId}`}
                          className="font-semibold text-foreground hover:text-primary hover:underline"
                        >
                          {save.name}
                        </Link>
                      </div>
                    </Td>
                    <Td className="text-xs text-muted-foreground">
                      {save.username ? `@${save.username}` : "—"}
                    </Td>
                    <Td className="whitespace-nowrap text-xs text-muted-foreground">
                      {fmtDateTime(save.createdAt)}
                    </Td>
                    <Td className="text-right">
                      <Link
                        href={`/eventis/users/${save.userId}`}
                        className="inline-flex items-center gap-1 rounded-full border border-border/80 bg-surface/70 px-3 py-1 text-xs font-semibold text-foreground hover:border-primary/45 hover:text-primary"
                      >
                        <span>View</span>
                      </Link>
                    </Td>
                  </tr>
                ))}
              </tbody>
            </Table>
          )
        ) : null}

        {/* Ticket Orders Tab */}
        {tab === "orders" ? (
          filteredOrders.length === 0 ? (
            <div className="p-10">
              <EmptyState title="No ticket orders yet" />
            </div>
          ) : (
            <Table>
              <thead>
                <tr>
                  <Th>Order</Th>
                  <Th>Buyer &amp; Attendees</Th>
                  <Th>Tier</Th>
                  <Th>Check-In</Th>
                  <Th>Status</Th>
                  <Th>Booked</Th>
                </tr>
              </thead>
              <tbody>
                {filteredOrders.slice(startIdx, startIdx + PAGE_SIZE).map((ord) => {
                  const checkedIn = ord.tickets.filter((t) => t.status === "CHECKED_IN").length;
                  const total = ord.tickets.length || ord.quantity;
                  const otherAttendees = [
                    ...new Set(
                      ord.tickets
                        .map((t) => t.attendeeName?.trim())
                        .filter(
                          (name): name is string =>
                            Boolean(name) &&
                            name.toLowerCase() !== ord.userName.trim().toLowerCase(),
                        ),
                    ),
                  ];
                  return (
                    <tr key={ord.id}>
                      <Td className="font-mono text-xs font-semibold text-foreground">
                        {ord.reference}
                      </Td>
                      <Td>
                        <Link
                          href={`/eventis/users/${ord.userId}`}
                          className="text-xs font-semibold text-primary hover:underline"
                        >
                          {ord.userName}
                        </Link>
                        {otherAttendees.length > 0 ? (
                          <p className="mt-0.5 text-[11px] text-muted-foreground">
                            Passes: {otherAttendees.join(", ")}
                          </p>
                        ) : null}
                      </Td>
                      <Td className="text-xs text-muted-foreground">
                        {ord.tierName} × {ord.quantity}
                      </Td>
                      <Td className="text-xs tabular-nums text-muted-foreground">
                        {checkedIn} / {total}
                      </Td>
                      <Td>
                        <Badge tone={orderTone(ord.status)} dot>
                          {formatStatusLabel(ord.status)}
                        </Badge>
                      </Td>
                      <Td className="whitespace-nowrap text-xs text-muted-foreground">
                        {fmtDateTime(ord.createdAt)}
                      </Td>
                    </tr>
                  );
                })}
              </tbody>
            </Table>
          )
        ) : null}

        {/* Stories & Gate Staff Tab */}
        {tab === "stories_staff" ? (
          storiesAndStaffRows.length === 0 ? (
            <div className="p-10">
              <EmptyState title="No linked stories or gate scanner activity yet" />
            </div>
          ) : (
            <Table>
              <thead>
                <tr>
                  <Th>Type</Th>
                  <Th>Person</Th>
                  <Th>Details</Th>
                  <Th>Activity</Th>
                  <Th>Status</Th>
                  <Th>When</Th>
                </tr>
              </thead>
              <tbody>
                {storiesAndStaffRows.slice(startIdx, startIdx + PAGE_SIZE).map((row) => (
                  <tr key={row.id}>
                    <Td>
                      <Badge
                        tone={
                          row.kind === "story"
                            ? "info"
                            : row.kind === "scanner"
                              ? "warning"
                              : "success"
                        }
                      >
                        {row.kind === "story" ? (
                          <span className="inline-flex items-center gap-1">
                            <Sparkles className="h-3 w-3" aria-hidden /> Story
                          </span>
                        ) : row.kind === "scanner" ? (
                          <span className="inline-flex items-center gap-1">
                            <ScanLine className="h-3 w-3" aria-hidden /> Gate Staff
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1">
                            <CheckCircle2 className="h-3 w-3" aria-hidden /> Check-In
                          </span>
                        )}
                      </Badge>
                    </Td>
                    <Td>
                      <div className="flex items-center gap-2">
                        <Avatar
                          name={row.name}
                          src={row.avatarUrl}
                          className="h-7 w-7 text-[10px]"
                        />
                        {row.userId ? (
                          <Link
                            href={`/eventis/users/${row.userId}`}
                            className="text-xs font-semibold text-primary hover:underline"
                          >
                            {row.name}
                          </Link>
                        ) : (
                          <span className="text-xs font-semibold text-foreground">{row.name}</span>
                        )}
                      </div>
                    </Td>
                    <Td className="max-w-[260px] truncate text-xs text-foreground">
                      {row.summary}
                    </Td>
                    <Td className="text-xs text-muted-foreground">{row.meta}</Td>
                    <Td>
                      <Badge tone={orderTone(row.status)} dot>
                        {formatStatusLabel(row.status)}
                      </Badge>
                    </Td>
                    <Td className="whitespace-nowrap text-xs text-muted-foreground">
                      {fmtDateTime(row.at)}
                    </Td>
                  </tr>
                ))}
              </tbody>
            </Table>
          )
        ) : null}

        {/* Reviews & Reports Tab */}
        {tab === "feedback" ? (
          feedbackItems.length === 0 ? (
            <div className="p-10">
              <EmptyState title="No reviews or reports for this event" />
            </div>
          ) : (
            <Table>
              <thead>
                <tr>
                  <Th>Type</Th>
                  <Th>User</Th>
                  <Th>Summary &amp; Details</Th>
                  <Th>Status</Th>
                  <Th>When</Th>
                </tr>
              </thead>
              <tbody>
                {feedbackItems.slice(startIdx, startIdx + PAGE_SIZE).map((row) => (
                  <tr key={row.id}>
                    <Td>
                      <Badge tone={row.kind === "report" ? "danger" : "warning"}>
                        {row.kind === "report" ? (
                          <span className="inline-flex items-center gap-1">
                            <Flag className="h-3 w-3" aria-hidden /> Report
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1">
                            <Star className="h-3 w-3" aria-hidden /> Review
                          </span>
                        )}
                      </Badge>
                    </Td>
                    <Td>
                      <div className="flex items-center gap-2">
                        <Avatar
                          name={row.name}
                          src={row.avatarUrl}
                          className="h-7 w-7 text-[10px]"
                        />
                        <Link
                          href={`/eventis/users/${row.userId}`}
                          className="text-xs font-semibold text-primary hover:underline"
                        >
                          {row.name}
                        </Link>
                      </div>
                    </Td>
                    <Td className="max-w-[340px]">
                      <p className="text-xs font-semibold text-foreground">{row.summary}</p>
                      <p className="text-xs text-muted-foreground">{row.detail}</p>
                    </Td>
                    <Td>
                      <Badge tone={orderTone(row.status)} dot>
                        {formatStatusLabel(row.status)}
                      </Badge>
                    </Td>
                    <Td className="whitespace-nowrap text-xs text-muted-foreground">
                      {fmtDateTime(row.createdAt)}
                    </Td>
                  </tr>
                ))}
              </tbody>
            </Table>
          )
        ) : null}

        <Pagination page={currentPage} total={activeListLength} onPage={setPage} />
      </Card>

      <Dialog
        open={confirmDelete}
        onClose={() => (pending ? undefined : setConfirmDelete(false))}
        title="Permanently delete this event?"
        description={event.title}
        footer={
          <>
            <Button variant="secondary" onClick={() => setConfirmDelete(false)} disabled={pending}>
              Cancel
            </Button>
            <Button variant="destructive" onClick={removeEvent} loading={pending}>
              Delete Event
            </Button>
          </>
        }
      >
        <p className="text-sm text-muted-foreground">
          This permanently deletes the event and its associated records. If tickets were sold,
          prefer cancelling instead of deleting.
        </p>
      </Dialog>
    </div>
  );
}

function DetailRow({ label, value }: { label: string; value: string | null | undefined }) {
  return (
    <>
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="break-words font-medium text-foreground">{value || "—"}</dd>
    </>
  );
}
