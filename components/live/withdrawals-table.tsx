"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { CheckCircle2, ShieldAlert, XCircle } from "lucide-react";

import { Pagination } from "@/components/shared/pagination";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { SearchInput, Select } from "@/components/ui/input";
import { Dialog } from "@/components/ui/overlay";
import { EmptyState } from "@/components/ui/states";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, Td, Th } from "@/components/ui/table";
import { fmtDateTime } from "@/lib/format";
import { approveWithdrawalAction, listWithdrawalsAction, rejectWithdrawalAction } from "@/lib/live/withdrawals-actions";
import {
  WITHDRAWAL_STATUS_LABEL,
  type LiveWithdrawalItem,
  type LiveWithdrawalsPage,
  type LiveWithdrawalStatus,
} from "@/lib/live/types";

const LIMIT = 10;
const SEARCH_DEBOUNCE_MS = 400;

function formatRwf(amountMinor: string, currency: string): string {
  const digits = amountMinor.trim().replace(/[^0-9]/g, "") || "0";
  const grouped = digits.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  return `${grouped} ${currency}`;
}

function userLabel(user: LiveWithdrawalItem["user"]): string {
  return user.displayName || user.email || user.phone || "Unknown user";
}

export function StatusBadge({ status }: { status: LiveWithdrawalStatus }) {
  const tone =
    status === "paid" ? "success" : status === "rejected" || status === "failed" ? "danger" : "warning";
  return (
    <Badge tone={tone} dot>
      {WITHDRAWAL_STATUS_LABEL[status]}
    </Badge>
  );
}

interface Filters {
  status: LiveWithdrawalStatus | "all";
  q: string;
}

const emptyFilters: Filters = { status: "all", q: "" };

export function WithdrawalsTable({ initialPage }: { initialPage: LiveWithdrawalsPage }) {
  const [filters, setFilters] = useState<Filters>(emptyFilters);
  const [searchDraft, setSearchDraft] = useState("");
  const [page, setPage] = useState(1);
  const [pageData, setPageData] = useState<LiveWithdrawalsPage>(initialPage);
  const [loadError, setLoadError] = useState("");
  const [loading, setLoading] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [, startTransition] = useTransition();
  const requestId = useRef(0);

  function fetchPage(nextFilters: Filters, nextPage: number, opts?: { silent?: boolean }) {
    const id = ++requestId.current;
    if (!opts?.silent) setLoading(true);
    startTransition(async () => {
      const result = await listWithdrawalsAction({
        status: nextFilters.status === "all" ? undefined : nextFilters.status,
        q: nextFilters.q || undefined,
        page: nextPage,
        pageSize: LIMIT,
      });
      if (id !== requestId.current) return;
      if (!opts?.silent) setLoading(false);
      if (!result.ok) {
        if (!opts?.silent) setLoadError(result.error);
        return;
      }
      setLoadError("");
      setPageData(result.data);
    });
  }

  useEffect(() => {
    const interval = setInterval(() => fetchPage(filters, page, { silent: true }), 7000);
    return () => clearInterval(interval);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filters, page]);

  function applyFilters(next: Filters) {
    setFilters(next);
    setPage(1);
    fetchPage(next, 1);
  }

  function changePage(next: number) {
    setPage(next);
    fetchPage(filters, next);
  }

  useEffect(() => {
    const handle = setTimeout(() => {
      if (searchDraft !== filters.q) applyFilters({ ...filters, q: searchDraft });
    }, SEARCH_DEBOUNCE_MS);
    return () => clearTimeout(handle);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchDraft]);

  function refreshAfterDecision(updated: LiveWithdrawalItem) {
    setPageData((prev) => ({
      ...prev,
      items: prev.items.map((item) => (item.id === updated.id ? updated : item)),
    }));
  }

  const selected = pageData.items.find((item) => item.id === selectedId) ?? null;

  return (
    <>
      <Card>
        <div className="grid gap-3 border-b border-border p-4 sm:grid-cols-2 lg:grid-cols-3">
          <SearchInput
            aria-label="Search by name, email, phone, or Paypack ref"
            placeholder="Name, email, phone, Paypack ref…"
            value={searchDraft}
            onChange={(event) => setSearchDraft(event.target.value)}
          />
          <Select
            aria-label="Filter by status"
            value={filters.status}
            onChange={(event) => applyFilters({ ...filters, status: event.target.value as Filters["status"] })}
          >
            <option value="all">All statuses</option>
            <option value="pending">Pending</option>
            <option value="processing">Processing</option>
            <option value="paid">Paid</option>
            <option value="rejected">Rejected</option>
            <option value="failed">Failed</option>
          </Select>
        </div>

        {loadError ? (
          <p role="alert" className="px-4 py-3 text-sm text-destructive">
            {loadError}
          </p>
        ) : null}

        {loading ? (
          <div className="space-y-2 p-4">
            {Array.from({ length: 4 }).map((_, i) => (
              <Skeleton key={i} className="h-12 w-full" />
            ))}
          </div>
        ) : pageData.items.length === 0 ? (
          <EmptyState title="No withdrawal requests yet" description="A row appears here as soon as a user requests a cash-out." />
        ) : (
          <Table>
            <thead>
              <tr>
                <Th>User</Th>
                <Th>Coins</Th>
                <Th>Net amount</Th>
                <Th>Phone</Th>
                <Th>Status</Th>
                <Th>Paypack ref</Th>
                <Th>Requested</Th>
                <Th>Review</Th>
              </tr>
            </thead>
            <tbody>
              {pageData.items.map((item) => (
                <tr key={item.id} className="cursor-pointer" onClick={() => setSelectedId(item.id)}>
                  <Td className="font-medium">{userLabel(item.user)}</Td>
                  <Td className="tabular-nums">{Number(item.coins).toLocaleString("en-US")}</Td>
                  <Td className="tabular-nums">{formatRwf(item.netAmountMinor, item.currency)}</Td>
                  <Td className="whitespace-nowrap">{item.phoneNumber}</Td>
                  <Td>
                    <StatusBadge status={item.status} />
                    {item.status === "failed" && item.failureReason ? (
                      <p className="mt-1 max-w-[220px] text-xs text-muted-foreground">{item.failureReason}</p>
                    ) : null}
                  </Td>
                  <Td className="whitespace-nowrap font-mono text-xs">{item.paypackRef ?? "—"}</Td>
                  <Td className="whitespace-nowrap text-muted-foreground">{fmtDateTime(item.createdAt)}</Td>
                  <Td>
                    {item.status === "pending" ? (
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={(event) => {
                          event.stopPropagation();
                          setSelectedId(item.id);
                        }}
                      >
                        Review
                      </Button>
                    ) : (
                      <span className="text-xs text-muted-foreground">—</span>
                    )}
                  </Td>
                </tr>
              ))}
            </tbody>
          </Table>
        )}
        <Pagination page={page} total={pageData.total} onPage={changePage} />
      </Card>

      <ReviewDialog
        key={selectedId ?? "none"}
        item={selected}
        onClose={() => setSelectedId(null)}
        onDecided={refreshAfterDecision}
      />
    </>
  );
}

function ReviewDialog({
  item,
  onClose,
  onDecided,
}: {
  item: LiveWithdrawalItem | null;
  onClose: () => void;
  onDecided: (updated: LiveWithdrawalItem) => void;
}) {
  const [rejecting, setRejecting] = useState(false);
  const [reason, setReason] = useState("");
  const [error, setError] = useState("");
  const [isPending, startTransition] = useTransition();

  if (!item) return null;

  function approve() {
    if (!item) return;
    setError("");
    startTransition(async () => {
      const result = await approveWithdrawalAction(item.id);
      if (!result.ok) {
        setError(result.error);
        return;
      }
      onDecided(result.data);
      onClose();
    });
  }

  function reject() {
    if (!item) return;
    const trimmed = reason.trim();
    if (trimmed.length < 1 || trimmed.length > 1000) {
      setError("A note is required when rejecting a withdrawal.");
      return;
    }
    setError("");
    startTransition(async () => {
      const result = await rejectWithdrawalAction(item.id, trimmed);
      if (!result.ok) {
        setError(result.error);
        return;
      }
      onDecided(result.data);
      onClose();
    });
  }

  return (
    <Dialog open onClose={onClose} title="Review cash-out request" description={userLabel(item.user)}>
      <div className="space-y-5">
        {error ? (
          <p role="alert" className="flex items-center gap-2 text-sm text-destructive">
            <ShieldAlert className="h-4 w-4 shrink-0" aria-hidden />
            {error}
          </p>
        ) : null}

        <dl className="grid grid-cols-[140px_1fr] gap-x-3 gap-y-2 text-sm">
          <dt className="text-muted-foreground">Email</dt>
          <dd>{item.user.email ?? "—"}</dd>
          <dt className="text-muted-foreground">Phone</dt>
          <dd>{item.phoneNumber}</dd>
          <dt className="text-muted-foreground">Coins</dt>
          <dd>{Number(item.coins).toLocaleString("en-US")}</dd>
          <dt className="text-muted-foreground">Gross amount</dt>
          <dd>{formatRwf(item.amountMinor, item.currency)}</dd>
          <dt className="text-muted-foreground">Fee</dt>
          <dd>{formatRwf(item.feeMinor, item.currency)}</dd>
          <dt className="text-muted-foreground">Net payout</dt>
          <dd className="font-medium">{formatRwf(item.netAmountMinor, item.currency)}</dd>
          <dt className="text-muted-foreground">Requested</dt>
          <dd>{fmtDateTime(item.createdAt)}</dd>
          <dt className="text-muted-foreground">Status</dt>
          <dd>
            <StatusBadge status={item.status} />
          </dd>
        </dl>

        <p className="rounded-xl bg-muted px-3 py-2 text-xs text-muted-foreground">
          Approving triggers a real Paypack cash-out to this phone number immediately — there is no undo. Only
          approve once you&apos;ve confirmed the user and the amount.
        </p>

        {rejecting ? (
          <div className="space-y-3 rounded-xl border border-border p-4">
            <label className="flex flex-col gap-1.5 text-sm font-medium">
              Note (shown to the user)
              <textarea
                className="min-h-24 w-full rounded-xl border border-border bg-input px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-ring"
                maxLength={1000}
                value={reason}
                onChange={(event) => setReason(event.target.value)}
                autoFocus
              />
            </label>
            <p className="text-xs text-muted-foreground">{reason.trim().length}/1000 characters (required).</p>
            <div className="flex justify-end gap-2">
              <Button variant="secondary" onClick={() => setRejecting(false)} disabled={isPending}>
                Cancel
              </Button>
              <Button variant="destructive" onClick={reject} loading={isPending}>
                <XCircle className="h-4 w-4" />
                Confirm rejection
              </Button>
            </div>
          </div>
        ) : item.status === "pending" ? (
          <div className="flex flex-wrap justify-end gap-2">
            <Button variant="destructive" onClick={() => setRejecting(true)} disabled={isPending}>
              <XCircle className="h-4 w-4" />
              Reject
            </Button>
            <Button variant="success" onClick={approve} loading={isPending}>
              <CheckCircle2 className="h-4 w-4" />
              Approve & cash out
            </Button>
          </div>
        ) : (
          <p className="rounded-xl bg-muted px-3 py-2 text-sm text-muted-foreground">
            This request has already been {WITHDRAWAL_STATUS_LABEL[item.status].toLowerCase()}. No further action is
            needed.
          </p>
        )}
      </div>
    </Dialog>
  );
}
