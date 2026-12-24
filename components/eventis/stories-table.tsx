"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { CheckCircle2, Eye, ShieldAlert, Sparkles, Trash2 } from "lucide-react";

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

export function StoriesTable({
  payload,
  canManage,
}: {
  payload: AdminStoriesPayload;
  canManage: boolean;
}) {
  const [query, setQuery] = useState("");
  const [stateFilter, setStateFilter] = useState<"all" | "active" | "expired">("all");
  const [mediaFilter, setMediaFilter] = useState("all");
  const [page, setPage] = useState(1);
  const [removingId, setRemovingId] = useState<string | null>(null);
  const [reason, setReason] = useState("");
  const [notice, setNotice] = useState<{ ok: boolean; message: string } | null>(null);
  const [pending, startTransition] = useTransition();

  const needle = query.trim().toLowerCase();
  const filtered = payload.items.filter((story) => {
    if (stateFilter === "active" && story.isExpired) return false;
    if (stateFilter === "expired" && !story.isExpired) return false;
    if (mediaFilter !== "all" && story.mediaType !== mediaFilter) return false;
    if (!needle) return true;
    return [story.authorName, story.organisationName, story.eventTitle, story.caption].some((v) =>
      v?.toLowerCase().includes(needle),
    );
  });

  const current = Math.min(page, Math.max(1, Math.ceil(filtered.length / PAGE_SIZE)));
  const rows = filtered.slice((current - 1) * PAGE_SIZE, current * PAGE_SIZE);

  function confirmDelete() {
    if (!removingId) return;
    const id = removingId;
    startTransition(async () => {
      const res = await deleteStoryAction(id, reason.trim() || "Removed by moderator");
      setNotice(res);
      setRemovingId(null);
      setReason("");
    });
  }

  return (
    <div className="space-y-6">
      {notice ? (
        <div
          role="status"
          className={`flex items-center justify-between gap-3 rounded-xl px-4 py-3 text-sm font-medium ${
            notice.ok ? "bg-success-soft text-success" : "bg-destructive-soft text-destructive"
          }`}
        >
          <span className="flex items-center gap-2">
            {notice.ok ? <CheckCircle2 className="h-4 w-4" /> : <ShieldAlert className="h-4 w-4" />}
            {notice.message}
          </span>
          <button type="button" className="text-xs underline" onClick={() => setNotice(null)}>
            Dismiss
          </button>
        </div>
      ) : null}

      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Active Stories (24h)" value={fmtNumber(payload.summary.active)} icon={Sparkles} tone="success" />
        <StatCard label="Total Stories Loaded" value={fmtNumber(payload.summary.total)} icon={Sparkles} />
        <StatCard label="Expired Stories" value={fmtNumber(payload.summary.expired)} icon={Sparkles} />
        <StatCard label="Total Story Views" value={fmtNumber(payload.summary.totalViews)} icon={Eye} />
      </section>

      <Card>
        <div className="grid gap-3 border-b border-border p-4 sm:grid-cols-[1fr_160px_160px]">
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
              setStateFilter(e.target.value as "all" | "active" | "expired");
              setPage(1);
            }}
          >
            <option value="all">All states</option>
            <option value="active">Active (24h)</option>
            <option value="expired">Expired</option>
          </Select>
          <Select
            aria-label="Filter by media type"
            value={mediaFilter}
            onChange={(e) => {
              setMediaFilter(e.target.value);
              setPage(1);
            }}
          >
            <option value="all">All types</option>
            <option value="image">Image</option>
            <option value="video">Video</option>
            <option value="text">Text</option>
          </Select>
        </div>

        {rows.length === 0 ? (
          <EmptyState
            title="No stories found"
            description="Photo, video, and text stories published on mobile appear here."
          />
        ) : (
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
              {rows.map((story) => (
                <tr key={story.id}>
                  <Td>
                    <div className="flex items-center gap-3">
                      {story.mediaUrl && story.mediaType === "image" ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={story.mediaUrl}
                          alt=""
                          className="h-12 w-9 shrink-0 rounded-lg border border-border object-cover"
                        />
                      ) : (
                        <div
                          className="flex h-12 w-9 shrink-0 items-center justify-center rounded-lg border border-border text-[10px] font-bold uppercase text-white"
                          style={{ backgroundColor: story.background || "#101827" }}
                        >
                          {story.mediaType}
                        </div>
                      )}
                      <div className="min-w-0">
                        <p className="max-w-[240px] truncate text-sm font-medium">
                          {story.caption || `${story.mediaType.toUpperCase()} story`}
                        </p>
                        {story.eventTitle ? (
                          <p className="max-w-[240px] truncate text-xs text-muted-foreground">
                            Linked event: {story.eventTitle}
                          </p>
                        ) : null}
                      </div>
                    </div>
                  </Td>
                  <Td>
                    <div className="flex items-center gap-2">
                      <Avatar name={story.authorName} src={story.authorAvatarUrl} className="h-7 w-7" />
                      <div className="min-w-0">
                        <Link
                          href={`/eventis/users/${story.userId}`}
                          className="block max-w-[160px] truncate text-sm font-semibold text-primary hover:underline"
                        >
                          {story.authorName}
                        </Link>
                        {story.organisationName ? (
                          <span className="block max-w-[160px] truncate text-xs text-muted-foreground">
                            {story.organisationName}
                          </span>
                        ) : null}
                      </div>
                    </div>
                  </Td>
                  <Td><Badge tone="neutral" className="capitalize">{story.mediaType}</Badge></Td>
                  <Td className="text-right tabular-nums">{fmtNumber(story.viewsCount)}</Td>
                  <Td>
                    <Badge tone={story.isExpired ? "neutral" : "success"} dot>
                      {story.isExpired ? "Expired" : "Active"}
                    </Badge>
                  </Td>
                  <Td className="whitespace-nowrap text-muted-foreground">
                    {fmtDateTime(story.createdAt)}
                  </Td>
                  <Td className="text-right">
                    {canManage ? (
                      <Button
                        size="sm"
                        variant="destructive"
                        onClick={() => setRemovingId(story.id)}
                      >
                        <Trash2 className="h-3.5 w-3.5" /> Remove
                      </Button>
                    ) : null}
                  </Td>
                </tr>
              ))}
            </tbody>
          </Table>
        )}
        <Pagination page={current} total={filtered.length} onPage={setPage} />
      </Card>

      <Dialog
        open={removingId !== null}
        onClose={() => (pending ? undefined : setRemovingId(null))}
        title="Remove this story?"
        footer={
          <>
            <Button variant="secondary" onClick={() => setRemovingId(null)} disabled={pending}>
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
            This story will be deleted immediately from mobile feeds and recorded in the admin audit log.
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
