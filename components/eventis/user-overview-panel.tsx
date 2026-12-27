"use client";

import { useMemo, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Activity,
  ArrowLeft,
  ArrowUpRight,
  BadgeCheck,
  Building2,
  CalendarDays,
  CheckCircle2,
  CreditCard,
  LogOut,
  Radio,
  RefreshCw,
  ScanLine,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Ticket,
  UserCheck,
  UserX,
} from "lucide-react";

import { setUserStatusAction } from "@/app/(console)/eventis/users/actions";
import { StatusBadge } from "@/components/eventis/users-table";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardHeader } from "@/components/ui/card";
import { Select } from "@/components/ui/input";
import { EmptyState } from "@/components/ui/states";
import { Table, Td, Th } from "@/components/ui/table";
import {
  revokeUserSessionsAction,
  setOrganisationVerificationAction,
  updateUserRoleAction,
} from "@/lib/eventis/platform-actions";
import type { UserOverview } from "@/lib/eventis/platform-data";
import { fmtDate, fmtDateTime, fmtNumber, fullName } from "@/lib/format";
import { cn } from "@/lib/utils";

function resolveOrgKind(businessType: string | null, fallback: "INDIVIDUAL" | "BUSINESS") {
  const raw = businessType?.trim().toUpperCase();
  if (raw === "INDIVIDUAL") return "INDIVIDUAL" as const;
  if (raw) return "BUSINESS" as const;
  return fallback;
}

function resolveUserPosterKind(overview: UserOverview): "BUSINESS" | "INDIVIDUAL" {
  if (overview.organisations.length > 0) {
    const hasBusinessOrg = overview.organisations.some(
      (org) => resolveOrgKind(org.businessType, overview.user.posterKind) === "BUSINESS",
    );
    return hasBusinessOrg ? "BUSINESS" : "INDIVIDUAL";
  }
  return overview.user.posterKind === "BUSINESS" ? "BUSINESS" : "INDIVIDUAL";
}

function semanticStatusTone(status: string): "success" | "warning" | "danger" | "neutral" {
  const normalized = status.toUpperCase();
  if (
    normalized === "PUBLISHED" ||
    normalized === "CONFIRMED" ||
    normalized === "ACTIVE" ||
    normalized === "APPROVED" ||
    normalized === "VERIFIED"
  ) {
    return "success";
  }
  if (
    normalized === "CANCELLED" ||
    normalized === "FAILED" ||
    normalized === "REJECTED" ||
    normalized === "EXPIRED" ||
    normalized === "SUSPENDED"
  ) {
    return "danger";
  }
  if (normalized.includes("PENDING") || normalized === "DRAFT" || normalized === "REFUNDED") {
    return "warning";
  }
  return "neutral";
}

function formatStatusLabel(raw: string): string {
  return raw
    .replace(/_/g, " ")
    .toLowerCase()
    .replace(/\b\w/g, (char) => char.toUpperCase());
}

const RECENT_LIMIT = 5;

export function UserOverviewPanel({
  overview,
  currentUserId,
  canManage,
  canVerifyOrgs,
  canManageAdmins,
}: {
  overview: UserOverview;
  currentUserId: string;
  canManage: boolean;
  canVerifyOrgs: boolean;
  canManageAdmins: boolean;
}) {
  const router = useRouter();
  const { user } = overview;
  const resolvedPosterKind = useMemo(() => resolveUserPosterKind(overview), [overview]);

  const [accountType, setAccountType] = useState<"CUSTOMER" | "POSTER">(
    user.accountType === "POSTER" ? "POSTER" : "CUSTOMER",
  );
  const [posterKind, setPosterKind] = useState<"INDIVIDUAL" | "BUSINESS">(resolvedPosterKind);
  const [role, setRole] = useState(user.role);
  const [notice, setNotice] = useState<{ ok: boolean; message: string } | null>(null);
  const [expandedCards, setExpandedCards] = useState<Record<string, boolean>>({});
  const [pending, startTransition] = useTransition();
  const [refreshing, startRefresh] = useTransition();

  function toggleCard(key: string) {
    setExpandedCards((prev) => ({ ...prev, [key]: !prev[key] }));
  }

  const isSelf = user.id === currentUserId;
  const isOrganiser = user.accountType === "POSTER";

  const displayName = fullName({
    firstName: user.firstName,
    lastName: user.lastName,
    displayName: user.displayName,
    phone: user.phone ?? user.email ?? "User",
  });

  const attendedEventsCount = useMemo(() => {
    const confirmed = overview.recentTicketOrders.filter(
      (ord) => ord.status.toUpperCase() === "CONFIRMED",
    );
    return new Set(confirmed.map((ord) => ord.eventTitle)).size;
  }, [overview.recentTicketOrders]);

  const totalTicketsQuantity = useMemo(
    () =>
      overview.recentTicketOrders
        .filter((ord) => ord.status.toUpperCase() === "CONFIRMED")
        .reduce((sum, ord) => sum + (ord.quantity || 0), 0),
    [overview.recentTicketOrders],
  );

  const liveHostSummary = useMemo(() => {
    const approved = overview.liveHostRequests.find((r) => r.status.toUpperCase() === "APPROVED");
    if (approved) return { status: "Approved", tone: "success" as const };
    const latest = overview.liveHostRequests[0];
    if (!latest) return { status: "Not requested", tone: "neutral" as const };
    return {
      status: formatStatusLabel(latest.status),
      tone: semanticStatusTone(latest.status),
    };
  }, [overview.liveHostRequests]);

  const scannerSummary = useMemo(() => {
    if (overview.scannerStaff.length === 0) return null;
    const totalScans = overview.scannerStaff.reduce((sum, s) => sum + (s.scansCount || 0), 0);
    const eventCount = new Set(
      overview.scannerStaff.flatMap((s) => s.assignedEvents.map((e) => e.eventId)),
    ).size;
    const active = overview.scannerStaff.some((s) => s.status.toUpperCase() === "ACTIVE");
    return { totalScans, eventCount, active };
  }, [overview.scannerStaff]);

  const activeSubscription = useMemo(
    () =>
      overview.organiserSubscriptions.find((sub) => sub.status.toUpperCase() === "ACTIVE") ??
      overview.organiserSubscriptions[0] ??
      null,
    [overview.organiserSubscriptions],
  );

  const eventisAudit = useMemo(
    () =>
      overview.auditTrail.filter((entry) => {
        const text = `${entry.action} ${entry.subjectType}`.toLowerCase();
        return !text.includes("findlove") && !text.includes("find_love") && !text.includes("love_");
      }),
    [overview.auditTrail],
  );

  const showOrganiserSection =
    isOrganiser ||
    overview.organisations.length > 0 ||
    overview.organiserApplications.length > 0 ||
    overview.organiserSubscriptions.length > 0;

  function saveRole() {
    startTransition(async () => {
      const res = await updateUserRoleAction(user.id, {
        accountType,
        posterKind,
        ...(canManageAdmins ? { role } : {}),
      });
      setNotice(res);
      if (res.ok) router.refresh();
    });
  }

  function toggleStatus() {
    startTransition(async () => {
      const res = await setUserStatusAction(
        user.id,
        user.status === "ACTIVE" ? "suspend" : "activate",
      );
      setNotice(res);
      if (res.ok) router.refresh();
    });
  }

  function revokeSessions() {
    startTransition(async () => {
      const res = await revokeUserSessionsAction(user.id);
      setNotice(res);
      if (res.ok) router.refresh();
    });
  }

  function toggleOrgVerify(orgId: string, currentlyVerified: boolean) {
    startTransition(async () => {
      const res = await setOrganisationVerificationAction(
        orgId,
        currentlyVerified ? "UNVERIFIED" : "VERIFIED",
      );
      setNotice(res);
      if (res.ok) router.refresh();
    });
  }

  const backHref = isOrganiser ? "/eventis/organisers" : "/eventis/users";
  const backLabel = isOrganiser ? "Back to Organisers" : "Back to Users";

  return (
    <div className="space-y-6">
      {/* Top Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          href={backHref}
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-muted-foreground transition-colors hover:text-foreground"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden />
          <span>{backLabel}</span>
        </Link>

        <div className="flex flex-wrap items-center gap-2">
          <Link
            href={`/eventis/activity?userId=${encodeURIComponent(user.id)}`}
            className="glass-panel inline-flex h-9 items-center gap-1.5 rounded-full border px-3.5 text-xs font-semibold text-foreground transition-colors hover:border-primary/40"
          >
            <Activity className="h-3.5 w-3.5 text-primary" aria-hidden />
            <span>Activity timeline</span>
            <ArrowUpRight className="h-3.5 w-3.5 text-muted-foreground" aria-hidden />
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

      {/* Hero Identity Card */}
      <Card className="p-5 sm:p-6">
        <div className="flex flex-col gap-5 lg:flex-row lg:items-start lg:justify-between">
          <div className="flex items-start gap-4">
            <Avatar name={displayName} src={user.avatarUrl} className="h-16 w-16 text-lg" />
            <div className="min-w-0 space-y-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-xl font-bold tracking-tight text-foreground sm:text-2xl">
                  {displayName}
                </h1>
                <StatusBadge status={user.status} />
                <Badge tone={user.role === "ADMIN" ? "warning" : isOrganiser ? "info" : "neutral"}>
                  {user.role === "ADMIN"
                    ? "Administrator"
                    : isOrganiser
                      ? resolvedPosterKind === "BUSINESS"
                        ? "Business Organiser"
                        : "Individual Host"
                      : "Attendee"}
                </Badge>
              </div>

              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
                {user.username ? <span className="font-medium text-foreground/85">@{user.username}</span> : null}
                <span>{user.email ?? "No email"}</span>
                {user.phone ? <span>· {user.phone}</span> : null}
                <span>· Joined {fmtDate(user.createdAt)}</span>
              </div>

              <div className="flex flex-wrap gap-1.5 pt-1">
                {user.email ? (
                  <Badge tone={user.emailVerifiedAt ? "success" : "neutral"}>
                    {user.emailVerifiedAt ? "Email verified" : "Email unverified"}
                  </Badge>
                ) : null}
                {user.phone ? (
                  <Badge tone={user.phoneVerifiedAt ? "success" : "neutral"}>
                    {user.phoneVerifiedAt ? "Phone verified" : "Phone unverified"}
                  </Badge>
                ) : null}
                <Badge tone="neutral">
                  {overview.activeSessions} active session{overview.activeSessions === 1 ? "" : "s"}
                </Badge>
                <Badge tone="neutral">
                  Last active: {user.lastSeenAt ? fmtDateTime(user.lastSeenAt) : "Never"}
                </Badge>
              </div>
            </div>
          </div>

          {canManage ? (
            <div className="flex flex-wrap items-center gap-2">
              <Button
                variant="secondary"
                size="sm"
                disabled={pending || overview.activeSessions === 0}
                onClick={revokeSessions}
                title={
                  overview.activeSessions === 0
                    ? "No active sessions to revoke"
                    : "Sign this user out of all devices"
                }
              >
                <LogOut className="h-3.5 w-3.5" /> Force sign-out ({overview.activeSessions})
              </Button>
              {!isSelf && (user.role !== "ADMIN" || canManageAdmins) ? (
                user.status === "ACTIVE" ? (
                  <Button variant="destructive" size="sm" disabled={pending} onClick={toggleStatus}>
                    <UserX className="h-3.5 w-3.5" /> Suspend
                  </Button>
                ) : (
                  <Button variant="success" size="sm" disabled={pending} onClick={toggleStatus}>
                    <UserCheck className="h-3.5 w-3.5" /> Reactivate
                  </Button>
                )
              ) : null}
            </div>
          ) : null}
        </div>

        {/* Role-Aware Activity Summary Bar */}
        <div
          className={cn(
            "mt-5 grid grid-cols-2 gap-3 border-t border-border/70 pt-5",
            isOrganiser ? "sm:grid-cols-4" : "sm:grid-cols-4",
          )}
        >
          {isOrganiser ? (
            <>
              <div className="rounded-xl border border-border/70 bg-surface/55 p-3">
                <div className="flex items-center justify-between text-xs text-muted-foreground">
                  <span>Events Posted</span>
                  <CalendarDays className="h-3.5 w-3.5 text-primary" aria-hidden />
                </div>
                <p className="mt-1.5 text-xl font-bold tabular-nums text-foreground">
                  {fmtNumber(overview.counts.events)}
                </p>
              </div>
              <div className="rounded-xl border border-border/70 bg-surface/55 p-3">
                <div className="flex items-center justify-between text-xs text-muted-foreground">
                  <span>Stories</span>
                  <Sparkles className="h-3.5 w-3.5 text-primary" aria-hidden />
                </div>
                <p className="mt-1.5 text-xl font-bold tabular-nums text-foreground">
                  {fmtNumber(overview.counts.statuses)}
                </p>
              </div>
              <div className="rounded-xl border border-border/70 bg-surface/55 p-3">
                <div className="flex items-center justify-between text-xs text-muted-foreground">
                  <span>Organisations</span>
                  <Building2 className="h-3.5 w-3.5 text-primary" aria-hidden />
                </div>
                <p className="mt-1.5 text-xl font-bold tabular-nums text-foreground">
                  {fmtNumber(overview.organisations.length)}
                </p>
              </div>
              <div className="rounded-xl border border-border/70 bg-surface/55 p-3">
                <div className="flex items-center justify-between text-xs text-muted-foreground">
                  <span>Ticket Orders</span>
                  <Ticket className="h-3.5 w-3.5 text-success" aria-hidden />
                </div>
                <p className="mt-1.5 text-xl font-bold tabular-nums text-foreground">
                  {fmtNumber(overview.counts.ticketOrders)}
                </p>
              </div>
            </>
          ) : (
            <>
              <div className="rounded-xl border border-border/70 bg-surface/55 p-3">
                <div className="flex items-center justify-between text-xs text-muted-foreground">
                  <span>Attended Events</span>
                  <CalendarDays className="h-3.5 w-3.5 text-primary" aria-hidden />
                </div>
                <p className="mt-1.5 text-xl font-bold tabular-nums text-foreground">
                  {fmtNumber(attendedEventsCount)}
                </p>
              </div>
              <div className="rounded-xl border border-border/70 bg-surface/55 p-3">
                <div className="flex items-center justify-between text-xs text-muted-foreground">
                  <span>Ticket Orders</span>
                  <Ticket className="h-3.5 w-3.5 text-success" aria-hidden />
                </div>
                <p className="mt-1.5 text-xl font-bold tabular-nums text-foreground">
                  {fmtNumber(overview.counts.ticketOrders)}
                </p>
              </div>
              <div className="rounded-xl border border-border/70 bg-surface/55 p-3">
                <div className="flex items-center justify-between text-xs text-muted-foreground">
                  <span>Confirmed Passes</span>
                  <BadgeCheck className="h-3.5 w-3.5 text-primary" aria-hidden />
                </div>
                <p className="mt-1.5 text-xl font-bold tabular-nums text-foreground">
                  {fmtNumber(totalTicketsQuantity)}
                </p>
              </div>
              <div className="rounded-xl border border-border/70 bg-surface/55 p-3">
                <div className="flex items-center justify-between text-xs text-muted-foreground">
                  <span>Active Sessions</span>
                  <ShieldCheck className="h-3.5 w-3.5 text-success" aria-hidden />
                </div>
                <p className="mt-1.5 text-xl font-bold tabular-nums text-foreground">
                  {fmtNumber(overview.activeSessions)}
                </p>
              </div>
            </>
          )}
        </div>
      </Card>

      {/* Account Profile + Capabilities & Role Control */}
      <div className="grid gap-6 xl:grid-cols-2">
        <Card>
          <CardHeader
            title="Account Details"
            description="Personal profile details synced from the Eventis mobile app."
          />
          <dl className="grid grid-cols-[130px_1fr] gap-x-4 gap-y-3.5 p-5 text-sm">
            <DetailRow label="Name" value={displayName} />
            <DetailRow
              label="Email"
              value={
                user.email
                  ? `${user.email}${user.emailVerifiedAt ? " (Verified)" : ""}`
                  : "Not linked"
              }
            />
            <DetailRow
              label="Phone"
              value={
                user.phone
                  ? `${user.phone}${user.phoneVerifiedAt ? " (Verified)" : ""}`
                  : "Not linked"
              }
            />
            <DetailRow
              label="Sign-in method"
              value={
                overview.authProviders.length > 0
                  ? overview.authProviders
                      .map((p) => p.charAt(0).toUpperCase() + p.slice(1))
                      .join(", ")
                  : "—"
              }
            />
            {user.location ? <DetailRow label="Location" value={user.location} /> : null}
            {user.bio ? <DetailRow label="Bio" value={user.bio} /> : null}
            <DetailRow label="Joined" value={fmtDateTime(user.createdAt)} />
            <DetailRow
              label="Last active"
              value={user.lastSeenAt ? fmtDateTime(user.lastSeenAt) : "Never"}
            />
            <DetailRow
              label="Terms accepted"
              value={
                user.termsAcceptedAt
                  ? fmtDate(user.termsAcceptedAt)
                  : user.termsVersion
                    ? "Accepted"
                    : "Not recorded"
              }
            />
            <DetailRow label="Last updated" value={fmtDateTime(user.updatedAt)} />
          </dl>
        </Card>

        <div className="space-y-6">
          <Card>
            <CardHeader
              title="Eventis Capabilities"
              description="Live broadcasting, scanner permissions, and active organiser plan."
            />
            <div className="divide-y divide-border/70 px-5 text-sm">
              <div className="flex items-center justify-between gap-3 py-3.5">
                <span className="flex items-center gap-2 text-muted-foreground">
                  <Radio className="h-4 w-4 text-primary" aria-hidden />
                  Live Host Access
                </span>
                <Badge tone={liveHostSummary.tone} dot>
                  {liveHostSummary.status}
                </Badge>
              </div>

              <div className="flex items-center justify-between gap-3 py-3.5">
                <span className="flex items-center gap-2 text-muted-foreground">
                  <Sparkles className="h-4 w-4 text-primary" aria-hidden />
                  Live Coin Balance
                </span>
                <span className="font-semibold tabular-nums text-foreground">
                  {overview.liveWallet
                    ? `${fmtNumber(Number(overview.liveWallet.balance))} coins`
                    : "No wallet"}
                </span>
              </div>

              <div className="flex items-center justify-between gap-3 py-3.5">
                <span className="flex items-center gap-2 text-muted-foreground">
                  <ScanLine className="h-4 w-4 text-primary" aria-hidden />
                  Gate Scanner Staff
                </span>
                <span className="font-medium text-foreground">
                  {scannerSummary ? (
                    <span className="inline-flex items-center gap-2">
                      <Badge tone={scannerSummary.active ? "success" : "neutral"} dot>
                        {scannerSummary.active ? "Active" : "Inactive"}
                      </Badge>
                      <span className="text-xs text-muted-foreground tabular-nums">
                        {fmtNumber(scannerSummary.totalScans)} scans · {scannerSummary.eventCount}{" "}
                        event{scannerSummary.eventCount === 1 ? "" : "s"}
                      </span>
                    </span>
                  ) : (
                    <span className="text-xs text-muted-foreground">Not assigned</span>
                  )}
                </span>
              </div>

              {isOrganiser || activeSubscription ? (
                <div className="flex items-center justify-between gap-3 py-3.5">
                  <span className="flex items-center gap-2 text-muted-foreground">
                    <CreditCard className="h-4 w-4 text-primary" aria-hidden />
                    Organiser Plan
                  </span>
                  {activeSubscription ? (
                    <div className="text-right">
                      <p className="text-xs font-semibold text-foreground">
                        {activeSubscription.planName}{" "}
                        <Badge tone={semanticStatusTone(activeSubscription.status)}>
                          {formatStatusLabel(activeSubscription.status)}
                        </Badge>
                      </p>
                      <p className="mt-0.5 text-[11px] text-muted-foreground">
                        {activeSubscription.expiresAt
                          ? `Expires ${fmtDate(activeSubscription.expiresAt)}`
                          : activeSubscription.interval}
                        {activeSubscription.postsRemaining !== null
                          ? ` · ${activeSubscription.postsRemaining} posts left`
                          : ""}
                      </p>
                    </div>
                  ) : (
                    <span className="text-xs text-muted-foreground">No active plan</span>
                  )}
                </div>
              ) : null}
            </div>
          </Card>

          {canManage ? (
            <Card>
              <CardHeader
                title="Role & Account Control"
                description="Update whether this account is an Attendee, Business Organiser, Individual Host, or Admin."
              />
              <div className="grid gap-4 p-5 sm:grid-cols-2">
                <label className="block space-y-1.5 text-xs font-medium text-muted-foreground">
                  Account type
                  <Select
                    value={accountType}
                    onChange={(e) => setAccountType(e.target.value as "CUSTOMER" | "POSTER")}
                  >
                    <option value="CUSTOMER">Attendee</option>
                    <option value="POSTER">Organiser / Host</option>
                  </Select>
                </label>

                {accountType === "POSTER" ? (
                  <label className="block space-y-1.5 text-xs font-medium text-muted-foreground">
                    Organiser type
                    <Select
                      value={posterKind}
                      onChange={(e) => setPosterKind(e.target.value as "INDIVIDUAL" | "BUSINESS")}
                    >
                      <option value="BUSINESS">Business Organisation</option>
                      <option value="INDIVIDUAL">Individual Host</option>
                    </Select>
                  </label>
                ) : null}

                {canManageAdmins ? (
                  <label className="block space-y-1.5 text-xs font-medium text-muted-foreground">
                    System role
                    <Select
                      value={role}
                      disabled={isSelf}
                      onChange={(e) => setRole(e.target.value as typeof role)}
                    >
                      <option value="CUSTOMER">Standard user</option>
                      <option value="ADMIN">Administrator</option>
                    </Select>
                  </label>
                ) : null}

                <div className="flex items-end">
                  <Button onClick={saveRole} loading={pending} className="w-full sm:w-auto">
                    Save role changes
                  </Button>
                </div>
              </div>
            </Card>
          ) : null}
        </div>
      </div>

      {/* Organiser Workspaces & Applications */}
      {showOrganiserSection ? (
        <div className="grid gap-6 xl:grid-cols-2">
          <Card>
            <CardHeader
              title={`Owned Organisations (${overview.organisations.length})`}
              description="Workspaces and verified badge controls for this host."
              action={
                overview.organisations.length > RECENT_LIMIT ? (
                  <button
                    type="button"
                    onClick={() => toggleCard("orgs")}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline"
                  >
                    {expandedCards.orgs
                      ? "Show less"
                      : `View all (${overview.organisations.length})`}
                  </button>
                ) : null
              }
            />
            {overview.organisations.length === 0 ? (
              <div className="p-6">
                <EmptyState
                  title="No organisations"
                  description="Individual hosts operate under their personal profile without a business workspace."
                />
              </div>
            ) : (
              <div className="divide-y divide-border/70">
                {(expandedCards.orgs
                  ? overview.organisations
                  : overview.organisations.slice(0, RECENT_LIMIT)
                ).map((org) => {
                  const verified = org.verificationStatus === "VERIFIED";
                  const orgKind = resolveOrgKind(org.businessType, user.posterKind);
                  return (
                    <div
                      key={org.id}
                      className="flex items-center justify-between gap-3 px-5 py-3.5 text-sm"
                    >
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5 font-semibold text-foreground">
                          <Building2 className="h-3.5 w-3.5 shrink-0 text-primary" aria-hidden />
                          <span className="truncate">{org.name}</span>
                          {verified ? (
                            <BadgeCheck className="h-4 w-4 shrink-0 text-primary" aria-label="Verified" />
                          ) : null}
                          <Badge tone={orgKind === "BUSINESS" ? "info" : "warning"}>
                            {orgKind === "BUSINESS" ? "Business" : "Individual"}
                          </Badge>
                        </div>
                        <p className="mt-0.5 text-xs text-muted-foreground">
                          {org.location || "No location"} · {org.eventsCount} events ·{" "}
                          {org.storiesCount} stories · {org.membersCount} members
                        </p>
                      </div>
                      {canVerifyOrgs ? (
                        <Button
                          size="sm"
                          variant={verified ? "secondary" : "primary"}
                          disabled={pending}
                          onClick={() => toggleOrgVerify(org.id, verified)}
                        >
                          {verified ? "Unverify" : "Verify"}
                        </Button>
                      ) : (
                        <Badge tone={verified ? "success" : "neutral"}>
                          {formatStatusLabel(org.verificationStatus)}
                        </Badge>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </Card>

          <Card>
            <CardHeader
              title={`Organiser Applications (${overview.organiserApplications.length})`}
              description="Submitted host / organisation onboarding requests."
              action={
                overview.organiserApplications.length > RECENT_LIMIT ? (
                  <button
                    type="button"
                    onClick={() => toggleCard("apps")}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline"
                  >
                    {expandedCards.apps
                      ? "Show less"
                      : `View all (${overview.organiserApplications.length})`}
                  </button>
                ) : null
              }
            />
            {overview.organiserApplications.length === 0 ? (
              <div className="p-6">
                <EmptyState title="No organiser applications" />
              </div>
            ) : (
              <div className="divide-y divide-border/70">
                {(expandedCards.apps
                  ? overview.organiserApplications
                  : overview.organiserApplications.slice(0, RECENT_LIMIT)
                ).map((app) => (
                  <div
                    key={app.id}
                    className="flex items-start justify-between gap-3 px-5 py-3.5 text-sm"
                  >
                    <div className="min-w-0">
                      <p className="truncate font-semibold text-foreground">{app.name}</p>
                      <p className="text-xs text-muted-foreground">
                        {app.location || "No location"} · Submitted{" "}
                        {fmtDate(app.submittedAt ?? app.createdAt)}
                      </p>
                      {app.rejectionReason ? (
                        <p className="mt-1 text-xs text-destructive">
                          Reason: {app.rejectionReason}
                        </p>
                      ) : null}
                    </div>
                    <Badge tone={semanticStatusTone(app.status)} dot>
                      {formatStatusLabel(app.status)}
                    </Badge>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>
      ) : null}

      {/* Recent Events (Organisers only) & Ticket Orders */}
      <div className={cn("grid gap-6", isOrganiser || overview.recentEvents.length > 0 ? "xl:grid-cols-2" : "")}>
        {isOrganiser || overview.recentEvents.length > 0 ? (
          <Card className="overflow-hidden">
            <CardHeader
              title={`Recent Events (${fmtNumber(overview.counts.events)})`}
              action={
                overview.recentEvents.length > RECENT_LIMIT ? (
                  <button
                    type="button"
                    onClick={() => toggleCard("events")}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline"
                  >
                    {expandedCards.events
                      ? "Show less"
                      : `View all (${fmtNumber(overview.counts.events)})`}
                  </button>
                ) : null
              }
            />
            {overview.recentEvents.length === 0 ? (
              <div className="p-6">
                <EmptyState title="No events posted" />
              </div>
            ) : (
              <Table>
                <thead>
                  <tr>
                    <Th>Event</Th>
                    <Th>Date</Th>
                    <Th>Status</Th>
                    <Th className="text-right">Views</Th>
                    <Th className="text-right">Inspect</Th>
                  </tr>
                </thead>
                <tbody>
                  {(expandedCards.events
                    ? overview.recentEvents
                    : overview.recentEvents.slice(0, RECENT_LIMIT)
                  ).map((ev) => (
                    <tr key={ev.id} className="hover:bg-muted/35">
                      <Td className="max-w-[180px] truncate font-medium text-foreground">
                        {ev.title}
                      </Td>
                      <Td className="whitespace-nowrap text-xs text-muted-foreground">
                        {ev.startDate ? fmtDate(ev.startDate) : "—"}
                      </Td>
                      <Td>
                        <Badge tone={semanticStatusTone(ev.status)} dot>
                          {formatStatusLabel(ev.status)}
                        </Badge>
                      </Td>
                      <Td className="text-right text-xs tabular-nums text-muted-foreground">
                        {fmtNumber(ev.viewsCount)}
                      </Td>
                      <Td className="text-right">
                        <Link
                          href={`/eventis/events/${encodeURIComponent(ev.id)}`}
                          className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline"
                        >
                          <span>Open</span>
                          <ArrowUpRight className="h-3 w-3" aria-hidden />
                        </Link>
                      </Td>
                    </tr>
                  ))}
                </tbody>
              </Table>
            )}
          </Card>
        ) : null}

        <Card className="overflow-hidden">
          <CardHeader
            title={`Recent Ticket Orders (${fmtNumber(overview.counts.ticketOrders)})`}
            action={
              overview.recentTicketOrders.length > RECENT_LIMIT ? (
                <button
                  type="button"
                  onClick={() => toggleCard("orders")}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline"
                >
                  {expandedCards.orders
                    ? "Show less"
                    : `View all (${fmtNumber(overview.counts.ticketOrders)})`}
                </button>
              ) : null
            }
          />
          {overview.recentTicketOrders.length === 0 ? (
            <div className="p-6">
              <EmptyState title="No ticket orders" />
            </div>
          ) : (
            <Table>
              <thead>
                <tr>
                  <Th>Order</Th>
                  <Th>Event</Th>
                  <Th className="text-right">Total</Th>
                  <Th>Status</Th>
                </tr>
              </thead>
              <tbody>
                {(expandedCards.orders
                  ? overview.recentTicketOrders
                  : overview.recentTicketOrders.slice(0, RECENT_LIMIT)
                ).map((ord) => (
                  <tr key={ord.id} className="hover:bg-muted/35">
                    <Td>
                      <p className="font-mono text-xs font-semibold text-foreground">
                        {ord.orderCode}
                      </p>
                      <p className="text-[11px] text-muted-foreground">
                        {ord.tierName} × {ord.quantity}
                      </p>
                    </Td>
                    <Td className="max-w-[170px] truncate text-xs font-medium text-foreground">
                      {ord.eventTitle}
                    </Td>
                    <Td className="whitespace-nowrap text-right text-xs font-semibold tabular-nums text-foreground">
                      {fmtNumber(Number(ord.totalPriceMinor))} {ord.currency}
                    </Td>
                    <Td>
                      <Badge tone={semanticStatusTone(ord.status)} dot>
                        {formatStatusLabel(ord.status)}
                      </Badge>
                    </Td>
                  </tr>
                ))}
              </tbody>
            </Table>
          )}
        </Card>
      </div>

      {/* Audit Trail */}
      <Card className="overflow-hidden">
        <CardHeader
          title={`Recent Audit Trail (${eventisAudit.length})`}
          action={
            eventisAudit.length > RECENT_LIMIT ? (
              <button
                type="button"
                onClick={() => toggleCard("audit")}
                className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline"
              >
                {expandedCards.audit ? "Show less" : `View all (${eventisAudit.length})`}
              </button>
            ) : null
          }
        />
        {eventisAudit.length === 0 ? (
          <div className="p-6">
            <EmptyState title="No audit events recorded for this user" />
          </div>
        ) : (
          <Table>
            <thead>
              <tr>
                <Th>Action</Th>
                <Th>Subject</Th>
                <Th>When</Th>
              </tr>
            </thead>
            <tbody>
              {(expandedCards.audit
                ? eventisAudit
                : eventisAudit.slice(0, RECENT_LIMIT)
              ).map((entry) => (
                <tr key={entry.id} className="hover:bg-muted/35">
                  <Td className="font-medium text-foreground">{entry.action}</Td>
                  <Td className="text-xs capitalize text-muted-foreground">
                    {entry.subjectType.replace(/_/g, " ")}
                  </Td>
                  <Td className="whitespace-nowrap text-xs text-muted-foreground">
                    {fmtDateTime(entry.createdAt)}
                  </Td>
                </tr>
              ))}
            </tbody>
          </Table>
        )}
      </Card>
    </div>
  );
}

function DetailRow({ label, value }: { label: string; value: string | null | undefined }) {
  return (
    <>
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="break-words text-xs font-medium text-foreground">{value || "—"}</dd>
    </>
  );
}
