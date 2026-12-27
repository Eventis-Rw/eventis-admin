"use client";

import { useMemo, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, RefreshCw, X } from "lucide-react";

import { PAGE_SIZE, Pagination } from "@/components/shared/pagination";
import { Avatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { SearchInput, Select } from "@/components/ui/input";
import { EmptyState } from "@/components/ui/states";
import { Table, Td, Th } from "@/components/ui/table";
import { fmtDateTime, fmtNumber } from "@/lib/format";
import { cn } from "@/lib/utils";

export type PosterKind = "INDIVIDUAL" | "BUSINESS";

export interface OrganiserApplicationRow {
  id: string;
  status: "PENDING_PAYMENT" | "IN_REVIEW" | "APPROVED" | "REJECTED";
  posterKind?: PosterKind;
  name: string;
  description: string;
  activities: string;
  location: string;
  website: string | null;
  createdAt?: string | null;
  submittedAt: string | null;
  reviewedAt?: string | null;
  rejectionReason: string | null;
  user: {
    id?: string;
    displayName: string | null;
    email: string | null;
    phone: string | null;
    avatarUrl?: string | null;
    joinedAt?: string | null;
    posterKind?: PosterKind;
  } | null;
  payment: {
    id: string;
    reference: string;
    status: string;
    amountMinor: string;
    currency: string;
    plan: unknown;
    paymentMethod: unknown;
    reviewedAt: string | null;
    verifiedTransactionId: string | null;
    receiptUploadId?: string | null;
  } | null;
  automaticPayment: {
    id: string;
    reference: string;
    status: string;
    amountMinor: string;
    currency: string;
    planName: string | null;
    providerTransactionId: string | null;
    failureReason: string | null;
    expiresAt: string;
    paidAt: string | null;
  } | null;
}

function formatStatus(raw: string): string {
  return raw
    .replace(/_/g, " ")
    .toLowerCase()
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

function statusDotClass(status: OrganiserApplicationRow["status"]): string {
  if (status === "APPROVED") return "bg-success";
  if (status === "REJECTED") return "bg-destructive";
  if (status === "IN_REVIEW") return "bg-primary";
  return "bg-warning";
}

function resolveKind(row: OrganiserApplicationRow): PosterKind {
  return row.posterKind ?? row.user?.posterKind ?? "INDIVIDUAL";
}

function statusRank(status: OrganiserApplicationRow["status"]): number {
  if (status === "IN_REVIEW") return 0;
  if (status === "PENDING_PAYMENT") return 1;
  return 2;
}

export function OrganiserApplicationsView({
  items,
  initialType = "ALL",
}: {
  items: OrganiserApplicationRow[];
  initialType?: PosterKind | "ALL";
}) {
  const router = useRouter();
  const [refreshing, startRefresh] = useTransition();

  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [kindFilter, setKindFilter] = useState<PosterKind | "ALL">(initialType);
  const [page, setPage] = useState(1);

  const activeItems = useMemo(
    () =>
      items
        .filter((item) => item.status !== "APPROVED")
        .sort((a, b) => {
          const rankDiff = statusRank(a.status) - statusRank(b.status);
          if (rankDiff !== 0) return rankDiff;
          const aTs = Date.parse(a.submittedAt ?? a.createdAt ?? "") || 0;
          const bTs = Date.parse(b.submittedAt ?? b.createdAt ?? "") || 0;
          return bTs - aTs;
        }),
    [items],
  );

  const summary = useMemo(() => {
    const total = activeItems.length;
    const inReview = activeItems.filter((i) => i.status === "IN_REVIEW").length;
    const pendingPayment = activeItems.filter((i) => i.status === "PENDING_PAYMENT").length;
    const rejected = activeItems.filter((i) => i.status === "REJECTED").length;
    const openQueue = inReview + pendingPayment;
    const business = activeItems.filter((i) => resolveKind(i) === "BUSINESS").length;
    const individual = total - business;
    return { total, openQueue, inReview, pendingPayment, rejected, business, individual };
  }, [activeItems]);

  const needle = query.trim().toLowerCase();

  const filtered = useMemo(
    () =>
      activeItems.filter((row) => {
        if (statusFilter === "OPEN" && row.status === "REJECTED") return false;
        if (statusFilter !== "all" && statusFilter !== "OPEN" && row.status !== statusFilter) {
          return false;
        }
        if (kindFilter !== "ALL" && resolveKind(row) !== kindFilter) return false;
        if (!needle) return true;
        return [
          row.name,
          row.location,
          row.activities,
          row.user?.displayName,
          row.user?.email,
          row.user?.phone,
          row.payment?.reference,
          row.automaticPayment?.reference,
        ].some((v) => v?.toLowerCase().includes(needle));
      }),
    [activeItems, statusFilter, kindFilter, needle],
  );

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const current = Math.min(page, totalPages);
  const startIdx = (current - 1) * PAGE_SIZE;
  const rows = filtered.slice(startIdx, startIdx + PAGE_SIZE);

  const hasFilters =
    Boolean(query.trim()) || statusFilter !== "all" || kindFilter !== "ALL";

  function resetFilters() {
    setQuery("");
    setStatusFilter("all");
    setKindFilter("ALL");
    setPage(1);
  }

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Link
            href="/eventis/organisers"
            className="inline-flex items-center gap-1.5 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden /> Organisers
          </Link>
          <span className="text-border">/</span>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">
            Organiser Applications
          </h1>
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

      {/* Single Hairline Summary Strip */}
      <Card className="overflow-hidden">
        <div className="grid grid-cols-2 divide-y divide-border sm:grid-cols-4 sm:divide-x sm:divide-y-0">
          <button
            type="button"
            onClick={() => {
              setStatusFilter("OPEN");
              setPage(1);
            }}
            className="px-5 py-4 text-left transition-colors hover:bg-surface/60"
          >
            <p className="text-xs font-medium text-muted-foreground">Open Queue</p>
            <p className="mt-1.5 text-2xl font-bold tracking-tight tabular-nums text-foreground">
              {fmtNumber(summary.openQueue)}
            </p>
            <p className="mt-0.5 text-xs text-muted-foreground">
              {fmtNumber(summary.business)} organisations · {fmtNumber(summary.individual)} individual
            </p>
          </button>

          <button
            type="button"
            onClick={() => {
              setStatusFilter("IN_REVIEW");
              setPage(1);
            }}
            className="px-5 py-4 text-left transition-colors hover:bg-surface/60"
          >
            <p className="text-xs font-medium text-muted-foreground">Ready for Review</p>
            <p className="mt-1.5 text-2xl font-bold tracking-tight tabular-nums text-primary">
              {fmtNumber(summary.inReview)}
            </p>
            <p className="mt-0.5 text-xs text-muted-foreground">Payment verified</p>
          </button>

          <button
            type="button"
            onClick={() => {
              setStatusFilter("PENDING_PAYMENT");
              setPage(1);
            }}
            className="px-5 py-4 text-left transition-colors hover:bg-surface/60"
          >
            <p className="text-xs font-medium text-muted-foreground">Pending Payment</p>
            <p className="mt-1.5 text-2xl font-bold tracking-tight tabular-nums text-warning">
              {fmtNumber(summary.pendingPayment)}
            </p>
            <p className="mt-0.5 text-xs text-muted-foreground">Awaiting receipt check</p>
          </button>

          <button
            type="button"
            onClick={() => {
              setStatusFilter("REJECTED");
              setPage(1);
            }}
            className="px-5 py-4 text-left transition-colors hover:bg-surface/60"
          >
            <p className="text-xs font-medium text-muted-foreground">Rejected</p>
            <p className="mt-1.5 text-2xl font-bold tracking-tight tabular-nums text-muted-foreground">
              {fmtNumber(summary.rejected)}
            </p>
            <p className="mt-0.5 text-xs text-muted-foreground">Declined applications</p>
          </button>
        </div>
      </Card>

      {/* Main Bordered Table Card */}
      <Card>
        <div className="flex flex-col border-b border-border lg:flex-row lg:items-center lg:justify-between">
          <div className="flex items-center gap-1 overflow-x-auto px-4 pt-1">
            {(
              [
                { id: "all", label: "All", count: summary.total },
                { id: "IN_REVIEW", label: "In Review", count: summary.inReview },
                { id: "PENDING_PAYMENT", label: "Pending Payment", count: summary.pendingPayment },
                { id: "REJECTED", label: "Rejected", count: summary.rejected },
              ] as const
            ).map((item) => {
              const active = statusFilter === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setStatusFilter(item.id);
                    setPage(1);
                  }}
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
                aria-label="Search applications"
                placeholder="Search workspace, applicant, ref…"
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setPage(1);
                }}
              />
            </div>
            <div className="w-full sm:w-44">
              <Select
                aria-label="Filter by host type"
                value={kindFilter}
                onChange={(e) => {
                  setKindFilter(e.target.value as PosterKind | "ALL");
                  setPage(1);
                }}
              >
                <option value="ALL">All types ({summary.total})</option>
                <option value="BUSINESS">Organisations ({summary.business})</option>
                <option value="INDIVIDUAL">Individual ({summary.individual})</option>
              </Select>
            </div>
            {hasFilters ? (
              <Button size="sm" variant="ghost" onClick={resetFilters}>
                <X className="h-3.5 w-3.5" /> Clear
              </Button>
            ) : null}
          </div>
        </div>

        {rows.length === 0 ? (
          <EmptyState
            title="No pending applications"
            description="New organiser applications awaiting payment check or approval appear here."
          />
        ) : (
          <Table>
            <thead>
              <tr>
                <Th>Workspace</Th>
                <Th>Account Type</Th>
                <Th>Applicant</Th>
                <Th>Joined</Th>
                <Th>Payment</Th>
                <Th>Status</Th>
                <Th>Submitted</Th>
                <Th className="text-right">Action</Th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => {
                const kind = resolveKind(row);
                const applicantName =
                  row.user?.displayName || row.user?.email || row.user?.phone || "Applicant";
                const needsPaymentReview = Boolean(
                  row.payment &&
                    (row.payment.status === "PENDING" || row.payment.status === "UNDER_REVIEW"),
                );
                const canDecide =
                  row.status === "IN_REVIEW" ||
                  (row.status === "PENDING_PAYMENT" && !row.payment);
                const needsAction = needsPaymentReview || canDecide;

                return (
                  <tr key={row.id}>
                    <Td>
                      <Link
                        href={`/eventis/organisers/applications/${row.id}`}
                        className="block max-w-[200px] truncate text-sm font-semibold text-foreground hover:text-primary"
                      >
                        {row.name}
                      </Link>
                      <span className="block max-w-[200px] truncate text-xs text-muted-foreground">
                        {row.location}
                      </span>
                    </Td>
                    <Td className="whitespace-nowrap text-xs font-medium text-foreground">
                      {kind === "BUSINESS" ? "Organisation" : "Individual Host"}
                    </Td>
                    <Td>
                      <div className="flex items-center gap-2.5">
                        <Avatar
                          name={applicantName}
                          src={row.user?.avatarUrl ?? null}
                          className="h-7 w-7 shrink-0"
                        />
                        <div className="min-w-0">
                          {row.user?.id ? (
                            <Link
                              href={`/eventis/users/${row.user.id}`}
                              className="block max-w-[165px] truncate text-[13px] font-medium text-foreground hover:text-primary"
                            >
                              {applicantName}
                            </Link>
                          ) : (
                            <span className="block max-w-[165px] truncate text-[13px] font-medium text-foreground">
                              {applicantName}
                            </span>
                          )}
                          <span className="block max-w-[165px] truncate text-[11.5px] text-muted-foreground">
                            {row.user?.email ?? row.user?.phone ?? "—"}
                          </span>
                        </div>
                      </div>
                    </Td>
                    <Td className="whitespace-nowrap text-xs tabular-nums text-muted-foreground">
                      {row.user?.joinedAt ? fmtDateTime(row.user.joinedAt) : "—"}
                    </Td>
                    <Td>
                      {row.payment ? (
                        <div className="text-xs">
                          <span className="block font-mono font-semibold text-foreground">
                            {row.payment.reference}
                          </span>
                          <span className="text-muted-foreground">
                            {fmtNumber(Number(row.payment.amountMinor))} {row.payment.currency} ·{" "}
                            {formatStatus(row.payment.status)}
                          </span>
                        </div>
                      ) : row.automaticPayment ? (
                        <div className="text-xs">
                          <span className="block font-mono font-semibold text-foreground">
                            {row.automaticPayment.reference}
                          </span>
                          <span className="text-muted-foreground">
                            {fmtNumber(Number(row.automaticPayment.amountMinor))}{" "}
                            {row.automaticPayment.currency} ·{" "}
                            {formatStatus(row.automaticPayment.status)}
                          </span>
                        </div>
                      ) : (
                        <span className="text-xs text-muted-foreground">No payment</span>
                      )}
                    </Td>
                    <Td className="whitespace-nowrap">
                      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-foreground">
                        <span
                          className={cn("h-1.5 w-1.5 rounded-full", statusDotClass(row.status))}
                          aria-hidden
                        />
                        {formatStatus(row.status)}
                      </span>
                    </Td>
                    <Td className="whitespace-nowrap text-xs tabular-nums text-muted-foreground">
                      {row.submittedAt
                        ? fmtDateTime(row.submittedAt)
                        : row.createdAt
                          ? fmtDateTime(row.createdAt)
                          : "—"}
                    </Td>
                    <Td className="text-right">
                      <Link
                        href={`/eventis/organisers/applications/${row.id}`}
                        className={cn(
                          "inline-flex items-center rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-colors",
                          needsAction
                            ? "bg-primary text-primary-foreground hover:bg-primary/90"
                            : "border border-border bg-surface/65 text-foreground hover:border-primary/45 hover:text-primary",
                        )}
                      >
                        {needsAction ? "Review" : "View"}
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
