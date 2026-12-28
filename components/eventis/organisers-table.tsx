"use client";

import { useMemo, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { BadgeCheck, RefreshCw, X } from "lucide-react";

import { PAGE_SIZE, Pagination } from "@/components/shared/pagination";
import { Avatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { SearchInput, Select } from "@/components/ui/input";
import { EmptyState } from "@/components/ui/states";
import { Table, Td, Th } from "@/components/ui/table";
import { fmtDate, fmtDateTime, fmtNumber } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { UserStatus } from "@/types";

export interface OrganiserSubscriptionInfo {
  planName: string;
  status: string;
  expiresAt: string | null;
  daysLeft: number | null;
  postsRemaining: number | null;
}

export interface UnifiedOrganiserRow {
  id: string;
  detailHref: string;
  ownerId: string;
  organisationId: string | null;
  displayName: string;
  ownerName: string;
  email: string | null;
  phone: string | null;
  avatarUrl: string | null;
  ownerAvatarUrl: string | null;
  location: string | null;
  kind: "BUSINESS" | "INDIVIDUAL";
  activePlan: string | null;
  subscription: OrganiserSubscriptionInfo | null;
  paymentChannel?: "manual" | "automatic" | null;
  paymentProviderLabel?: string | null;
  eventsCount: number;
  publishedEventsCount: number;
  storiesCount: number;
  membersCount: number;
  status: UserStatus;
  verified: boolean;
  pendingRenewalsCount: number;
  createdAt: string;
}

type KindTab = "all" | "BUSINESS" | "INDIVIDUAL";

function isOutOfSubscription(sub: OrganiserSubscriptionInfo | null): boolean {
  if (!sub) return true;
  if (sub.status !== "ACTIVE") return true;
  if (sub.daysLeft !== null && sub.daysLeft < 0) return true;
  if (sub.daysLeft === null && sub.postsRemaining !== null && sub.postsRemaining <= 0) {
    return true;
  }
  return false;
}

function SubscriptionCell({ sub }: { sub: OrganiserSubscriptionInfo | null }) {
  if (!sub) {
    return (
      <div className="space-y-0.5">
        <span className="block text-[13px] font-medium text-muted-foreground">No plan</span>
        <span className="block text-[11px] text-muted-foreground/70">Not subscribed</span>
      </div>
    );
  }

  const isActive = sub.status === "ACTIVE";
  let primaryText = "";
  let primaryClass = "text-foreground";

  if (sub.daysLeft !== null) {
    if (!isActive || sub.daysLeft < 0) {
      const ago = Math.abs(sub.daysLeft);
      primaryText = ago > 0 ? `Expired ${ago}d ago` : "Expired";
      primaryClass = "text-destructive";
    } else if (sub.daysLeft === 0) {
      primaryText = "Expires today";
      primaryClass = "text-warning";
    } else if (sub.daysLeft <= 5) {
      primaryText = `${sub.daysLeft} ${sub.daysLeft === 1 ? "day" : "days"} left`;
      primaryClass = "text-warning";
    } else {
      primaryText = `${sub.daysLeft} days left`;
      primaryClass = "text-foreground";
    }
  } else if (sub.postsRemaining !== null) {
    primaryText = `${fmtNumber(sub.postsRemaining)} ${sub.postsRemaining === 1 ? "post" : "posts"} left`;
    primaryClass = sub.postsRemaining > 0 && isActive ? "text-foreground" : "text-destructive";
  } else {
    primaryText = isActive ? "Active" : sub.status.toLowerCase();
    primaryClass = isActive ? "text-foreground" : "text-muted-foreground";
  }

  return (
    <div className="space-y-0.5">
      <span className={cn("block text-[13px] font-semibold tabular-nums", primaryClass)}>
        {primaryText}
      </span>
      <span className="block max-w-[190px] truncate text-[11.5px] text-muted-foreground">
        {sub.planName}
        {sub.expiresAt ? ` · ${fmtDate(sub.expiresAt)}` : ""}
      </span>
    </div>
  );
}

function StatusIndicator({
  status,
  pendingRenewals,
}: {
  status: UserStatus;
  pendingRenewals: number;
}) {
  const isActive = status === "ACTIVE";
  const isSuspended = status === "INACTIVE";
  return (
    <div className="space-y-1">
      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-foreground">
        <span
          className={cn(
            "h-1.5 w-1.5 rounded-full",
            isActive ? "bg-success" : isSuspended ? "bg-destructive" : "bg-warning",
          )}
          aria-hidden
        />
        {isActive ? "Active" : isSuspended ? "Suspended" : "Pending deletion"}
      </span>
      {pendingRenewals > 0 ? (
        <span className="block text-[11px] font-medium text-warning">
          Renewal receipt pending
        </span>
      ) : null}
    </div>
  );
}

export function OrganisersTable({
  rows,
  eventsAvailable,
}: {
  rows: UnifiedOrganiserRow[];
  eventsAvailable: boolean;
}) {
  const router = useRouter();
  const [refreshing, startRefresh] = useTransition();

  const [kindTab, setKindTab] = useState<KindTab>("all");
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [page, setPage] = useState(1);

  const metrics = useMemo(() => {
    const total = rows.length;
    const organisations = rows.filter((r) => r.kind === "BUSINESS").length;
    const individuals = rows.filter((r) => r.kind === "INDIVIDUAL").length;
    const active = rows.filter((r) => r.status === "ACTIVE").length;
    const publishedEvents = rows.reduce((sum, r) => sum + r.publishedEventsCount, 0);
    const totalEvents = rows.reduce((sum, r) => sum + r.eventsCount, 0);
    const pendingRenewals = rows.filter((r) => r.pendingRenewalsCount > 0).length;
    const expiringSoon = rows.filter(
      (r) =>
        r.subscription?.status === "ACTIVE" &&
        r.subscription.daysLeft !== null &&
        r.subscription.daysLeft >= 0 &&
        r.subscription.daysLeft <= 5,
    ).length;
    const outOfSubscription = rows.filter((r) => isOutOfSubscription(r.subscription)).length;
    const paidManual = rows.filter((r) => r.paymentChannel === "manual").length;
    const paidAuto = rows.filter((r) => r.paymentChannel === "automatic").length;
    return {
      total,
      organisations,
      individuals,
      active,
      publishedEvents,
      totalEvents,
      pendingRenewals,
      expiringSoon,
      outOfSubscription,
      paidManual,
      paidAuto,
    };
  }, [rows]);

  const needle = query.trim().toLowerCase();

  const filtered = useMemo(
    () =>
      rows.filter((row) => {
        if (kindTab !== "all" && row.kind !== kindTab) return false;
        if (statusFilter === "PENDING_RENEWAL" && row.pendingRenewalsCount === 0) return false;
        if (
          statusFilter === "EXPIRING_SOON" &&
          !(
            row.subscription?.status === "ACTIVE" &&
            row.subscription.daysLeft !== null &&
            row.subscription.daysLeft >= 0 &&
            row.subscription.daysLeft <= 5
          )
        ) {
          return false;
        }
        if (statusFilter === "OUT_OF_SUBSCRIPTION" && !isOutOfSubscription(row.subscription)) {
          return false;
        }
        if (statusFilter === "PAID_MANUAL" && row.paymentChannel !== "manual") {
          return false;
        }
        if (statusFilter === "PAID_AUTOMATIC" && row.paymentChannel !== "automatic") {
          return false;
        }
        if (
          statusFilter !== "all" &&
          statusFilter !== "PENDING_RENEWAL" &&
          statusFilter !== "EXPIRING_SOON" &&
          statusFilter !== "OUT_OF_SUBSCRIPTION" &&
          statusFilter !== "PAID_MANUAL" &&
          statusFilter !== "PAID_AUTOMATIC" &&
          row.status !== statusFilter
        ) {
          return false;
        }
        if (!needle) return true;
        return [
          row.displayName,
          row.ownerName,
          row.email,
          row.phone,
          row.location,
          row.activePlan,
        ].some((v) => v?.toLowerCase().includes(needle));
      }),
    [rows, kindTab, statusFilter, needle],
  );

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const current = Math.min(page, totalPages);
  const startIdx = (current - 1) * PAGE_SIZE;

  const hasFilters = Boolean(query.trim()) || statusFilter !== "all" || kindTab !== "all";

  function switchTab(next: KindTab) {
    setKindTab(next);
    setPage(1);
  }

  function resetFilters() {
    setQuery("");
    setStatusFilter("all");
    setKindTab("all");
    setPage(1);
  }

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-2xl font-bold tracking-tight text-foreground">Organisers</h1>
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

      {/* Single Hairline Summary Strip (Calm, No Decorative Icons) */}
      <Card className="overflow-hidden">
        <div className="grid grid-cols-2 divide-y divide-border sm:grid-cols-4 sm:divide-x sm:divide-y-0">
          <button
            type="button"
            onClick={() => {
              setKindTab("all");
              setStatusFilter("all");
              setPage(1);
            }}
            className="px-5 py-4 text-left transition-colors hover:bg-surface/60"
          >
            <p className="text-xs font-medium text-muted-foreground">Total Organisers</p>
            <p className="mt-1.5 text-2xl font-bold tracking-tight tabular-nums text-foreground">
              {fmtNumber(metrics.total)}
            </p>
            <p className="mt-0.5 text-xs text-muted-foreground">
              {fmtNumber(metrics.active)} active accounts
            </p>
          </button>

          <button
            type="button"
            onClick={() => switchTab("BUSINESS")}
            className="px-5 py-4 text-left transition-colors hover:bg-surface/60"
          >
            <p className="text-xs font-medium text-muted-foreground">Organisations</p>
            <p className="mt-1.5 text-2xl font-bold tracking-tight tabular-nums text-foreground">
              {fmtNumber(metrics.organisations)}
            </p>
            <p className="mt-0.5 text-xs text-muted-foreground">
              {fmtNumber(metrics.individuals)} individual hosts
            </p>
          </button>

          <button
            type="button"
            onClick={() => {
              setStatusFilter("OUT_OF_SUBSCRIPTION");
              setPage(1);
            }}
            className="px-5 py-4 text-left transition-colors hover:bg-surface/60"
          >
            <p className="text-xs font-medium text-muted-foreground">Out of Subscription</p>
            <p
              className={cn(
                "mt-1.5 text-2xl font-bold tracking-tight tabular-nums",
                metrics.outOfSubscription > 0 ? "text-destructive" : "text-foreground",
              )}
            >
              {fmtNumber(metrics.outOfSubscription)}
            </p>
            <p className="mt-0.5 text-xs text-muted-foreground">
              {fmtNumber(metrics.expiringSoon)} expiring within 5d
            </p>
          </button>

          <div className="px-5 py-4">
            <p className="text-xs font-medium text-muted-foreground">Published Events</p>
            <p className="mt-1.5 text-2xl font-bold tracking-tight tabular-nums text-foreground">
              {eventsAvailable ? fmtNumber(metrics.publishedEvents) : "—"}
            </p>
            <p className="mt-0.5 text-xs text-muted-foreground">
              {eventsAvailable ? `${fmtNumber(metrics.totalEvents)} total posted` : "Unavailable"}
            </p>
          </div>
        </div>
      </Card>

      {/* Main Directory Table */}
      <Card>
        {/* Clean Underline Tabs + Inline Filter Toolbar */}
        <div className="flex flex-col border-b border-border lg:flex-row lg:items-center lg:justify-between">
          <div className="flex items-center gap-1 overflow-x-auto px-4 pt-1">
            {(
              [
                { id: "all" as const, label: "All", count: metrics.total },
                { id: "BUSINESS" as const, label: "Organisations", count: metrics.organisations },
                { id: "INDIVIDUAL" as const, label: "Individual", count: metrics.individuals },
              ] as const
            ).map((item) => {
              const active = kindTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => switchTab(item.id)}
                  className={cn(
                    "relative whitespace-nowrap px-3 py-3 text-xs font-semibold transition-colors",
                    active
                      ? "text-foreground"
                      : "text-muted-foreground hover:text-foreground",
                  )}
                >
                  <span>{item.label}</span>
                  <span className="ml-1.5 tabular-nums text-muted-foreground">
                    {fmtNumber(item.count)}
                  </span>
                  {active ? (
                    <span className="absolute inset-x-2 bottom-0 h-[2px] rounded-full bg-primary" />
                  ) : null}
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-2 border-t border-border/60 p-3 lg:border-t-0">
            <div className="w-full sm:w-64">
              <SearchInput
                aria-label="Search organisers"
                placeholder="Search name, owner, email, location…"
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setPage(1);
                }}
              />
            </div>
            <div className="w-full sm:w-52">
              <Select
                aria-label="Filter by status"
                value={statusFilter}
                onChange={(e) => {
                  setStatusFilter(e.target.value);
                  setPage(1);
                }}
              >
                <option value="all">All statuses</option>
                <option value="ACTIVE">Active</option>
                <option value="INACTIVE">Suspended</option>
                <option value="EXPIRING_SOON">
                  Expiring soon ≤5d ({metrics.expiringSoon})
                </option>
                <option value="OUT_OF_SUBSCRIPTION">
                  Out of subscription ({metrics.outOfSubscription})
                </option>
                <option value="PENDING_RENEWAL">
                  Renewal pending ({metrics.pendingRenewals})
                </option>
                <option value="PAID_MANUAL">
                  Paid manually ({metrics.paidManual})
                </option>
                <option value="PAID_AUTOMATIC">
                  Paid automatically ({metrics.paidAuto})
                </option>
              </Select>
            </div>
            {hasFilters ? (
              <Button size="sm" variant="ghost" onClick={resetFilters}>
                <X className="h-3.5 w-3.5" /> Clear
              </Button>
            ) : null}
          </div>
        </div>

        {filtered.length === 0 ? (
          <EmptyState
            title="No organisers match"
            description="Try adjusting your search or filter criteria."
          />
        ) : (
          <Table>
            <thead>
              <tr>
                <Th>Organiser</Th>
                <Th>Account Type</Th>
                <Th>Owner</Th>
                <Th>Subscription</Th>
                <Th>Payment</Th>
                <Th>Joined</Th>
                <Th>Status</Th>
                <Th className="text-right">Action</Th>
              </tr>
            </thead>
            <tbody>
              {filtered.slice(startIdx, startIdx + PAGE_SIZE).map((row) => {
                const showDistinctOwnerAvatar = Boolean(
                  row.ownerAvatarUrl && row.ownerAvatarUrl !== row.avatarUrl,
                );
                return (
                  <tr key={row.id}>
                    <Td>
                      <div className="flex items-center gap-3">
                        <Avatar
                          name={row.displayName}
                          src={row.avatarUrl}
                          fallbackSrc={row.ownerAvatarUrl}
                          className="h-9 w-9 shrink-0"
                        />
                        <div className="min-w-0">
                          <Link
                            href={row.detailHref}
                            className="flex items-center gap-1.5 text-sm font-semibold text-foreground hover:text-primary"
                          >
                            <span className="max-w-[200px] truncate">{row.displayName}</span>
                            {row.verified ? (
                              <BadgeCheck
                                className="h-3.5 w-3.5 shrink-0 text-primary"
                                aria-label="Verified"
                              />
                            ) : null}
                          </Link>
                          <p className="max-w-[210px] truncate text-xs text-muted-foreground">
                            {row.location || "—"}
                          </p>
                        </div>
                      </div>
                    </Td>
                    <Td className="whitespace-nowrap text-xs font-medium text-foreground">
                      {row.kind === "BUSINESS" ? "Organisation" : "Individual Host"}
                    </Td>
                    <Td>
                      <div className="flex items-center gap-2">
                        {showDistinctOwnerAvatar ? (
                          <Avatar
                            name={row.ownerName}
                            src={row.ownerAvatarUrl}
                            className="h-6 w-6 shrink-0"
                          />
                        ) : null}
                        <div className="min-w-0">
                          <Link
                            href={`/eventis/users/${row.ownerId}`}
                            className="block max-w-[175px] truncate text-[13px] font-medium text-foreground hover:text-primary"
                          >
                            {row.ownerName}
                          </Link>
                          <span className="block max-w-[175px] truncate text-[11.5px] text-muted-foreground">
                            {row.email ?? row.phone ?? "—"}
                          </span>
                        </div>
                      </div>
                    </Td>
                    <Td className="whitespace-nowrap">
                      <SubscriptionCell sub={row.subscription} />
                    </Td>
                    <Td className="whitespace-nowrap">
                      {row.paymentChannel ? (
                        <div className="space-y-0.5">
                          <span className="block text-xs font-semibold text-foreground">
                            {row.paymentChannel === "automatic" ? "Automatic" : "Manual"}
                          </span>
                          {row.paymentProviderLabel ? (
                            <span className="block text-[11px] text-muted-foreground">
                              {row.paymentProviderLabel}
                            </span>
                          ) : null}
                        </div>
                      ) : (
                        <span className="text-xs text-muted-foreground">—</span>
                      )}
                    </Td>
                    <Td className="whitespace-nowrap text-xs tabular-nums text-muted-foreground">
                      {fmtDateTime(row.createdAt)}
                    </Td>
                    <Td className="whitespace-nowrap">
                      <StatusIndicator
                        status={row.status}
                        pendingRenewals={row.pendingRenewalsCount}
                      />
                    </Td>
                    <Td className="text-right">
                      <Link
                        href={row.detailHref}
                        className="inline-flex items-center rounded-lg border border-border bg-surface/65 px-2.5 py-1.5 text-xs font-semibold text-foreground transition-colors hover:border-primary/45 hover:text-primary"
                      >
                        View
                      </Link>
                    </Td>
                  </tr>
                );
              })}
            </tbody>
          </Table>
        )}

        <Pagination page={current} total={filtered.length} onPage={setPage} />
      </Card>
    </div>
  );
}
