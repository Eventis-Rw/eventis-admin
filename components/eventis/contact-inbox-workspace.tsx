"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  CheckCircle2,
  Clock,
  Inbox,
  Mail,
  RefreshCw,
  Search,
  Send,
  X,
} from "lucide-react";

import { updateContactMessageAction } from "@/app/(console)/eventis/contact-inbox/actions";
import { PAGE_SIZE, Pagination } from "@/components/shared/pagination";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/states";
import { Table, Td, Th } from "@/components/ui/table";
import type {
  ContactMessageItem,
  ContactMessageStatus,
} from "@/lib/eventis/contact-data";
import { fmtDateTime, fmtNumber } from "@/lib/format";
import { cn } from "@/lib/utils";

type FilterStatus = "ALL" | ContactMessageStatus;

const STATUS_META: Record<
  ContactMessageStatus,
  { label: string; tone: "warning" | "info" | "success" }
> = {
  OPEN: { label: "Open", tone: "warning" },
  IN_PROGRESS: { label: "In progress", tone: "info" },
  RESOLVED: { label: "Resolved", tone: "success" },
};

export function ContactInboxWorkspace({
  initialItems,
  canManage,
}: {
  initialItems: ContactMessageItem[];
  canManage: boolean;
}) {
  const router = useRouter();
  const [items, setItems] = useState<ContactMessageItem[]>(initialItems);
  const [statusFilter, setStatusFilter] = useState<FilterStatus>("ALL");
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [noteDraft, setNoteDraft] = useState("");
  const [banner, setBanner] = useState<{
    tone: "success" | "error";
    text: string;
  } | null>(null);
  const [isPending, startTransition] = useTransition();
  const [isRefreshing, startRefresh] = useTransition();

  const selected = useMemo(
    () => items.find((item) => item.id === selectedId) ?? null,
    [items, selectedId],
  );

  const counts = useMemo(() => {
    let open = 0;
    let inProgress = 0;
    let resolved = 0;
    for (const item of items) {
      if (item.status === "OPEN") open += 1;
      else if (item.status === "IN_PROGRESS") inProgress += 1;
      else if (item.status === "RESOLVED") resolved += 1;
    }
    return { all: items.length, open, inProgress, resolved };
  }, [items]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return items.filter((item) => {
      if (statusFilter !== "ALL" && item.status !== statusFilter) return false;
      if (!q) return true;
      return (
        item.name.toLowerCase().includes(q) ||
        item.email.toLowerCase().includes(q) ||
        item.message.toLowerCase().includes(q) ||
        (item.adminNote?.toLowerCase().includes(q) ?? false)
      );
    });
  }, [items, statusFilter, query]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const paged = filtered.slice(
    (safePage - 1) * PAGE_SIZE,
    safePage * PAGE_SIZE,
  );

  function openDetail(item: ContactMessageItem) {
    setSelectedId(item.id);
    setNoteDraft(item.adminNote ?? "");
    setBanner(null);
  }

  function handleUpdate(
    messageId: string,
    payload: { status?: ContactMessageStatus; adminNote?: string | null },
  ) {
    setBanner(null);
    startTransition(async () => {
      const res = await updateContactMessageAction(messageId, payload);
      if (!res.ok) {
        setBanner({ tone: "error", text: res.message });
        return;
      }
      if (res.item) {
        const updated = res.item;
        setItems((prev) =>
          prev.map((row) => (row.id === updated.id ? updated : row)),
        );
        if (selectedId === updated.id) {
          setNoteDraft(updated.adminNote ?? "");
        }
      }
      setBanner({ tone: "success", text: res.message });
    });
  }

  function handleRefresh() {
    startRefresh(() => {
      router.refresh();
    });
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">
            Contact inbox
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Public messages submitted through the Eventis website Contact Us
            form.
          </p>
        </div>

        <Button
          variant="secondary"
          size="sm"
          loading={isRefreshing}
          onClick={handleRefresh}
        >
          <RefreshCw className="h-3.5 w-3.5" aria-hidden />
          Refresh
        </Button>
      </div>

      {/* KPI summary strip */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Card className="p-4">
          <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            <span>Total</span>
            <Inbox className="h-4 w-4 text-muted-foreground" aria-hidden />
          </div>
          <p className="mt-2 text-2xl font-bold tabular-nums text-foreground">
            {fmtNumber(counts.all)}
          </p>
        </Card>
        <Card className="p-4">
          <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-warning">
            <span>Open</span>
            <Mail className="h-4 w-4 text-warning" aria-hidden />
          </div>
          <p className="mt-2 text-2xl font-bold tabular-nums text-foreground">
            {fmtNumber(counts.open)}
          </p>
        </Card>
        <Card className="p-4">
          <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-primary">
            <span>In progress</span>
            <Clock className="h-4 w-4 text-primary" aria-hidden />
          </div>
          <p className="mt-2 text-2xl font-bold tabular-nums text-foreground">
            {fmtNumber(counts.inProgress)}
          </p>
        </Card>
        <Card className="p-4">
          <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-success">
            <span>Resolved</span>
            <CheckCircle2 className="h-4 w-4 text-success" aria-hidden />
          </div>
          <p className="mt-2 text-2xl font-bold tabular-nums text-foreground">
            {fmtNumber(counts.resolved)}
          </p>
        </Card>
      </div>

      {banner ? (
        <div
          role={banner.tone === "error" ? "alert" : "status"}
          className={cn(
            "flex items-center justify-between rounded-xl border px-4 py-2.5 text-sm font-medium",
            banner.tone === "success"
              ? "border-success/30 bg-success-soft text-success"
              : "border-destructive/30 bg-destructive/10 text-destructive",
          )}
        >
          <span>{banner.text}</span>
          <button
            type="button"
            onClick={() => setBanner(null)}
            className="opacity-70 hover:opacity-100"
            aria-label="Dismiss notification"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      ) : null}

      {/* Filter & search bar */}
      <Card className="overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-4 py-3">
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { id: "ALL", label: "All", count: counts.all },
                { id: "OPEN", label: "Open", count: counts.open },
                {
                  id: "IN_PROGRESS",
                  label: "In progress",
                  count: counts.inProgress,
                },
                { id: "RESOLVED", label: "Resolved", count: counts.resolved },
              ] as const
            ).map((tab) => {
              const active = statusFilter === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    setStatusFilter(tab.id);
                    setPage(1);
                  }}
                  className={cn(
                    "inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors",
                    active
                      ? "bg-primary text-primary-foreground"
                      : "text-muted-foreground hover:bg-muted hover:text-foreground",
                  )}
                >
                  <span>{tab.label}</span>
                  <span
                    className={cn(
                      "rounded-full px-1.5 py-0.5 text-[11px] tabular-nums",
                      active
                        ? "bg-black/20 text-primary-foreground"
                        : "bg-muted text-muted-foreground",
                    )}
                  >
                    {tab.count}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="relative w-full sm:w-72">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
              aria-hidden
            />
            <input
              type="search"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setPage(1);
              }}
              placeholder="Search name, email, message..."
              className="h-9 w-full rounded-xl border border-border bg-surface pl-9 pr-3 text-sm text-foreground placeholder:text-muted-foreground focus:border-primary focus:outline-none"
            />
          </div>
        </div>

        {/* Messages Table */}
        {paged.length === 0 ? (
          <div className="p-8">
            <EmptyState
              title={
                items.length === 0
                  ? "No contact messages yet"
                  : "No matching messages"
              }
              description={
                items.length === 0
                  ? "Submissions from the Eventis website Contact Us page will appear here."
                  : "Try clearing your search or switching the status filter."
              }
            />
          </div>
        ) : (
          <>
            <Table>
              <thead>
                <tr>
                  <Th>Sender</Th>
                  <Th>Message</Th>
                  <Th>Status</Th>
                  <Th>Received</Th>
                  <Th className="text-right">Actions</Th>
                </tr>
              </thead>
              <tbody>
                {paged.map((item) => {
                  const meta = STATUS_META[item.status];
                  const isSelected = selectedId === item.id;
                  return (
                    <tr
                      key={item.id}
                      onClick={() => openDetail(item)}
                      className={cn(
                        "cursor-pointer",
                        isSelected && "bg-primary-soft/40",
                      )}
                    >
                      <Td>
                        <div className="font-semibold text-foreground">
                          {item.name}
                        </div>
                        <div className="text-xs text-muted-foreground">
                          {item.email}
                        </div>
                      </Td>
                      <Td className="max-w-md">
                        <p className="line-clamp-2 text-sm text-foreground/90">
                          {item.message}
                        </p>
                        {item.adminNote ? (
                          <p className="mt-1 line-clamp-1 text-xs text-muted-foreground">
                            Note: {item.adminNote}
                          </p>
                        ) : null}
                      </Td>
                      <Td>
                        <Badge tone={meta.tone} dot>
                          {meta.label}
                        </Badge>
                      </Td>
                      <Td className="whitespace-nowrap text-xs text-muted-foreground">
                        {fmtDateTime(item.createdAt)}
                      </Td>
                      <Td
                        className="whitespace-nowrap text-right"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <div className="inline-flex items-center justify-end gap-1.5">
                          <Button
                            size="sm"
                            variant="secondary"
                            onClick={() => openDetail(item)}
                          >
                            View
                          </Button>
                          {canManage && item.status !== "RESOLVED" ? (
                            <Button
                              size="sm"
                              variant="ghost"
                              disabled={isPending}
                              onClick={() =>
                                handleUpdate(item.id, { status: "RESOLVED" })
                              }
                            >
                              Resolve
                            </Button>
                          ) : null}
                        </div>
                      </Td>
                    </tr>
                  );
                })}
              </tbody>
            </Table>

            <div className="border-t border-border px-4 py-3">
              <Pagination
                page={safePage}
                total={filtered.length}
                onPage={setPage}
              />
            </div>
          </>
        )}
      </Card>

      {/* Slide-over Message Detail Drawer */}
      {selected ? (
        <div
          className="fixed inset-0 z-50 flex justify-end bg-black/60 backdrop-blur-[2px]"
          onClick={() => setSelectedId(null)}
        >
          <aside
            role="dialog"
            aria-modal="true"
            aria-label={`Message from ${selected.name}`}
            className="flex h-full w-full max-w-lg flex-col border-l border-border bg-background shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4 border-b border-border px-6 py-4">
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <h2 className="truncate text-lg font-bold text-foreground">
                    {selected.name}
                  </h2>
                  <Badge tone={STATUS_META[selected.status].tone} dot>
                    {STATUS_META[selected.status].label}
                  </Badge>
                </div>
                <a
                  href={`mailto:${selected.email}?subject=${encodeURIComponent("Re: Your Eventis inquiry")}`}
                  className="mt-0.5 block truncate text-xs font-medium text-primary hover:underline"
                >
                  {selected.email}
                </a>
              </div>
              <button
                type="button"
                onClick={() => setSelectedId(null)}
                aria-label="Close message drawer"
                className="rounded-lg p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex-1 space-y-5 overflow-y-auto px-6 py-5">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
                <span>Received {fmtDateTime(selected.createdAt)}</span>
                <span>Updated {fmtDateTime(selected.updatedAt)}</span>
              </div>

              <div className="rounded-xl border border-border bg-surface p-4">
                <p className="mb-2 text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                  Message
                </p>
                <p className="whitespace-pre-wrap text-sm leading-relaxed text-foreground">
                  {selected.message}
                </p>
              </div>

              {canManage ? (
                <>
                  <div>
                    <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                      Status
                    </p>
                    <div className="flex flex-wrap gap-2">
                      {(
                        ["OPEN", "IN_PROGRESS", "RESOLVED"] as ContactMessageStatus[]
                      ).map((st) => {
                        const active = selected.status === st;
                        return (
                          <Button
                            key={st}
                            size="sm"
                            variant={active ? "primary" : "secondary"}
                            disabled={isPending || active}
                            onClick={() =>
                              handleUpdate(selected.id, { status: st })
                            }
                          >
                            {STATUS_META[st].label}
                          </Button>
                        );
                      })}
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor="contact-admin-note"
                      className="mb-2 block text-xs font-semibold uppercase tracking-wider text-muted-foreground"
                    >
                      Internal staff note
                    </label>
                    <textarea
                      id="contact-admin-note"
                      rows={3}
                      value={noteDraft}
                      onChange={(e) => setNoteDraft(e.target.value)}
                      placeholder="Add a private note for the Eventis team..."
                      className="w-full rounded-xl border border-border bg-surface px-3.5 py-2.5 text-sm text-foreground placeholder:text-muted-foreground focus:border-primary focus:outline-none"
                    />
                    <div className="mt-2 flex justify-end">
                      <Button
                        size="sm"
                        variant="secondary"
                        loading={isPending}
                        onClick={() =>
                          handleUpdate(selected.id, {
                            adminNote: noteDraft.trim() || null,
                          })
                        }
                      >
                        Save note
                      </Button>
                    </div>
                  </div>
                </>
              ) : null}
            </div>

            <div className="flex items-center justify-between gap-3 border-t border-border px-6 py-4">
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setSelectedId(null)}
              >
                Close
              </Button>
              <a
                href={`mailto:${selected.email}?subject=${encodeURIComponent("Re: Your Eventis inquiry")}`}
                className="inline-flex h-9 items-center justify-center gap-2 rounded-xl bg-primary px-4 text-sm font-semibold text-primary-foreground transition-opacity hover:opacity-90"
              >
                <Send className="h-3.5 w-3.5" aria-hidden />
                Reply via Email
              </a>
            </div>
          </aside>
        </div>
      ) : null}
    </div>
  );
}
