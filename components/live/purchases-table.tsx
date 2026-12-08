"use client";

import { useEffect, useRef, useState, useTransition } from "react";

import { Pagination } from "@/components/shared/pagination";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { SearchInput, Select } from "@/components/ui/input";
import { EmptyState } from "@/components/ui/states";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, Td, Th } from "@/components/ui/table";
import { fmtDateTime } from "@/lib/format";
import { listPurchasesAction } from "@/lib/live/purchases-actions";
import {
  PURCHASE_STATUS_LABEL,
  type LivePurchaseItem,
  type LivePurchaseStatus,
  type LivePurchasesPage,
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

export function StatusBadge({ status }: { status: LivePurchaseStatus }) {
  const tone =
    status === "succeeded" ? "success" : status === "failed" ? "danger" : status === "cancelled" || status === "expired" ? "neutral" : "warning";
  return (
    <Badge tone={tone} dot>
      {PURCHASE_STATUS_LABEL[status]}
    </Badge>
  );
}

interface Filters {
  status: LivePurchaseStatus | "all";
  q: string;
}

const emptyFilters: Filters = { status: "all", q: "" };

export function PurchasesTable({ initialPage }: { initialPage: LivePurchasesPage }) {
  const [filters, setFilters] = useState<Filters>(emptyFilters);
  const [searchDraft, setSearchDraft] = useState("");
  const [page, setPage] = useState(1);
  const [pageData, setPageData] = useState<LivePurchasesPage>(initialPage);
  const [loadError, setLoadError] = useState("");
  const [loading, setLoading] = useState(false);
  const [, startTransition] = useTransition();
  const requestId = useRef(0);

  function fetchPage(nextFilters: Filters, nextPage: number, opts?: { silent?: boolean }) {
    const id = ++requestId.current;
    if (!opts?.silent) setLoading(true);
    startTransition(async () => {
      const result = await listPurchasesAction({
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

  // Keep this table live without a manual page refresh: re-fetch the current
  // page/filters in the background every few seconds, swapping data in place
  // without showing the loading skeleton.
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

  return (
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
          <option value="succeeded">Succeeded</option>
          <option value="failed">Failed</option>
          <option value="cancelled">Cancelled</option>
          <option value="expired">Expired</option>
          <option value="unknown">Unknown</option>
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
        <EmptyState title="No purchases yet" description="A row appears here as soon as someone taps Buy on a coin package." />
      ) : (
        <Table>
          <thead>
            <tr>
              <Th>Buyer</Th>
              <Th>Package</Th>
              <Th>Amount</Th>
              <Th>Phone</Th>
              <Th>Status</Th>
              <Th>Paypack ref</Th>
              <Th>Created</Th>
            </tr>
          </thead>
          <tbody>
            {pageData.items.map((item) => (
              <tr key={item.id}>
                <Td className="font-medium">{userLabel(item.user)}</Td>
                <Td>
                  {item.packageName ?? "—"}
                  <span className="ml-1 text-muted-foreground">({item.coins.toLocaleString("en-US")} coins)</span>
                </Td>
                <Td className="tabular-nums">{formatRwf(item.amountMinor, item.currency)}</Td>
                <Td className="whitespace-nowrap">{item.phoneNumber}</Td>
                <Td>
                  <StatusBadge status={item.status} />
                  {item.status === "failed" && item.failureReason ? (
                    <p className="mt-1 max-w-[220px] text-xs text-muted-foreground">{item.failureReason}</p>
                  ) : null}
                </Td>
                <Td className="whitespace-nowrap font-mono text-xs">{item.paypackRef ?? "—"}</Td>
                <Td className="whitespace-nowrap text-muted-foreground">{fmtDateTime(item.createdAt)}</Td>
              </tr>
            ))}
          </tbody>
        </Table>
      )}
      <Pagination page={page} total={pageData.total} onPage={changePage} />
    </Card>
  );
}
