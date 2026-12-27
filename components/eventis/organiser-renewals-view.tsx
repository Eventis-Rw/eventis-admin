"use client";

import { useMemo, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, ExternalLink, RefreshCw, RotateCcw, X } from "lucide-react";

import { PAGE_SIZE, Pagination } from "@/components/shared/pagination";
import { Avatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input, SearchInput, Select } from "@/components/ui/input";
import { Dialog } from "@/components/ui/overlay";
import { EmptyState } from "@/components/ui/states";
import { Table, Td, Th } from "@/components/ui/table";
import { ReceiptViewer } from "@/components/manual-payments/receipt-viewer";
import { recheckApplicationPayment } from "@/lib/eventis/console-actions";
import { fmtDate, fmtDateTime, fmtNumber } from "@/lib/format";
import {
  approveManualPaymentAction,
  rejectManualPaymentAction,
  reopenManualPaymentAction,
} from "@/lib/manual-payments/actions";
import { cn } from "@/lib/utils";

export type RenewalChannel = "manual" | "automatic";
export type RenewalBucket = "pending" | "approved" | "rejected";

export interface OrganiserRenewalRow {
  id: string;
  paymentId: string;
  channel: RenewalChannel;
  reference: string;
  providerLabel: string;
  receivingAccount: string | null;
  planName: string;
  amountMinor: string;
  currency: string;
  statusRaw: string;
  statusLabel: string;
  bucket: RenewalBucket;
  receiptUploadId: string | null;
  rejectionReason: string | null;
  createdAt: string;
  settledAt: string | null;
  organiserName: string;
  ownerName: string;
  ownerEmail: string | null;
  ownerPhone: string | null;
  avatarUrl: string | null;
  ownerAvatarUrl: string | null;
  detailHref: string;
  subscriptionDaysLeft: number | null;
  subscriptionExpiresAt: string | null;
  subscriptionStatus: string | null;
}

function statusDotClass(bucket: RenewalBucket): string {
  if (bucket === "approved") return "bg-success";
  if (bucket === "pending") return "bg-warning";
  return "bg-destructive";
}

function SubscriptionSubline({ row }: { row: OrganiserRenewalRow }) {
  if (row.subscriptionDaysLeft === null) {
    return row.subscriptionExpiresAt ? (
      <span className="block text-[11px] text-muted-foreground">
        Until {fmtDate(row.subscriptionExpiresAt)}
      </span>
    ) : null;
  }
  const expired = row.subscriptionStatus !== "ACTIVE" || row.subscriptionDaysLeft < 0;
  if (expired) {
    const ago = Math.abs(row.subscriptionDaysLeft);
    return (
      <span className="block text-[11px] text-destructive tabular-nums">
        {ago > 0 ? `Expired ${ago}d ago` : "Expired"}
      </span>
    );
  }
  if (row.subscriptionDaysLeft === 0) {
    return <span className="block text-[11px] text-warning">Expires today</span>;
  }
  return (
    <span
      className={cn(
        "block text-[11px] tabular-nums",
        row.subscriptionDaysLeft <= 5 ? "text-warning" : "text-muted-foreground",
      )}
    >
      {row.subscriptionDaysLeft} {row.subscriptionDaysLeft === 1 ? "day" : "days"} left
    </span>
  );
}

export function OrganiserRenewalsView({
  rows,
  canManage,
}: {
  rows: OrganiserRenewalRow[];
  canManage: boolean;
}) {
  const router = useRouter();
  const [refreshing, startRefresh] = useTransition();

  const [tab, setTab] = useState<"all" | "pending" | "rejected">("all");
  const [channelFilter, setChannelFilter] = useState<"all" | RenewalChannel>("all");
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  const [approvedIds, setApprovedIds] = useState<string[]>([]);
  const [reopenedIds, setReopenedIds] = useState<string[]>([]);
  const [notice, setNotice] = useState<string | null>(null);

  // Modal state
  const [selected, setSelected] = useState<OrganiserRenewalRow | null>(null);
  const [rejectMode, setRejectMode] = useState(false);
  const [rejectReason, setRejectReason] = useState("");
  const [feedback, setFeedback] = useState<{ ok: boolean; message: string } | null>(null);
  const [actionPending, startAction] = useTransition();

  const queueRows = useMemo(
    () =>
      rows
        .filter((r) => r.bucket !== "approved" && !approvedIds.includes(r.id))
        .map((r) =>
          reopenedIds.includes(r.id)
            ? {
                ...r,
                bucket: "pending" as const,
                statusRaw: "pending",
                statusLabel: "Pending",
                rejectionReason: null,
                settledAt: null,
              }
            : r,
        ),
    [rows, approvedIds, reopenedIds],
  );

  const metrics = useMemo(() => {
    const total = queueRows.length;
    const pending = queueRows.filter((r) => r.bucket === "pending").length;
    const rejected = queueRows.filter((r) => r.bucket === "rejected").length;
    const manual = queueRows.filter((r) => r.channel === "manual").length;
    const automatic = total - manual;
    return { total, pending, rejected, manual, automatic };
  }, [queueRows]);

  const needle = query.trim().toLowerCase();

  const filtered = useMemo(
    () =>
      queueRows.filter((row) => {
        if (tab !== "all" && row.bucket !== tab) return false;
        if (channelFilter !== "all" && row.channel !== channelFilter) return false;
        if (!needle) return true;
        return [
          row.organiserName,
          row.ownerName,
          row.ownerEmail,
          row.ownerPhone,
          row.planName,
          row.reference,
          row.providerLabel,
        ].some((v) => v?.toLowerCase().includes(needle));
      }),
    [queueRows, tab, channelFilter, needle],
  );

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const current = Math.min(page, totalPages);
  const startIdx = (current - 1) * PAGE_SIZE;
  const visible = filtered.slice(startIdx, startIdx + PAGE_SIZE);

  const hasFilters = Boolean(query.trim()) || tab !== "all" || channelFilter !== "all";

  function openModal(row: OrganiserRenewalRow) {
    setSelected(row);
    setRejectMode(false);
    setRejectReason("");
    setFeedback(null);
  }

  function closeModal() {
    if (actionPending) return;
    setSelected(null);
    setRejectMode(false);
    setRejectReason("");
    setFeedback(null);
  }

  function resetFilters() {
    setQuery("");
    setTab("all");
    setChannelFilter("all");
    setPage(1);
  }

  function handleApproveManual() {
    if (!selected || selected.channel !== "manual" || actionPending) return;
    const approvedRow = selected;
    setFeedback(null);
    startAction(async () => {
      const res = await approveManualPaymentAction(
        approvedRow.paymentId,
        undefined,
        approvedRow.reference,
      );
      if (res.ok) {
        setApprovedIds((prev) =>
          prev.includes(approvedRow.id) ? prev : [...prev, approvedRow.id],
        );
        setSelected(null);
        setRejectMode(false);
        setRejectReason("");
        setNotice(
          `${approvedRow.organiserName}'s renewal was approved and activated. Full payment history remains in their Organiser profile.`,
        );
        router.refresh();
      } else {
        setFeedback({ ok: false, message: res.error });
      }
    });
  }

  function handleReopenManual() {
    if (!selected || selected.channel !== "manual" || actionPending) return;
    const targetRow = selected;
    setFeedback(null);
    startAction(async () => {
      const res = await reopenManualPaymentAction(targetRow.paymentId);
      if (res.ok) {
        setReopenedIds((prev) =>
          prev.includes(targetRow.id) ? prev : [...prev, targetRow.id],
        );
        setSelected((prev) =>
          prev
            ? {
                ...prev,
                bucket: "pending",
                statusRaw: "pending",
                statusLabel: "Pending",
                rejectionReason: null,
                settledAt: null,
              }
            : null,
        );
        setFeedback({
          ok: true,
          message: "Restored to pending review. You can now approve or reject this renewal.",
        });
        router.refresh();
      } else {
        setFeedback({ ok: false, message: res.error });
      }
    });
  }

  function handleRejectManual() {
    if (!selected || selected.channel !== "manual" || actionPending) return;
    const trimmed = rejectReason.trim();
    if (!trimmed) {
      setFeedback({ ok: false, message: "Enter a rejection reason." });
      return;
    }
    setFeedback(null);
    startAction(async () => {
      const res = await rejectManualPaymentAction(selected.paymentId, trimmed);
      if (res.ok) {
        setFeedback({ ok: true, message: "Renewal receipt rejected." });
        setRejectMode(false);
        setSelected((prev) =>
          prev
            ? {
                ...prev,
                bucket: "rejected",
                statusLabel: "Rejected",
                rejectionReason: trimmed,
                settledAt: new Date().toISOString(),
              }
            : null,
        );
        setRejectReason("");
        router.refresh();
      } else {
        setFeedback({ ok: false, message: res.error });
      }
    });
  }

  function handleRecheckAuto() {
    if (!selected || selected.channel !== "automatic" || actionPending) return;
    setFeedback(null);
    startAction(async () => {
      const res = await recheckApplicationPayment(selected.paymentId, {}, new FormData());
      if (res.error) {
        setFeedback({ ok: false, message: res.error });
      } else if (res.message) {
        setFeedback({ ok: true, message: res.message });
        router.refresh();
      }
    });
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
            Subscription Renewals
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

      {notice ? (
        <div
          role="status"
          className="flex items-center justify-between gap-3 rounded-xl border border-success/25 bg-success-soft px-4 py-2.5 text-xs font-medium text-success"
        >
          <span>{notice}</span>
          <button
            type="button"
            onClick={() => setNotice(null)}
            aria-label="Dismiss notice"
            className="text-success/80 hover:text-success"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      ) : null}

      {/* Single Hairline Summary Strip */}
      <Card className="overflow-hidden">
        <div className="grid grid-cols-2 divide-y divide-border sm:grid-cols-4 sm:divide-x sm:divide-y-0">
          <button
            type="button"
            onClick={() => {
              setTab("pending");
              setPage(1);
            }}
            className="px-5 py-4 text-left transition-colors hover:bg-surface/60"
          >
            <p className="text-xs font-medium text-muted-foreground">Pending Approval</p>
            <p
              className={cn(
                "mt-1.5 text-2xl font-bold tracking-tight tabular-nums",
                metrics.pending > 0 ? "text-warning" : "text-foreground",
              )}
            >
              {fmtNumber(metrics.pending)}
            </p>
            <p className="mt-0.5 text-xs text-muted-foreground">Awaiting verification</p>
          </button>

          <button
            type="button"
            onClick={() => {
              setChannelFilter("manual");
              setPage(1);
            }}
            className="px-5 py-4 text-left transition-colors hover:bg-surface/60"
          >
            <p className="text-xs font-medium text-muted-foreground">Manual Receipts</p>
            <p className="mt-1.5 text-2xl font-bold tracking-tight tabular-nums text-foreground">
              {fmtNumber(metrics.manual)}
            </p>
            <p className="mt-0.5 text-xs text-muted-foreground">Screenshot submissions</p>
          </button>

          <button
            type="button"
            onClick={() => {
              setChannelFilter("automatic");
              setPage(1);
            }}
            className="px-5 py-4 text-left transition-colors hover:bg-surface/60"
          >
            <p className="text-xs font-medium text-muted-foreground">Automatic</p>
            <p className="mt-1.5 text-2xl font-bold tracking-tight tabular-nums text-foreground">
              {fmtNumber(metrics.automatic)}
            </p>
            <p className="mt-0.5 text-xs text-muted-foreground">Paypack Mobile Money</p>
          </button>

          <button
            type="button"
            onClick={() => {
              setTab("rejected");
              setPage(1);
            }}
            className="px-5 py-4 text-left transition-colors hover:bg-surface/60"
          >
            <p className="text-xs font-medium text-muted-foreground">Rejected / Failed</p>
            <p className="mt-1.5 text-2xl font-bold tracking-tight tabular-nums text-muted-foreground">
              {fmtNumber(metrics.rejected)}
            </p>
            <p className="mt-0.5 text-xs text-muted-foreground">Declined or expired</p>
          </button>
        </div>
      </Card>

      {/* Main Bordered Table Card */}
      <Card>
        <div className="flex flex-col border-b border-border lg:flex-row lg:items-center lg:justify-between">
          <div className="flex items-center gap-1 overflow-x-auto px-4 pt-1">
            {(
              [
                { id: "all" as const, label: "All", count: metrics.total },
                { id: "pending" as const, label: "Pending", count: metrics.pending },
                { id: "rejected" as const, label: "Rejected", count: metrics.rejected },
              ] as const
            ).map((item) => {
              const active = tab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setTab(item.id);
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
                aria-label="Search renewals"
                placeholder="Search organiser, plan, ref…"
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setPage(1);
                }}
              />
            </div>
            <div className="w-full sm:w-44">
              <Select
                aria-label="Filter by payment channel"
                value={channelFilter}
                onChange={(e) => {
                  setChannelFilter(e.target.value as "all" | RenewalChannel);
                  setPage(1);
                }}
              >
                <option value="all">All channels ({metrics.total})</option>
                <option value="manual">Manual receipt ({metrics.manual})</option>
                <option value="automatic">Automatic ({metrics.automatic})</option>
              </Select>
            </div>
            {hasFilters ? (
              <Button size="sm" variant="ghost" onClick={resetFilters}>
                <X className="h-3.5 w-3.5" /> Clear
              </Button>
            ) : null}
          </div>
        </div>

        {visible.length === 0 ? (
          <EmptyState
            title="No subscription renewals yet"
            description="When existing organisers renew their plan manually or via Mobile Money, they appear here."
          />
        ) : (
          <Table>
            <thead>
              <tr>
                <Th>Organiser</Th>
                <Th>Plan</Th>
                <Th>Payment</Th>
                <Th className="text-right">Amount</Th>
                <Th>Submitted</Th>
                <Th>Status</Th>
                <Th className="text-right">Action</Th>
              </tr>
            </thead>
            <tbody>
              {visible.map((row) => {
                const needsReview = row.channel === "manual" && row.bucket === "pending";
                return (
                  <tr key={row.id}>
                    <Td>
                      <div className="flex items-center gap-3">
                        <Avatar
                          name={row.organiserName}
                          src={row.avatarUrl}
                          fallbackSrc={row.ownerAvatarUrl}
                          className="h-8 w-8 shrink-0"
                        />
                        <div className="min-w-0">
                          <Link
                            href={row.detailHref}
                            className="block max-w-[195px] truncate text-sm font-semibold text-foreground hover:text-primary"
                          >
                            {row.organiserName}
                          </Link>
                          <span className="block max-w-[195px] truncate text-xs text-muted-foreground">
                            {row.ownerEmail ?? row.ownerPhone ?? row.ownerName}
                          </span>
                        </div>
                      </div>
                    </Td>
                    <Td className="whitespace-nowrap">
                      <span className="block text-[13px] font-medium text-foreground">
                        {row.planName}
                      </span>
                      <SubscriptionSubline row={row} />
                    </Td>
                    <Td>
                      <span className="block font-mono text-xs font-semibold text-foreground">
                        {row.reference}
                      </span>
                      <span className="block text-[11.5px] text-muted-foreground">
                        {row.channel === "manual" ? "Manual" : "Automatic"} · {row.providerLabel}
                      </span>
                    </Td>
                    <Td className="whitespace-nowrap text-right text-sm font-semibold tabular-nums text-foreground">
                      {fmtNumber(Number(row.amountMinor))} {row.currency}
                    </Td>
                    <Td className="whitespace-nowrap text-xs tabular-nums text-muted-foreground">
                      {fmtDateTime(row.createdAt)}
                    </Td>
                    <Td className="whitespace-nowrap">
                      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-foreground">
                        <span
                          className={cn("h-1.5 w-1.5 rounded-full", statusDotClass(row.bucket))}
                          aria-hidden
                        />
                        {row.statusLabel}
                      </span>
                    </Td>
                    <Td className="text-right">
                      <button
                        type="button"
                        onClick={() => openModal(row)}
                        className={cn(
                          "inline-flex items-center rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-colors",
                          needsReview
                            ? "bg-primary text-primary-foreground hover:bg-primary/90"
                            : "border border-border bg-surface/65 text-foreground hover:border-primary/45 hover:text-primary",
                        )}
                      >
                        {needsReview ? "Review" : "View"}
                      </button>
                    </Td>
                  </tr>
                );
              })}
            </tbody>
          </Table>
        )}

        <Pagination page={current} total={filtered.length} onPage={setPage} />
      </Card>

      {/* Renewal Receipt / Inspection Modal */}
      <Dialog
        open={selected !== null}
        onClose={closeModal}
        size="lg"
        title={selected ? `${selected.organiserName} — Renewal` : "Renewal"}
        description={
          selected ? `${selected.planName} · ${selected.reference}` : undefined
        }
        footer={
          selected ? (
            <>
              <Link
                href={selected.detailHref}
                className="inline-flex items-center rounded-lg border border-border bg-surface/65 px-3 py-1.5 text-xs font-semibold text-foreground transition-colors hover:border-primary/45 hover:text-primary"
              >
                Open Organiser
              </Link>
              <Button variant="secondary" size="sm" onClick={closeModal}>
                Close
              </Button>
            </>
          ) : null
        }
      >
        {selected ? (
          <div className="space-y-4">
            {feedback ? (
              <p
                role="status"
                className={cn(
                  "rounded-lg border px-3 py-2 text-xs font-medium",
                  feedback.ok
                    ? "border-success/25 bg-success-soft text-success"
                    : "border-destructive/25 bg-destructive-soft text-destructive",
                )}
              >
                {feedback.message}
              </p>
            ) : null}

            {selected.channel === "manual" && selected.receiptUploadId ? (
              <div className="space-y-1.5">
                <ReceiptViewer uploadId={selected.receiptUploadId} />
                <div className="flex justify-end">
                  <a
                    href={`/api/manual-payments/${encodeURIComponent(selected.receiptUploadId)}/receipt`}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground"
                  >
                    Open full image
                    <ExternalLink className="h-3 w-3" aria-hidden />
                  </a>
                </div>
              </div>
            ) : null}

            <dl className="divide-y divide-border/70 rounded-lg border border-border bg-surface/35 text-xs">
              <div className="flex items-center justify-between gap-4 px-3.5 py-2.5">
                <dt className="text-muted-foreground">Amount</dt>
                <dd className="font-semibold tabular-nums text-foreground">
                  {fmtNumber(Number(selected.amountMinor))} {selected.currency}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-4 px-3.5 py-2.5">
                <dt className="text-muted-foreground">Status</dt>
                <dd className="inline-flex items-center gap-1.5 font-medium text-foreground">
                  <span
                    className={cn("h-1.5 w-1.5 rounded-full", statusDotClass(selected.bucket))}
                    aria-hidden
                  />
                  {selected.statusLabel}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-4 px-3.5 py-2.5">
                <dt className="text-muted-foreground">Method</dt>
                <dd className="text-foreground">
                  {selected.channel === "manual" ? "Manual" : "Automatic"} ·{" "}
                  {selected.providerLabel}
                  {selected.receivingAccount ? ` (${selected.receivingAccount})` : ""}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-4 px-3.5 py-2.5">
                <dt className="text-muted-foreground">Submitted</dt>
                <dd className="tabular-nums text-foreground">
                  {fmtDateTime(selected.createdAt)}
                </dd>
              </div>
              {selected.settledAt ? (
                <div className="flex items-center justify-between gap-4 px-3.5 py-2.5">
                  <dt className="text-muted-foreground">
                    {selected.channel === "manual" ? "Reviewed" : "Settled"}
                  </dt>
                  <dd className="tabular-nums text-foreground">
                    {fmtDateTime(selected.settledAt)}
                  </dd>
                </div>
              ) : null}
            </dl>

            {selected.rejectionReason ? (
              <p className="rounded-lg border border-destructive/20 bg-destructive-soft/60 px-3 py-2 text-xs text-destructive">
                {selected.rejectionReason}
              </p>
            ) : null}

            {/* Inline Approve / Reject for Pending Manual Renewals */}
            {canManage && selected.channel === "manual" && selected.bucket === "pending" ? (
              <div className="space-y-3 border-t border-border pt-4">
                {!rejectMode ? (
                  <div className="grid grid-cols-2 gap-2">
                    <Button
                      type="button"
                      variant="success"
                      size="sm"
                      loading={actionPending}
                      onClick={handleApproveManual}
                    >
                      Approve &amp; Activate
                    </Button>
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      disabled={actionPending}
                      onClick={() => {
                        setFeedback(null);
                        setRejectMode(true);
                      }}
                    >
                      Reject
                    </Button>
                  </div>
                ) : (
                  <>
                    <label className="block space-y-1.5 text-xs font-medium text-muted-foreground">
                      Rejection reason
                      <Input
                        value={rejectReason}
                        onChange={(e) => setRejectReason(e.target.value)}
                        placeholder="Unclear screenshot, wrong amount, duplicate receipt…"
                        maxLength={500}
                      />
                    </label>
                    <div className="grid grid-cols-2 gap-2">
                      <Button
                        type="button"
                        variant="destructive"
                        size="sm"
                        loading={actionPending}
                        onClick={handleRejectManual}
                      >
                        Confirm Reject
                      </Button>
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        disabled={actionPending}
                        onClick={() => {
                          setRejectMode(false);
                          setRejectReason("");
                        }}
                      >
                        Cancel
                      </Button>
                    </div>
                  </>
                )}
              </div>
            ) : null}

            {/* Restore rejected manual renewal back to pending */}
            {canManage && selected.channel === "manual" && selected.bucket === "rejected" ? (
              <div className="border-t border-border pt-4">
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  loading={actionPending}
                  onClick={handleReopenManual}
                  className="w-full"
                >
                  <RotateCcw className="h-3.5 w-3.5" aria-hidden />
                  Restore to Pending Review
                </Button>
              </div>
            ) : null}

            {/* Recheck for Pending Automatic Renewals */}
            {canManage && selected.channel === "automatic" && selected.bucket === "pending" ? (
              <div className="border-t border-border pt-4">
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  loading={actionPending}
                  onClick={handleRecheckAuto}
                  className="w-full"
                >
                  <RefreshCw className="h-3.5 w-3.5" aria-hidden />
                  Recheck payment status
                </Button>
              </div>
            ) : null}
          </div>
        ) : null}
      </Dialog>
    </div>
  );
}
