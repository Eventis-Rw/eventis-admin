"use client";

import { useEffect, useMemo, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  ArrowUpRight,
  BadgeCheck,
  ChevronLeft,
  ChevronRight,
  Crown,
  ExternalLink,
  ImageOff,
  Maximize2,
  RefreshCw,
  RotateCw,
  Search,
  ShieldAlert,
  UserCheck,
  Users,
  X,
  ZoomIn,
  ZoomOut,
} from "lucide-react";

import { PAGE_SIZE, Pagination } from "@/components/shared/pagination";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Dialog, Drawer } from "@/components/ui/overlay";
import { EmptyState } from "@/components/ui/states";
import { Table, Td, Th } from "@/components/ui/table";
import {
  accessReason,
  activeMembership,
  adult,
  dateLabel,
  DAY,
  memberTier,
  money,
  type Command,
  type Member,
  type MemberPhoto,
} from "@/lib/find-love/membership-demo";
import { fmtDateTime, fmtNumber } from "@/lib/format";
import { cn } from "@/lib/utils";
import {
  Field,
  formString,
  PlanSelect,
  Status,
  TierBadge,
  VerifiedTierIcon,
  type ViewProps,
} from "./shared";

type Action = Extract<Command, { type: "member" }>["action"];
type TierFilter = "all" | "public" | "private" | "restricted";
type AccessFilter = "all" | "enabled" | "awaiting_payment" | "blocked";

function subscriptionCountdown(member: Member, now: number): {
  primary: string;
  secondary: string;
  tone: "normal" | "warning" | "danger" | "muted";
} {
  const m = member.membership;
  if (!m) {
    return { primary: "Awaiting payment", secondary: "No plan yet", tone: "muted" };
  }
  if (m.status === "revoked") {
    return { primary: "Revoked", secondary: dateLabel(m.expiresAt), tone: "danger" };
  }
  const expMs = Date.parse(m.expiresAt);
  if (!Number.isFinite(expMs) || expMs <= now) {
    return { primary: "Expired", secondary: dateLabel(m.expiresAt), tone: "danger" };
  }
  const daysLeft = Math.max(0, Math.ceil((expMs - now) / DAY));
  if (daysLeft <= 7) {
    return {
      primary: daysLeft === 0 ? "Expires today" : `${daysLeft}d left`,
      secondary: dateLabel(m.expiresAt),
      tone: "warning",
    };
  }
  return {
    primary: `${daysLeft}d left`,
    secondary: dateLabel(m.expiresAt),
    tone: "normal",
  };
}

function resolveMemberPhotos(member: Member): MemberPhoto[] {
  if (member.photoItems && member.photoItems.length > 0) {
    return member.photoItems;
  }
  const urls = member.photos?.length
    ? member.photos
    : member.avatarUrl
      ? [member.avatarUrl]
      : [];
  return urls.map((url, index) => ({
    id: `${member.id}-photo-${index}`,
    url,
    type: index === 0 ? "profile" : "gallery",
    status: "approved",
  }));
}

export function Members({
  state,
  now,
  mutate,
  memberId,
}: ViewProps & { memberId?: string }) {
  const router = useRouter();
  const [refreshing, startRefresh] = useTransition();
  const [query, setQuery] = useState("");
  const [tierFilter, setTierFilter] = useState<TierFilter>("all");
  const [accessFilter, setAccessFilter] = useState<AccessFilter>("all");
  const [page, setPage] = useState(1);

  const [inspectedId, setInspectedId] = useState<string | null>(null);
  const [managing, setManaging] = useState<Member | null>(null);
  const [action, setAction] = useState<Action>("grant");
  const [submitting, setSubmitting] = useState(false);
  const [lightbox, setLightbox] = useState<{
    memberName: string;
    photos: MemberPhoto[];
    index: number;
  } | null>(null);

  const counts = useMemo(() => {
    const total = state.members.length;
    const accessEnabled = state.members.filter(
      (m) => accessReason(m, now) === "Access enabled",
    ).length;
    const publicCount = state.members.filter((m) => memberTier(m) === "public").length;
    const privateCount = state.members.filter((m) => memberTier(m) === "private").length;
    const awaitingPayment = state.members.filter((m) => !activeMembership(m, now)).length;
    const restricted = state.members.filter((m) => m.account !== "active").length;
    const pendingVerification = state.members.filter(
      (m) => m.verification === "pending" || m.verification === "resubmission_required",
    ).length;
    const attention = state.members.filter(
      (m) => m.account !== "active" || !activeMembership(m, now),
    ).length;

    return {
      total,
      accessEnabled,
      publicCount,
      privateCount,
      awaitingPayment,
      restricted,
      pendingVerification,
      attention,
    };
  }, [state.members, now]);

  const orderedMembers = useMemo(() => {
    const hasTimestamps = state.members.some((m) => Boolean(m.createdAt));
    if (hasTimestamps) {
      return [...state.members].sort((a, b) => {
        const ta = a.createdAt ? Date.parse(a.createdAt) : 0;
        const tb = b.createdAt ? Date.parse(b.createdAt) : 0;
        return tb - ta;
      });
    }
    // Live API prior to createdAt deployment returned oldest-first (createdAt asc);
    // reverse so the most recently joined member appears first.
    return [...state.members].reverse();
  }, [state.members]);

  const needle = query.trim().toLowerCase();
  const filtered = useMemo(
    () =>
      orderedMembers.filter((member) => {
        if (memberId && member.id !== memberId) return false;
        const mTier = memberTier(member);
        const hasActivePlan = activeMembership(member, now);
        const isAccessEnabled = accessReason(member, now) === "Access enabled";

        if (tierFilter === "public" && mTier !== "public") return false;
        if (tierFilter === "private" && mTier !== "private") return false;
        if (tierFilter === "restricted" && member.account === "active") return false;

        if (accessFilter === "enabled" && !isAccessEnabled) return false;
        if (accessFilter === "awaiting_payment" && hasActivePlan) return false;
        if (accessFilter === "blocked" && isAccessEnabled) return false;

        if (!needle) return true;
        return [member.name, member.username, member.country, member.id].some((value) =>
          value?.toLowerCase().includes(needle),
        );
      }),
    [orderedMembers, memberId, tierFilter, accessFilter, needle, now],
  );

  const pages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const current = Math.min(page, pages);
  const rows = filtered.slice((current - 1) * PAGE_SIZE, current * PAGE_SIZE);
  const inspected = state.members.find((m) => m.id === inspectedId) ?? null;

  function openManage(member: Member) {
    setManaging(member);
    setAction("grant");
  }

  async function handleApplyChange(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!managing || submitting) return;
    const form = event.currentTarget;
    setSubmitting(true);
    try {
      const ok = await mutate({
        type: "member",
        id: managing.id,
        action,
        planId: formString(form, "planId"),
        days: Number(formString(form, "days")),
        reason: formString(form, "reason"),
      });
      if (ok) setManaging(null);
    } finally {
      setSubmitting(false);
    }
  }

  // ---- Single-Member Full Profile View (/find-love/users/[id]) ----
  if (memberId) {
    const member = filtered[0] ?? null;
    if (!member) {
      return (
        <div className="space-y-4">
          <Link
            href="/find-love/users"
            className="inline-flex items-center gap-1.5 text-sm font-medium text-muted-foreground hover:text-foreground"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden />
            Back to members
          </Link>
          <EmptyState
            title="Member not found"
            description="This Find Love member could not be located."
          />
        </div>
      );
    }

    const mTier = memberTier(member);
    const countdown = subscriptionCountdown(member, now);
    const reason = accessReason(member, now);
    const memberPhotos = resolveMemberPhotos(member);
    const memberPayments = state.payments
      .filter((p) => p.memberId === member.id)
      .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));

    return (
      <div className="space-y-6">
        <div className="space-y-4 border-b border-border pb-5">
          <Link
            href="/find-love/users"
            className="inline-flex items-center gap-1.5 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden />
            <span>Back to members</span>
          </Link>

          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-4">
              <button
                type="button"
                disabled={memberPhotos.length === 0}
                onClick={() => {
                  if (memberPhotos.length > 0) {
                    setLightbox({
                      memberName: member.name,
                      photos: memberPhotos,
                      index: 0,
                    });
                  }
                }}
                aria-label={`View ${member.name}'s profile photos`}
                className={cn(
                  "rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                  memberPhotos.length > 0 && "cursor-pointer transition-opacity hover:opacity-85",
                )}
              >
                <Avatar
                  name={member.name}
                  src={member.avatarUrl}
                  className="h-14 w-14 text-base"
                />
              </button>
              <div>
                <div className="flex items-center gap-2">
                  <h1 className="text-2xl font-bold tracking-tight text-foreground">
                    {member.name}
                  </h1>
                  {member.verification === "verified" ? (
                    <VerifiedTierIcon tier={mTier} />
                  ) : null}
                </div>
                <p className="mt-0.5 text-sm text-muted-foreground">
                  @{member.username} · {member.country || "No country"}
                </p>
              </div>
            </div>

            <Button size="sm" onClick={() => openManage(member)}>
              Manage access
            </Button>
          </div>
        </div>

        <div className="grid gap-6 lg:grid-cols-12">
          <Card className="overflow-hidden lg:col-span-5">
            <div className="border-b border-border px-5 py-3.5">
              <h2 className="text-base font-semibold text-foreground">Member details</h2>
            </div>
            <dl className="divide-y divide-border/70 text-sm">
              <DetailRow label="Tier" value={<TierBadge tier={mTier} />} />
              <DetailRow label="Account" value={<Status value={member.account} />} />
              <DetailRow label="Verification" value={<Status value={member.verification} />} />
              <DetailRow label="Access" value={<Status value={reason} />} />
              <DetailRow label="Document" value={member.document} />
              <DetailRow
                label="Age check"
                value={
                  adult(member.dob, now)
                    ? `18+ verified (${dateLabel(member.dob)})`
                    : `Under 18 (${dateLabel(member.dob)})`
                }
              />
              <DetailRow label="Country" value={member.country || "—"} />
              {member.createdAt ? (
                <DetailRow label="Joined" value={fmtDateTime(member.createdAt)} />
              ) : null}
            </dl>
          </Card>

          <Card className="overflow-hidden lg:col-span-7">
            <div className="border-b border-border px-5 py-3.5">
              <h2 className="text-base font-semibold text-foreground">
                Membership &amp; permissions
              </h2>
            </div>
            <div className="space-y-5 p-5">
              <div className="grid gap-3 sm:grid-cols-3">
                <div className="rounded-xl border border-border/80 bg-surface/50 p-3.5">
                  <p className="text-xs text-muted-foreground">Subscription</p>
                  <p
                    className={cn(
                      "mt-1 text-base font-bold tabular-nums",
                      countdown.tone === "normal"
                        ? "text-foreground"
                        : countdown.tone === "warning"
                          ? "text-warning"
                          : countdown.tone === "danger"
                            ? "text-destructive"
                            : "text-muted-foreground",
                    )}
                  >
                    {countdown.primary}
                  </p>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    {countdown.secondary}
                  </p>
                </div>

                <div className="rounded-xl border border-border/80 bg-surface/50 p-3.5">
                  <p className="text-xs text-muted-foreground">Plan price</p>
                  <p className="mt-1 text-base font-bold tabular-nums text-foreground">
                    {member.membership ? money(member.membership.price) : "—"}
                  </p>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    {member.membership
                      ? `Started ${dateLabel(member.membership.startsAt)}`
                      : "No active plan"}
                  </p>
                </div>

                <div className="rounded-xl border border-border/80 bg-surface/50 p-3.5">
                  <p className="text-xs text-muted-foreground">Payments</p>
                  <p className="mt-1 text-base font-bold tabular-nums text-foreground">
                    {fmtNumber(memberPayments.length)}
                  </p>
                  <p className="mt-0.5 text-xs text-muted-foreground">Recorded transactions</p>
                </div>
              </div>

              {member.membership ? (
                <div className="space-y-2 border-t border-border pt-4">
                  <p className="text-xs font-semibold text-muted-foreground">
                    Connection permissions snapshot
                  </p>
                  <div className="flex flex-wrap gap-4">
                    {Object.entries(
                      member.membership.permissions[member.membership.tier],
                    ).map(([target, allowed]) => (
                      <Badge
                        key={target}
                        tone={allowed ? "success" : "neutral"}
                        dot
                      >
                        {target === "private" ? "Private VIP" : "Public"}:{" "}
                        {allowed ? "can initiate" : "cannot initiate"}
                      </Badge>
                    ))}
                  </div>
                </div>
              ) : null}
            </div>
          </Card>
        </div>

        {/* Dedicated Profile Photos Review Gallery */}
        <Card className="overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-5 py-3.5">
            <div className="flex items-baseline gap-2.5">
              <h2 className="text-base font-semibold text-foreground">
                Profile photos
              </h2>
              <span className="text-sm tabular-nums text-muted-foreground">
                {memberPhotos.length}
              </span>
            </div>
            {memberPhotos.length > 0 ? (
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() =>
                  setLightbox({
                    memberName: member.name,
                    photos: memberPhotos,
                    index: 0,
                  })
                }
              >
                <Maximize2 className="h-3.5 w-3.5" aria-hidden />
                Review all
              </Button>
            ) : null}
          </div>

          {memberPhotos.length === 0 ? (
            <div className="px-5 py-10 text-center text-sm text-muted-foreground">
              No profile photos uploaded yet.
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-4 p-5 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
              {memberPhotos.map((photo, index) => (
                <PhotoThumb
                  key={photo.id}
                  photo={photo}
                  alt={`${member.name} photo ${index + 1}`}
                  variant="portrait"
                  onClick={() =>
                    setLightbox({
                      memberName: member.name,
                      photos: memberPhotos,
                      index,
                    })
                  }
                />
              ))}
            </div>
          )}
        </Card>

        <Card className="overflow-hidden">
          <div className="border-b border-border px-5 py-3.5">
            <h2 className="text-base font-semibold text-foreground">Payment history</h2>
          </div>
          {memberPayments.length === 0 ? (
            <div className="px-5 py-8 text-center text-sm text-muted-foreground">
              No payments recorded for this member yet.
            </div>
          ) : (
            <Table>
              <thead>
                <tr>
                  <Th>Reference</Th>
                  <Th>Plan</Th>
                  <Th>Method</Th>
                  <Th>Amount</Th>
                  <Th>Status</Th>
                  <Th>Date</Th>
                </tr>
              </thead>
              <tbody>
                {memberPayments.map((payment) => (
                  <tr key={payment.id}>
                    <Td className="font-semibold text-foreground">
                      {payment.reference || payment.id.slice(0, 8)}
                    </Td>
                    <Td className="capitalize">
                      {payment.plan.tier === "private" ? "Private VIP" : "Public"} ·{" "}
                      {payment.plan.period}
                    </Td>
                    <Td>{payment.method}</Td>
                    <Td className="font-semibold tabular-nums">{money(payment.amount)}</Td>
                    <Td>
                      <Status value={payment.status} />
                    </Td>
                    <Td className="text-xs text-muted-foreground">
                      {fmtDateTime(payment.createdAt)}
                    </Td>
                  </tr>
                ))}
              </tbody>
            </Table>
          )}
        </Card>

        <ManageMemberDialog
          member={managing}
          state={state}
          now={now}
          action={action}
          setAction={setAction}
          submitting={submitting}
          onClose={() => {
            if (!submitting) setManaging(null);
          }}
          onSubmit={handleApplyChange}
        />

        <PhotoLightboxDialog
          state={lightbox}
          onClose={() => setLightbox(null)}
          onChangeIndex={(nextIndex) =>
            setLightbox((prev) => (prev ? { ...prev, index: nextIndex } : null))
          }
        />
      </div>
    );
  }

  // ---- Main Members Directory (/find-love/users) ----
  const accessPct =
    counts.total > 0 ? Math.round((counts.accessEnabled / counts.total) * 100) : 0;

  const accessPills: { id: AccessFilter; label: string }[] = [
    { id: "all", label: "All" },
    { id: "enabled", label: "Access enabled" },
    { id: "awaiting_payment", label: "Awaiting payment" },
    { id: "blocked", label: "Blocked" },
  ];

  const tierTabs: { id: TierFilter; label: string; count: number }[] = [
    { id: "all", label: "All Members", count: counts.total },
    { id: "public", label: "Public", count: counts.publicCount },
    { id: "private", label: "Private VIP", count: counts.privateCount },
    ...(counts.restricted > 0
      ? [{ id: "restricted" as const, label: "Restricted", count: counts.restricted }]
      : []),
  ];

  return (
    <div className="space-y-6">
      {/* Clean Page Header (matching Eventis Users) */}
      <section className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">Members</h1>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link
            href="/find-love/verification"
            className="glass-panel inline-flex h-9 items-center gap-2 rounded-full border px-4 text-sm font-medium text-foreground transition-colors hover:border-primary/40"
          >
            <BadgeCheck className="h-4 w-4 text-primary" aria-hidden />
            <span>Verifications</span>
            {counts.pendingVerification > 0 ? (
              <span className="tabular-nums font-bold text-warning">
                {counts.pendingVerification}
              </span>
            ) : null}
          </Link>

          <button
            type="button"
            onClick={() => startRefresh(() => router.refresh())}
            disabled={refreshing}
            className="glass-panel inline-flex h-9 items-center gap-1.5 rounded-full border px-4 text-sm font-medium text-foreground transition-colors hover:border-primary/40 disabled:opacity-60"
          >
            <RefreshCw
              className={cn("h-3.5 w-3.5 text-primary", refreshing && "animate-spin")}
              aria-hidden
            />
            <span>{refreshing ? "Refreshing…" : "Refresh"}</span>
          </button>
        </div>
      </section>

      {/* Compact 4-Card Member Summary Strip (matching Eventis Users) */}
      <section aria-label="Member summary" className="grid gap-3.5 sm:grid-cols-2 xl:grid-cols-4">
        <button
          type="button"
          onClick={() => {
            setTierFilter("all");
            setAccessFilter("all");
            setPage(1);
          }}
          className="glass-panel rounded-2xl border p-5 text-left transition-colors hover:border-primary/45"
        >
          <div className="flex items-center justify-between">
            <span className="text-sm font-medium text-muted-foreground">Total Members</span>
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-surface text-foreground/80">
              <Users className="h-4 w-4" aria-hidden />
            </span>
          </div>
          <p className="mt-2.5 text-3xl font-bold tracking-tight tabular-nums text-foreground">
            {fmtNumber(counts.total)}
          </p>
          <p className="mt-1.5 text-[13px] text-muted-foreground">
            {fmtNumber(counts.publicCount)} Public · {fmtNumber(counts.privateCount)} Private VIP
          </p>
        </button>

        <button
          type="button"
          onClick={() => {
            setTierFilter("all");
            setAccessFilter("enabled");
            setPage(1);
          }}
          className="glass-panel rounded-2xl border p-5 text-left transition-colors hover:border-primary/45"
        >
          <div className="flex items-center justify-between">
            <span className="text-sm font-medium text-muted-foreground">Access Enabled</span>
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-surface text-foreground/80">
              <UserCheck className="h-4 w-4" aria-hidden />
            </span>
          </div>
          <p className="mt-2.5 text-3xl font-bold tracking-tight tabular-nums text-foreground">
            {fmtNumber(counts.accessEnabled)}
          </p>
          <p className="mt-1.5 text-[13px] text-muted-foreground">
            {accessPct}% verified &amp; active
          </p>
        </button>

        <button
          type="button"
          onClick={() => {
            setTierFilter("private");
            setAccessFilter("all");
            setPage(1);
          }}
          className="glass-panel rounded-2xl border p-5 text-left transition-colors hover:border-primary/45"
        >
          <div className="flex items-center justify-between">
            <span className="text-sm font-medium text-muted-foreground">Private VIP</span>
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-primary-soft text-primary">
              <Crown className="h-4 w-4" aria-hidden />
            </span>
          </div>
          <p className="mt-2.5 text-3xl font-bold tracking-tight tabular-nums text-foreground">
            {fmtNumber(counts.privateCount)}
          </p>
          <p className="mt-1.5 text-[13px] text-muted-foreground">
            VIP accounts with full access tier
          </p>
        </button>

        <button
          type="button"
          onClick={() => {
            setTierFilter(counts.restricted > 0 ? "restricted" : "all");
            setAccessFilter(counts.restricted > 0 ? "all" : "awaiting_payment");
            setPage(1);
          }}
          className="glass-panel rounded-2xl border p-5 text-left transition-colors hover:border-primary/45"
        >
          <div className="flex items-center justify-between">
            <span className="text-sm font-medium text-muted-foreground">Needs Attention</span>
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-surface text-foreground/80">
              <ShieldAlert className="h-4 w-4" aria-hidden />
            </span>
          </div>
          <p className="mt-2.5 text-3xl font-bold tracking-tight tabular-nums text-foreground">
            {fmtNumber(counts.attention)}
          </p>
          <p className="mt-1.5 text-[13px] text-muted-foreground">
            {fmtNumber(counts.awaitingPayment)} unpaid · {fmtNumber(counts.restricted)} restricted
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
                placeholder="Search member name, @username, or country…"
                aria-label="Search members"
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
              aria-label="Filter by access status"
              className="inline-flex flex-wrap rounded-full border border-border/80 bg-surface/70 p-0.5"
            >
              {accessPills.map((pill) => (
                <button
                  key={pill.id}
                  type="button"
                  role="tab"
                  aria-selected={accessFilter === pill.id}
                  onClick={() => {
                    setAccessFilter(pill.id);
                    setPage(1);
                  }}
                  className={cn(
                    "rounded-full px-3.5 py-1.5 text-[13px] font-medium transition-colors",
                    accessFilter === pill.id
                      ? "bg-card font-semibold text-foreground shadow-sm"
                      : "text-muted-foreground hover:text-foreground",
                  )}
                >
                  {pill.label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2" role="tablist" aria-label="Filter by tier">
              {tierTabs.map((tab) => {
                const active = tierFilter === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => {
                      setTierFilter(tab.id);
                      setPage(1);
                    }}
                    className={cn(
                      "inline-flex items-center gap-2 rounded-full px-3.5 py-1.5 text-[13px] font-semibold transition-colors",
                      active
                        ? "bg-primary text-primary-foreground"
                        : "border border-border/80 bg-surface/70 text-muted-foreground hover:text-foreground",
                    )}
                  >
                    <span>{tab.label}</span>
                    <span
                      className={cn(
                        "rounded-full px-1.5 py-0.5 text-[11px] leading-none tabular-nums",
                        active ? "bg-black/15 text-primary-foreground" : "bg-muted",
                      )}
                    >
                      {tab.count}
                    </span>
                  </button>
                );
              })}
            </div>

            <p className="text-sm font-medium text-muted-foreground tabular-nums">
              Showing{" "}
              <strong className="font-semibold text-foreground">
                {fmtNumber(filtered.length)}
              </strong>{" "}
              of {fmtNumber(counts.total)}
            </p>
          </div>
        </div>

        {rows.length === 0 ? (
          <div className="p-10">
            <EmptyState
              title={counts.total === 0 ? "No members yet" : "No members match your filters"}
              description={
                counts.total === 0
                  ? "Registered Find Love members will appear here."
                  : "Try adjusting your search or clearing the active filters."
              }
            />
          </div>
        ) : (
          <Table>
            <thead>
              <tr>
                <Th>Member</Th>
                <Th>Tier &amp; Plan</Th>
                <Th>Subscription</Th>
                <Th>Verification</Th>
                <Th>Status</Th>
                <Th className="text-right">Action</Th>
              </tr>
            </thead>
            <tbody>
              {rows.map((member) => {
                const mTier = memberTier(member);
                const countdown = subscriptionCountdown(member, now);
                const reason = accessReason(member, now);
                return (
                  <tr
                    key={member.id}
                    className="cursor-pointer transition-colors hover:bg-muted/35"
                    onClick={() => setInspectedId(member.id)}
                  >
                    <Td>
                      <div className="flex items-center gap-3">
                        <Avatar name={member.name} src={member.avatarUrl} className="h-9 w-9" />
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span className="max-w-[190px] truncate text-[15px] font-semibold text-foreground">
                              {member.name}
                            </span>
                            {member.verification === "verified" ? (
                              <VerifiedTierIcon tier={mTier} />
                            ) : null}
                          </div>
                          <p className="max-w-[230px] truncate text-[13px] text-muted-foreground">
                            @{member.username} · {member.country || "—"}
                            {member.createdAt ? ` · ${fmtDateTime(member.createdAt)}` : ""}
                          </p>
                        </div>
                      </div>
                    </Td>
                    <Td className="whitespace-nowrap">
                      <TierBadge tier={mTier} />
                      <p className="mt-0.5 text-[13px] tabular-nums text-muted-foreground">
                        {member.membership ? money(member.membership.price) : "No plan"}
                      </p>
                    </Td>
                    <Td className="whitespace-nowrap tabular-nums">
                      <span
                        className={cn(
                          "block text-sm font-semibold",
                          countdown.tone === "normal"
                            ? "text-foreground"
                            : countdown.tone === "warning"
                              ? "text-warning"
                              : countdown.tone === "danger"
                                ? "text-destructive"
                                : "text-muted-foreground font-medium",
                        )}
                      >
                        {countdown.primary}
                      </span>
                      <span className="block text-[13px] text-muted-foreground">
                        {countdown.secondary}
                      </span>
                    </Td>
                    <Td className="whitespace-nowrap">
                      {member.verification === "verified" ? (
                        <span className="text-sm font-medium text-foreground/85">
                          Verified
                        </span>
                      ) : (
                        <Status value={member.verification} />
                      )}
                    </Td>
                    <Td className="whitespace-nowrap">
                      <Status
                        value={
                          member.account !== "active" ? member.account : reason
                        }
                      />
                    </Td>
                    <Td
                      className="whitespace-nowrap text-right"
                      onClick={(event) => event.stopPropagation()}
                    >
                      <div className="inline-flex items-center justify-end gap-3">
                        <Link
                          href={`/find-love/users/${member.id}`}
                          className="text-sm font-medium text-muted-foreground transition-colors hover:text-foreground"
                        >
                          View
                        </Link>
                        <Button
                          type="button"
                          variant="secondary"
                          size="sm"
                          onClick={() => openManage(member)}
                        >
                          Manage
                        </Button>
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

      {/* Quick-Inspect Drawer (matching Eventis Users) */}
      <Drawer
        open={inspected !== null}
        onClose={() => setInspectedId(null)}
        title={inspected ? inspected.name : ""}
        description={
          inspected ? `@${inspected.username} · ${inspected.country || "No country"}` : undefined
        }
        footer={
          inspected ? (
            <div className="flex w-full flex-wrap items-center justify-between gap-2">
              <Link
                href={`/find-love/users/${inspected.id}`}
                className="inline-flex items-center gap-1.5 text-sm font-semibold text-primary hover:underline"
              >
                <span>Open full profile</span>
                <ArrowUpRight className="h-3.5 w-3.5" aria-hidden />
              </Link>
              <Button
                size="sm"
                onClick={() => {
                  const target = inspected;
                  setInspectedId(null);
                  openManage(target);
                }}
              >
                Manage access
              </Button>
            </div>
          ) : null
        }
      >
        {inspected ? (
          <div className="space-y-5">
            <div className="flex items-center gap-3.5">
              <Avatar name={inspected.name} src={inspected.avatarUrl} className="h-14 w-14 text-base" />
              <div className="flex flex-wrap items-center gap-3">
                <TierBadge tier={memberTier(inspected)} />
                <Status value={inspected.verification} />
                <Status value={inspected.account} />
              </div>
            </div>

            {(() => {
              const cd = subscriptionCountdown(inspected, now);
              return (
                <div className="grid grid-cols-2 gap-2.5">
                  <div className="rounded-xl border border-border/80 bg-surface/60 p-3 text-center">
                    <p
                      className={cn(
                        "text-base font-bold tabular-nums",
                        cd.tone === "normal"
                          ? "text-foreground"
                          : cd.tone === "warning"
                            ? "text-warning"
                            : cd.tone === "danger"
                              ? "text-destructive"
                              : "text-muted-foreground",
                      )}
                    >
                      {cd.primary}
                    </p>
                    <p className="mt-0.5 text-xs text-muted-foreground">
                      Subscription
                    </p>
                  </div>
                  <div className="rounded-xl border border-border/80 bg-surface/60 p-3 text-center">
                    <p className="text-sm font-semibold text-foreground">
                      {accessReason(inspected, now)}
                    </p>
                    <p className="mt-0.5 text-xs text-muted-foreground">
                      Access standing
                    </p>
                  </div>
                </div>
              );
            })()}

            {(() => {
              const drawerPhotos = resolveMemberPhotos(inspected);
              if (drawerPhotos.length === 0) return null;
              return (
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-sm font-medium text-muted-foreground">
                      Profile photos ({drawerPhotos.length})
                    </p>
                    <button
                      type="button"
                      onClick={() =>
                        setLightbox({
                          memberName: inspected.name,
                          photos: drawerPhotos,
                          index: 0,
                        })
                      }
                      className="text-xs font-semibold text-primary hover:underline"
                    >
                      Review all
                    </button>
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    {drawerPhotos.map((photo, index) => (
                      <PhotoThumb
                        key={photo.id}
                        photo={photo}
                        alt={`${inspected.name} photo ${index + 1}`}
                        onClick={() =>
                          setLightbox({
                            memberName: inspected.name,
                            photos: drawerPhotos,
                            index,
                          })
                        }
                      />
                    ))}
                  </div>
                </div>
              );
            })()}

            <dl className="grid grid-cols-[120px_1fr] gap-x-3 gap-y-3 rounded-xl border border-border/70 bg-surface/40 p-4 text-sm">
              <dt className="text-muted-foreground">Username</dt>
              <dd className="font-medium text-foreground">@{inspected.username}</dd>

              <dt className="text-muted-foreground">Country</dt>
              <dd className="font-medium text-foreground">
                {inspected.country || "—"}
              </dd>

              <dt className="text-muted-foreground">Document</dt>
              <dd className="font-medium text-foreground">{inspected.document}</dd>

              <dt className="text-muted-foreground">Date of birth</dt>
              <dd className="font-medium text-foreground">
                {dateLabel(inspected.dob)}{" "}
                <span className="text-muted-foreground">
                  ({adult(inspected.dob, now) ? "18+" : "Under 18"})
                </span>
              </dd>

              <dt className="text-muted-foreground">Plan price</dt>
              <dd className="font-medium tabular-nums text-foreground">
                {inspected.membership ? money(inspected.membership.price) : "—"}
              </dd>

              <dt className="text-muted-foreground">Expires</dt>
              <dd className="font-medium tabular-nums text-foreground">
                {inspected.membership ? dateLabel(inspected.membership.expiresAt) : "—"}
              </dd>

              {inspected.createdAt ? (
                <>
                  <dt className="text-muted-foreground">Joined</dt>
                  <dd className="font-medium tabular-nums text-foreground">
                    {fmtDateTime(inspected.createdAt)}
                  </dd>
                </>
              ) : null}
            </dl>
          </div>
        ) : null}
      </Drawer>

      {/* Wide, Compact Manage Access Modal */}
      <ManageMemberDialog
        member={managing}
        state={state}
        now={now}
        action={action}
        setAction={setAction}
        submitting={submitting}
        onClose={() => {
          if (!submitting) setManaging(null);
        }}
        onSubmit={handleApplyChange}
      />

      <PhotoLightboxDialog
        state={lightbox}
        onClose={() => setLightbox(null)}
        onChangeIndex={(nextIndex) =>
          setLightbox((prev) => (prev ? { ...prev, index: nextIndex } : null))
        }
      />
    </div>
  );
}

function PhotoThumb({
  photo,
  alt,
  variant = "compact",
  onClick,
}: {
  photo: MemberPhoto;
  alt: string;
  variant?: "portrait" | "compact";
  onClick: () => void;
}) {
  const [failed, setFailed] = useState(false);

  return (
    <button
      type="button"
      onClick={onClick}
      className="group flex w-full flex-col overflow-hidden rounded-xl border border-border bg-surface text-left transition-colors hover:border-primary/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      <div
        className={cn(
          "relative w-full overflow-hidden bg-black/50",
          variant === "portrait" ? "aspect-[4/5]" : "aspect-square",
        )}
      >
        {failed ? (
          <div className="flex h-full w-full flex-col items-center justify-center gap-1.5 p-2 text-center text-muted-foreground">
            <ImageOff className="h-5 w-5" aria-hidden />
            <span className="text-xs">Unavailable</span>
          </div>
        ) : (
          // eslint-disable-next-line @next/next/no-img-element -- remote member photo URL
          <img
            src={photo.url}
            alt={alt}
            onError={() => setFailed(true)}
            className="h-full w-full object-cover transition-transform duration-200 group-hover:scale-[1.03]"
          />
        )}
        <span className="pointer-events-none absolute right-2 top-2 inline-flex h-7 w-7 items-center justify-center rounded-full bg-black/65 text-white opacity-0 backdrop-blur-sm transition-opacity group-hover:opacity-100">
          <Maximize2 className="h-3.5 w-3.5" aria-hidden />
        </span>
      </div>

      <div className="flex items-center justify-between gap-2 border-t border-border/70 px-2.5 py-2 text-xs">
        <span className="font-medium text-foreground">
          {photo.type === "profile" ? "Primary" : "Gallery"}
        </span>
        {photo.status && photo.status !== "approved" ? (
          <span
            className={cn(
              "font-semibold capitalize",
              photo.status === "rejected" || photo.status === "flagged"
                ? "text-destructive"
                : "text-warning",
            )}
          >
            {photo.status}
          </span>
        ) : (
          <span className="text-muted-foreground">Open</span>
        )}
      </div>
    </button>
  );
}

function PhotoLightboxDialog({
  state,
  onClose,
  onChangeIndex,
}: {
  state: { memberName: string; photos: MemberPhoto[]; index: number } | null;
  onClose: () => void;
  onChangeIndex: (index: number) => void;
}) {
  const [zoomed, setZoomed] = useState(false);
  const [rotation, setRotation] = useState(0);

  const open = state !== null && state.photos.length > 0;
  const total = state?.photos.length ?? 0;
  const activeIndex = state ? Math.min(Math.max(0, state.index), Math.max(0, total - 1)) : 0;
  const activePhoto = state?.photos[activeIndex] ?? null;

  function stepTo(nextIndex: number) {
    setZoomed(false);
    setRotation(0);
    onChangeIndex(nextIndex);
  }

  function handleClose() {
    setZoomed(false);
    setRotation(0);
    onClose();
  }

  useEffect(() => {
    if (!open) return;
    document.body.style.overflow = "hidden";
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setZoomed(false);
        setRotation(0);
        onClose();
      } else if (total > 1 && event.key === "ArrowLeft") {
        setZoomed(false);
        setRotation(0);
        onChangeIndex((activeIndex - 1 + total) % total);
      } else if (total > 1 && event.key === "ArrowRight") {
        setZoomed(false);
        setRotation(0);
        onChangeIndex((activeIndex + 1) % total);
      }
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [open, activeIndex, total, onClose, onChangeIndex]);

  if (!open || !state || !activePhoto) return null;

  const statusLabel =
    activePhoto.status.charAt(0).toUpperCase() + activePhoto.status.slice(1);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`${state.memberName} photo ${activeIndex + 1} of ${total}`}
      className="fixed inset-0 z-50 flex flex-col bg-black/92 backdrop-blur-md"
      onClick={handleClose}
    >
      {/* Top Bar */}
      <div
        className="flex shrink-0 items-center justify-between gap-4 px-5 py-4 sm:px-8"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="min-w-0">
          <p className="truncate text-base font-semibold text-white">
            {state.memberName}
          </p>
          <p className="mt-0.5 text-xs tabular-nums text-white/65">
            {activeIndex + 1} / {total} ·{" "}
            {activePhoto.type === "profile" ? "Primary" : "Gallery"} · {statusLabel}
            {activePhoto.uploadedAt ? ` · ${fmtDateTime(activePhoto.uploadedAt)}` : ""}
          </p>
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          <button
            type="button"
            onClick={() => setZoomed((z) => !z)}
            aria-label={zoomed ? "Fit to screen" : "Zoom in"}
            title={zoomed ? "Fit" : "Zoom"}
            className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-white/15 bg-white/5 text-white/85 transition-colors hover:bg-white/15 hover:text-white"
          >
            {zoomed ? (
              <ZoomOut className="h-4 w-4" aria-hidden />
            ) : (
              <ZoomIn className="h-4 w-4" aria-hidden />
            )}
          </button>
          <button
            type="button"
            onClick={() => setRotation((r) => (r + 90) % 360)}
            aria-label="Rotate 90 degrees"
            title="Rotate"
            className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-white/15 bg-white/5 text-white/85 transition-colors hover:bg-white/15 hover:text-white"
          >
            <RotateCw className="h-4 w-4" aria-hidden />
          </button>
          <a
            href={activePhoto.url}
            target="_blank"
            rel="noreferrer"
            aria-label="Open original in new tab"
            title="Open original"
            className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-white/15 bg-white/5 text-white/85 transition-colors hover:bg-white/15 hover:text-white"
          >
            <ExternalLink className="h-4 w-4" aria-hidden />
          </a>
          <button
            type="button"
            onClick={handleClose}
            aria-label="Close photo viewer"
            title="Close (Esc)"
            className="ml-1 inline-flex h-9 w-9 items-center justify-center rounded-full border border-white/20 bg-white/10 text-white transition-colors hover:bg-white/20"
          >
            <X className="h-4 w-4" aria-hidden />
          </button>
        </div>
      </div>

      {/* Main Full-Viewport Photo Stage */}
      <div className="relative flex min-h-0 flex-1 items-center justify-center px-14 py-2 sm:px-20">
        {/* eslint-disable-next-line @next/next/no-img-element -- full-resolution remote photo preview */}
        <img
          key={activePhoto.url}
          src={activePhoto.url}
          alt={`${state.memberName} photo ${activeIndex + 1}`}
          onClick={(event) => {
            event.stopPropagation();
            setZoomed((z) => !z);
          }}
          style={{
            transform: `rotate(${rotation}deg) scale(${zoomed ? 1.7 : 1})`,
          }}
          className={cn(
            "max-h-full max-w-full rounded-xl object-contain shadow-2xl transition-transform duration-200 select-none",
            zoomed ? "cursor-zoom-out" : "cursor-zoom-in",
          )}
        />

        {total > 1 ? (
          <>
            <button
              type="button"
              onClick={(event) => {
                event.stopPropagation();
                stepTo((activeIndex - 1 + total) % total);
              }}
              aria-label="Previous photo"
              className="absolute left-4 top-1/2 inline-flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full border border-white/15 bg-white/10 text-white backdrop-blur-md transition-colors hover:bg-white/20 sm:left-6"
            >
              <ChevronLeft className="h-5 w-5" aria-hidden />
            </button>
            <button
              type="button"
              onClick={(event) => {
                event.stopPropagation();
                stepTo((activeIndex + 1) % total);
              }}
              aria-label="Next photo"
              className="absolute right-4 top-1/2 inline-flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full border border-white/15 bg-white/10 text-white backdrop-blur-md transition-colors hover:bg-white/20 sm:right-6"
            >
              <ChevronRight className="h-5 w-5" aria-hidden />
            </button>
          </>
        ) : null}
      </div>

      {/* Bottom Filmstrip */}
      {total > 1 ? (
        <div
          className="flex shrink-0 items-center justify-center gap-2.5 px-5 pb-5 pt-3"
          onClick={(event) => event.stopPropagation()}
        >
          {state.photos.map((photo, index) => (
            <button
              key={photo.id}
              type="button"
              onClick={() => stepTo(index)}
              aria-label={`View photo ${index + 1}`}
              className={cn(
                "h-14 w-12 overflow-hidden rounded-lg border-2 transition-all",
                index === activeIndex
                  ? "border-primary opacity-100 scale-105"
                  : "border-white/15 opacity-50 hover:opacity-90",
              )}
            >
              {/* eslint-disable-next-line @next/next/no-img-element -- thumbnail preview */}
              <img
                src={photo.url}
                alt=""
                className="h-full w-full object-cover"
              />
            </button>
          ))}
        </div>
      ) : (
        <div className="h-5 shrink-0" />
      )}
    </div>
  );
}

function DetailRow({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-4 px-5 py-3.5">
      <dt className="text-sm text-muted-foreground">{label}</dt>
      <dd className="text-right text-sm font-medium text-foreground">{value}</dd>
    </div>
  );
}

function ManageMemberDialog({
  member,
  state,
  now,
  action,
  setAction,
  submitting,
  onClose,
  onSubmit,
}: {
  member: Member | null;
  state: ViewProps["state"];
  now: number;
  action: Action;
  setAction: (next: Action) => void;
  submitting: boolean;
  onClose: () => void;
  onSubmit: (event: React.FormEvent<HTMLFormElement>) => void;
}) {
  const [days, setDays] = useState(7);

  const isRestricted = member ? member.account !== "active" : false;
  const actions: { id: Action; label: string; destructive?: boolean }[] = [
    { id: "grant", label: "Grant plan" },
    { id: "extend", label: "Extend days" },
    { id: "revoke", label: "Revoke plan", destructive: true },
    isRestricted
      ? { id: "restore", label: "Restore account" }
      : { id: "suspend", label: "Suspend", destructive: true },
    { id: "ban", label: "Ban", destructive: true },
  ];

  const submitLabels: Record<Action, string> = {
    grant: "Grant membership",
    extend: "Extend membership",
    revoke: "Revoke membership",
    suspend: "Suspend account",
    restore: "Restore account",
    ban: "Ban account",
  };

  const isDestructive = action === "ban" || action === "suspend" || action === "revoke";
  const countdown = member ? subscriptionCountdown(member, now) : null;

  return (
    <Dialog
      open={member !== null}
      onClose={onClose}
      size="xl"
      title={member ? member.name : "Manage member"}
      description={
        member
          ? `@${member.username} · ${member.country || "No country"}`
          : undefined
      }
      footer={
        <>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            disabled={submitting}
            onClick={onClose}
          >
            Cancel
          </Button>
          <Button
            type="submit"
            form="manage-findlove-member-form"
            size="sm"
            variant={isDestructive ? "destructive" : "primary"}
            loading={submitting}
          >
            {submitLabels[action]}
          </Button>
        </>
      }
    >
      {member ? (
        <form
          id="manage-findlove-member-form"
          key={member.id}
          className="space-y-5"
          onSubmit={onSubmit}
        >
          {/* Compact Current Member Context */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-4">
            <div className="flex items-center gap-3">
              <Avatar name={member.name} src={member.avatarUrl} className="h-10 w-10" />
              <div className="flex flex-wrap items-center gap-3">
                <TierBadge tier={memberTier(member)} />
                <span className="text-border" aria-hidden>|</span>
                <Status
                  value={
                    member.account !== "active"
                      ? member.account
                      : accessReason(member, now)
                  }
                />
              </div>
            </div>
            {countdown ? (
              <div className="text-right text-sm tabular-nums">
                <span className="font-semibold text-foreground">{countdown.primary}</span>
                <span className="ml-2 text-xs text-muted-foreground">
                  {countdown.secondary}
                </span>
              </div>
            ) : null}
          </div>

          {/* Action Selector */}
          <div className="space-y-2">
            <p className="text-xs font-medium text-muted-foreground">Action</p>
            <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Member action">
              {actions.map((item) => {
                const selected = action === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    onClick={() => setAction(item.id)}
                    className={cn(
                      "rounded-lg border px-3.5 py-2 text-sm font-medium transition-colors",
                      selected
                        ? item.destructive
                          ? "border-destructive bg-destructive-soft text-destructive font-semibold"
                          : "border-primary bg-primary/10 text-primary font-semibold"
                        : "border-border bg-surface/50 text-muted-foreground hover:border-border/90 hover:text-foreground",
                    )}
                  >
                    {item.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Inputs */}
          <div className={cn("grid gap-4", action === "grant" || action === "extend" ? "sm:grid-cols-12" : "grid-cols-1")}>
            {action === "grant" ? (
              <div className="sm:col-span-5">
                <Field label="Membership plan">
                  <PlanSelect
                    state={state}
                    defaultValue={member.membership?.planId}
                  />
                </Field>
              </div>
            ) : action === "extend" ? (
              <div className="sm:col-span-5">
                <Field label="Additional days">
                  <div className="flex items-center gap-2">
                    <Input
                      name="days"
                      type="number"
                      min={1}
                      max={365}
                      step={1}
                      required
                      value={days}
                      onChange={(event) => setDays(Number(event.target.value) || 1)}
                    />
                    <div className="flex shrink-0 items-center gap-1">
                      {[7, 14, 30].map((preset) => (
                        <button
                          key={preset}
                          type="button"
                          onClick={() => setDays(preset)}
                          className={cn(
                            "rounded-md border px-2 py-1.5 text-xs font-semibold tabular-nums transition-colors",
                            days === preset
                              ? "border-primary text-primary"
                              : "border-border text-muted-foreground hover:text-foreground",
                          )}
                        >
                          +{preset}d
                        </button>
                      ))}
                    </div>
                  </div>
                </Field>
              </div>
            ) : null}

            <div className={action === "grant" || action === "extend" ? "sm:col-span-7" : ""}>
              <Field label="Audit reason">
                <Input
                  name="reason"
                  required
                  minLength={5}
                  maxLength={500}
                  placeholder="Reason (min. 5 characters)"
                />
              </Field>
            </div>
          </div>
        </form>
      ) : null}
    </Dialog>
  );
}
