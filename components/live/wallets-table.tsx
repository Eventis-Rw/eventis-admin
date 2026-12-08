"use client";

import { useEffect, useRef, useState, useTransition } from "react";

import { Pagination } from "@/components/shared/pagination";
import { Card, CardHeader } from "@/components/ui/card";
import { SearchInput } from "@/components/ui/input";
import { EmptyState } from "@/components/ui/states";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, Td, Th } from "@/components/ui/table";
import { fmtDateTime } from "@/lib/format";
import { listWalletsAction } from "@/lib/live/wallets-actions";
import type { LiveWalletsPage } from "@/lib/live/types";

const LIMIT = 10;
const SEARCH_DEBOUNCE_MS = 400;

function formatCoinBalance(balance: string): string {
  const digits = balance.trim().replace(/[^0-9]/g, "") || "0";
  const whole = digits.replace(/^0+(?=\d)/, "");
  const grouped = whole.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  return `${grouped} coins`;
}

export function WalletsTable({ initialPage }: { initialPage: LiveWalletsPage }) {
  const [q, setQ] = useState("");
  const [page, setPage] = useState(1);
  const [pageData, setPageData] = useState<LiveWalletsPage>(initialPage);
  const [loadError, setLoadError] = useState("");
  const [loading, setLoading] = useState(false);
  const [, startTransition] = useTransition();
  const requestId = useRef(0);

  function fetchPage(nextQ: string, nextPage: number, opts?: { silent?: boolean }) {
    const id = ++requestId.current;
    if (!opts?.silent) setLoading(true);
    startTransition(async () => {
      const result = await listWalletsAction({ q: nextQ || undefined, page: nextPage, pageSize: LIMIT });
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
    const handle = setTimeout(() => {
      setPage(1);
      fetchPage(q, 1);
    }, SEARCH_DEBOUNCE_MS);
    return () => clearTimeout(handle);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q]);

  // Keep balances live without a manual page refresh.
  useEffect(() => {
    const interval = setInterval(() => fetchPage(q, page, { silent: true }), 7000);
    return () => clearInterval(interval);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q, page]);

  function changePage(next: number) {
    setPage(next);
    fetchPage(q, next);
  }

  return (
    <Card>
      <CardHeader
        title="Coin wallets"
        description="Read-only. Balances update automatically once a Paypack coin purchase is confirmed."
      />
      <div className="border-b border-border p-4">
        <SearchInput
          aria-label="Search by name, email or phone"
          placeholder="Name, email, phone…"
          value={q}
          onChange={(event) => setQ(event.target.value)}
        />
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
        <EmptyState title="No wallets yet" description="Wallets are created the first time a user opens Live coins." />
      ) : (
        <Table>
          <thead>
            <tr>
              <Th>User</Th>
              <Th>Balance</Th>
              <Th>Updated</Th>
            </tr>
          </thead>
          <tbody>
            {pageData.items.map((item) => (
              <tr key={item.userId}>
                <Td className="font-medium">{item.displayName ?? item.userId}</Td>
                <Td className="tabular-nums">{formatCoinBalance(item.balance)}</Td>
                <Td className="whitespace-nowrap text-muted-foreground">{fmtDateTime(item.updatedAt)}</Td>
              </tr>
            ))}
          </tbody>
        </Table>
      )}
      <Pagination page={page} total={pageData.total} onPage={changePage} />
    </Card>
  );
}
