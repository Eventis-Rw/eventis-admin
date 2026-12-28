"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  CheckCircle2,
  ExternalLink,
  RefreshCw,
  RotateCcw,
  ShieldAlert,
  XCircle,
} from "lucide-react";

import { ReceiptViewer } from "@/components/manual-payments/receipt-viewer";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardHeader } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Dialog } from "@/components/ui/overlay";
import { Table, Td, Th } from "@/components/ui/table";
import type { AdminPaymentItem } from "@/lib/automatic-payments/types";
import { recheckApplicationPayment } from "@/lib/eventis/console-actions";
import { fmtDateTime, fmtNumber } from "@/lib/format";
import {
  approveManualPaymentAction,
  rejectManualPaymentAction,
  reopenManualPaymentAction,
} from "@/lib/manual-payments/actions";
import {
  PROVIDER_LABEL,
  STATUS_LABEL,
  type ManualPaymentAdmin,
  type ManualPaymentStatus,
} from "@/lib/manual-payments/types";
import { cn } from "@/lib/utils";

const RECENT_LIMIT = 5;

function PendingPaymentReview({
  payment,
  canManage,
}: {
  payment: ManualPaymentAdmin;
  canManage: boolean;
}) {
  const router = useRouter();
  const [rejectMode, setRejectMode] = useState(false);
  const [rejectReason, setRejectReason] = useState("");
  const [feedback, setFeedback] = useState<{ ok: boolean; message: string } | null>(null);
  const [pending, startTransition] = useTransition();

  function handleApprove() {
    if (pending) return;
    setFeedback(null);
    startTransition(async () => {
      const res = await approveManualPaymentAction(
        payment.id,
        undefined,
        payment.reference,
      );
      if (res.ok) {
        setFeedback({
          ok: true,
          message: "Payment verified and plan activated.",
        });
        setRejectMode(false);
        router.refresh();
      } else {
        setFeedback({ ok: false, message: res.error });
      }
    });
  }

  function handleReject() {
    if (pending) return;
    const reason = rejectReason.trim();
    if (!reason) {
      setFeedback({ ok: false, message: "Enter a rejection reason first." });
      return;
    }
    setFeedback(null);
    startTransition(async () => {
      const res = await rejectManualPaymentAction(payment.id, reason);
      if (res.ok) {
        setFeedback({ ok: true, message: "Payment rejected." });
        setRejectMode(false);
        setRejectReason("");
        router.refresh();
      } else {
        setFeedback({ ok: false, message: res.error });
      }
    });
  }

  return (
    <div className="border-b border-border bg-surface/35 p-5">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <Badge tone="warning" dot>
            Pending approval
          </Badge>
          <span className="font-mono text-xs font-semibold text-foreground">
            {payment.reference}
          </span>
        </div>
        <a
          href={`/api/manual-payments/${encodeURIComponent(payment.receipt_upload_id)}/receipt`}
          target="_blank"
          rel="noreferrer"
          className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
        >
          Open receipt <ExternalLink className="h-3 w-3" aria-hidden />
        </a>
      </div>

      {feedback ? (
        <div
          role="status"
          className={cn(
            "mb-4 flex items-center gap-2 rounded-xl border px-3 py-2 text-xs font-medium",
            feedback.ok
              ? "border-success/25 bg-success-soft text-success"
              : "border-destructive/25 bg-destructive-soft text-destructive",
          )}
        >
          {feedback.ok ? (
            <CheckCircle2 className="h-4 w-4 shrink-0" />
          ) : (
            <ShieldAlert className="h-4 w-4 shrink-0" />
          )}
          <span>{feedback.message}</span>
        </div>
      ) : null}

      <div className="grid gap-5 md:grid-cols-12">
        <div className="md:col-span-5">
          <ReceiptViewer uploadId={payment.receipt_upload_id} />
        </div>

        <div className="flex flex-col justify-between gap-4 md:col-span-7">
          <dl className="grid grid-cols-2 gap-x-5 gap-y-3 text-sm">
            <div>
              <dt className="text-xs text-muted-foreground">Plan</dt>
              <dd className="mt-0.5 font-semibold text-foreground">
                {payment.plan?.name || "Organiser plan"}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">Amount</dt>
              <dd className="mt-0.5 font-semibold tabular-nums text-foreground">
                {fmtNumber(Number(payment.amount_minor))} {payment.currency}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">Payment method</dt>
              <dd className="mt-0.5 text-xs font-medium text-foreground">
                {PROVIDER_LABEL[payment.payment_method.provider] ??
                  payment.payment_method.provider}
                {payment.payment_method.phone_number
                  ? ` · ${payment.payment_method.phone_number}`
                  : ""}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">Submitted</dt>
              <dd className="mt-0.5 text-xs font-medium text-foreground">
                {fmtDateTime(payment.created_at)}
              </dd>
            </div>
          </dl>

          {canManage ? (
            <div className="space-y-3 border-t border-border/70 pt-3.5">
              {!rejectMode ? (
                <div className="flex flex-wrap gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant="success"
                    loading={pending}
                    onClick={handleApprove}
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" /> Approve &amp; Activate
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="destructive"
                    disabled={pending}
                    onClick={() => setRejectMode(true)}
                  >
                    <XCircle className="h-3.5 w-3.5" /> Reject
                  </Button>
                </div>
              ) : (
                <>
                  <label className="block space-y-1 text-xs text-muted-foreground">
                    Rejection reason
                    <Input
                      value={rejectReason}
                      onChange={(e) => setRejectReason(e.target.value)}
                      placeholder="Unclear screenshot, wrong amount, duplicate…"
                      maxLength={500}
                    />
                  </label>
                  <div className="flex flex-wrap gap-2">
                    <Button
                      type="button"
                      size="sm"
                      variant="destructive"
                      loading={pending}
                      onClick={handleReject}
                    >
                      Confirm Reject
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="secondary"
                      disabled={pending}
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
        </div>
      </div>
    </div>
  );
}

type UnifiedPlanPayment =
  | {
      kind: "manual";
      id: string;
      reference: string;
      planName: string;
      providerLabel: string;
      amountMinor: string;
      currency: string;
      createdAt: string;
      statusLabel: string;
      dotClass: string;
      manual: ManualPaymentAdmin;
    }
  | {
      kind: "automatic";
      id: string;
      reference: string;
      planName: string;
      providerLabel: string;
      amountMinor: string;
      currency: string;
      createdAt: string;
      statusLabel: string;
      dotClass: string;
      auto: AdminPaymentItem;
    };

function autoStatusDot(status: string): string {
  const s = status.toLowerCase();
  if (s === "succeeded") return "bg-success";
  if (s === "failed" || s === "expired" || s === "cancelled") return "bg-destructive";
  return "bg-warning";
}

function manualStatusDot(status: ManualPaymentStatus): string {
  if (status === "approved") return "bg-success";
  if (status === "rejected") return "bg-destructive";
  return "bg-warning";
}

function formatAutoStatus(status: string): string {
  return status.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
}

export function OrganiserPaymentsCard({
  payments,
  automaticPayments = [],
  canManage,
}: {
  payments: ManualPaymentAdmin[];
  automaticPayments?: AdminPaymentItem[];
  canManage: boolean;
}) {
  const router = useRouter();
  const [showAll, setShowAll] = useState(false);
  const [inspecting, setInspecting] = useState<UnifiedPlanPayment | null>(null);
  const [actionPending, startAction] = useTransition();
  const [modalFeedback, setModalFeedback] = useState<{ ok: boolean; message: string } | null>(
    null,
  );

  function handleReopenInspecting() {
    if (!inspecting || inspecting.kind !== "manual" || actionPending) return;
    setModalFeedback(null);
    startAction(async () => {
      const res = await reopenManualPaymentAction(inspecting.manual.id);
      if (res.ok) {
        setModalFeedback({
          ok: true,
          message: "Restored to pending review. You can approve it from the pending panel above.",
        });
        setInspecting(null);
        router.refresh();
      } else {
        setModalFeedback({ ok: false, message: res.error });
      }
    });
  }

  function handleRecheckAuto() {
    if (!inspecting || inspecting.kind !== "automatic" || actionPending) return;
    setModalFeedback(null);
    startAction(async () => {
      const res = await recheckApplicationPayment(
        inspecting.auto.payment_id || inspecting.auto.id,
        {},
        new FormData(),
      );
      if (res.error) {
        setModalFeedback({ ok: false, message: res.error });
      } else if (res.message) {
        setModalFeedback({ ok: true, message: res.message });
        router.refresh();
      }
    });
  }

  const pendingPayments = payments.filter(
    (p) => p.status === "pending" || p.status === "under_review",
  );

  const combined: UnifiedPlanPayment[] = [
    ...payments.map(
      (p): UnifiedPlanPayment => ({
        kind: "manual",
        id: `manual:${p.id}`,
        reference: p.reference,
        planName: p.plan?.name || "Organiser plan",
        providerLabel:
          PROVIDER_LABEL[p.payment_method.provider] ?? p.payment_method.provider,
        amountMinor: p.amount_minor,
        currency: p.currency,
        createdAt: p.created_at,
        statusLabel: STATUS_LABEL[p.status],
        dotClass: manualStatusDot(p.status),
        manual: p,
      }),
    ),
    ...automaticPayments.map(
      (p): UnifiedPlanPayment => ({
        kind: "automatic",
        id: `auto:${p.id}`,
        reference: p.provider_transaction_id || p.payment_id || p.id,
        planName: p.organiser_plan_name || "Organiser plan",
        providerLabel:
          p.payment_method === "mtn_momo" ? "Paypack · MTN" : "Paypack · Airtel",
        amountMinor: p.amount_minor,
        currency: p.currency,
        createdAt: p.created_at,
        statusLabel: formatAutoStatus(p.payment_status),
        dotClass: autoStatusDot(p.payment_status),
        auto: p,
      }),
    ),
  ].sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));

  const visible = showAll ? combined : combined.slice(0, RECENT_LIMIT);

  return (
    <>
      <Card>
        <CardHeader
          title={`Plan Payments (${fmtNumber(combined.length)})`}
          action={
            combined.length > RECENT_LIMIT ? (
              <Button
                size="sm"
                variant="ghost"
                onClick={() => setShowAll((prev) => !prev)}
              >
                {showAll ? "Show less" : `View all (${combined.length})`}
              </Button>
            ) : null
          }
        />

        {/* Inline Review Panel for any pending manual renewals */}
        {pendingPayments.map((payment) => (
          <PendingPaymentReview
            key={payment.id}
            payment={payment}
            canManage={canManage}
          />
        ))}

        {/* Clean Bordered Payments Table */}
        {visible.length === 0 ? (
          <p className="p-6 text-center text-xs text-muted-foreground">
            No plan payments submitted by this organiser yet.
          </p>
        ) : (
          <Table>
            <thead>
              <tr>
                <Th>Reference</Th>
                <Th>Plan</Th>
                <Th>Payment Type</Th>
                <Th className="text-right">Amount</Th>
                <Th>Submitted</Th>
                <Th>Status</Th>
                <Th className="text-right">Action</Th>
              </tr>
            </thead>
            <tbody>
              {visible.map((item) => (
                <tr key={item.id}>
                  <Td className="font-mono text-xs font-semibold text-foreground">
                    {item.reference}
                  </Td>
                  <Td className="max-w-[175px] truncate text-sm font-medium text-foreground">
                    {item.planName}
                  </Td>
                  <Td className="whitespace-nowrap">
                    <span className="block text-xs font-semibold text-foreground">
                      {item.kind === "automatic" ? "Automatic" : "Manual"}
                    </span>
                    <span className="block text-[11px] text-muted-foreground">
                      {item.providerLabel}
                    </span>
                  </Td>
                  <Td className="whitespace-nowrap text-right text-sm font-semibold tabular-nums text-foreground">
                    {fmtNumber(Number(item.amountMinor))} {item.currency}
                  </Td>
                  <Td className="whitespace-nowrap text-xs tabular-nums text-muted-foreground">
                    {fmtDateTime(item.createdAt)}
                  </Td>
                  <Td className="whitespace-nowrap">
                    <span className="inline-flex items-center gap-1.5 text-xs font-medium text-foreground">
                      <span
                        className={cn("h-1.5 w-1.5 rounded-full", item.dotClass)}
                        aria-hidden
                      />
                      {item.statusLabel}
                    </span>
                  </Td>
                  <Td className="text-right">
                    <button
                      type="button"
                      onClick={() => {
                        setModalFeedback(null);
                        setInspecting(item);
                      }}
                      className="inline-flex items-center rounded-lg border border-border bg-surface/65 px-2.5 py-1.5 text-xs font-semibold text-foreground transition-colors hover:border-primary/45 hover:text-primary"
                    >
                      View
                    </button>
                  </Td>
                </tr>
              ))}
            </tbody>
          </Table>
        )}
      </Card>

      {/* Clean Payment Inspection Modal */}
      <Dialog
        open={inspecting !== null}
        onClose={() => {
          if (!actionPending) setInspecting(null);
        }}
        size="lg"
        title={inspecting ? `Payment ${inspecting.reference}` : "Payment Details"}
        description={
          inspecting
            ? `${inspecting.planName} · ${inspecting.kind === "automatic" ? "Automatic (Paypack)" : "Manual receipt"}`
            : undefined
        }
        footer={
          inspecting ? (
            <>
              {inspecting.kind === "manual" ? (
                <a
                  href={`/api/manual-payments/${encodeURIComponent(inspecting.manual.receipt_upload_id)}/receipt`}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-surface/65 px-3 py-1.5 text-xs font-semibold text-foreground transition-colors hover:border-primary/45 hover:text-primary"
                >
                  Open full size <ExternalLink className="h-3.5 w-3.5" aria-hidden />
                </a>
              ) : null}
              <Button variant="secondary" size="sm" onClick={() => setInspecting(null)}>
                Close
              </Button>
            </>
          ) : null
        }
      >
        {inspecting ? (
          <div className="space-y-4">
            {inspecting.kind === "manual" ? (
              <ReceiptViewer uploadId={inspecting.manual.receipt_upload_id} />
            ) : null}

            <dl className="divide-y divide-border/70 rounded-xl border border-border bg-surface/35 text-xs">
              <div className="flex items-center justify-between gap-4 px-4 py-2.5">
                <dt className="text-muted-foreground">Payment type</dt>
                <dd className="font-semibold text-foreground">
                  {inspecting.kind === "automatic" ? "Automatic" : "Manual"} ·{" "}
                  {inspecting.providerLabel}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-4 px-4 py-2.5">
                <dt className="text-muted-foreground">Amount</dt>
                <dd className="font-semibold tabular-nums text-foreground">
                  {fmtNumber(Number(inspecting.amountMinor))} {inspecting.currency}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-4 px-4 py-2.5">
                <dt className="text-muted-foreground">Status</dt>
                <dd className="inline-flex items-center gap-1.5 font-medium text-foreground">
                  <span
                    className={cn("h-1.5 w-1.5 rounded-full", inspecting.dotClass)}
                    aria-hidden
                  />
                  {inspecting.statusLabel}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-4 px-4 py-2.5">
                <dt className="text-muted-foreground">
                  {inspecting.kind === "manual" ? "Receiving number" : "Payer phone"}
                </dt>
                <dd className="font-mono text-foreground">
                  {inspecting.kind === "manual"
                    ? inspecting.manual.payment_method.phone_number
                    : inspecting.auto.phone_number}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-4 px-4 py-2.5">
                <dt className="text-muted-foreground">Submitted</dt>
                <dd className="tabular-nums text-foreground">
                  {fmtDateTime(inspecting.createdAt)}
                </dd>
              </div>
              {inspecting.kind === "manual" && inspecting.manual.reviewed_at ? (
                <div className="flex items-center justify-between gap-4 px-4 py-2.5">
                  <dt className="text-muted-foreground">Reviewed</dt>
                  <dd className="tabular-nums text-foreground">
                    {fmtDateTime(inspecting.manual.reviewed_at)}
                  </dd>
                </div>
              ) : null}
              {inspecting.kind === "automatic" && inspecting.auto.paid_at ? (
                <div className="flex items-center justify-between gap-4 px-4 py-2.5">
                  <dt className="text-muted-foreground">Settled</dt>
                  <dd className="tabular-nums text-foreground">
                    {fmtDateTime(inspecting.auto.paid_at)}
                  </dd>
                </div>
              ) : null}
            </dl>

            {modalFeedback ? (
              <p
                role="status"
                className={cn(
                  "rounded-lg border px-3 py-2 text-xs font-medium",
                  modalFeedback.ok
                    ? "border-success/25 bg-success-soft text-success"
                    : "border-destructive/25 bg-destructive-soft text-destructive",
                )}
              >
                {modalFeedback.message}
              </p>
            ) : null}

            {inspecting.kind === "manual" && inspecting.manual.rejection_reason ? (
              <p className="rounded-lg border border-destructive/25 bg-destructive-soft px-3.5 py-2.5 text-xs text-destructive">
                <span className="font-semibold">Rejection reason: </span>
                {inspecting.manual.rejection_reason}
              </p>
            ) : null}

            {inspecting.kind === "automatic" && inspecting.auto.failure_reason ? (
              <p className="rounded-lg border border-destructive/25 bg-destructive-soft px-3.5 py-2.5 text-xs text-destructive">
                {inspecting.auto.failure_reason}
              </p>
            ) : null}

            {canManage &&
            inspecting.kind === "manual" &&
            inspecting.manual.status === "rejected" ? (
              <div className="border-t border-border pt-3">
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  loading={actionPending}
                  onClick={handleReopenInspecting}
                  className="w-full"
                >
                  <RotateCcw className="h-3.5 w-3.5" aria-hidden />
                  Restore to Pending Review
                </Button>
              </div>
            ) : null}

            {canManage &&
            inspecting.kind === "automatic" &&
            inspecting.auto.payment_status === "pending" ? (
              <div className="border-t border-border pt-3">
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  loading={actionPending}
                  onClick={handleRecheckAuto}
                  className="w-full"
                >
                  <RefreshCw className="h-3.5 w-3.5" aria-hidden />
                  Recheck Paypack status
                </Button>
              </div>
            ) : null}
          </div>
        ) : null}
      </Dialog>
    </>
  );
}
