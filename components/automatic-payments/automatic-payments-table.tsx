"use client";

import { useEffect, useMemo, useState, useTransition } from "react";
import { RefreshCw, ShieldAlert } from "lucide-react";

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
import { formatMinorAmount } from "@/lib/manual-payments/format";
import {
  listAutomaticPaymentsAction,
  loadPaymentWebhookEventsAction,
  recheckPaymentAction,
} from "@/lib/automatic-payments/actions";
import type {
  AdminPaymentItem,
  AdminPaymentsPage,
  AutomaticPaymentPlatform,
  AutomaticPaymentStatus,
  PaymentWebhookEvent,
  ReconciliationVerdict,
} from "@/lib/automatic-payments/types";
import { PURCHASE_STATUS_LABEL } from "@/lib/live/types";

const RECHECK_VERDICT_LABEL: Record<ReconciliationVerdict, string> = {
  recovered: "Recovered — Paypack confirmed this payment succeeded",
  failed: "Paypack reports this payment failed",
  expired: "Marked expired — past its payment window with no confirmation",
  unchanged: "No change — still pending, or already settled",
  resynced: "Already settled — re-synced its subscription/application record",
  resync_failed: "Already settled, but re-syncing its record failed — see server logs",
  check_failed: "Couldn't reach Paypack to verify this payment — try again shortly, or see server logs",
};

const PAYMENT_METHOD_LABEL: Record<AdminPaymentItem["payment_method"], string> = {
  mtn_momo: "MTN Mobile Money",
  airtel_money: "Airtel Money",
};

function StatusBadge({ status }: { status: AutomaticPaymentStatus }) {
  const tone =
    status === "succeeded"
      ? "success"
      : status === "failed"
        ? "danger"
        : status === "cancelled" || status === "expired"
          ? "neutral"
          : "warning";
  return (
    <Badge tone={tone} dot>
      {PURCHASE_STATUS_LABEL[status]}
    </Badge>
  );
}

function userLabel(user: AdminPaymentItem["user"]): string {
  return user.display_name || `${user.first_name ?? ""} ${user.last_name ?? ""}`.trim() || user.phone;
}

function planLabel(item: AdminPaymentItem): string {
  if (item.installment) return `FindLove ${item.installment.account_type} (${item.installment.interval})`;
  return item.organiser_plan_name ?? "Organiser subscription";
}

export function AutomaticPaymentsTable({
  platform,
  initialBatch,
}: {
  platform: AutomaticPaymentPlatform;
  initialBatch: AdminPaymentsPage;
}) {
  const [status, setStatus] = useState<AutomaticPaymentStatus | "all">("all");
  const [search, setSearch] = useState("");
  const [batch, setBatch] = useState(initialBatch);
  const [loadError, setLoadError] = useState("");
  const [loading, setLoading] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [, startTransition] = useTransition();

  function fetchPage(nextPage: number, nextStatus: AutomaticPaymentStatus | "all") {
    setLoading(true);
    startTransition(async () => {
      const result = await listAutomaticPaymentsAction(
        platform,
        nextStatus === "all" ? undefined : nextStatus,
        nextPage,
      );
      setLoading(false);
      if (!result.ok) {
        setLoadError(result.error);
        return;
      }
      setLoadError("");
      setBatch(result.data);
    });
  }

  function changeStatus(next: AutomaticPaymentStatus | "all") {
    setStatus(next);
    fetchPage(1, next);
  }

  function changePage(next: number) {
    fetchPage(next, status);
  }

  // The backend has no free-text search param, so this filters only the already-loaded
  // page of server-paginated results, not the full result set.
  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return batch.items;
    return batch.items.filter(
      (item) =>
        item.payment_id.toLowerCase().includes(q) ||
        item.phone_number.toLowerCase().includes(q) ||
        userLabel(item.user).toLowerCase().includes(q),
    );
  }, [batch.items, search]);

  return (
    <Card>
      <div className="grid gap-3 border-b border-border p-4 sm:grid-cols-2">
        <SearchInput
          aria-label="Search by reference, name or phone"
          placeholder="Reference, name, phone…"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
        />
        <Select
          aria-label="Filter by status"
          value={status}
          onChange={(event) => changeStatus(event.target.value as AutomaticPaymentStatus | "all")}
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
      ) : filtered.length === 0 ? (
        <EmptyState
          title="No automatic payments match these filters"
          description="Try a different search or status."
        />
      ) : (
        <Table>
          <thead>
            <tr>
              <Th>Reference</Th>
              <Th>Member</Th>
              <Th>Plan</Th>
              <Th>Amount</Th>
              <Th>Payment method</Th>
              <Th>Status</Th>
              <Th>Created</Th>
              <Th>Details</Th>
            </tr>
          </thead>
          <tbody>
            {filtered.map((item) => (
              <tr key={item.id}>
                <Td className="font-mono text-xs">{item.payment_id}</Td>
                <Td>
                  <p className="font-medium">{userLabel(item.user)}</p>
                  <p className="text-xs text-muted-foreground">{item.phone_number}</p>
                </Td>
                <Td>{planLabel(item)}</Td>
                <Td className="tabular-nums">{formatMinorAmount(item.amount_minor, item.currency)}</Td>
                <Td>{PAYMENT_METHOD_LABEL[item.payment_method]}</Td>
                <Td>
                  <StatusBadge status={item.payment_status} />
                </Td>
                <Td className="whitespace-nowrap text-muted-foreground">{fmtDateTime(item.created_at)}</Td>
                <Td>
                  <Button variant="secondary" size="sm" onClick={() => setSelectedId(item.id)}>
                    View
                  </Button>
                </Td>
              </tr>
            ))}
          </tbody>
        </Table>
      )}
      <Pagination page={batch.page} total={batch.total} onPage={changePage} />

      <PaymentDetailDialog
        key={selectedId ?? "none"}
        item={batch.items.find((row) => row.id === selectedId) ?? null}
        platform={platform}
        onClose={() => setSelectedId(null)}
      />
    </Card>
  );
}

function PaymentDetailDialog({
  item,
  platform,
  onClose,
}: {
  item: AdminPaymentItem | null;
  platform: AutomaticPaymentPlatform;
  onClose: () => void;
}) {
  const [events, setEvents] = useState<PaymentWebhookEvent[] | null>(null);
  const [eventsError, setEventsError] = useState("");
  const [verdict, setVerdict] = useState<ReconciliationVerdict | null>(null);
  const [rechecking, startRecheck] = useTransition();
  const [recheckError, setRecheckError] = useState("");

  useEffect(() => {
    if (!item) return;
    setEvents(null);
    setEventsError("");
    loadPaymentWebhookEventsAction(item.id).then((result) => {
      if (!result.ok) {
        setEventsError(result.error);
        return;
      }
      setEvents(result.data.items);
    });
  }, [item]);

  if (!item) return null;

  function recheck() {
    if (!item) return;
    setRecheckError("");
    startRecheck(async () => {
      const result = await recheckPaymentAction(item.id, platform);
      if (!result.ok) {
        setRecheckError(result.error);
        return;
      }
      setVerdict(result.data.verdict);
    });
  }

  return (
    <Dialog open onClose={onClose} title="Automatic payment detail" description={userLabel(item.user)}>
      <div className="space-y-5">
        <dl className="grid grid-cols-[140px_1fr] gap-x-3 gap-y-2 text-sm">
          <dt className="text-muted-foreground">Plan</dt>
          <dd>{planLabel(item)}</dd>
          <dt className="text-muted-foreground">Amount</dt>
          <dd>{formatMinorAmount(item.amount_minor, item.currency)}</dd>
          <dt className="text-muted-foreground">Status</dt>
          <dd>
            <StatusBadge status={item.payment_status} />
          </dd>
          <dt className="text-muted-foreground">Provider reference</dt>
          <dd className="font-mono text-xs">{item.provider_transaction_id ?? "—"}</dd>
          {item.failure_reason ? (
            <>
              <dt className="text-muted-foreground">Note</dt>
              <dd>{item.failure_reason}</dd>
            </>
          ) : null}
        </dl>

        <div className="rounded-xl border border-border p-4">
          <div className="flex items-center justify-between gap-3">
            <p className="text-sm font-medium">Paypack verification</p>
            <Button variant="secondary" size="sm" onClick={recheck} loading={rechecking}>
              <RefreshCw className="h-4 w-4" />
              Recheck now
            </Button>
          </div>
          {recheckError ? (
            <p role="alert" className="mt-3 flex items-center gap-2 text-sm text-destructive">
              <ShieldAlert className="h-4 w-4 shrink-0" aria-hidden />
              {recheckError}
            </p>
          ) : verdict ? (
            <p className="mt-3 text-sm">{RECHECK_VERDICT_LABEL[verdict]}</p>
          ) : (
            <p className="mt-3 text-xs text-muted-foreground">
              Verifies this payment against Paypack live and recovers it through the normal activation
              path if confirmed successful — never fabricates success, and does nothing for an
              already-settled payment.
            </p>
          )}
        </div>

        <div>
          <p className="mb-2 text-sm font-medium">Webhook delivery history</p>
          {eventsError ? (
            <p role="alert" className="text-sm text-destructive">
              {eventsError}
            </p>
          ) : events === null ? (
            <Skeleton className="h-16 w-full" />
          ) : events.length === 0 ? (
            <p className="text-sm text-muted-foreground">No webhook deliveries recorded for this payment yet.</p>
          ) : (
            <ul className="space-y-2 text-sm">
              {events.map((event) => (
                <li key={event.id} className="rounded-lg border border-border p-3">
                  <div className="flex items-center justify-between gap-3">
                    <span className="font-medium">{event.event_type}</span>
                    <span className="text-xs text-muted-foreground">{fmtDateTime(event.received_at)}</span>
                  </div>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {event.signature_valid ? "Signature valid" : "Signature invalid"} ·{" "}
                    {event.processed_at
                      ? `Processed ${fmtDateTime(event.processed_at)}`
                      : event.processing_error
                        ? `Failed: ${event.processing_error}`
                        : "Not yet processed"}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </Dialog>
  );
}
