"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { AlertTriangle, CheckCircle2, RefreshCw, ShieldAlert, ShieldCheck } from "lucide-react";

import { Pagination } from "@/components/shared/pagination";
import { StatCard } from "@/components/shared/stat-card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input, SearchInput, Select } from "@/components/ui/input";
import { Dialog } from "@/components/ui/overlay";
import { EmptyState } from "@/components/ui/states";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, Td, Th } from "@/components/ui/table";
import { fmtDateTime, fmtNumber } from "@/lib/format";
import {
  listReconciliationAction,
  recheckPurchaseAction,
  reconcilePurchaseAction,
} from "@/lib/live/reconciliation-actions";
import {
  PURCHASE_STATUS_LABEL,
  PURCHASE_VERDICT_LABEL,
  type LivePurchaseItem,
  type LivePurchaseStatus,
  type LiveReconciliationItem,
  type LiveReconciliationPage,
  type PurchaseVerdict,
} from "@/lib/live/types";

const LIMIT = 10;
const SEARCH_DEBOUNCE_MS = 400;

function formatRwf(amountMinor: string, currency: string): string {
  const digits = amountMinor.trim().replace(/[^0-9]/g, "") || "0";
  const grouped = digits.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  return `${grouped} ${currency}`;
}

function userLabel(user: LivePurchaseItem["user"]): string {
  return user.displayName || user.email || user.phone || user.id;
}

function StatusBadge({ status }: { status: LivePurchaseStatus }) {
  const tone =
    status === "succeeded" ? "success" : status === "failed" ? "danger" : status === "cancelled" || status === "expired" ? "neutral" : "warning";
  return (
    <Badge tone={tone} dot>
      {PURCHASE_STATUS_LABEL[status]}
    </Badge>
  );
}

function ReconciledBadge({ item }: { item: LiveReconciliationItem }) {
  if (!item.walletCredited) return <span className="text-xs text-muted-foreground">—</span>;
  if (item.reconciledByAdminId) return <Badge tone="info">Manually reconciled</Badge>;
  if (item.reconciledAt) return <Badge tone="info">Auto-reconciled</Badge>;
  return <Badge tone="success">Credited</Badge>;
}

interface Filters {
  status: LivePurchaseStatus | "all";
  q: string;
  from: string;
  to: string;
  requiresInvestigation: boolean;
}

const emptyFilters: Filters = { status: "all", q: "", from: "", to: "", requiresInvestigation: false };

export function ReconciliationTable({ initialPage }: { initialPage: LiveReconciliationPage }) {
  const [filters, setFilters] = useState<Filters>(emptyFilters);
  const [searchDraft, setSearchDraft] = useState("");
  const [page, setPage] = useState(1);
  const [pageData, setPageData] = useState<LiveReconciliationPage>(initialPage);
  const [loadError, setLoadError] = useState("");
  const [loading, setLoading] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [, startTransition] = useTransition();
  const requestId = useRef(0);

  function fetchPage(nextFilters: Filters, nextPage: number, opts?: { silent?: boolean }) {
    const id = ++requestId.current;
    if (!opts?.silent) setLoading(true);
    startTransition(async () => {
      const result = await listReconciliationAction({
        status: nextFilters.status === "all" ? undefined : nextFilters.status,
        q: nextFilters.q || undefined,
        from: nextFilters.from || undefined,
        to: nextFilters.to || undefined,
        requiresInvestigation: nextFilters.requiresInvestigation || undefined,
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

  function refreshRow(updated: LiveReconciliationItem) {
    setPageData((prev) => ({
      ...prev,
      items: prev.items.map((item) => (item.id === updated.id ? updated : item)),
    }));
  }

  const selected = pageData.items.find((item) => item.id === selectedId) ?? null;
  const stats = pageData.stats;

  return (
    <div className="space-y-6">
      <section aria-label="Reconciliation summary" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
        <StatCard label="Pending" value={fmtNumber(stats.pending)} icon={RefreshCw} tone="warning" />
        <StatCard label="Successful" value={fmtNumber(stats.succeeded)} icon={CheckCircle2} tone="success" />
        <StatCard label="Failed" value={fmtNumber(stats.failed)} icon={ShieldAlert} tone="danger" />
        <StatCard
          label="Requires investigation"
          value={fmtNumber(stats.requiresInvestigation)}
          icon={AlertTriangle}
          tone={stats.requiresInvestigation ? "danger" : "neutral"}
        />
        <StatCard label="Reconciled" value={fmtNumber(stats.reconciled)} icon={ShieldCheck} tone="info" />
      </section>

      <Card>
        <div className="grid gap-3 border-b border-border p-4 sm:grid-cols-2 lg:grid-cols-4">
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
            <option value="succeeded">Succeeded</option>
            <option value="failed">Failed</option>
            <option value="cancelled">Cancelled</option>
            <option value="expired">Expired</option>
            <option value="unknown">Unknown</option>
          </Select>
          <Input
            aria-label="Created from"
            type="date"
            value={filters.from}
            onChange={(event) => applyFilters({ ...filters, from: event.target.value })}
          />
          <Input
            aria-label="Created to"
            type="date"
            value={filters.to}
            onChange={(event) => applyFilters({ ...filters, to: event.target.value })}
          />
        </div>
        <div className="flex items-center gap-2 border-b border-border px-4 py-3">
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={filters.requiresInvestigation}
              onChange={(event) => applyFilters({ ...filters, requiresInvestigation: event.target.checked })}
            />
            Requires investigation only
          </label>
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
          <EmptyState title="Nothing to reconcile" description="Every purchase matching these filters is up to date." />
        ) : (
          <Table>
            <thead>
              <tr>
                <Th>Buyer</Th>
                <Th>Purchase</Th>
                <Th>Amount</Th>
                <Th>Local status</Th>
                <Th>Wallet credit</Th>
                <Th>Created</Th>
                <Th>Review</Th>
              </tr>
            </thead>
            <tbody>
              {pageData.items.map((item) => (
                <tr key={item.id} className="cursor-pointer" onClick={() => setSelectedId(item.id)}>
                  <Td className="font-medium">{userLabel(item.user)}</Td>
                  <Td className="whitespace-nowrap font-mono text-xs">{item.paypackRef ?? item.id.slice(0, 8)}</Td>
                  <Td className="tabular-nums">
                    {formatRwf(item.amountMinor, item.currency)}
                    <span className="ml-1 text-muted-foreground">({item.coins} coins)</span>
                  </Td>
                  <Td>
                    <StatusBadge status={item.status} />
                    {item.status === "failed" && item.failureReason ? (
                      <p className="mt-1 max-w-[220px] text-xs text-muted-foreground">{item.failureReason}</p>
                    ) : null}
                  </Td>
                  <Td>
                    <ReconciledBadge item={item} />
                  </Td>
                  <Td className="whitespace-nowrap text-muted-foreground">{fmtDateTime(item.createdAt)}</Td>
                  <Td>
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
                  </Td>
                </tr>
              ))}
            </tbody>
          </Table>
        )}
        <Pagination page={page} total={pageData.total} onPage={changePage} />
      </Card>

      <ReconcileDialog key={selectedId ?? "none"} item={selected} onClose={() => setSelectedId(null)} onUpdated={refreshRow} />
    </div>
  );
}

function ReconcileDialog({
  item,
  onClose,
  onUpdated,
}: {
  item: LiveReconciliationItem | null;
  onClose: () => void;
  onUpdated: (updated: LiveReconciliationItem) => void;
}) {
  const [verdict, setVerdict] = useState<PurchaseVerdict | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState("");
  const [isPending, startTransition] = useTransition();

  if (!item) return null;

  function recheck() {
    if (!item) return;
    setError("");
    startTransition(async () => {
      const result = await recheckPurchaseAction(item.id);
      if (!result.ok) {
        setError(result.error);
        return;
      }
      setVerdict(result.data.verdict);
    });
  }

  function reconcile() {
    if (!item) return;
    setError("");
    startTransition(async () => {
      const result = await reconcilePurchaseAction(item.id);
      if (!result.ok) {
        setError(result.error);
        return;
      }
      setVerdict(result.data.verdict);
      setConfirming(false);
      onUpdated({ ...item, ...result.data.purchase });
      if (result.data.credited) onClose();
    });
  }

  const canReconcile = !item.walletCredited && verdict?.verdict === "SUCCESS";

  return (
    <Dialog open onClose={onClose} title="Payment reconciliation" description={userLabel(item.user)}>
      <div className="space-y-5">
        {error ? (
          <p role="alert" className="flex items-center gap-2 text-sm text-destructive">
            <ShieldAlert className="h-4 w-4 shrink-0" aria-hidden />
            {error}
          </p>
        ) : null}

        <dl className="grid grid-cols-[140px_1fr] gap-x-3 gap-y-2 text-sm">
          <dt className="text-muted-foreground">Username</dt>
          <dd>{userLabel(item.user)}</dd>
          <dt className="text-muted-foreground">Paypack ref</dt>
          <dd className="font-mono text-xs">{item.paypackRef ?? "—"}</dd>
          <dt className="text-muted-foreground">Amount</dt>
          <dd>{formatRwf(item.amountMinor, item.currency)}</dd>
          <dt className="text-muted-foreground">Coins</dt>
          <dd>{item.coins}</dd>
          <dt className="text-muted-foreground">Local status</dt>
          <dd>
            <StatusBadge status={item.status} />
          </dd>
          <dt className="text-muted-foreground">Wallet credit</dt>
          <dd>
            <ReconciledBadge item={item} />
          </dd>
        </dl>

        <div className="rounded-xl border border-border p-4">
          <div className="flex items-center justify-between gap-3">
            <p className="text-sm font-medium">Paypack verification</p>
            <Button variant="secondary" size="sm" onClick={recheck} loading={isPending && !confirming}>
              <RefreshCw className="h-4 w-4" />
              Recheck with Paypack
            </Button>
          </div>
          {verdict ? (
            <div className="mt-3 space-y-1 text-sm">
              <p className="font-medium">{PURCHASE_VERDICT_LABEL[verdict.verdict]}</p>
              {verdict.paypackStatus ? (
                <p className="text-xs text-muted-foreground">
                  Paypack status: {verdict.paypackStatus}
                  {verdict.paypackAmount !== null ? ` · Paypack amount: ${verdict.paypackAmount}` : ""}
                </p>
              ) : null}
              {verdict.detail ? <p className="text-xs text-muted-foreground">{verdict.detail}</p> : null}
            </div>
          ) : (
            <p className="mt-3 text-xs text-muted-foreground">
              Not yet checked this session — this never trusts our own stored status, only Paypack&apos;s live answer.
            </p>
          )}
        </div>

        {item.walletCredited ? (
          <p className="rounded-xl bg-muted px-3 py-2 text-sm text-muted-foreground">
            This purchase has already been credited to the user&apos;s wallet. No further action is needed.
          </p>
        ) : confirming ? (
          <div className="space-y-3 rounded-xl border border-border p-4">
            <p className="text-sm">
              Credit <strong>{item.coins} coins</strong> ({formatRwf(item.amountMinor, item.currency)}) to{" "}
              <strong>{userLabel(item.user)}</strong> for Paypack ref <span className="font-mono text-xs">{item.paypackRef}</span>?
              This re-verifies with Paypack one more time before crediting and cannot be undone.
            </p>
            <div className="flex justify-end gap-2">
              <Button variant="secondary" onClick={() => setConfirming(false)} disabled={isPending}>
                Cancel
              </Button>
              <Button variant="success" onClick={reconcile} loading={isPending}>
                <CheckCircle2 className="h-4 w-4" />
                Confirm reconciliation
              </Button>
            </div>
          </div>
        ) : (
          <div className="flex justify-end">
            <Button variant="success" onClick={() => setConfirming(true)} disabled={!canReconcile || isPending}>
              <CheckCircle2 className="h-4 w-4" />
              Reconcile Payment
            </Button>
          </div>
        )}
      </div>
    </Dialog>
  );
}
