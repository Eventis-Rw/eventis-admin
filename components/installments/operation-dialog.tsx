"use client";

import { useState } from "react";

import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/input";
import { Dialog } from "@/components/ui/overlay";
import { balance, money, scheduleStatus } from "@/lib/installments/engine";
import type {
  Command,
  Customer,
  InstallmentStore,
} from "@/lib/installments/types";
import { cn } from "@/lib/utils";
import { Field, type Run } from "./forms";

export type Operation = {
  kind: "pay" | "refund" | "revise" | "cancel" | "due_date" | "fee" | "notify";
  id?: string;
};

const titles: Record<Operation["kind"], string> = {
  pay: "Record payment",
  refund: "Record refund",
  revise: "Revise agreement",
  cancel: "Cancel agreement",
  due_date: "Reschedule due date",
  fee: "Apply late fee",
  notify: "Log payment reminder",
};

function ChannelToggle({
  checked,
  disabled,
  onChange,
  label,
}: {
  checked: boolean;
  disabled?: boolean;
  onChange: (next: boolean) => void;
  label: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className="flex items-center gap-2.5 text-left text-xs font-medium text-foreground disabled:opacity-50"
    >
      <span
        className={cn(
          "relative inline-flex h-4 w-8 shrink-0 items-center rounded-full border transition-colors",
          checked ? "border-primary bg-primary" : "border-border bg-surface",
        )}
      >
        <span
          className={cn(
            "inline-block h-3 w-3 rounded-full transition-transform",
            checked
              ? "translate-x-[15px] bg-primary-foreground"
              : "translate-x-[2px] bg-muted-foreground/70",
          )}
        />
      </span>
      <span>{label}</span>
    </button>
  );
}

export function OperationDialog({
  operation,
  store,
  customers,
  today,
  run,
  error,
  onClose,
}: {
  operation: Operation;
  store: InstallmentStore;
  customers: Customer[];
  today: string;
  run: Run;
  error: string;
  onClose: () => void;
}) {
  const available = store.schedules.filter(
    (s) =>
      !s.voided &&
      !store.agreements.find((a) => a.id === s.agreement_id)!.cancelled &&
      balance(store, s) > 0,
  );
  const [scheduleId, setScheduleId] = useState(
    operation.kind === "pay"
      ? (operation.id ?? available[0]?.id ?? "")
      : (operation.id ?? ""),
  );
  const [submitting, setSubmitting] = useState(false);

  const row = store.schedules.find((s) => s.id === scheduleId);
  const payment =
    operation.kind === "refund"
      ? store.payments.find((p) => p.id === operation.id)
      : undefined;
  const agreement = store.agreements.find(
    (a) =>
      a.id ===
      (payment?.agreement_id ??
        (operation.kind === "revise" || operation.kind === "cancel"
          ? operation.id
          : row?.agreement_id)),
  );
  const customer = customers.find((c) => c.id === agreement?.customer_id);
  const currency = agreement?.currency ?? "RWF";

  const [feeType, setFeeType] = useState("fixed");
  const [notificationType, setNotificationType] = useState("reminder");
  const [sms, setSms] = useState(Boolean(customer?.phone));
  const [email, setEmail] = useState(false);

  const reason = (
    <Field label="Reason">
      <Input
        name="reason"
        required
        maxLength={1000}
        placeholder="Brief note for audit history"
      />
    </Field>
  );

  return (
    <Dialog
      open
      title={titles[operation.kind]}
      description={
        customer ? `${customer.name} · ${agreement?.product_name}` : undefined
      }
      onClose={onClose}
    >
      <form
        className="space-y-4"
        onSubmit={async (e) => {
          e.preventDefault();
          if (submitting) return;
          const data = new FormData(e.currentTarget);
          const val = (key: string) => String(data.get(key) ?? "");
          let cmd: Command;
          switch (operation.kind) {
            case "pay":
              if (!row || !agreement) return;
              cmd = {
                type: "pay",
                agreement_id: agreement.id,
                schedule_id: row.id,
                amount: Number(val("amount")),
                payment_method: val("payment_method"),
                transaction_reference: val("transaction_reference"),
              };
              break;
            case "refund":
              cmd = {
                type: "refund",
                payment_id: operation.id!,
                amount: Number(val("amount")),
                reason: val("reason"),
              };
              break;
            case "revise":
              cmd = {
                type: "revise",
                agreement_id: operation.id!,
                new_start_date: val("new_start_date"),
                new_installment_count: Number(val("new_installment_count")),
                reason: val("reason"),
              };
              break;
            case "cancel":
              cmd = {
                type: "cancel",
                agreement_id: operation.id!,
                reason: val("reason"),
              };
              break;
            case "due_date":
              cmd = {
                type: "due_date",
                schedule_id: operation.id!,
                new_due_date: val("new_due_date"),
                reason: val("reason"),
              };
              break;
            case "fee":
              cmd = {
                type: "fee",
                schedule_id: operation.id!,
                fee_type: feeType as "fixed" | "percentage",
                fee_amount: Number(val("fee_amount")),
                reason: val("reason"),
              };
              break;
            case "notify":
              cmd = {
                type: "notify",
                schedule_id: operation.id!,
                notification_type: notificationType as "reminder" | "overdue",
                channels: [
                  ...(sms ? ["sms" as const] : []),
                  ...(email ? ["email" as const] : []),
                ],
              };
              break;
          }
          setSubmitting(true);
          try {
            if (
              await run(
                cmd,
                operation.kind === "notify"
                  ? "Reminder logged."
                  : `${titles[operation.kind]} saved.`,
              )
            ) {
              onClose();
            }
          } finally {
            setSubmitting(false);
          }
        }}
      >
        {error ? (
          <p
            role="alert"
            className="rounded-lg border border-destructive/25 bg-destructive-soft px-3 py-2 text-xs font-medium text-destructive"
          >
            {error}
          </p>
        ) : null}

        {operation.kind === "pay" ? (
          <>
            <Field label="Installment">
              <Select
                value={scheduleId}
                required
                onChange={(e) => setScheduleId(e.target.value)}
              >
                {!available.length ? (
                  <option value="">No unpaid installments</option>
                ) : null}
                {available.map((s) => {
                  const a = store.agreements.find(
                    (ag) => ag.id === s.agreement_id,
                  )!;
                  return (
                    <option key={s.id} value={s.id}>
                      {customers.find((c) => c.id === a.customer_id)?.name} ·{" "}
                      {a.product_name} · {s.due_date} ·{" "}
                      {money(balance(store, s), a.currency)}
                    </option>
                  );
                })}
              </Select>
            </Field>

            {row ? (
              <div className="flex items-center justify-between rounded-lg border border-border bg-surface/40 px-3.5 py-2.5 text-xs">
                <span className="text-muted-foreground">Remaining balance</span>
                <span className="font-semibold tabular-nums text-foreground">
                  {money(balance(store, row), currency)}
                </span>
              </div>
            ) : null}

            <div className="grid gap-3 sm:grid-cols-2">
              <Field label={`Amount (${currency})`}>
                <Input
                  key={scheduleId}
                  name="amount"
                  required
                  type="number"
                  min="0.001"
                  max={row ? balance(store, row) : 0}
                  step="any"
                  defaultValue={row ? balance(store, row) : ""}
                />
              </Field>
              <Field label="Payment method">
                <Select name="payment_method">
                  <option>MTN Mobile Money</option>
                  <option>Airtel Money</option>
                  <option>Bank transfer</option>
                  <option>Cash</option>
                  <option>Card</option>
                </Select>
              </Field>
            </div>

            <Field label="Transaction reference">
              <Input
                name="transaction_reference"
                required
                maxLength={160}
                placeholder="Receipt or transfer reference"
              />
            </Field>
          </>
        ) : null}

        {operation.kind === "refund" && payment ? (
          <>
            <div className="flex items-center justify-between rounded-lg border border-border bg-surface/40 px-3.5 py-2.5 text-xs">
              <span className="font-mono text-muted-foreground">
                {payment.transaction_reference}
              </span>
              <span className="font-semibold tabular-nums text-foreground">
                Refundable {money(payment.amount - payment.refunded, currency)}
              </span>
            </div>
            <Field label={`Refund amount (${currency})`}>
              <Input
                name="amount"
                type="number"
                required
                min="0.001"
                max={payment.amount - payment.refunded}
                step="any"
                defaultValue={payment.amount - payment.refunded}
              />
            </Field>
            {reason}
          </>
        ) : null}

        {operation.kind === "revise" ? (
          <>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="New start date">
                <Input
                  name="new_start_date"
                  type="date"
                  required
                  min="2000-01-01"
                  max="2100-12-31"
                  defaultValue={today}
                />
              </Field>
              <Field label="Installment count">
                <Input
                  name="new_installment_count"
                  type="number"
                  required
                  min="1"
                  max="120"
                  defaultValue={agreement?.terms.installment_count}
                />
              </Field>
            </div>
            {reason}
            <p className="text-xs text-muted-foreground">
              Reschedules only the remaining balance; past receipts are preserved.
            </p>
          </>
        ) : null}

        {operation.kind === "cancel" ? (
          <>
            {reason}
            <p className="text-xs text-destructive">
              Stops future collection and reminders. Past receipts remain in history.
            </p>
          </>
        ) : null}

        {operation.kind === "due_date" ? (
          <>
            <Field label="New due date">
              <Input
                name="new_due_date"
                type="date"
                required
                min="2000-01-01"
                max="2100-12-31"
                defaultValue={row?.due_date}
              />
            </Field>
            {reason}
          </>
        ) : null}

        {operation.kind === "fee" ? (
          <>
            <div className="flex items-center justify-between rounded-lg border border-border bg-surface/40 px-3.5 py-2.5 text-xs">
              <span className="text-muted-foreground">
                Grace period · {agreement?.terms.grace_period_days}d
              </span>
              <span className="font-semibold tabular-nums text-foreground">
                Balance {row ? money(balance(store, row), currency) : "—"}
              </span>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Fee type">
                <Select
                  value={feeType}
                  onChange={(e) => setFeeType(e.target.value)}
                >
                  <option value="fixed">Fixed amount</option>
                  <option value="percentage">Percentage of balance</option>
                </Select>
              </Field>
              <Field
                label={
                  feeType === "fixed"
                    ? `Fee amount (${currency})`
                    : "Fee percentage (%)"
                }
              >
                <Input
                  name="fee_amount"
                  type="number"
                  required
                  min="0.001"
                  step="any"
                  max={feeType === "percentage" ? 100 : 1e9}
                  defaultValue={agreement?.terms.late_fee || ""}
                />
              </Field>
            </div>
            {reason}
          </>
        ) : null}

        {operation.kind === "notify" ? (
          <>
            <Field label="Reminder type">
              <Select
                value={notificationType}
                onChange={(e) => setNotificationType(e.target.value)}
              >
                <option value="reminder">Payment reminder</option>
                <option
                  value="overdue"
                  disabled={
                    !row || scheduleStatus(store, row, today) !== "overdue"
                  }
                >
                  Overdue notice
                </option>
              </Select>
            </Field>
            <div className="space-y-2.5 rounded-lg border border-border bg-surface/35 p-3.5">
              <ChannelToggle
                checked={sms}
                disabled={!customer?.phone}
                onChange={setSms}
                label={`SMS · ${customer?.phone || "No phone on file"}`}
              />
              <ChannelToggle
                checked={email}
                disabled={!customer?.email}
                onChange={setEmail}
                label={`Email · ${customer?.email || "No email on file"}`}
              />
            </div>
            <p className="rounded-lg border border-border/70 bg-surface/30 px-3.5 py-2.5 text-xs text-muted-foreground">
              {customer?.name}, your installment of{" "}
              {row ? money(balance(store, row), currency) : "—"} is due on{" "}
              {row?.due_date}.
            </p>
          </>
        ) : null}

        <div className="flex justify-end gap-2 border-t border-border pt-4">
          <Button
            type="button"
            variant="secondary"
            size="sm"
            disabled={submitting}
            onClick={onClose}
          >
            Cancel
          </Button>
          <Button
            type="submit"
            size="sm"
            loading={submitting}
            variant={operation.kind === "cancel" ? "destructive" : "primary"}
            disabled={
              (operation.kind === "pay" && !available.length) ||
              (operation.kind === "notify" && !sms && !email)
            }
          >
            {operation.kind === "notify" ? "Log reminder" : "Confirm"}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
