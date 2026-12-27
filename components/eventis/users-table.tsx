"use client";

import { useMemo, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowUpRight,
  CheckCircle2,
  Radio,
  RefreshCw,
  Search,
  ShieldAlert,
  UserCheck,
  Users,
  UserX,
  X,
} from "lucide-react";

import { setUserStatusAction } from "@/app/(console)/eventis/users/actions";
import { PAGE_SIZE, Pagination } from "@/components/shared/pagination";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Dialog, Drawer } from "@/components/ui/overlay";
import { EmptyState } from "@/components/ui/states";
import { Table, Td, Th } from "@/components/ui/table";
import type { EnrichedAdminUser } from "@/lib/eventis/platform-data";
import { fmtDate, fmtDateTime, fmtNumber, fullName, maskPhone } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { AdminUser } from "@/types";

interface Props {
  users: EnrichedAdminUser[];
  currentUserId: string;
  canManage: boolean;
  canManageAdmins: boolean;
}

type RoleFilter = "all" | "STANDARD" | "LIVE_HOST" | "SCANNER";
type StatusFilter = "all" | "ACTIVE" | "INACTIVE" | "PENDING_DELETION";

export function UsersTable({
  users,
  currentUserId,
  canManage,
  canManageAdmins,
}: Props) {
  const router = useRouter();
  const [refreshing, startRefresh] = useTransition();
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState<StatusFilter>("all");
  const [roleFilter, setRoleFilter] = useState<RoleFilter>("all");
  const [page, setPage] = useState(1);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [confirmTarget, setConfirmTarget] = useState<{
    user: EnrichedAdminUser;
    action: "suspend" | "activate";
  } | null>(null);
  const [notice, setNotice] = useState<{ ok: boolean; message: string } | null>(null);
  const [pending, startTransition] = useTransition();

  const counts = useMemo(() => {
    const active = users.filter((u) => u.status === "ACTIVE").length;
    const suspended = users.filter((u) => u.status === "INACTIVE").length;
    const pendingDeletion = users.filter((u) => u.status === "PENDING_DELETION").length;
    const liveHosts = users.filter((u) => u.liveHostApproved).length;
    const scanners = users.filter((u) => u.isScannerStaff).length;
    const standard = users.filter((u) => !u.liveHostApproved && !u.isScannerStaff).length;
    return {
      active,
      suspended,
      pendingDeletion,
      attention: suspended + pendingDeletion,
      liveHosts,
      scanners,
      standard,
      extendedRoles: users.filter((u) => u.liveHostApproved || u.isScannerStaff).length,
    };
  }, [users]);

  const needle = query.trim().toLowerCase();
  const filtered = useMemo(
    () =>
      users.filter((user) => {
        if (status !== "all" && user.status !== status) return false;
        if (roleFilter === "STANDARD" && (user.liveHostApproved || user.isScannerStaff)) {
          return false;
        }
        if (roleFilter === "SCANNER" && !user.isScannerStaff) return false;
        if (roleFilter === "LIVE_HOST" && !user.liveHostApproved) return false;
        if (!needle) return true;
        return [fullName(user), user.phone, user.email].some((value) =>
          value?.toLowerCase().includes(needle),
        );
      }),
    [users, status, roleFilter, needle],
  );

  const pages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const current = Math.min(page, pages);
  const rows = filtered.slice((current - 1) * PAGE_SIZE, current * PAGE_SIZE);
  const selected = users.find((user) => user.id === selectedId) ?? null;

  function runAction() {
    if (!confirmTarget) return;
    const { user, action } = confirmTarget;
    startTransition(async () => {
      const result = await setUserStatusAction(user.id, action);
      setNotice(result);
      setConfirmTarget(null);
      if (result.ok) router.refresh();
    });
  }

  const isSelf = selected?.id === currentUserId;

  const roleTabs: { id: RoleFilter; label: string; count: number }[] = [
    { id: "all", label: "All Attendees", count: users.length },
    ...(counts.liveHosts > 0 || counts.scanners > 0
      ? [{ id: "STANDARD" as const, label: "Standard", count: counts.standard }]
      : []),
    ...(counts.liveHosts > 0
      ? [{ id: "LIVE_HOST" as const, label: "Live Hosts", count: counts.liveHosts }]
      : []),
    ...(counts.scanners > 0
      ? [{ id: "SCANNER" as const, label: "Scanners", count: counts.scanners }]
      : []),
  ];

  const statusPills: { id: StatusFilter; label: string }[] = [
    { id: "all", label: "All" },
    { id: "ACTIVE", label: "Active" },
    { id: "INACTIVE", label: "Suspended" },
    { id: "PENDING_DELETION", label: "Deletions" },
  ];

  const activePct = users.length > 0 ? Math.round((counts.active / users.length) * 100) : 0;

  return (
    <div className="space-y-6">
      {/* Clean Page Header */}
      <section className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">Users</h1>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link
            href="/eventis/users/account-deletions"
            className="glass-panel inline-flex h-9 items-center gap-2 rounded-full border px-3.5 text-xs font-semibold text-foreground transition-colors hover:border-primary/40"
          >
            <UserX className="h-3.5 w-3.5 text-muted-foreground" aria-hidden />
            <span>Deletions</span>
            {counts.pendingDeletion > 0 ? (
              <span className="rounded-full bg-warning-soft px-1.5 py-0.5 text-[10px] font-bold text-warning">
                {counts.pendingDeletion}
              </span>
            ) : null}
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

      {/* Compact 4-Card Attendee Summary Strip */}
      <section aria-label="Attendee summary" className="grid gap-3.5 sm:grid-cols-2 xl:grid-cols-4">
        <button
          type="button"
          onClick={() => {
            setRoleFilter("all");
            setStatus("all");
            setPage(1);
          }}
          className="glass-panel rounded-2xl border p-4 text-left transition-colors hover:border-primary/45"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-muted-foreground">Total Attendees</span>
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-primary-soft text-primary">
              <Users className="h-4 w-4" aria-hidden />
            </span>
          </div>
          <p className="mt-2.5 text-2xl font-bold tabular-nums text-foreground">
            {fmtNumber(users.length)}
          </p>
          <p className="mt-1 text-xs text-muted-foreground">Registered Eventis attendees</p>
        </button>

        <button
          type="button"
          onClick={() => {
            setRoleFilter("all");
            setStatus("ACTIVE");
            setPage(1);
          }}
          className="glass-panel rounded-2xl border p-4 text-left transition-colors hover:border-primary/45"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-muted-foreground">Active Standing</span>
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-success-soft text-success">
              <UserCheck className="h-4 w-4" aria-hidden />
            </span>
          </div>
          <p className="mt-2.5 text-2xl font-bold tabular-nums text-foreground">
            {fmtNumber(counts.active)}
          </p>
          <p className="mt-1 text-xs text-muted-foreground">{activePct}% of attendees active</p>
        </button>

        <button
          type="button"
          onClick={() => {
            setRoleFilter(counts.liveHosts > 0 ? "LIVE_HOST" : counts.scanners > 0 ? "SCANNER" : "all");
            setStatus("all");
            setPage(1);
          }}
          className="glass-panel rounded-2xl border p-4 text-left transition-colors hover:border-primary/45"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-muted-foreground">Live &amp; Scanner Access</span>
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-surface text-primary">
              <Radio className="h-4 w-4" aria-hidden />
            </span>
          </div>
          <p className="mt-2.5 text-2xl font-bold tabular-nums text-foreground">
            {fmtNumber(counts.extendedRoles)}
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            {fmtNumber(counts.liveHosts)} live hosts · {fmtNumber(counts.scanners)} scanners
          </p>
        </button>

        <button
          type="button"
          onClick={() => {
            setRoleFilter("all");
            setStatus(counts.suspended > 0 ? "INACTIVE" : "PENDING_DELETION");
            setPage(1);
          }}
          className="glass-panel rounded-2xl border p-4 text-left transition-colors hover:border-primary/45"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-muted-foreground">Needs Attention</span>
            <span
              className={cn(
                "inline-flex h-8 w-8 items-center justify-center rounded-xl",
                counts.attention > 0
                  ? "bg-destructive-soft text-destructive"
                  : "bg-success-soft text-success",
              )}
            >
              <ShieldAlert className="h-4 w-4" aria-hidden />
            </span>
          </div>
          <p className="mt-2.5 text-2xl font-bold tabular-nums text-foreground">
            {fmtNumber(counts.attention)}
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            {fmtNumber(counts.suspended)} suspended · {fmtNumber(counts.pendingDeletion)} deletion
          </p>
        </button>
      </section>

      {/* Main Directory Card */}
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
                placeholder="Search attendee name, email, or phone…"
                aria-label="Search attendees"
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

            <div
              role="tablist"
              aria-label="Filter by status"
              className="inline-flex rounded-full border border-border/80 bg-surface/70 p-0.5"
            >
              {statusPills.map((pill) => (
                <button
                  key={pill.id}
                  type="button"
                  role="tab"
                  aria-selected={status === pill.id}
                  onClick={() => {
                    setStatus(pill.id);
                    setPage(1);
                  }}
                  className={cn(
                    "rounded-full px-3 py-1 text-xs font-semibold transition-colors",
                    status === pill.id
                      ? "bg-card text-foreground shadow-sm"
                      : "text-muted-foreground hover:text-foreground",
                  )}
                >
                  {pill.label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5" role="tablist" aria-label="Filter by access">
              {roleTabs.map((tab) => {
                const active = roleFilter === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => {
                      setRoleFilter(tab.id);
                      setPage(1);
                    }}
                    className={cn(
                      "inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold transition-colors",
                      active
                        ? "bg-primary text-primary-foreground"
                        : "border border-border/80 bg-surface/70 text-muted-foreground hover:text-foreground",
                    )}
                  >
                    <span>{tab.label}</span>
                    <span
                      className={cn(
                        "rounded-full px-1.5 py-0.5 text-[10px] leading-none",
                        active ? "bg-black/15 text-primary-foreground" : "bg-muted",
                      )}
                    >
                      {tab.count}
                    </span>
                  </button>
                );
              })}
            </div>

            <p className="text-xs font-medium text-muted-foreground">
              Showing{" "}
              <strong className="font-semibold text-foreground">{fmtNumber(filtered.length)}</strong>{" "}
              of {fmtNumber(users.length)}
            </p>
          </div>
        </div>

        {rows.length === 0 ? (
          <div className="p-10">
            <EmptyState
              title={users.length === 0 ? "No attendees yet" : "No attendees match your filters"}
              description={
                users.length === 0
                  ? "Registered Eventis attendees will appear here."
                  : "Try adjusting your search or clearing the status filters."
              }
            />
          </div>
        ) : (
          <Table>
            <thead>
              <tr>
                <Th>Attendee</Th>
                <Th>Contact</Th>
                <Th>Access</Th>
                <Th>Bookings</Th>
                <Th>Joined</Th>
                <Th>Status</Th>
                <Th className="text-right">Action</Th>
              </tr>
            </thead>
            <tbody>
              {rows.map((user) => {
                const canActOnUser =
                  canManage &&
                  user.id !== currentUserId &&
                  (user.role !== "ADMIN" || canManageAdmins);
                const isActive = user.status === "ACTIVE";
                return (
                  <tr
                    key={user.id}
                    className="cursor-pointer transition-colors hover:bg-muted/35"
                    onClick={() => setSelectedId(user.id)}
                  >
                    <Td>
                      <div className="flex items-center gap-3">
                        <Avatar name={fullName(user)} src={user.avatarUrl} className="h-9 w-9" />
                        <div className="min-w-0">
                          <p className="max-w-[200px] truncate font-semibold text-foreground">
                            {fullName(user)}
                          </p>
                          {user.location ? (
                            <p className="max-w-[200px] truncate text-xs text-muted-foreground">
                              {user.location}
                            </p>
                          ) : null}
                        </div>
                      </div>
                    </Td>
                    <Td>
                      <p className="max-w-[210px] truncate text-[13px] text-foreground">
                        {user.email ?? (user.phone ? maskPhone(user.phone) : "No contact")}
                      </p>
                      <p className="text-[11px] text-muted-foreground">
                        {user.authProviders?.length
                          ? `via ${user.authProviders.join(", ")}`
                          : user.phone && user.email
                            ? maskPhone(user.phone)
                            : "—"}
                      </p>
                    </Td>
                    <Td>
                      <div className="flex flex-wrap gap-1">
                        <Badge tone="neutral">Attendee</Badge>
                        {user.isScannerStaff ? <Badge tone="info">Scanner</Badge> : null}
                        {user.liveHostApproved ? <Badge tone="success">Live Host</Badge> : null}
                      </div>
                    </Td>
                    <Td className="whitespace-nowrap text-xs tabular-nums text-muted-foreground">
                      {fmtNumber(user.bookingsCount ?? 0)}{" "}
                      {(user.bookingsCount ?? 0) === 1 ? "booking" : "bookings"}
                    </Td>
                    <Td className="whitespace-nowrap text-xs text-muted-foreground">
                      {fmtDateTime(user.createdAt)}
                    </Td>
                    <Td>
                      <StatusBadge status={user.status} />
                    </Td>
                    <Td className="text-right" onClick={(event) => event.stopPropagation()}>
                      <div className="inline-flex items-center justify-end gap-1.5">
                        <Link
                          href={`/eventis/users/${user.id}`}
                          className="inline-flex items-center gap-1 rounded-full border border-border/80 bg-surface/70 px-3 py-1 text-xs font-semibold text-foreground transition-colors hover:border-primary/45 hover:text-primary"
                        >
                          <span>View</span>
                        </Link>
                        {canActOnUser ? (
                          <button
                            type="button"
                            onClick={() =>
                              setConfirmTarget({
                                user,
                                action: isActive ? "suspend" : "activate",
                              })
                            }
                            className={cn(
                              "inline-flex items-center gap-1 rounded-full border px-3 py-1 text-xs font-semibold transition-colors",
                              isActive
                                ? "border-destructive/30 bg-destructive-soft/50 text-destructive hover:bg-destructive-soft"
                                : "border-success/30 bg-success-soft/50 text-success hover:bg-success-soft",
                            )}
                          >
                            {isActive ? "Suspend" : "Activate"}
                          </button>
                        ) : null}
                      </div>
                    </Td>
                  </tr>
                );
              })}
            </tbody>
          </Table>
        )}
        <Pagination page={current} total={filtered.length} onPage={setPage} />
      </Card>

      {/* Clean Quick-Inspect Drawer */}
      <Drawer
        open={selected !== null}
        onClose={() => setSelectedId(null)}
        title={selected ? fullName(selected) : ""}
        description={selected?.email || (selected?.phone ? maskPhone(selected.phone) : undefined)}
        footer={
          selected ? (
            <div className="flex w-full flex-wrap items-center justify-between gap-2">
              <Link
                href={`/eventis/users/${selected.id}`}
                className="inline-flex items-center gap-1.5 text-sm font-semibold text-primary hover:underline"
              >
                <span>Open full profile</span>
                <ArrowUpRight className="h-3.5 w-3.5" aria-hidden />
              </Link>
              {canManage && (selected.role !== "ADMIN" || canManageAdmins) ? (
                selected.status === "ACTIVE" ? (
                  <Button
                    variant="destructive"
                    disabled={isSelf}
                    onClick={() => setConfirmTarget({ user: selected, action: "suspend" })}
                    title={isSelf ? "You cannot suspend your own account" : undefined}
                  >
                    <UserX className="h-4 w-4" /> Suspend account
                  </Button>
                ) : (
                  <Button
                    variant="success"
                    onClick={() => setConfirmTarget({ user: selected, action: "activate" })}
                  >
                    <UserCheck className="h-4 w-4" /> Reactivate account
                  </Button>
                )
              ) : null}
            </div>
          ) : null
        }
      >
        {selected ? (
          <div className="space-y-5">
            <div className="flex items-center gap-3.5">
              <Avatar
                name={fullName(selected)}
                src={selected.avatarUrl}
                className="h-14 w-14 text-base"
              />
              <div className="flex flex-wrap gap-1.5">
                <StatusBadge status={selected.status} />
                <Badge tone="neutral">Attendee</Badge>
                {selected.isScannerStaff ? <Badge tone="info">Scanner Staff</Badge> : null}
                {selected.liveHostApproved ? <Badge tone="success">Live Host</Badge> : null}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div className="rounded-xl border border-border/80 bg-surface/60 p-3 text-center">
                <p className="text-lg font-bold tabular-nums text-foreground">
                  {fmtNumber(selected.bookingsCount ?? 0)}
                </p>
                <p className="text-[11px] text-muted-foreground">Ticket Bookings</p>
              </div>
              <div className="rounded-xl border border-border/80 bg-surface/60 p-3 text-center">
                <p className="text-sm font-semibold text-foreground">
                  {selected.lastSeenAt ? fmtDate(selected.lastSeenAt) : "Never"}
                </p>
                <p className="mt-0.5 text-[11px] text-muted-foreground">Last Active</p>
              </div>
            </div>

            <dl className="grid grid-cols-[112px_1fr] gap-x-3 gap-y-3 rounded-xl border border-border/70 bg-surface/40 p-4 text-sm">
              <Detail label="Email" value={selected.email} />
              <Detail label="Phone" value={selected.phone} />
              <Detail label="Auth via" value={selected.authProviders?.join(", ")} />
              <Detail
                label="Last active"
                value={selected.lastSeenAt ? fmtDateTime(selected.lastSeenAt) : "Never"}
              />
              <Detail label="Registered" value={fmtDateTime(selected.createdAt)} />
              {selected.location ? <Detail label="Location" value={selected.location} /> : null}
              {selected.bio ? <Detail label="Bio" value={selected.bio} /> : null}
            </dl>
          </div>
        ) : null}
      </Drawer>

      <Dialog
        open={confirmTarget !== null}
        onClose={() => (pending ? undefined : setConfirmTarget(null))}
        title={
          confirmTarget?.action === "suspend"
            ? "Suspend this account?"
            : "Reactivate this account?"
        }
        description={confirmTarget ? fullName(confirmTarget.user) : undefined}
        footer={
          <>
            <Button variant="secondary" onClick={() => setConfirmTarget(null)} disabled={pending}>
              Cancel
            </Button>
            <Button
              variant={confirmTarget?.action === "suspend" ? "destructive" : "success"}
              onClick={runAction}
              loading={pending}
            >
              {confirmTarget?.action === "suspend" ? "Suspend" : "Reactivate"}
            </Button>
          </>
        }
      >
        <p className="text-sm text-muted-foreground">
          {confirmTarget?.action === "suspend"
            ? "The attendee will no longer be able to sign in. You can reactivate the account at any time."
            : "The attendee will be able to sign in again."}
        </p>
      </Dialog>
    </div>
  );
}

function Detail({ label, value }: { label: string; value: string | null | undefined }) {
  return (
    <>
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="break-words text-xs font-medium text-foreground">{value || "—"}</dd>
    </>
  );
}

export function StatusBadge({ status }: { status: AdminUser["status"] }) {
  if (status === "ACTIVE") return <Badge tone="success" dot>Active</Badge>;
  if (status === "PENDING_DELETION") return <Badge tone="warning" dot>Deletion pending</Badge>;
  return <Badge tone="danger" dot>Suspended</Badge>;
}
