"use client";

import { useMemo, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  CheckCircle2,
  Clock3,
  RefreshCw,
  RotateCcw,
  Search,
  ShieldAlert,
  Trash2,
  UserCheck,
  X,
} from "lucide-react";

import { reactivateAccountDeletionAction } from "@/app/(console)/eventis/users/account-deletions/actions";
import { PAGE_SIZE, Pagination } from "@/components/shared/pagination";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Dialog } from "@/components/ui/overlay";
import { EmptyState } from "@/components/ui/states";
import { Table, Td, Th } from "@/components/ui/table";
import { fmtDate, fmtDateTime, fmtNumber, maskPhone } from "@/lib/format";
import { cn } from "@/lib/utils";
import type {
  AccountDeletionEvent,
  AccountDeletionsPayload,
  PendingAccountDeletion,
} from "@/types";

type DeletionTab = "pending" | "reopen" | "recovered" | "completed";

function identify(user: PendingAccountDeletion): string {
  return (
    user.displayName ||
    [user.firstName, user.lastName].filter(Boolean).join(" ") ||
    user.username ||
    user.email ||
    user.phone ||
    "Account"
  );
}

function daysUntil(iso: string | null, nowMs: number): { label: string; urgent: boolean } {
  if (!iso) return { label: "—", urgent: false };
  const ms = new Date(iso).getTime() - nowMs;
  const days = Math.ceil(ms / (24 * 60 * 60 * 1000));
  if (days <= 0) return { label: "Due now", urgent: true };
  return { label: `${days} day${days === 1 ? "" : "s"}`, urgent: days <= 5 };
}

function formatActorRole(role: string): string {
  const normalized = role.toLowerCase();
  if (normalized === "system") return "System";
  if (normalized === "user" || normalized === "customer") return "Account holder";
  if (normalized === "admin") return "Administrator";
  return role.replace(/_/g, " ");
}

export function AccountDeletionsView({
  data,
  nowMs,
}: {
  data: AccountDeletionsPayload;
  nowMs: number;
}) {
  const router = useRouter();
  const [refreshing, startRefresh] = useTransition();
  const [tab, setTab] = useState<DeletionTab>("pending");
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  const [target, setTarget] = useState<PendingAccountDeletion | null>(null);
  const [notice, setNotice] = useState<{ ok: boolean; message: string } | null>(null);
  const [pending, startTransition] = useTransition();

  const buckets = useMemo(() => {
    const reopen = data.pending.filter((u) => Boolean(u.reactivationRequestedAt));
    const recovered = data.events.filter((e) => e.action === "account.deletion.cancelled");
    const completed = data.events.filter((e) => e.action === "account.deletion.completed");
    return { pending: data.pending, reopen, recovered, completed };
  }, [data]);

  const pendingById = useMemo(() => {
    const map = new Map<string, PendingAccountDeletion>();
    for (const user of data.pending) map.set(user.id, user);
    return map;
  }, [data.pending]);

  const needle = query.trim().toLowerCase();
  const isPendingTab = tab === "pending" || tab === "reopen";

  const filteredPending = useMemo(() => {
    const source = tab === "reopen" ? buckets.reopen : buckets.pending;
    if (!needle) return source;
    return source.filter((user) =>
      [identify(user), user.email, user.phone, user.username].some((value) =>
        value?.toLowerCase().includes(needle),
      ),
    );
  }, [buckets.pending, buckets.reopen, tab, needle]);

  const filteredEvents = useMemo(() => {
    const source = tab === "completed" ? buckets.completed : buckets.recovered;
    if (!needle) return source;
    return source.filter((event) => {
      const matched = event.subjectId ? pendingById.get(event.subjectId) : undefined;
      return [
        matched ? identify(matched) : null,
        event.subjectId,
        formatActorRole(event.actorRole),
        event.createdAt,
      ].some((value) => value?.toLowerCase().includes(needle));
    });
  }, [buckets.completed, buckets.recovered, tab, needle, pendingById]);

  const totalCount = isPendingTab ? filteredPending.length : filteredEvents.length;
  const pages = Math.max(1, Math.ceil(totalCount / PAGE_SIZE));
  const currentPage = Math.min(page, pages);
  const pendingRows = isPendingTab
    ? filteredPending.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE)
    : [];
  const eventRows = !isPendingTab
    ? filteredEvents.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE)
    : [];

  function switchTab(next: DeletionTab) {
    setTab(next);
    setPage(1);
  }

  function runReactivate() {
    if (!target) return;
    startTransition(async () => {
      const result = await reactivateAccountDeletionAction(target.id);
      setNotice(result);
      setTarget(null);
      if (result.ok) router.refresh();
    });
  }

  const tabs: { id: DeletionTab; label: string; count: number }[] = [
    { id: "pending", label: "Pending", count: buckets.pending.length },
    { id: "reopen", label: "Reopen requested", count: buckets.reopen.length },
    { id: "recovered", label: "Recovered", count: buckets.recovered.length },
    { id: "completed", label: "Deletion completed", count: buckets.completed.length },
  ];

  return (
    <div className="space-y-6">
      {/* Clean Header */}
      <section className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">Account deletions</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            30-day recovery queue, reopen requests, recoveries, and completed deletions.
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

      {/* 4 Clickable Glass Summary Cards */}
      <section aria-label="Deletion summary" className="grid gap-3.5 sm:grid-cols-2 xl:grid-cols-4">
        <button
          type="button"
          onClick={() => switchTab("pending")}
          className={cn(
            "glass-panel rounded-2xl border p-4 text-left transition-colors hover:border-primary/45",
            tab === "pending" && "border-primary/50",
          )}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-muted-foreground">Pending Deletions</span>
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-warning-soft text-warning">
              <Clock3 className="h-4 w-4" aria-hidden />
            </span>
          </div>
          <p className="mt-2.5 text-2xl font-bold tabular-nums text-foreground">
            {fmtNumber(buckets.pending.length)}
          </p>
          <p className="mt-1 text-xs text-muted-foreground">In 30-day recovery window</p>
        </button>

        <button
          type="button"
          onClick={() => switchTab("reopen")}
          className={cn(
            "glass-panel rounded-2xl border p-4 text-left transition-colors hover:border-primary/45",
            tab === "reopen" && "border-primary/50",
          )}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-muted-foreground">Reopen Requests</span>
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-primary-soft text-primary">
              <RotateCcw className="h-4 w-4" aria-hidden />
            </span>
          </div>
          <p className="mt-2.5 text-2xl font-bold tabular-nums text-foreground">
            {fmtNumber(buckets.reopen.length)}
          </p>
          <p className="mt-1 text-xs text-muted-foreground">Awaiting manual review</p>
        </button>

        <button
          type="button"
          onClick={() => switchTab("recovered")}
          className={cn(
            "glass-panel rounded-2xl border p-4 text-left transition-colors hover:border-primary/45",
            tab === "recovered" && "border-primary/50",
          )}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-muted-foreground">Recovered</span>
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-success-soft text-success">
              <UserCheck className="h-4 w-4" aria-hidden />
            </span>
          </div>
          <p className="mt-2.5 text-2xl font-bold tabular-nums text-foreground">
            {fmtNumber(buckets.recovered.length)}
          </p>
          <p className="mt-1 text-xs text-muted-foreground">Restored before purge</p>
        </button>

        <button
          type="button"
          onClick={() => switchTab("completed")}
          className={cn(
            "glass-panel rounded-2xl border p-4 text-left transition-colors hover:border-primary/45",
            tab === "completed" && "border-primary/50",
          )}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-muted-foreground">Deletion Completed</span>
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-destructive-soft text-destructive">
              <Trash2 className="h-4 w-4" aria-hidden />
            </span>
          </div>
          <p className="mt-2.5 text-2xl font-bold tabular-nums text-foreground">
            {fmtNumber(buckets.completed.length)}
          </p>
          <p className="mt-1 text-xs text-muted-foreground">Permanently removed</p>
        </button>
      </section>

      {/* Single Unified, Paginated Table */}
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
                placeholder={
                  isPendingTab
                    ? "Search account name, email, or phone…"
                    : "Search by actor, date, or account…"
                }
                aria-label="Search account deletions"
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

            <p className="text-xs font-medium text-muted-foreground">
              <strong className="font-semibold text-foreground">{fmtNumber(totalCount)}</strong>{" "}
              record{totalCount === 1 ? "" : "s"}
            </p>
          </div>

          <div
            role="tablist"
            aria-label="Filter deletion records"
            className="flex flex-wrap items-center gap-1.5"
          >
            {tabs.map((item) => {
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

        {isPendingTab ? (
          pendingRows.length === 0 ? (
            <div className="p-10">
              <EmptyState
                title={
                  tab === "reopen"
                    ? "No reopen requests"
                    : "No accounts pending deletion"
                }
                description={
                  tab === "reopen"
                    ? "Manual account reactivation requests will appear here."
                    : "Accounts entering the 30-day recovery window will appear here."
                }
              />
            </div>
          ) : (
            <Table>
              <thead>
                <tr>
                  <Th>Account</Th>
                  <Th>Contact</Th>
                  <Th>Requested</Th>
                  <Th>Scheduled Purge</Th>
                  <Th>Time Left</Th>
                  <Th>Status</Th>
                  <Th className="text-right">Action</Th>
                </tr>
              </thead>
              <tbody>
                {pendingRows.map((user) => {
                  const name = identify(user);
                  const remaining = daysUntil(user.scheduledPurgeAt, nowMs);
                  return (
                    <tr key={user.id}>
                      <Td>
                        <div className="flex items-center gap-3">
                          <Avatar name={name} className="h-8 w-8 text-[11px]" />
                          <span className="max-w-[180px] truncate font-semibold text-foreground">
                            {name}
                          </span>
                        </div>
                      </Td>
                      <Td className="text-xs text-muted-foreground">
                        {user.email || (user.phone ? maskPhone(user.phone) : "—")}
                      </Td>
                      <Td className="whitespace-nowrap text-xs text-muted-foreground">
                        {user.deletionRequestedAt ? fmtDate(user.deletionRequestedAt) : "—"}
                      </Td>
                      <Td className="whitespace-nowrap text-xs text-muted-foreground">
                        {user.scheduledPurgeAt ? fmtDate(user.scheduledPurgeAt) : "—"}
                      </Td>
                      <Td>
                        <Badge tone={remaining.urgent ? "danger" : "warning"}>
                          {remaining.label}
                        </Badge>
                      </Td>
                      <Td>
                        {user.reactivationRequestedAt ? (
                          <Badge tone="info" dot>
                            Reopen requested
                          </Badge>
                        ) : (
                          <Badge tone="warning" dot>
                            In recovery
                          </Badge>
                        )}
                      </Td>
                      <Td className="text-right">
                        <div className="inline-flex items-center justify-end gap-1.5">
                          <Link
                            href={`/eventis/users/${user.id}`}
                            className="inline-flex items-center gap-1 rounded-full border border-border/80 bg-surface/70 px-3 py-1 text-xs font-semibold text-foreground transition-colors hover:border-primary/45 hover:text-primary"
                          >
                            <span>View</span>
                          </Link>
                          <button
                            type="button"
                            onClick={() => setTarget(user)}
                            className="inline-flex items-center gap-1 rounded-full border border-success/30 bg-success-soft/50 px-3 py-1 text-xs font-semibold text-success transition-colors hover:bg-success-soft"
                          >
                            Reactivate
                          </button>
                        </div>
                      </Td>
                    </tr>
                  );
                })}
              </tbody>
            </Table>
          )
        ) : eventRows.length === 0 ? (
          <div className="p-10">
            <EmptyState
              title={
                tab === "completed"
                  ? "No permanently deleted accounts"
                  : "No recovered accounts yet"
              }
              description={
                tab === "completed"
                  ? "Accounts that complete the 30-day purge window are logged here."
                  : "Accounts restored during the 30-day recovery window are logged here."
              }
            />
          </div>
        ) : (
          <Table>
            <thead>
              <tr>
                <Th>When</Th>
                <Th>Status</Th>
                <Th>Account</Th>
                <Th>Triggered By</Th>
                {tab === "recovered" ? <Th className="text-right">Action</Th> : null}
              </tr>
            </thead>
            <tbody>
              {eventRows.map((event) => (
                <HistoryRow
                  key={event.id}
                  event={event}
                  completed={tab === "completed"}
                  pendingById={pendingById}
                />
              ))}
            </tbody>
          </Table>
        )}

        <Pagination page={currentPage} total={totalCount} onPage={setPage} />
      </Card>

      <Dialog
        open={target !== null}
        onClose={() => (pending ? undefined : setTarget(null))}
        title="Reactivate this account?"
        description={target ? identify(target) : undefined}
        footer={
          <>
            <Button variant="secondary" onClick={() => setTarget(null)} disabled={pending}>
              Cancel
            </Button>
            <Button variant="success" onClick={runReactivate} loading={pending}>
              Reactivate
            </Button>
          </>
        }
      >
        <p className="text-sm text-muted-foreground">
          This cancels the pending deletion immediately and restores account access.
        </p>
      </Dialog>
    </div>
  );
}

function HistoryRow({
  event,
  completed,
  pendingById,
}: {
  event: AccountDeletionEvent;
  completed: boolean;
  pendingById: Map<string, PendingAccountDeletion>;
}) {
  const matched = event.subjectId ? pendingById.get(event.subjectId) : undefined;

  return (
    <tr>
      <Td className="whitespace-nowrap text-xs text-muted-foreground">
        {fmtDateTime(event.createdAt)}
      </Td>
      <Td>
        <Badge tone={completed ? "danger" : "success"} dot>
          {completed ? "Deletion completed" : "Recovered"}
        </Badge>
      </Td>
      <Td className="text-xs font-medium text-foreground">
        {matched ? identify(matched) : completed ? "Anonymized account" : "Restored account"}
      </Td>
      <Td className="text-xs capitalize text-muted-foreground">
        {formatActorRole(event.actorRole)}
      </Td>
      {!completed ? (
        <Td className="text-right">
          {event.subjectId ? (
            <Link
              href={`/eventis/users/${event.subjectId}`}
              className="inline-flex items-center gap-1 rounded-full border border-border/80 bg-surface/70 px-3 py-1 text-xs font-semibold text-foreground transition-colors hover:border-primary/45 hover:text-primary"
            >
              <span>View</span>
            </Link>
          ) : (
            <span className="text-xs text-muted-foreground">—</span>
          )}
        </Td>
      ) : null}
    </tr>
  );
}
