"use client";

import { useEffect, useState, useTransition } from "react";
import Link from "next/link";
import {
  CheckCircle2,
  ExternalLink,
  MessageSquare,
  ShieldAlert,
  Trash2,
} from "lucide-react";

import { PAGE_SIZE, Pagination } from "@/components/shared/pagination";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input, SearchInput, Select } from "@/components/ui/input";
import { Dialog, Drawer } from "@/components/ui/overlay";
import { EmptyState } from "@/components/ui/states";
import { Table, Td, Th } from "@/components/ui/table";
import {
  deleteEventAction,
  deleteEventCommentAction,
  fetchEventCommentsAction,
  updateEventStatusAction,
} from "@/lib/eventis/platform-actions";
import type { AdminEventComment } from "@/lib/eventis/platform-data";
import { fmtDate, fmtDateTime, fmtNumber } from "@/lib/format";
import type { AdminEvent, EventStatus } from "@/types";

export interface OrganiserInfo {
  id: string;
  name: string;
  phone: string;
  email: string | null;
  suspended: boolean;
}

const STATUS_LABEL: Record<string, string> = {
  published: "Published",
  draft: "Draft",
  paused: "Paused",
  cancelled: "Cancelled",
};

export function EventStatusBadge({ status }: { status: EventStatus | "paused" }) {
  const tone =
    status === "published"
      ? "success"
      : status === "cancelled"
        ? "danger"
        : status === "paused"
          ? "warning"
          : "neutral";
  return (
    <Badge tone={tone} dot>
      {STATUS_LABEL[status] ?? status}
    </Badge>
  );
}

export function EventsTable({
  events,
  organisers,
  canManage,
  truncatedTotal,
}: {
  events: AdminEvent[];
  organisers: Record<string, OrganiserInfo>;
  canManage: boolean;
  truncatedTotal?: number;
}) {
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("all");
  const [category, setCategory] = useState("all");
  const [page, setPage] = useState(1);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [reason, setReason] = useState("");
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [comments, setComments] = useState<AdminEventComment[]>([]);
  const [commentsLoading, setCommentsLoading] = useState(false);
  const [notice, setNotice] = useState<{ ok: boolean; message: string } | null>(null);
  const [pending, startTransition] = useTransition();

  const categories = [
    ...new Set(events.map((event) => event.category).filter((value): value is string => Boolean(value))),
  ].sort();
  const needle = query.trim().toLowerCase();

  const filtered = events.filter((event) => {
    if (status !== "all" && event.status !== status) return false;
    if (category !== "all" && event.category !== category) return false;
    if (!needle) return true;
    return [event.title, event.location, event.category, organisers[event.poster_id]?.name].some((value) =>
      value?.toLowerCase().includes(needle),
    );
  });

  const pages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const current = Math.min(page, pages);
  const rows = filtered.slice((current - 1) * PAGE_SIZE, current * PAGE_SIZE);
  const selected = events.find((event) => event.id === selectedId) ?? null;
  const organiser = selected ? organisers[selected.poster_id] : undefined;

  useEffect(() => {
    if (!selectedId) {
      setComments([]);
      return;
    }
    let active = true;
    setCommentsLoading(true);
    void fetchEventCommentsAction(selectedId).then((res) => {
      if (!active) return;
      setCommentsLoading(false);
      if (res.ok && res.data) setComments(res.data);
      else setComments([]);
    });
    return () => {
      active = false;
    };
  }, [selectedId]);

  function changeStatus(nextStatus: "published" | "draft" | "paused" | "cancelled") {
    if (!selected) return;
    startTransition(async () => {
      const res = await updateEventStatusAction(
        selected.id,
        nextStatus,
        reason.trim() || `Status updated to ${nextStatus} by admin`,
      );
      setNotice(res);
      if (res.ok) setReason("");
    });
  }

  function removeEvent() {
    if (!selected) return;
    startTransition(async () => {
      const res = await deleteEventAction(
        selected.id,
        reason.trim() || "Removed by administrator",
      );
      setNotice(res);
      setConfirmDelete(false);
      if (res.ok) {
        setSelectedId(null);
        setReason("");
      }
    });
  }

  function removeComment(commentId: string) {
    if (!selected) return;
    startTransition(async () => {
      const res = await deleteEventCommentAction(
        selected.id,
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

  return (
    <>
      {notice ? (
        <div
          role="status"
          className={`mb-4 flex items-center justify-between gap-3 rounded-xl px-4 py-3 text-sm font-medium ${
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

      {truncatedTotal ? (
        <p className="mb-4 rounded-xl bg-info-soft px-4 py-2.5 text-xs text-primary">
          Showing the newest {fmtNumber(events.length)} of {fmtNumber(truncatedTotal)} events.
        </p>
      ) : null}

      <Card>
        <div className="grid gap-3 border-b border-border p-4 sm:grid-cols-[1fr_170px_170px]">
          <SearchInput
            aria-label="Search events"
            placeholder="Search title, venue, category, organiser…"
            value={query}
            onChange={(event) => {
              setQuery(event.target.value);
              setPage(1);
            }}
          />
          <Select
            aria-label="Filter by status"
            value={status}
            onChange={(event) => {
              setStatus(event.target.value);
              setPage(1);
            }}
          >
            <option value="all">All statuses</option>
            <option value="published">Published</option>
            <option value="draft">Draft</option>
            <option value="paused">Paused</option>
            <option value="cancelled">Cancelled</option>
          </Select>
          <Select
            aria-label="Filter by category"
            value={category}
            onChange={(event) => {
              setCategory(event.target.value);
              setPage(1);
            }}
          >
            <option value="all">All categories</option>
            {categories.map((item) => (
              <option key={item} value={item}>
                {item}
              </option>
            ))}
          </Select>
        </div>

        {rows.length === 0 ? (
          <EmptyState
            title={events.length === 0 ? "No events yet" : "No events match your filters"}
            description={
              events.length === 0
                ? "Events created by organisers will appear here."
                : "Try a different search or clear the filters."
            }
          />
        ) : (
          <Table>
            <thead>
              <tr>
                <Th>Event</Th>
                <Th>Organiser</Th>
                <Th>Date</Th>
                <Th>Category</Th>
                <Th>Status</Th>
                <Th className="text-right">Views</Th>
              </tr>
            </thead>
            <tbody>
              {rows.map((event) => (
                <tr
                  key={event.id}
                  className="cursor-pointer hover:bg-muted/60"
                  onClick={() => setSelectedId(event.id)}
                >
                  <Td>
                    <button
                      type="button"
                      className="text-left"
                      onClick={(e) => {
                        e.stopPropagation();
                        setSelectedId(event.id);
                      }}
                    >
                      <span className="block max-w-[240px] truncate font-semibold">{event.title}</span>
                      <span className="block max-w-[240px] truncate text-xs text-muted-foreground">
                        {event.location}
                      </span>
                    </button>
                  </Td>
                  <Td className="max-w-[180px] truncate">
                    {organisers[event.poster_id]?.name ?? (
                      <span className="text-muted-foreground">Unknown</span>
                    )}
                  </Td>
                  <Td className="whitespace-nowrap text-muted-foreground">
                    {fmtDate(event.start_date)} · {event.time}
                  </Td>
                  <Td>{event.category ?? <span className="text-muted-foreground">—</span>}</Td>
                  <Td>
                    <EventStatusBadge status={event.status} />
                  </Td>
                  <Td className="text-right tabular-nums">{fmtNumber(event.views_count)}</Td>
                </tr>
              ))}
            </tbody>
          </Table>
        )}
        <Pagination page={current} total={filtered.length} onPage={setPage} />
      </Card>

      <Drawer
        open={selected !== null}
        onClose={() => setSelectedId(null)}
        title={selected?.title ?? ""}
        description={selected ? `Event ID ${selected.id}` : undefined}
      >
        {selected ? (
          <div className="space-y-5">
            <EventStatusBadge status={selected.status} />

            {canManage ? (
              <div className="space-y-3 rounded-xl border border-border bg-surface p-4">
                <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  Moderation Controls
                </p>
                <Input
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder="Optional moderation note / reason…"
                  maxLength={500}
                />
                <div className="flex flex-wrap gap-2">
                  {selected.status !== "published" ? (
                    <Button size="sm" variant="success" disabled={pending} onClick={() => changeStatus("published")}>
                      Publish
                    </Button>
                  ) : null}
                  {selected.status === "published" ? (
                    <Button size="sm" variant="secondary" disabled={pending} onClick={() => changeStatus("paused")}>
                      Pause
                    </Button>
                  ) : null}
                  {selected.status !== "cancelled" ? (
                    <Button size="sm" variant="secondary" disabled={pending} onClick={() => changeStatus("cancelled")}>
                      Cancel event
                    </Button>
                  ) : null}
                  <Button size="sm" variant="destructive" disabled={pending} onClick={() => setConfirmDelete(true)}>
                    <Trash2 className="h-3.5 w-3.5" /> Delete
                  </Button>
                </div>
              </div>
            ) : null}

            <dl className="grid grid-cols-[110px_1fr] gap-x-3 gap-y-3 text-sm">
              <Row label="Date" value={`${fmtDate(selected.start_date)} at ${selected.time}`} />
              <Row label="Venue" value={selected.location} />
              <Row label="Category" value={selected.category} />
              <Row label="Views" value={fmtNumber(selected.views_count)} />
              <Row label="Created" value={fmtDateTime(selected.created_at)} />
              <Row label="Updated" value={fmtDateTime(selected.updated_at)} />
              <Row label="Description" value={selected.description} />
            </dl>

            <div className="rounded-xl border border-border bg-surface p-4">
              <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                Organiser
              </p>
              {organiser ? (
                <div className="mt-2 space-y-1 text-sm">
                  <p className="font-semibold">
                    <Link href={`/eventis/users/${organiser.id}`} className="inline-flex items-center gap-1 text-primary hover:underline">
                      {organiser.name} <ExternalLink className="h-3 w-3" />
                    </Link>
                    {organiser.suspended ? (
                      <Badge tone="danger" className="ml-2">
                        Suspended
                      </Badge>
                    ) : null}
                  </p>
                  <p className="text-muted-foreground">{organiser.phone}</p>
                  {organiser.email ? <p className="text-muted-foreground">{organiser.email}</p> : null}
                </div>
              ) : (
                <p className="mt-2 text-sm text-muted-foreground">Organiser record not found.</p>
              )}
            </div>

            <div className="space-y-2 rounded-xl border border-border p-4">
              <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                <MessageSquare className="h-3.5 w-3.5" /> Event Comments ({comments.length})
              </p>
              {commentsLoading ? (
                <p className="text-xs text-muted-foreground">Loading comments…</p>
              ) : comments.length === 0 ? (
                <p className="text-xs text-muted-foreground">No comments on this event.</p>
              ) : (
                <ul className="divide-y divide-border text-sm">
                  {comments.map((comment) => (
                    <li key={comment.id} className="flex items-start justify-between gap-3 py-2.5">
                      <div className="min-w-0">
                        <p className="text-xs font-semibold">
                          {comment.authorName}{" "}
                          <span className="font-normal text-muted-foreground">
                            · {fmtDateTime(comment.createdAt)}
                          </span>
                        </p>
                        <p className={comment.deletedAt ? "text-xs italic text-muted-foreground line-through" : "text-sm"}>
                          {comment.body}
                        </p>
                      </div>
                      {canManage && !comment.deletedAt ? (
                        <Button
                          size="sm"
                          variant="ghost"
                          disabled={pending}
                          onClick={() => removeComment(comment.id)}
                          title="Delete comment"
                        >
                          <Trash2 className="h-3.5 w-3.5 text-destructive" />
                        </Button>
                      ) : null}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        ) : null}
      </Drawer>

      <Dialog
        open={confirmDelete && selected !== null}
        onClose={() => (pending ? undefined : setConfirmDelete(false))}
        title="Permanently delete this event?"
        description={selected?.title}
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
          This permanently deletes the event and its associated records. If tickets were sold, prefer cancelling instead of deleting.
        </p>
      </Dialog>
    </>
  );
}

function Row({ label, value }: { label: string; value: string | null | undefined }) {
  return (
    <>
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="break-words font-medium">{value || "—"}</dd>
    </>
  );
}
