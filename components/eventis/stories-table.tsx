"use client";

import { useMemo, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowUpRight,
  CalendarDays,
  CheckCircle2,
  Clock,
  Eye,
  Film,
  Image as ImageIcon,
  LayoutGrid,
  List,
  RefreshCw,
  ShieldAlert,
  Sparkles,
  Trash2,
  Type,
  X,
} from "lucide-react";

import { PAGE_SIZE, Pagination } from "@/components/shared/pagination";
import { StatCard } from "@/components/shared/stat-card";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input, SearchInput, Select } from "@/components/ui/input";
import { Dialog } from "@/components/ui/overlay";
import { EmptyState } from "@/components/ui/states";
import { Table, Td, Th } from "@/components/ui/table";
import { deleteStoryAction } from "@/lib/eventis/platform-actions";
import type { AdminStoriesPayload } from "@/lib/eventis/platform-data";
import { fmtDateTime, fmtNumber } from "@/lib/format";
import { cn } from "@/lib/utils";

type StoryItem = AdminStoriesPayload["items"][number];
type StateFilter = "all" | "active" | "expired";
type MediaFilter = "all" | "image" | "video" | "text";
type ViewMode = "table" | "gallery";

function mediaTypeMeta(mediaType: string): {
  label: string;
  tone: "info" | "warning" | "neutral";
  Icon: typeof ImageIcon;
} {
  const t = mediaType.toLowerCase();
  if (t === "video") return { label: "Video", tone: "warning", Icon: Film };
  if (t === "image") return { label: "Image", tone: "info", Icon: ImageIcon };
  return { label: "Text", tone: "neutral", Icon: Type };
}

function StoryThumb({ story, className }: { story: StoryItem; className?: string }) {
  const [imgFailed, setImgFailed] = useState(false);
  const type = story.mediaType.toLowerCase();

  if (story.mediaUrl && type === "image" && !imgFailed) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={story.mediaUrl}
        alt=""
        onError={() => setImgFailed(true)}
        className={cn(
          "h-12 w-9 shrink-0 rounded-lg border border-border object-cover",
          className,
        )}
      />
    );
  }

  if (story.mediaUrl && type === "video") {
    return (
      <div
        className={cn(
          "relative flex h-12 w-9 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-border bg-black",
          className,
        )}
      >
        <video
          src={story.mediaUrl}
          muted
          playsInline
          preload="metadata"
          className="h-full w-full object-cover opacity-80"
        />
        <span className="absolute inset-0 flex items-center justify-center bg-black/25">
          <Film className="h-3.5 w-3.5 text-white drop-shadow" aria-hidden />
        </span>
      </div>
    );
  }

  return (
    <div
      className={cn(
        "flex h-12 w-9 shrink-0 items-center justify-center rounded-lg border border-border px-1 text-center text-[9px] font-bold uppercase leading-tight text-white",
        className,
      )}
      style={{ backgroundColor: story.background || "#101827" }}
    >
      {type === "text" ? (story.caption?.slice(0, 10) || "TEXT") : type}
    </div>
  );
}

export function StoriesTable({
  payload,
  canManage,
}: {
  payload: AdminStoriesPayload;
  canManage: boolean;
}) {
  const router = useRouter();
  const [refreshing, startRefresh] = useTransition();
  const [pending, startTransition] = useTransition();

  const [query, setQuery] = useState("");
  const [stateFilter, setStateFilter] = useState<StateFilter>("all");
  const [mediaFilter, setMediaFilter] = useState<MediaFilter>("all");
  const [viewMode, setViewMode] = useState<ViewMode>("table");
  const [page, setPage] = useState(1);

  const [removingStory, setRemovingStory] = useState<StoryItem | null>(null);
  const [reason, setReason] = useState("");
  const [notice, setNotice] = useState<{ ok: boolean; message: string } | null>(null);

  const summary = useMemo(() => {
    const total = payload.summary.total;
    const active = payload.summary.active;
    const expired = payload.summary.expired;
    const totalViews = payload.summary.totalViews;
    const avgViews = total > 0 ? Math.round(totalViews / total) : 0;
    const uniqueOrganisers = new Set(payload.items.map((s) => s.userId)).size;
    return { total, active, expired, totalViews, avgViews, uniqueOrganisers };
  }, [payload]);

  const needle = query.trim().toLowerCase();
  const filtered = useMemo(
    () =>
      payload.items.filter((story) => {
        if (stateFilter === "active" && story.isExpired) return false;
        if (stateFilter === "expired" && !story.isExpired) return false;
        if (mediaFilter !== "all" && story.mediaType.toLowerCase() !== mediaFilter) {
          return false;
        }
        if (!needle) return true;
        return [
          story.authorName,
          story.organisationName,
          story.eventTitle,
          story.caption,
          story.mediaType,
        ].some((v) => v?.toLowerCase().includes(needle));
      }),
    [payload.items, stateFilter, mediaFilter, needle],
  );

  const hasFilters = Boolean(query.trim()) || stateFilter !== "all" || mediaFilter !== "all";
  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const current = Math.min(page, totalPages);
  const rows = filtered.slice((current - 1) * PAGE_SIZE, current * PAGE_SIZE);

  function resetFilters() {
    setQuery("");
    setStateFilter("all");
    setMediaFilter("all");
    setPage(1);
  }

  function confirmDelete() {
    if (!removingStory) return;
    const target = removingStory;
    startTransition(async () => {
      const res = await deleteStoryAction(target.id, reason.trim() || "Removed by moderator");
      setNotice(res);
      setRemovingStory(null);
      setReason("");
      if (res.ok) router.refresh();
    });
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <h1 className="text-2xl font-bold tracking-tight text-foreground">Stories</h1>
          <Badge tone="neutral">{fmtNumber(summary.total)} total</Badge>
          {summary.active > 0 ? (
            <Badge tone="success" dot>
              {fmtNumber(summary.active)} live now
            </Badge>
          ) : null}
        </div>
        <Button
          variant="secondary"
          size="sm"
          onClick={() => startRefresh(() => router.refresh())}
          disabled={refreshing}
        >
          <RefreshCw className={cn("h-3.5 w-3.5", refreshing && "animate-spin")} />
          Refresh
        </Button>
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

      {/* 4 Aggregate All-Stories KPIs */}
      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <button
          type="button"
          onClick={() => {
            setStateFilter("all");
            setPage(1);
          }}
          className={cn(
            "rounded-2xl text-left transition-shadow",
            stateFilter === "all" && "ring-1 ring-primary/40",
          )}
        >
          <StatCard
            label="All Stories"
            value={fmtNumber(summary.total)}
            hint={`${fmtNumber(summary.uniqueOrganisers)} active creators`}
            icon={Sparkles}
          />
        </button>

        <button
          type="button"
          onClick={() => {
            setStateFilter("active");
            setPage(1);
          }}
          className={cn(
            "rounded-2xl text-left transition-shadow",
            stateFilter === "active" && "ring-1 ring-success/50",
          )}
        >
          <StatCard
            label="Active Stories (24h)"
            value={fmtNumber(summary.active)}
            hint="Visible on mobile feeds now"
            icon={Clock}
            tone="success"
          />
        </button>

        <button
          type="button"
          onClick={() => {
            setStateFilter("expired");
            setPage(1);
          }}
          className={cn(
            "rounded-2xl text-left transition-shadow",
            stateFilter === "expired" && "ring-1 ring-primary/40",
          )}
        >
          <StatCard
            label="Expired Stories"
            value={fmtNumber(summary.expired)}
            hint="Archived after 24 hours"
            icon={CalendarDays}
          />
        </button>

        <StatCard
          label="Combined Views"
          value={fmtNumber(summary.totalViews)}
          hint={`${fmtNumber(summary.avgViews)} avg views per story`}
          icon={Eye}
        />
      </section>

      {/* Main Directory Card */}
      <Card>
        <div className="flex flex-col gap-3 border-b border-border p-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="grid flex-1 gap-3 sm:grid-cols-[1fr_160px_150px]">
            <SearchInput
              aria-label="Search stories"
              placeholder="Search author, organisation, caption, event…"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setPage(1);
              }}
            />
            <Select
              aria-label="Filter by state"
              value={stateFilter}
              onChange={(e) => {
                setStateFilter(e.target.value as StateFilter);
                setPage(1);
              }}
            >
              <option value="all">All states ({summary.total})</option>
              <option value="active">Active 24h ({summary.active})</option>
              <option value="expired">Expired ({summary.expired})</option>
            </Select>
            <Select
              aria-label="Filter by media type"
              value={mediaFilter}
              onChange={(e) => {
                setMediaFilter(e.target.value as MediaFilter);
                setPage(1);
              }}
            >
              <option value="all">All types</option>
              <option value="image">Image</option>
              <option value="video">Video</option>
              <option value="text">Text</option>
            </Select>
          </div>

          <div className="flex items-center justify-between gap-2 lg:justify-end">
            {hasFilters ? (
              <Button size="sm" variant="ghost" onClick={resetFilters}>
                <X className="h-3.5 w-3.5" /> Clear
              </Button>
            ) : null}

            <div className="inline-flex items-center rounded-xl border border-border bg-surface/60 p-0.5">
              <button
                type="button"
                onClick={() => {
                  setViewMode("table");
                  setPage(1);
                }}
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-colors",
                  viewMode === "table"
                    ? "bg-card text-foreground shadow-sm"
                    : "text-muted-foreground hover:text-foreground",
                )}
              >
                <List className="h-3.5 w-3.5" aria-hidden /> Table
              </button>
              <button
                type="button"
                onClick={() => {
                  setViewMode("gallery");
                  setPage(1);
                }}
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-colors",
                  viewMode === "gallery"
                    ? "bg-card text-foreground shadow-sm"
                    : "text-muted-foreground hover:text-foreground",
                )}
              >
                <LayoutGrid className="h-3.5 w-3.5" aria-hidden /> Gallery
              </button>
            </div>
          </div>
        </div>

        {rows.length === 0 ? (
          <EmptyState
            title="No stories match"
            description="Photo, video, and text stories published by organisers appear here."
          />
        ) : viewMode === "table" ? (
          <Table>
            <thead>
              <tr>
                <Th>Story</Th>
                <Th>Author / Organisation</Th>
                <Th>Type</Th>
                <Th className="text-right">Views</Th>
                <Th>Status</Th>
                <Th>Posted</Th>
                <Th className="text-right">Action</Th>
              </tr>
            </thead>
            <tbody>
              {rows.map((story) => {
                const media = mediaTypeMeta(story.mediaType);
                const MediaIcon = media.Icon;
                return (
                  <tr key={story.id}>
                    <Td>
                      <div className="flex items-center gap-3">
                        <Link
                          href={`/eventis/stories/${story.id}`}
                          className="shrink-0 transition-transform hover:scale-[1.04]"
                        >
                          <StoryThumb story={story} />
                        </Link>
                        <div className="min-w-0">
                          <Link
                            href={`/eventis/stories/${story.id}`}
                            className="block max-w-[260px] truncate text-sm font-semibold text-foreground transition-colors hover:text-primary"
                          >
                            {story.caption || `${media.label} story`}
                          </Link>
                          {story.eventId && story.eventTitle ? (
                            <Link
                              href={`/eventis/events/${story.eventId}`}
                              className="mt-0.5 block max-w-[260px] truncate text-xs text-primary/90 hover:underline"
                            >
                              Event: {story.eventTitle}
                            </Link>
                          ) : (
                            <span className="mt-0.5 block text-xs text-muted-foreground">
                              Standalone story
                            </span>
                          )}
                        </div>
                      </div>
                    </Td>
                    <Td>
                      <div className="flex items-center gap-2.5">
                        <Avatar
                          name={story.authorName}
                          src={story.authorAvatarUrl}
                          className="h-7 w-7 shrink-0"
                        />
                        <div className="min-w-0">
                          <Link
                            href={`/eventis/users/${story.userId}`}
                            className="block max-w-[170px] truncate text-sm font-semibold text-foreground hover:text-primary"
                          >
                            {story.authorName}
                          </Link>
                          {story.organisationName ? (
                            <span className="block max-w-[170px] truncate text-xs text-muted-foreground">
                              {story.organisationName}
                            </span>
                          ) : null}
                        </div>
                      </div>
                    </Td>
                    <Td>
                      <Badge tone={media.tone} className="inline-flex items-center gap-1">
                        <MediaIcon className="h-3 w-3" aria-hidden />
                        {media.label}
                      </Badge>
                    </Td>
                    <Td className="text-right font-semibold tabular-nums">
                      {fmtNumber(story.viewsCount)}
                    </Td>
                    <Td>
                      <Badge tone={story.isExpired ? "neutral" : "success"} dot>
                        {story.isExpired ? "Expired" : "Active"}
                      </Badge>
                    </Td>
                    <Td className="whitespace-nowrap text-xs text-muted-foreground">
                      {fmtDateTime(story.createdAt)}
                    </Td>
                    <Td className="text-right">
                      <div className="inline-flex items-center justify-end gap-1.5">
                        <Link
                          href={`/eventis/stories/${story.id}`}
                          className="inline-flex items-center gap-1 rounded-lg border border-border bg-surface/65 px-2.5 py-1.5 text-xs font-semibold text-foreground transition-colors hover:border-primary/45 hover:text-primary"
                        >
                          View
                        </Link>
                        {canManage ? (
                          <Button
                            size="sm"
                            variant="destructive"
                            onClick={() => setRemovingStory(story)}
                          >
                            <Trash2 className="h-3.5 w-3.5" /> Remove
                          </Button>
                        ) : null}
                      </div>
                    </Td>
                  </tr>
                );
              })}
            </tbody>
          </Table>
        ) : (
          <div className="grid gap-4 p-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {rows.map((story) => {
              const media = mediaTypeMeta(story.mediaType);
              return (
                <div
                  key={story.id}
                  className="glass-panel group flex flex-col overflow-hidden rounded-2xl border border-border/80 transition-colors hover:border-primary/40"
                >
                  <Link
                    href={`/eventis/stories/${story.id}`}
                    className="relative aspect-[9/11] w-full overflow-hidden bg-surface"
                    style={
                      story.mediaType === "text"
                        ? { backgroundColor: story.background || "#101827" }
                        : undefined
                    }
                  >
                    {story.mediaUrl && story.mediaType === "image" ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={story.mediaUrl}
                        alt=""
                        className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                      />
                    ) : story.mediaUrl && story.mediaType === "video" ? (
                      <video
                        src={story.mediaUrl}
                        muted
                        playsInline
                        preload="metadata"
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center p-5 text-center">
                        <p className="line-clamp-5 text-base font-bold text-white">
                          {story.caption || "Text story"}
                        </p>
                      </div>
                    )}
                    <div className="pointer-events-none absolute inset-x-0 top-0 flex items-center justify-between gap-2 bg-gradient-to-b from-black/70 to-transparent p-3">
                      <Badge tone={story.isExpired ? "neutral" : "success"} dot>
                        {story.isExpired ? "Expired" : "Active"}
                      </Badge>
                      <span className="inline-flex items-center gap-1 rounded-full bg-black/55 px-2 py-0.5 text-[11px] font-semibold text-white backdrop-blur-sm">
                        <Eye className="h-3 w-3" aria-hidden />
                        {fmtNumber(story.viewsCount)}
                      </span>
                    </div>
                    <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 via-black/40 to-transparent p-3 pt-8">
                      <p className="line-clamp-2 text-xs font-medium text-white">
                        {story.caption || `${media.label} story`}
                      </p>
                    </div>
                  </Link>

                  <div className="flex flex-1 flex-col justify-between gap-3 p-3.5">
                    <div className="flex items-center gap-2.5">
                      <Avatar
                        name={story.authorName}
                        src={story.authorAvatarUrl}
                        className="h-7 w-7 shrink-0"
                      />
                      <div className="min-w-0 flex-1">
                        <Link
                          href={`/eventis/users/${story.userId}`}
                          className="block truncate text-xs font-semibold text-foreground hover:text-primary"
                        >
                          {story.authorName}
                        </Link>
                        <p className="truncate text-[11px] text-muted-foreground">
                          {story.organisationName || fmtDateTime(story.createdAt)}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-2 border-t border-border/60 pt-2.5">
                      <Link
                        href={`/eventis/stories/${story.id}`}
                        className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline"
                      >
                        Inspect story <ArrowUpRight className="h-3.5 w-3.5" aria-hidden />
                      </Link>
                      {canManage ? (
                        <button
                          type="button"
                          onClick={() => setRemovingStory(story)}
                          className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-semibold text-destructive transition-colors hover:bg-destructive-soft"
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden /> Remove
                        </button>
                      ) : null}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        <Pagination page={current} total={filtered.length} onPage={setPage} />
      </Card>

      {/* Remove confirmation dialog */}
      <Dialog
        open={removingStory !== null}
        onClose={() => (pending ? undefined : setRemovingStory(null))}
        title="Remove this story?"
        footer={
          <>
            <Button variant="secondary" onClick={() => setRemovingStory(null)} disabled={pending}>
              Cancel
            </Button>
            <Button variant="destructive" onClick={confirmDelete} loading={pending}>
              Remove Story
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          <p className="text-sm text-muted-foreground">
            {removingStory ? (
              <>
                This removes <span className="font-semibold text-foreground">{removingStory.authorName}</span>
                &rsquo;s story immediately from mobile feeds and logs the action in the audit trail.
              </>
            ) : (
              "This story will be deleted immediately from mobile feeds."
            )}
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
