"use client";

import { useMemo, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  ArrowUpRight,
  Building2,
  CalendarDays,
  CheckCircle2,
  Clock,
  Eye,
  Film,
  Image as ImageIcon,
  MessageCircle,
  RefreshCw,
  ShieldAlert,
  Sparkles,
  Trash2,
  Type,
  Users,
  X,
} from "lucide-react";

import {
  AreaTrendChart,
  HorizontalBarChart,
  type CategoryBar,
  type SeriesPoint,
} from "@/components/eventis/overview-charts";
import { PAGE_SIZE, Pagination } from "@/components/shared/pagination";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardHeader } from "@/components/ui/card";
import { Input, SearchInput } from "@/components/ui/input";
import { Dialog } from "@/components/ui/overlay";
import { EmptyState } from "@/components/ui/states";
import { Table, Td, Th } from "@/components/ui/table";
import { deleteStoryAction } from "@/lib/eventis/platform-actions";
import type { AdminStoriesPayload, AdminStoryInsights } from "@/lib/eventis/platform-data";
import { fmtDateTime, fmtNumber } from "@/lib/format";
import { cn } from "@/lib/utils";

type SiblingStory = AdminStoriesPayload["items"][number];
type StoryTab = "contributors" | "viewers" | "replies";

interface StoryContributor {
  key: string;
  userId: string;
  name: string;
  avatarUrl: string | null;
  roles: string[];
  actionsCount: number;
  lastActionAt: string;
}

function mediaBadge(mediaType: string): {
  label: string;
  tone: "info" | "warning" | "neutral";
  Icon: typeof ImageIcon;
} {
  const t = mediaType.toLowerCase();
  if (t === "video") return { label: "Video", tone: "warning", Icon: Film };
  if (t === "image") return { label: "Image", tone: "info", Icon: ImageIcon };
  return { label: "Text", tone: "neutral", Icon: Type };
}

function roleTone(role: string): "info" | "success" | "warning" | "neutral" {
  if (role === "Author") return "info";
  if (role === "Replied" || role === "Reacted") return "warning";
  if (role === "Viewed") return "success";
  return "neutral";
}

export function StoryDetailView({
  insights,
  siblingStories,
  canManage,
}: {
  insights: AdminStoryInsights;
  siblingStories: SiblingStory[];
  canManage: boolean;
}) {
  const router = useRouter();
  const { story } = insights;
  const media = mediaBadge(story.mediaType);
  const MediaIcon = media.Icon;

  const [refreshing, startRefresh] = useTransition();
  const [pending, startTransition] = useTransition();
  const [imgFailed, setImgFailed] = useState(false);

  const [tab, setTab] = useState<StoryTab>("contributors");
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);

  const [confirmDelete, setConfirmDelete] = useState(false);
  const [reason, setReason] = useState("");
  const [notice, setNotice] = useState<{ ok: boolean; message: string } | null>(null);

  // Unified roster of EVERY person involved with this story: Author, Viewers, Repliers, Reactors.
  const allContributors = useMemo<StoryContributor[]>(() => {
    const map = new Map<string, StoryContributor>();

    function record(input: {
      userId: string;
      name: string;
      avatarUrl?: string | null;
      role: string;
      at: string;
    }) {
      const cleanName = input.name.trim();
      if (!cleanName) return;
      const key = `u:${input.userId}`;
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

    record({
      userId: story.userId,
      name: story.authorName,
      avatarUrl: story.authorAvatarUrl,
      role: "Author",
      at: story.createdAt,
    });

    for (const viewer of insights.viewers) {
      record({
        userId: viewer.userId,
        name: viewer.name,
        avatarUrl: viewer.avatarUrl,
        role: "Viewed",
        at: viewer.viewedAt,
      });
    }

    for (const reply of insights.replies) {
      if (reply.reaction) {
        record({
          userId: reply.userId,
          name: reply.senderName,
          avatarUrl: reply.senderAvatarUrl,
          role: "Reacted",
          at: reply.createdAt,
        });
      }
      if (reply.text) {
        record({
          userId: reply.userId,
          name: reply.senderName,
          avatarUrl: reply.senderAvatarUrl,
          role: "Replied",
          at: reply.createdAt,
        });
      }
    }

    return [...map.values()].sort(
      (a, b) => Date.parse(b.lastActionAt) - Date.parse(a.lastActionAt),
    );
  }, [story, insights.viewers, insights.replies]);

  const engagementBars = useMemo<CategoryBar[]>(
    () => [
      { label: "Story Views", value: insights.totals.views, color: "var(--primary)" },
      { label: "Text Replies", value: insights.totals.replies, color: "#38bdf8" },
      { label: "Emoji Reactions", value: insights.totals.reactions, color: "#ff1f6b" },
      { label: "Unique People", value: allContributors.length, color: "var(--success)" },
    ],
    [insights.totals, allContributors.length],
  );

  // Hourly viewer timeline derived from actual StatusView timestamps
  const hourlyViewSeries = useMemo<SeriesPoint[]>(() => {
    if (insights.viewers.length === 0) return [];
    const buckets = new Map<string, { label: string; full: string; count: number; ts: number }>();
    for (const v of insights.viewers) {
      const d = new Date(v.viewedAt);
      if (Number.isNaN(d.getTime())) continue;
      d.setMinutes(0, 0, 0);
      const key = d.toISOString();
      const hour = String(d.getHours()).padStart(2, "0");
      const label = `${hour}:00`;
      const full = fmtDateTime(d.toISOString());
      const existing = buckets.get(key);
      if (existing) {
        existing.count += 1;
      } else {
        buckets.set(key, { label, full, count: 1, ts: d.getTime() });
      }
    }
    return [...buckets.entries()]
      .sort((a, b) => a[1].ts - b[1].ts)
      .map(([key, bucket]) => ({
        key,
        label: bucket.label,
        fullLabel: bucket.full,
        value: bucket.count,
      }));
  }, [insights.viewers]);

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

  const filteredViewers = useMemo(
    () =>
      needle
        ? insights.viewers.filter((v) =>
            [v.name, v.username].some((val) => val?.toLowerCase().includes(needle)),
          )
        : insights.viewers,
    [insights.viewers, needle],
  );

  const filteredReplies = useMemo(
    () =>
      needle
        ? insights.replies.filter((r) =>
            [r.senderName, r.text, r.reaction].some((val) =>
              val?.toLowerCase().includes(needle),
            ),
          )
        : insights.replies,
    [insights.replies, needle],
  );

  const activeTotal =
    tab === "contributors"
      ? filteredContributors.length
      : tab === "viewers"
        ? filteredViewers.length
        : filteredReplies.length;

  const totalPages = Math.max(1, Math.ceil(activeTotal / PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  const startIdx = (currentPage - 1) * PAGE_SIZE;

  function switchTab(next: StoryTab) {
    setTab(next);
    setPage(1);
  }

  function handleDelete() {
    startTransition(async () => {
      const res = await deleteStoryAction(story.id, reason.trim() || "Removed by moderator");
      if (res.ok) {
        router.push("/eventis/stories");
        router.refresh();
      } else {
        setNotice(res);
        setConfirmDelete(false);
      }
    });
  }

  return (
    <div className="space-y-6">
      {/* Top Action Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <Link
            href="/eventis/stories"
            className="inline-flex items-center gap-1.5 rounded-xl border border-border bg-surface/65 px-3 py-1.5 text-xs font-semibold text-foreground transition-colors hover:border-primary/45 hover:text-primary"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden /> Stories
          </Link>
          <Badge tone={story.isExpired ? "neutral" : "success"} dot>
            {story.isExpired ? "Expired" : "Active (24h)"}
          </Badge>
          <Badge tone={media.tone} className="inline-flex items-center gap-1">
            <MediaIcon className="h-3 w-3" aria-hidden /> {media.label}
          </Badge>
        </div>

        <div className="flex items-center gap-2">
          <Button
            variant="secondary"
            size="sm"
            onClick={() => startRefresh(() => router.refresh())}
            disabled={refreshing}
          >
            <RefreshCw className={cn("h-3.5 w-3.5", refreshing && "animate-spin")} />
            Refresh
          </Button>
          {canManage ? (
            <Button
              variant="destructive"
              size="sm"
              onClick={() => setConfirmDelete(true)}
            >
              <Trash2 className="h-3.5 w-3.5" /> Remove Story
            </Button>
          ) : null}
        </div>
      </div>

      {notice ? (
        <div
          role="status"
          className={cn(
            "flex items-center justify-between gap-3 rounded-xl border px-4 py-3 text-sm font-medium",
            notice.ok
              ? "border-success/25 bg-success-soft text-success"
              : "border-destructive/25 bg-destructive-soft text-destructive",
          )}
        >
          <span className="flex items-center gap-2">
            {notice.ok ? <CheckCircle2 className="h-4 w-4" /> : <ShieldAlert className="h-4 w-4" />}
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

      {/* Hero: Real 9:16 Story Viewer + Details & KPIs */}
      <div className="grid gap-6 lg:grid-cols-12">
        {/* 9:16 Story Media Showcase */}
        <Card className="overflow-hidden p-4 lg:col-span-4">
          <div
            className="relative mx-auto aspect-[9/15] max-h-[520px] w-full max-w-[320px] overflow-hidden rounded-2xl border border-border/80 bg-black shadow-2xl"
            style={
              story.mediaType === "text"
                ? { backgroundColor: story.background || "#101827" }
                : undefined
            }
          >
            {story.mediaUrl && story.mediaType === "image" && !imgFailed ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={story.mediaUrl}
                alt={story.caption || "Story media"}
                onError={() => setImgFailed(true)}
                className={cn(
                  "h-full w-full",
                  story.fit === "contain" ? "object-contain" : "object-cover",
                )}
              />
            ) : story.mediaUrl && story.mediaType === "video" ? (
              <video
                src={story.mediaUrl}
                controls
                playsInline
                className="h-full w-full object-contain bg-black"
              />
            ) : (
              <div className="flex h-full w-full items-center justify-center p-6 text-center">
                <p className="text-lg font-bold leading-snug text-white">
                  {story.caption || `${media.label} story`}
                </p>
              </div>
            )}

            {/* Top Author Overlay */}
            <div className="pointer-events-none absolute inset-x-0 top-0 flex items-center gap-2.5 bg-gradient-to-b from-black/75 via-black/35 to-transparent p-3.5 pb-8">
              <Avatar
                name={story.authorName}
                src={story.authorAvatarUrl}
                className="h-8 w-8 ring-1 ring-white/30"
              />
              <div className="min-w-0 flex-1 leading-tight">
                <p className="truncate text-xs font-bold text-white">{story.authorName}</p>
                <p className="truncate text-[10.5px] text-white/75">
                  {fmtDateTime(story.createdAt)}
                </p>
              </div>
            </div>

            {/* Bottom Caption Overlay (for image stories) */}
            {story.mediaType === "image" && story.caption ? (
              <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 via-black/50 to-transparent p-4 pt-10">
                <p className="text-xs leading-relaxed text-white">{story.caption}</p>
              </div>
            ) : null}
          </div>
        </Card>

        {/* Right: Identity, KPIs, Metadata, Visuals */}
        <div className="space-y-5 lg:col-span-8">
          <Card className="p-5">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
              <div className="min-w-0 space-y-2">
                <h1 className="text-xl font-bold tracking-tight text-foreground sm:text-2xl">
                  {story.caption || `${media.label} Story`}
                </h1>
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-muted-foreground">
                  <span className="inline-flex items-center gap-1.5">
                    <Clock className="h-3.5 w-3.5 text-primary" aria-hidden />
                    Posted {fmtDateTime(story.createdAt)}
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <CalendarDays className="h-3.5 w-3.5 text-primary" aria-hidden />
                    {story.isExpired ? "Expired" : "Expires"} {fmtDateTime(story.expiresAt)}
                  </span>
                  {story.organisationName ? (
                    <span className="inline-flex items-center gap-1.5">
                      <Building2 className="h-3.5 w-3.5 text-primary" aria-hidden />
                      {story.organisationName}
                    </span>
                  ) : null}
                </div>
              </div>

              <Link
                href={`/eventis/users/${story.userId}`}
                className="glass-panel inline-flex shrink-0 items-center gap-2.5 self-start rounded-full border py-1.5 pl-1.5 pr-3.5 transition-colors hover:border-primary/45"
              >
                <Avatar
                  name={story.authorName}
                  src={story.authorAvatarUrl}
                  className="h-8 w-8"
                />
                <div className="min-w-0 text-left leading-tight">
                  <p className="max-w-[160px] truncate text-xs font-semibold text-foreground">
                    {story.authorName}
                  </p>
                  <p className="text-[10.5px] text-muted-foreground">Story Author</p>
                </div>
                <ArrowUpRight className="h-3.5 w-3.5 text-primary" aria-hidden />
              </Link>
            </div>

            {/* 4 Story KPIs */}
            <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
              <button
                type="button"
                onClick={() => switchTab("viewers")}
                className="rounded-xl border border-border/70 bg-surface/55 p-3 text-left transition-colors hover:border-primary/45"
              >
                <div className="flex items-center justify-between text-xs text-muted-foreground">
                  <span>Views</span>
                  <Eye className="h-3.5 w-3.5 text-primary" aria-hidden />
                </div>
                <p className="mt-1.5 text-xl font-bold tabular-nums text-foreground">
                  {fmtNumber(insights.totals.views)}
                </p>
              </button>

              <button
                type="button"
                onClick={() => switchTab("replies")}
                className="rounded-xl border border-border/70 bg-surface/55 p-3 text-left transition-colors hover:border-primary/45"
              >
                <div className="flex items-center justify-between text-xs text-muted-foreground">
                  <span>Replies & Reactions</span>
                  <MessageCircle className="h-3.5 w-3.5 text-[#38bdf8]" aria-hidden />
                </div>
                <p className="mt-1.5 text-xl font-bold tabular-nums text-foreground">
                  {fmtNumber(insights.totals.interactions)}
                </p>
              </button>

              <button
                type="button"
                onClick={() => switchTab("contributors")}
                className="rounded-xl border border-border/70 bg-surface/55 p-3 text-left transition-colors hover:border-primary/45"
              >
                <div className="flex items-center justify-between text-xs text-muted-foreground">
                  <span>Contributors</span>
                  <Users className="h-3.5 w-3.5 text-success" aria-hidden />
                </div>
                <p className="mt-1.5 text-xl font-bold tabular-nums text-foreground">
                  {fmtNumber(allContributors.length)}
                </p>
              </button>

              <div className="rounded-xl border border-border/70 bg-surface/55 p-3">
                <div className="flex items-center justify-between text-xs text-muted-foreground">
                  <span>Format</span>
                  <Sparkles className="h-3.5 w-3.5 text-primary" aria-hidden />
                </div>
                <p className="mt-1.5 text-xl font-bold capitalize text-foreground">
                  {media.label}
                </p>
              </div>
            </div>

            {/* Linked Event Banner if attached */}
            {story.eventId && story.eventTitle ? (
              <div className="mt-4 flex items-center justify-between gap-3 rounded-xl border border-primary/25 bg-primary/8 px-4 py-3">
                <div className="min-w-0">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-primary">
                    Linked Event
                  </p>
                  <p className="truncate text-sm font-semibold text-foreground">
                    {story.eventTitle}
                  </p>
                </div>
                <Link
                  href={`/eventis/events/${story.eventId}`}
                  className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-primary/35 bg-card/80 px-3 py-1.5 text-xs font-semibold text-primary transition-colors hover:bg-primary hover:text-primary-foreground"
                >
                  Open Event <ArrowUpRight className="h-3.5 w-3.5" aria-hidden />
                </Link>
              </div>
            ) : null}
          </Card>

          {/* Visual Engagement Charts */}
          <div className="grid gap-5 md:grid-cols-2">
            <Card>
              <CardHeader
                title="Engagement Mix"
                description="Views, direct replies, reactions, and unique people"
              />
              <div className="p-5">
                <HorizontalBarChart items={engagementBars} />
              </div>
            </Card>

            <Card>
              <CardHeader
                title="Viewer Activity Timeline"
                description="Hourly distribution of story views"
              />
              <div className="p-5">
                {hourlyViewSeries.length > 0 ? (
                  <AreaTrendChart
                    series={hourlyViewSeries}
                    accentColor="var(--primary)"
                    unitLabel="views"
                    ariaLabel="Hourly story views"
                  />
                ) : (
                  <div className="flex h-[180px] flex-col items-center justify-center rounded-xl border border-dashed border-border/70 bg-surface/40 px-4 text-center">
                    <Eye className="mb-2 h-5 w-5 text-muted-foreground" aria-hidden />
                    <p className="text-xs font-semibold text-foreground">
                      No hourly view timeline yet
                    </p>
                    <p className="mt-1 text-[11px] text-muted-foreground">
                      {insights.fullInsightsAvailable
                        ? "Timestamps appear automatically once members view this story."
                        : "Viewer timestamps load automatically once the Story Insights API is deployed."}
                    </p>
                  </div>
                )}
              </div>
            </Card>
          </div>
        </div>
      </div>

      {/* People & Activity Tracker */}
      <Card>
        <div className="flex flex-col gap-3 border-b border-border p-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                {
                  id: "contributors" as const,
                  label: "All Contributors",
                  count: allContributors.length,
                },
                {
                  id: "viewers" as const,
                  label: "Viewers",
                  count: insights.viewers.length,
                },
                {
                  id: "replies" as const,
                  label: "Replies & Reactions",
                  count: insights.replies.length,
                },
              ] as const
            ).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => switchTab(item.id)}
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold transition-colors",
                  tab === item.id
                    ? "bg-primary text-primary-foreground shadow-sm"
                    : "border border-border bg-surface/60 text-muted-foreground hover:text-foreground",
                )}
              >
                {item.label}
                <span
                  className={cn(
                    "rounded-full px-1.5 py-0.5 text-[10px] tabular-nums",
                    tab === item.id
                      ? "bg-black/20 text-primary-foreground"
                      : "bg-card text-foreground",
                  )}
                >
                  {fmtNumber(item.count)}
                </span>
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2">
            <div className="w-full sm:w-64">
              <SearchInput
                aria-label="Search story contributors"
                placeholder="Search by name, role, reply…"
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setPage(1);
                }}
              />
            </div>
            {query ? (
              <Button
                size="sm"
                variant="ghost"
                onClick={() => {
                  setQuery("");
                  setPage(1);
                }}
              >
                <X className="h-3.5 w-3.5" />
              </Button>
            ) : null}
          </div>
        </div>

        {!insights.fullInsightsAvailable ? (
          <div className="flex items-center gap-2 border-b border-border bg-surface/50 px-4 py-2.5 text-xs text-muted-foreground">
            <Sparkles className="h-3.5 w-3.5 shrink-0 text-primary" aria-hidden />
            <span>
              Deploy the latest API build to unlock complete viewer lists and story chat
              replies/reactions for every story.
            </span>
          </div>
        ) : null}

        {tab === "contributors" ? (
          filteredContributors.length === 0 ? (
            <EmptyState
              title="No contributors match"
              description="Try clearing your search filter."
            />
          ) : (
            <Table>
              <thead>
                <tr>
                  <Th>Person</Th>
                  <Th>Contributions</Th>
                  <Th className="text-right">Actions</Th>
                  <Th>Last Activity</Th>
                  <Th className="text-right">Profile</Th>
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
                          className="h-7 w-7 shrink-0"
                        />
                        <Link
                          href={`/eventis/users/${person.userId}`}
                          className="font-semibold text-foreground hover:text-primary"
                        >
                          {person.name}
                        </Link>
                      </div>
                    </Td>
                    <Td>
                      <div className="flex flex-wrap gap-1.5">
                        {person.roles.map((role) => (
                          <Badge key={role} tone={roleTone(role)}>
                            {role}
                          </Badge>
                        ))}
                      </div>
                    </Td>
                    <Td className="text-right font-semibold tabular-nums">
                      {fmtNumber(person.actionsCount)}
                    </Td>
                    <Td className="whitespace-nowrap text-xs text-muted-foreground">
                      {fmtDateTime(person.lastActionAt)}
                    </Td>
                    <Td className="text-right">
                      <Link
                        href={`/eventis/users/${person.userId}`}
                        className="inline-flex items-center gap-1 rounded-lg border border-border bg-surface/65 px-2.5 py-1 text-xs font-semibold text-foreground transition-colors hover:border-primary/45 hover:text-primary"
                      >
                        View
                      </Link>
                    </Td>
                  </tr>
                ))}
              </tbody>
            </Table>
          )
        ) : tab === "viewers" ? (
          filteredViewers.length === 0 ? (
            <EmptyState
              title="No viewers recorded yet"
              description={
                insights.fullInsightsAvailable
                  ? "Members who open this story appear here with their view timestamp."
                  : "Complete viewer lists appear once the Story Insights endpoint is deployed."
              }
            />
          ) : (
            <Table>
              <thead>
                <tr>
                  <Th>Viewer</Th>
                  <Th>Viewed At</Th>
                  <Th className="text-right">Profile</Th>
                </tr>
              </thead>
              <tbody>
                {filteredViewers.slice(startIdx, startIdx + PAGE_SIZE).map((viewer) => (
                  <tr key={`${viewer.userId}-${viewer.viewedAt}`}>
                    <Td>
                      <div className="flex items-center gap-2.5">
                        <Avatar
                          name={viewer.name}
                          src={viewer.avatarUrl}
                          className="h-7 w-7 shrink-0"
                        />
                        <div className="min-w-0">
                          <Link
                            href={`/eventis/users/${viewer.userId}`}
                            className="block truncate font-semibold text-foreground hover:text-primary"
                          >
                            {viewer.name}
                          </Link>
                          {viewer.username ? (
                            <span className="text-xs text-muted-foreground">
                              @{viewer.username}
                            </span>
                          ) : null}
                        </div>
                      </div>
                    </Td>
                    <Td className="whitespace-nowrap text-xs text-muted-foreground">
                      {fmtDateTime(viewer.viewedAt)}
                    </Td>
                    <Td className="text-right">
                      <Link
                        href={`/eventis/users/${viewer.userId}`}
                        className="inline-flex items-center gap-1 rounded-lg border border-border bg-surface/65 px-2.5 py-1 text-xs font-semibold text-foreground transition-colors hover:border-primary/45 hover:text-primary"
                      >
                        View
                      </Link>
                    </Td>
                  </tr>
                ))}
              </tbody>
            </Table>
          )
        ) : filteredReplies.length === 0 ? (
          <EmptyState
            title="No replies or reactions yet"
            description={
              insights.fullInsightsAvailable
                ? "Direct chat replies and emoji reactions to this story appear here."
                : "Story replies and emoji reactions appear once the Story Insights endpoint is deployed."
            }
          />
        ) : (
          <Table>
            <thead>
              <tr>
                <Th>Member</Th>
                <Th>Reaction / Reply</Th>
                <Th>Sent At</Th>
                <Th className="text-right">Profile</Th>
              </tr>
            </thead>
            <tbody>
              {filteredReplies.slice(startIdx, startIdx + PAGE_SIZE).map((reply) => (
                <tr key={reply.id}>
                  <Td>
                    <div className="flex items-center gap-2.5">
                      <Avatar
                        name={reply.senderName}
                        src={reply.senderAvatarUrl}
                        className="h-7 w-7 shrink-0"
                      />
                      <Link
                        href={`/eventis/users/${reply.userId}`}
                        className="font-semibold text-foreground hover:text-primary"
                      >
                        {reply.senderName}
                      </Link>
                    </div>
                  </Td>
                  <Td>
                    <div className="flex flex-wrap items-center gap-2">
                      {reply.reaction ? (
                        <Badge tone="warning" className="text-sm">
                          {reply.reaction}
                        </Badge>
                      ) : null}
                      {reply.text ? (
                        <span className="max-w-[420px] text-sm text-foreground">
                          {reply.text}
                        </span>
                      ) : !reply.reaction ? (
                        <span className="text-xs text-muted-foreground">Story interaction</span>
                      ) : null}
                    </div>
                  </Td>
                  <Td className="whitespace-nowrap text-xs text-muted-foreground">
                    {fmtDateTime(reply.createdAt)}
                  </Td>
                  <Td className="text-right">
                    <Link
                      href={`/eventis/users/${reply.userId}`}
                      className="inline-flex items-center gap-1 rounded-lg border border-border bg-surface/65 px-2.5 py-1 text-xs font-semibold text-foreground transition-colors hover:border-primary/45 hover:text-primary"
                    >
                      View
                    </Link>
                  </Td>
                </tr>
              ))}
            </tbody>
          </Table>
        )}

        <Pagination page={currentPage} total={activeTotal} onPage={setPage} />
      </Card>

      {/* Recent Other Stories by Same Author (max 5) */}
      {siblingStories.length > 0 ? (
        <Card>
          <CardHeader
            title={`More Stories by ${story.authorName}`}
            description="Up to 5 recent stories from the same organiser"
          />
          <Table>
            <thead>
              <tr>
                <Th>Story</Th>
                <Th>Type</Th>
                <Th className="text-right">Views</Th>
                <Th>Status</Th>
                <Th>Posted</Th>
                <Th className="text-right">Action</Th>
              </tr>
            </thead>
            <tbody>
              {siblingStories.map((item) => {
                const m = mediaBadge(item.mediaType);
                return (
                  <tr key={item.id}>
                    <Td>
                      <Link
                        href={`/eventis/stories/${item.id}`}
                        className="block max-w-[280px] truncate font-semibold text-foreground hover:text-primary"
                      >
                        {item.caption || `${m.label} story`}
                      </Link>
                    </Td>
                    <Td>
                      <Badge tone={m.tone}>{m.label}</Badge>
                    </Td>
                    <Td className="text-right font-semibold tabular-nums">
                      {fmtNumber(item.viewsCount)}
                    </Td>
                    <Td>
                      <Badge tone={item.isExpired ? "neutral" : "success"} dot>
                        {item.isExpired ? "Expired" : "Active"}
                      </Badge>
                    </Td>
                    <Td className="whitespace-nowrap text-xs text-muted-foreground">
                      {fmtDateTime(item.createdAt)}
                    </Td>
                    <Td className="text-right">
                      <Link
                        href={`/eventis/stories/${item.id}`}
                        className="inline-flex items-center gap-1 rounded-lg border border-border bg-surface/65 px-2.5 py-1 text-xs font-semibold text-foreground transition-colors hover:border-primary/45 hover:text-primary"
                      >
                        View
                      </Link>
                    </Td>
                  </tr>
                );
              })}
            </tbody>
          </Table>
        </Card>
      ) : null}

      {/* Remove Story Confirmation */}
      <Dialog
        open={confirmDelete}
        onClose={() => (pending ? undefined : setConfirmDelete(false))}
        title="Remove this story?"
        footer={
          <>
            <Button
              variant="secondary"
              onClick={() => setConfirmDelete(false)}
              disabled={pending}
            >
              Cancel
            </Button>
            <Button variant="destructive" onClick={handleDelete} loading={pending}>
              Remove Story
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          <p className="text-sm text-muted-foreground">
            This story will be permanently removed from mobile feeds and recorded in the admin
            audit log.
          </p>
          <label className="block space-y-1 text-sm">
            Reason
            <Input
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Inappropriate content, spam, copyright…"
              maxLength={500}
            />
          </label>
        </div>
      </Dialog>
    </div>
  );
}
