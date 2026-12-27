"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Check, ExternalLink, RefreshCw, X } from "lucide-react";

import type { OrganiserApplicationRow } from "@/components/eventis/organiser-applications-view";
import { ReceiptViewer } from "@/components/manual-payments/receipt-viewer";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import {
  recheckApplicationPayment,
  reviewApplication,
} from "@/lib/eventis/console-actions";
import { fmtDateTime, fmtNumber } from "@/lib/format";
import {
  approveManualPaymentAction,
  rejectManualPaymentAction,
} from "@/lib/manual-payments/actions";
import { cn } from "@/lib/utils";

function formatStatus(raw: string): string {
  return raw
    .replace(/_/g, " ")
    .toLowerCase()
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

function statusDotClass(status: string): string {
  const s = status.toUpperCase();
  if (s === "APPROVED" || s === "SUCCEEDED") return "bg-success";
  if (s === "PENDING" || s === "UNDER_REVIEW" || s === "PENDING_PAYMENT") return "bg-warning";
  if (s === "IN_REVIEW") return "bg-primary";
  if (s === "REJECTED" || s === "FAILED" || s === "EXPIRED") return "bg-destructive";
  return "bg-muted-foreground";
}

function formatPlanSnapshot(plan: unknown): string {
  if (!plan || typeof plan !== "object") return "Organiser plan";
  const record = plan as Record<string, unknown>;
  const name =
    typeof record.name === "string"
      ? record.name
      : typeof record.code === "string"
        ? record.code
        : "Plan";
  const interval =
    typeof record.interval === "string"
      ? record.interval.replace(/_/g, " ").toLowerCase()
      : "";
  return interval ? `${name} (${interval})` : name;
}

function formatMethodSnapshot(method: unknown): string {
  if (!method || typeof method !== "object") return "Manual transfer";
  const record = method as Record<string, unknown>;
  const provider =
    typeof record.provider === "string"
      ? record.provider.replace(/_/g, " ")
      : "Mobile Money";
  const phone = typeof record.phoneNumber === "string" ? record.phoneNumber : "";
  const account = typeof record.accountName === "string" ? record.accountName : "";
  return [provider, account, phone].filter(Boolean).join(" · ");
}

function StepIndex({
  step,
  state,
}: {
  step: 1 | 2;
  state: "done" | "active" | "rejected" | "muted";
}) {
  return (
    <span
      className={cn(
        "flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[11px] font-semibold tabular-nums",
        state === "done" && "bg-success/15 text-success",
        state === "active" && "bg-primary text-primary-foreground",
        state === "rejected" && "bg-destructive/15 text-destructive",
        state === "muted" && "border border-border bg-surface text-muted-foreground",
      )}
    >
      {state === "done" ? (
        <Check className="h-3 w-3 stroke-[2.5]" aria-hidden />
      ) : state === "rejected" ? (
        <X className="h-3 w-3 stroke-[2.5]" aria-hidden />
      ) : (
        step
      )}
    </span>
  );
}

export function ApplicationPaymentStep({
  app,
}: {
  app: OrganiserApplicationRow;
}) {
  const router = useRouter();
  const [paymentPending, startPaymentTransition] = useTransition();
  const [decisionPending, startDecisionTransition] = useTransition();

  // Step 1 state
  const [rejectPaymentMode, setRejectPaymentMode] = useState(false);
  const [rejectPaymentReason, setRejectPaymentReason] = useState("");
  const [paymentFeedback, setPaymentFeedback] = useState<{
    ok: boolean;
    message: string;
  } | null>(null);

  // Step 2 state
  const [rejectAppMode, setRejectAppMode] = useState(false);
  const [rejectAppReason, setRejectAppReason] = useState("");
  const [decisionFeedback, setDecisionFeedback] = useState<{
    ok: boolean;
    message: string;
  } | null>(null);

  const manualPayment = app.payment;
  const manualReceiptId = manualPayment?.receiptUploadId ?? null;
  const autoPayment = app.automaticPayment;

  const paymentVerified =
    manualPayment?.status === "APPROVED" || autoPayment?.status === "SUCCEEDED";
  const paymentRejected =
    manualPayment?.status === "REJECTED" ||
    autoPayment?.status === "FAILED" ||
    autoPayment?.status === "EXPIRED";
  const manualNeedsVerification = Boolean(
    manualPayment &&
      (manualPayment.status === "PENDING" || manualPayment.status === "UNDER_REVIEW"),
  );

  const canDecide =
    app.status === "IN_REVIEW" || (app.status === "PENDING_PAYMENT" && !manualPayment);
  const isFinalised = app.status === "APPROVED" || app.status === "REJECTED";

  const step1State: "done" | "active" | "rejected" | "muted" = paymentVerified
    ? "done"
    : paymentRejected
      ? "rejected"
      : manualNeedsVerification || Boolean(autoPayment)
        ? "active"
        : "muted";

  const step2State: "done" | "active" | "rejected" | "muted" =
    app.status === "APPROVED"
      ? "done"
      : app.status === "REJECTED"
        ? "rejected"
        : canDecide
          ? "active"
          : "muted";

  function handleApprovePayment() {
    if (!manualPayment || paymentPending) return;
    setPaymentFeedback(null);
    startPaymentTransition(async () => {
      const res = await approveManualPaymentAction(
        manualPayment.id,
        undefined,
        manualPayment.reference,
      );
      if (res.ok) {
        setPaymentFeedback({ ok: true, message: "Payment verified." });
        setRejectPaymentMode(false);
        router.refresh();
      } else {
        setPaymentFeedback({ ok: false, message: res.error });
      }
    });
  }

  function handleRejectPayment() {
    if (!manualPayment || paymentPending) return;
    const trimmed = rejectPaymentReason.trim();
    if (!trimmed) {
      setPaymentFeedback({ ok: false, message: "Enter a rejection reason." });
      return;
    }
    setPaymentFeedback(null);
    startPaymentTransition(async () => {
      const res = await rejectManualPaymentAction(manualPayment.id, trimmed);
      if (res.ok) {
        setPaymentFeedback({ ok: true, message: "Payment rejected." });
        setRejectPaymentMode(false);
        setRejectPaymentReason("");
        router.refresh();
      } else {
        setPaymentFeedback({ ok: false, message: res.error });
      }
    });
  }

  function handleRecheckAutoPayment() {
    if (!autoPayment || paymentPending) return;
    setPaymentFeedback(null);
    startPaymentTransition(async () => {
      const res = await recheckApplicationPayment(autoPayment.id, {}, new FormData());
      if (res.error) {
        setPaymentFeedback({ ok: false, message: res.error });
      } else if (res.message) {
        setPaymentFeedback({ ok: true, message: res.message });
        router.refresh();
      }
    });
  }

  function handleApplicationDecision(operation: "approve" | "reject") {
    if (decisionPending) return;
    const trimmed = rejectAppReason.trim();
    if (operation === "reject" && !trimmed) {
      setDecisionFeedback({ ok: false, message: "Enter a reason before rejecting." });
      return;
    }
    setDecisionFeedback(null);
    startDecisionTransition(async () => {
      const form = new FormData();
      form.set("operation", operation);
      if (operation === "reject") form.set("rejectionReason", trimmed);
      const res = await reviewApplication(app.id, {}, form);
      if (res.error) {
        setDecisionFeedback({ ok: false, message: res.error });
      } else {
        setDecisionFeedback({
          ok: true,
          message:
            operation === "approve"
              ? "Application approved. Account upgraded to Organiser."
              : "Application rejected.",
        });
        setRejectAppMode(false);
        setRejectAppReason("");
        router.refresh();
      }
    });
  }

  const activePaymentStatus = manualPayment?.status ?? autoPayment?.status ?? null;

  return (
    <Card className="divide-y divide-border overflow-hidden">
      {/* Step 1: Payment Verification */}
      <section className="p-5">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <StepIndex step={1} state={step1State} />
            <h2 className="text-sm font-semibold text-foreground">Payment Verification</h2>
          </div>

          {activePaymentStatus ? (
            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
              <span
                className={cn("h-1.5 w-1.5 rounded-full", statusDotClass(activePaymentStatus))}
                aria-hidden
              />
              {formatStatus(activePaymentStatus)}
            </span>
          ) : (
            <span className="text-xs text-muted-foreground">Not submitted</span>
          )}
        </div>

        <div className="mt-4 space-y-4">
          {paymentFeedback ? (
            <p
              role="status"
              className={cn(
                "rounded-lg border px-3 py-2 text-xs font-medium",
                paymentFeedback.ok
                  ? "border-success/25 bg-success-soft text-success"
                  : "border-destructive/25 bg-destructive-soft text-destructive",
              )}
            >
              {paymentFeedback.message}
            </p>
          ) : null}

          {manualPayment ? (
            <>
              {manualReceiptId ? (
                <div className="space-y-1.5">
                  <ReceiptViewer uploadId={manualReceiptId} />
                  <div className="flex justify-end">
                    <a
                      href={`/api/manual-payments/${encodeURIComponent(manualReceiptId)}/receipt`}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 text-[11.5px] font-medium text-muted-foreground transition-colors hover:text-foreground"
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
                    {fmtNumber(Number(manualPayment.amountMinor))} {manualPayment.currency}
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-4 px-3.5 py-2.5">
                  <dt className="text-muted-foreground">Reference</dt>
                  <dd className="font-mono font-medium text-foreground">
                    {manualPayment.reference}
                  </dd>
                </div>
                <div className="flex items-baseline justify-between gap-4 px-3.5 py-2.5">
                  <dt className="shrink-0 text-muted-foreground">Plan</dt>
                  <dd className="text-right font-medium text-foreground">
                    {formatPlanSnapshot(manualPayment.plan)}
                  </dd>
                </div>
                <div className="flex items-baseline justify-between gap-4 px-3.5 py-2.5">
                  <dt className="shrink-0 text-muted-foreground">Method</dt>
                  <dd className="text-right text-foreground">
                    {formatMethodSnapshot(manualPayment.paymentMethod)}
                  </dd>
                </div>
                {manualPayment.verifiedTransactionId ? (
                  <div className="flex items-center justify-between gap-4 px-3.5 py-2.5">
                    <dt className="text-muted-foreground">Transaction ID</dt>
                    <dd className="font-mono text-foreground">
                      {manualPayment.verifiedTransactionId}
                    </dd>
                  </div>
                ) : null}
                {manualPayment.reviewedAt ? (
                  <div className="flex items-center justify-between gap-4 px-3.5 py-2.5">
                    <dt className="text-muted-foreground">Verified</dt>
                    <dd className="tabular-nums text-foreground">
                      {fmtDateTime(manualPayment.reviewedAt)}
                    </dd>
                  </div>
                ) : null}
              </dl>

              {manualNeedsVerification ? (
                <div className="space-y-3 border-t border-border/70 pt-4">
                  {!rejectPaymentMode ? (
                    <div className="grid grid-cols-2 gap-2">
                      <Button
                        type="button"
                        variant="success"
                        size="sm"
                        loading={paymentPending}
                        onClick={handleApprovePayment}
                      >
                        Approve Payment
                      </Button>
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        disabled={paymentPending}
                        onClick={() => {
                          setPaymentFeedback(null);
                          setRejectPaymentMode(true);
                        }}
                      >
                        Reject Payment
                      </Button>
                    </div>
                  ) : (
                    <>
                      <label className="block space-y-1.5 text-xs font-medium text-muted-foreground">
                        Rejection reason
                        <Input
                          value={rejectPaymentReason}
                          onChange={(e) => setRejectPaymentReason(e.target.value)}
                          placeholder="Unclear screenshot, wrong amount, duplicate receipt…"
                          maxLength={500}
                        />
                      </label>
                      <div className="grid grid-cols-2 gap-2">
                        <Button
                          type="button"
                          variant="destructive"
                          size="sm"
                          loading={paymentPending}
                          onClick={handleRejectPayment}
                        >
                          Confirm Reject
                        </Button>
                        <Button
                          type="button"
                          variant="secondary"
                          size="sm"
                          disabled={paymentPending}
                          onClick={() => {
                            setRejectPaymentMode(false);
                            setRejectPaymentReason("");
                          }}
                        >
                          Cancel
                        </Button>
                      </div>
                    </>
                  )}
                </div>
              ) : null}
            </>
          ) : autoPayment ? (
            <>
              <dl className="divide-y divide-border/70 rounded-lg border border-border bg-surface/35 text-xs">
                <div className="flex items-center justify-between gap-4 px-3.5 py-2.5">
                  <dt className="text-muted-foreground">Amount</dt>
                  <dd className="font-semibold tabular-nums text-foreground">
                    {fmtNumber(Number(autoPayment.amountMinor))} {autoPayment.currency}
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-4 px-3.5 py-2.5">
                  <dt className="text-muted-foreground">Reference</dt>
                  <dd className="font-mono font-medium text-foreground">
                    {autoPayment.reference}
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-4 px-3.5 py-2.5">
                  <dt className="text-muted-foreground">Plan</dt>
                  <dd className="font-medium text-foreground">
                    {autoPayment.planName ?? "Organiser subscription"}
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-4 px-3.5 py-2.5">
                  <dt className="text-muted-foreground">Settled</dt>
                  <dd className="tabular-nums text-foreground">
                    {autoPayment.paidAt ? fmtDateTime(autoPayment.paidAt) : "Pending"}
                  </dd>
                </div>
              </dl>

              {autoPayment.failureReason ? (
                <p className="text-xs text-destructive">{autoPayment.failureReason}</p>
              ) : null}

              {!paymentVerified && !isFinalised ? (
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  loading={paymentPending}
                  onClick={handleRecheckAutoPayment}
                  className="w-full"
                >
                  <RefreshCw className="h-3.5 w-3.5" aria-hidden />
                  Recheck payment status
                </Button>
              ) : null}
            </>
          ) : (
            <p className="text-xs text-muted-foreground">
              The applicant has not submitted a payment receipt yet.
            </p>
          )}
        </div>
      </section>

      {/* Step 2: Application Decision */}
      <section className="p-5">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <StepIndex step={2} state={step2State} />
            <h2
              className={cn(
                "text-sm font-semibold",
                canDecide || isFinalised ? "text-foreground" : "text-muted-foreground",
              )}
            >
              Application Decision
            </h2>
          </div>

          <span className="text-xs font-medium text-muted-foreground">
            {app.status === "APPROVED"
              ? "Approved"
              : app.status === "REJECTED"
                ? "Rejected"
                : canDecide
                  ? "Ready"
                  : "Waiting on Step 1"}
          </span>
        </div>

        <div className="mt-4 space-y-3">
          {decisionFeedback ? (
            <p
              role="status"
              className={cn(
                "rounded-lg border px-3 py-2 text-xs font-medium",
                decisionFeedback.ok
                  ? "border-success/25 bg-success-soft text-success"
                  : "border-destructive/25 bg-destructive-soft text-destructive",
              )}
            >
              {decisionFeedback.message}
            </p>
          ) : null}

          {app.status === "APPROVED" ? (
            <div className="space-y-2.5 text-xs text-muted-foreground">
              <p>
                Approved{app.reviewedAt ? ` on ${fmtDateTime(app.reviewedAt)}` : ""}. This account
                is now active in Organisers.
              </p>
              <Link
                href="/eventis/organisers"
                className="inline-flex items-center rounded-lg border border-border bg-surface/65 px-2.5 py-1.5 text-xs font-semibold text-foreground transition-colors hover:border-primary/45 hover:text-primary"
              >
                Open Organisers
              </Link>
            </div>
          ) : app.status === "REJECTED" ? (
            <div className="space-y-1.5 text-xs">
              <p className="text-muted-foreground">
                Rejected{app.reviewedAt ? ` on ${fmtDateTime(app.reviewedAt)}` : ""}.
              </p>
              {app.rejectionReason ? (
                <p className="rounded-lg border border-destructive/20 bg-destructive-soft/60 px-3 py-2 text-destructive">
                  {app.rejectionReason}
                </p>
              ) : null}
            </div>
          ) : canDecide ? (
            !rejectAppMode ? (
              <div className="space-y-3">
                <p className="text-xs text-muted-foreground">
                  Approving upgrades this account immediately and moves it to Organisers.
                </p>
                <div className="grid grid-cols-2 gap-2">
                  <Button
                    type="button"
                    variant="success"
                    size="sm"
                    loading={decisionPending}
                    onClick={() => handleApplicationDecision("approve")}
                  >
                    Approve Application
                  </Button>
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    disabled={decisionPending}
                    onClick={() => {
                      setDecisionFeedback(null);
                      setRejectAppMode(true);
                    }}
                  >
                    Reject
                  </Button>
                </div>
              </div>
            ) : (
              <div className="space-y-3">
                <label className="block space-y-1.5 text-xs font-medium text-muted-foreground">
                  Rejection reason
                  <Input
                    value={rejectAppReason}
                    onChange={(e) => setRejectAppReason(e.target.value)}
                    placeholder="Missing business details, incomplete profile…"
                    maxLength={1000}
                  />
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <Button
                    type="button"
                    variant="destructive"
                    size="sm"
                    loading={decisionPending}
                    onClick={() => handleApplicationDecision("reject")}
                  >
                    Confirm Reject
                  </Button>
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    disabled={decisionPending}
                    onClick={() => {
                      setRejectAppMode(false);
                      setRejectAppReason("");
                    }}
                  >
                    Cancel
                  </Button>
                </div>
              </div>
            )
          ) : (
            <p className="text-xs text-muted-foreground">
              Verify the payment in Step 1 above to unlock final application approval.
            </p>
          )}
        </div>
      </section>
    </Card>
  );
}
