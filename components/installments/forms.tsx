"use client";

import { useMemo, useState, type ReactNode } from "react";
import { Check, Search, X } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/input";
import { money, preview } from "@/lib/installments/engine";
import {
  DEFAULT_TERMS,
  type Command,
  type Customer,
  type RepaymentPlan,
  type Terms,
} from "@/lib/installments/types";
import {
  organiserPurchase,
  planQuantity,
  type OrganiserCatalog,
} from "@/lib/organiser-plans";
import { cn } from "@/lib/utils";

export type Run = (
  command: Command,
  message: string,
) => boolean | Promise<boolean>;

export function Field({
  label,
  hint,
  children,
}: {
  label: string;
  hint?: string;
  children: ReactNode;
}) {
  return (
    <label className="flex min-w-0 flex-col gap-1.5 text-xs font-medium text-muted-foreground">
      <span className="flex items-baseline justify-between gap-2">
        <span>{label}</span>
        {hint ? <span className="text-[11px] font-normal text-muted-foreground/70">{hint}</span> : null}
      </span>
      {children}
    </label>
  );
}

function Toggle({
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
      className="inline-flex items-center gap-2 text-left text-xs font-medium text-foreground disabled:opacity-60"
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

export function TermsEditor({
  terms,
  onChange,
  disabled = false,
}: {
  terms: Terms;
  onChange: (terms: Terms) => void;
  disabled?: boolean;
}) {
  const numeric = (
    key: keyof Terms,
    label: string,
    min: number,
    max: number,
    step = "1",
  ) => (
    <Field label={label}>
      <Input
        type="number"
        min={min}
        max={max}
        step={step}
        required
        value={terms[key] as number}
        onChange={(e) => onChange({ ...terms, [key]: Number(e.target.value) })}
      />
    </Field>
  );

  return (
    <fieldset disabled={disabled} className="space-y-3.5 disabled:opacity-65">
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Frequency">
          <Select
            value={terms.frequency}
            onChange={(e) =>
              onChange({
                ...terms,
                frequency: e.target.value as Terms["frequency"],
              })
            }
          >
            <option value="weekly">Weekly</option>
            <option value="monthly">Monthly</option>
            <option value="yearly">Yearly</option>
          </Select>
        </Field>
        {numeric("interval", "Interval (units)", 1, 52)}
        {numeric("installment_count", "Installment count", 1, 120)}
        {numeric("initial_payment", "Initial deposit", 0, 1e9, "any")}
        {numeric("interest", "Flat interest (%)", 0, 100, "any")}
        {numeric("late_fee", "Default late fee", 0, 1e9, "any")}
        {numeric("grace_period_days", "Grace period (days)", 0, 365)}
      </div>

      <div className="flex flex-wrap items-center gap-5 pt-1">
        <Toggle
          checked={terms.partial_payment}
          disabled={disabled}
          onChange={(partial_payment) => onChange({ ...terms, partial_payment })}
          label="Allow partial payments"
        />
        <Toggle
          checked={terms.early_payment}
          disabled={disabled}
          onChange={(early_payment) => onChange({ ...terms, early_payment })}
          label="Allow early payments"
        />
      </div>
    </fieldset>
  );
}

export function RepaymentPlanForm({
  plan,
  run,
  onDone,
}: {
  plan?: RepaymentPlan;
  run: Run;
  onDone: () => void;
}) {
  const [terms, setTerms] = useState(plan?.terms ?? { ...DEFAULT_TERMS });
  const [submitting, setSubmitting] = useState(false);

  return (
    <form
      className="space-y-4"
      onSubmit={async (e) => {
        e.preventDefault();
        if (submitting) return;
        const data = new FormData(e.currentTarget);
        setSubmitting(true);
        try {
          if (
            await run(
              {
                type: "save_plan",
                id: plan?.id,
                name: String(data.get("name")),
                description: String(data.get("description")),
                terms,
              },
              "Repayment template saved.",
            )
          ) {
            onDone();
          }
        } finally {
          setSubmitting(false);
        }
      }}
    >
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Template name">
          <Input
            name="name"
            required
            maxLength={120}
            placeholder="e.g. 3-Month Standard"
            defaultValue={plan?.name}
          />
        </Field>
        <Field label="Description">
          <Input
            name="description"
            required
            maxLength={1000}
            placeholder="Short summary of repayment terms"
            defaultValue={plan?.description}
          />
        </Field>
      </div>

      <div className="rounded-xl border border-border bg-surface/35 p-4">
        <TermsEditor terms={terms} onChange={setTerms} />
      </div>

      <div className="flex justify-end gap-2 border-t border-border pt-4">
        <Button
          type="button"
          variant="secondary"
          size="sm"
          disabled={submitting}
          onClick={onDone}
        >
          Cancel
        </Button>
        <Button type="submit" size="sm" loading={submitting}>
          Save template
        </Button>
      </div>
    </form>
  );
}

function CustomerPicker({
  customers,
  value,
  onChange,
}: {
  customers: Customer[];
  value: string;
  onChange: (id: string) => void;
}) {
  const [search, setSearch] = useState("");
  const [open, setOpen] = useState(false);

  const selected = useMemo(
    () => customers.find((c) => c.id === value) ?? null,
    [customers, value],
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return customers.slice(0, 6);
    return customers
      .filter((c) =>
        [c.name, c.phone, c.email].some((v) => v?.toLowerCase().includes(q)),
      )
      .slice(0, 8);
  }, [customers, search]);

  if (selected && !open) {
    return (
      <div className="flex items-center justify-between gap-3 rounded-xl border border-border bg-surface/50 px-3.5 py-2.5">
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold text-foreground">
            {selected.name}
          </p>
          <p className="truncate text-xs text-muted-foreground">
            {selected.phone || selected.email || "No contact info"}
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            setSearch("");
            setOpen(true);
          }}
          className="shrink-0 text-xs font-medium text-primary hover:underline"
        >
          Change
        </button>
      </div>
    );
  }

  return (
    <div className="relative">
      <div className="relative">
        <Search
          className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground"
          aria-hidden
        />
        <Input
          type="text"
          value={search}
          onFocus={() => setOpen(true)}
          onChange={(e) => {
            setSearch(e.target.value);
            setOpen(true);
          }}
          placeholder="Search customer by name, phone, or email…"
          className="pl-9 pr-8"
        />
        {search || selected ? (
          <button
            type="button"
            aria-label="Clear search"
            onClick={() => {
              setSearch("");
              onChange("");
              setOpen(true);
            }}
            className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        ) : null}
      </div>

      {open ? (
        <div className="mt-1.5 max-h-44 overflow-y-auto rounded-xl border border-border bg-card shadow-lg">
          {filtered.length === 0 ? (
            <p className="px-3.5 py-3 text-xs text-muted-foreground">
              No matching customers found.
            </p>
          ) : (
            <ul className="divide-y divide-border/50">
              {filtered.map((c) => {
                const isSelected = c.id === value;
                return (
                  <li key={c.id}>
                    <button
                      type="button"
                      onClick={() => {
                        onChange(c.id);
                        setSearch("");
                        setOpen(false);
                      }}
                      className="flex w-full items-center justify-between gap-3 px-3.5 py-2 text-left transition-colors hover:bg-surface/70"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-xs font-semibold text-foreground">
                          {c.name}
                        </p>
                        <p className="truncate text-[11px] text-muted-foreground">
                          {[c.phone, c.email].filter(Boolean).join(" · ") || "—"}
                        </p>
                      </div>
                      {isSelected ? (
                        <Check className="h-3.5 w-3.5 shrink-0 text-primary" aria-hidden />
                      ) : null}
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      ) : null}
    </div>
  );
}

export function AssignmentForm({
  catalog,
  plans,
  customers,
  today,
  productId,
  quantity: initialQuantity,
  run,
  onDone,
  onCancel,
}: {
  catalog: OrganiserCatalog;
  plans: RepaymentPlan[];
  customers: Customer[];
  today: string;
  productId?: string;
  quantity: number;
  run: Run;
  onDone?: () => void;
  onCancel?: () => void;
}) {
  const [step, setStep] = useState<1 | 2>(1);
  const [customer, setCustomer] = useState("");
  const [selectedId, setSelectedId] = useState(
    productId ?? catalog.plans.find((p) => p.active)?.id ?? "",
  );
  const [quantity, setQuantity] = useState(initialQuantity);
  const [repayment, setRepayment] = useState(
    plans.find((p) => p.active)?.id ?? "",
  );
  const [customTerms, setCustomTerms] = useState<Terms>({ ...DEFAULT_TERMS });
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [start, setStart] = useState(today);
  const [customTotal, setCustomTotal] = useState("");
  const [customCurrency, setCustomCurrency] = useState("RWF");
  const [customName, setCustomName] = useState("Custom organiser purchase");
  const [submitting, setSubmitting] = useState(false);

  const selectedCustomer = customers.find((c) => c.id === customer) ?? null;
  const product = catalog.plans.find((p) => p.id === selectedId);
  const selectedQuantity = product?.prices.some((p) => p.quantity === quantity)
    ? quantity
    : (product?.prices[0]?.quantity ?? 1);
  const template = plans.find((p) => p.id === repayment && p.active);
  const terms = template?.terms ?? customTerms;

  let amount = Number(customTotal);
  let currency = customCurrency;
  let purchaseName = customName;
  let vatAmount = 0;
  let vatRatePercent = 0;
  let error = "";

  if (selectedId) {
    try {
      const purchase = organiserPurchase(catalog, selectedId, selectedQuantity);
      amount = purchase.total;
      currency = catalog.currency;
      purchaseName = purchase.plan.name;
      vatAmount = purchase.vatAmount;
      vatRatePercent = purchase.vatRatePercent;
    } catch (e) {
      error = e instanceof Error ? e.message : "Select an active plan.";
    }
  }

  let rows: ReturnType<typeof preview> = [];
  if (!error && amount > 0) {
    try {
      rows = preview(terms, amount, currency, start);
    } catch (e) {
      error = e instanceof Error ? e.message : "Check the repayment terms.";
    }
  }

  const totalWithInterest = rows.reduce((n, s) => n + s.amount, 0);
  const canContinue = Boolean(customer) && !error && rows.length > 0;

  async function handleConfirm() {
    if (!canContinue || submitting) return;
    setSubmitting(true);
    try {
      if (
        await run(
          {
            type: "assign",
            customer_id: customer,
            product_id: selectedId || null,
            product_name: purchaseName,
            quantity: selectedId ? selectedQuantity : 1,
            plan_id: template?.id ?? null,
            total_amount: amount,
            currency,
            start_date: start,
            terms,
          },
          "Installment agreement created.",
        )
      ) {
        onDone?.();
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="space-y-5">
      {/* Minimal Step Indicator */}
      <div className="flex items-center gap-3 text-xs">
        <button
          type="button"
          onClick={() => setStep(1)}
          className={cn(
            "inline-flex items-center gap-1.5 font-semibold transition-colors",
            step === 1 ? "text-foreground" : "text-muted-foreground hover:text-foreground",
          )}
        >
          <span
            className={cn(
              "flex h-5 w-5 items-center justify-center rounded-full text-[11px] tabular-nums",
              step === 1
                ? "bg-primary text-primary-foreground"
                : "bg-success/15 text-success",
            )}
          >
            {step > 1 ? <Check className="h-3 w-3 stroke-[2.5]" aria-hidden /> : "1"}
          </span>
          Details
        </button>

        <span className="h-px w-6 bg-border" aria-hidden />

        <span
          className={cn(
            "inline-flex items-center gap-1.5 font-semibold",
            step === 2 ? "text-foreground" : "text-muted-foreground",
          )}
        >
          <span
            className={cn(
              "flex h-5 w-5 items-center justify-center rounded-full text-[11px] tabular-nums",
              step === 2
                ? "bg-primary text-primary-foreground"
                : "border border-border text-muted-foreground",
            )}
          >
            2
          </span>
          Review schedule
        </span>
      </div>

      {/* STEP 1: Clean, Focused Setup */}
      {step === 1 ? (
        <div className="space-y-4">
          <div className="space-y-1.5">
            <span className="block text-xs font-medium text-muted-foreground">
              Customer
            </span>
            <CustomerPicker
              customers={customers}
              value={customer}
              onChange={setCustomer}
            />
          </div>

          <div className="grid gap-3.5 sm:grid-cols-2">
            <Field label="Plan">
              <Select
                value={selectedId}
                onChange={(e) => {
                  setSelectedId(e.target.value);
                  setQuantity(1);
                }}
              >
                <option value="">Custom amount</option>
                {catalog.plans.map((p) => {
                  const first = p.prices[0];
                  return (
                    <option key={p.id} disabled={!p.active} value={p.id}>
                      {p.name}
                      {first ? ` · ${money(first.total, catalog.currency)}` : ""}
                      {p.active ? "" : " (paused)"}
                    </option>
                  );
                })}
              </Select>
            </Field>

            <Field label="Start date">
              <Input
                type="date"
                required
                min="2000-01-01"
                max="2100-12-31"
                value={start}
                onChange={(e) => setStart(e.target.value)}
              />
            </Field>
          </div>

          {product && product.prices.length > 1 ? (
            <Field label="Pack option">
              <Select
                value={selectedQuantity}
                onChange={(e) => setQuantity(Number(e.target.value))}
              >
                {product.prices.map((v) => (
                  <option key={v.quantity} value={v.quantity}>
                    {planQuantity(product, v.quantity)} ·{" "}
                    {money(v.total, catalog.currency)}
                  </option>
                ))}
              </Select>
            </Field>
          ) : null}

          {!selectedId ? (
            <div className="grid gap-3.5 sm:grid-cols-6">
              <div className="sm:col-span-6">
                <Field label="Purchase description">
                  <Input
                    required
                    maxLength={120}
                    value={customName}
                    onChange={(e) => setCustomName(e.target.value)}
                  />
                </Field>
              </div>
              <div className="sm:col-span-4">
                <Field label="Total amount">
                  <Input
                    required
                    type="number"
                    min="0.001"
                    max="1000000000"
                    step="any"
                    placeholder="50000"
                    value={customTotal}
                    onChange={(e) => setCustomTotal(e.target.value)}
                  />
                </Field>
              </div>
              <div className="sm:col-span-2">
                <Field label="Currency">
                  <Select
                    value={customCurrency}
                    onChange={(e) => setCustomCurrency(e.target.value)}
                  >
                    {["RWF", "USD", "EUR", "KES", "UGX"].map((c) => (
                      <option key={c}>{c}</option>
                    ))}
                  </Select>
                </Field>
              </div>
            </div>
          ) : null}

          <div className="space-y-3 border-t border-border/70 pt-4">
            <Field label="Repayment plan">
              <Select
                value={repayment}
                onChange={(e) => {
                  setRepayment(e.target.value);
                  setShowAdvanced(false);
                }}
              >
                <option value="">Custom schedule</option>
                {plans
                  .filter((p) => p.active)
                  .map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} · {p.terms.installment_count}x {p.terms.frequency}
                    </option>
                  ))}
              </Select>
            </Field>

            {!template ? (
              <div className="grid gap-3 sm:grid-cols-3">
                <Field label="Frequency">
                  <Select
                    value={customTerms.frequency}
                    onChange={(e) =>
                      setCustomTerms({
                        ...customTerms,
                        frequency: e.target.value as Terms["frequency"],
                      })
                    }
                  >
                    <option value="weekly">Weekly</option>
                    <option value="monthly">Monthly</option>
                    <option value="yearly">Yearly</option>
                  </Select>
                </Field>
                <Field label="Installments">
                  <Input
                    type="number"
                    required
                    min={1}
                    max={120}
                    value={customTerms.installment_count}
                    onChange={(e) =>
                      setCustomTerms({
                        ...customTerms,
                        installment_count: Number(e.target.value),
                      })
                    }
                  />
                </Field>
                <Field label="Deposit" hint={currency}>
                  <Input
                    type="number"
                    required
                    min={0}
                    max={1e9}
                    step="any"
                    value={customTerms.initial_payment}
                    onChange={(e) =>
                      setCustomTerms({
                        ...customTerms,
                        initial_payment: Number(e.target.value),
                      })
                    }
                  />
                </Field>
              </div>
            ) : null}
          </div>

          {error ? (
            <p
              role="alert"
              className="rounded-lg border border-destructive/25 bg-destructive-soft px-3 py-2 text-xs font-medium text-destructive"
            >
              {error}
            </p>
          ) : null}

          <div className="flex items-center justify-between gap-3 border-t border-border pt-4">
            <span className="text-xs tabular-nums text-muted-foreground">
              {rows.length > 0
                ? `${rows.length} ${rows.length === 1 ? "payment" : "payments"} · ${money(totalWithInterest, currency)}`
                : "Select a plan to calculate schedule"}
            </span>
            <div className="flex items-center gap-2">
              {onCancel ? (
                <Button type="button" variant="secondary" size="sm" onClick={onCancel}>
                  Cancel
                </Button>
              ) : null}
              <Button
                type="button"
                size="sm"
                disabled={!canContinue}
                onClick={() => setStep(2)}
              >
                Continue
              </Button>
            </div>
          </div>
        </div>
      ) : (
        /* STEP 2: Calm Confirmation & Schedule Review */
        <div className="space-y-4">
          <dl className="divide-y divide-border/70 rounded-xl border border-border bg-surface/35 text-xs">
            <div className="flex items-center justify-between gap-4 px-4 py-2.5">
              <dt className="text-muted-foreground">Customer</dt>
              <dd className="font-semibold text-foreground">
                {selectedCustomer?.name ?? "—"}
              </dd>
            </div>
            <div className="flex items-center justify-between gap-4 px-4 py-2.5">
              <dt className="text-muted-foreground">Plan</dt>
              <dd className="font-medium text-foreground">
                {purchaseName}
                {vatAmount > 0 ? ` (incl. ${vatRatePercent}% VAT)` : ""}
              </dd>
            </div>
            <div className="flex items-center justify-between gap-4 px-4 py-2.5">
              <dt className="text-muted-foreground">Total payable</dt>
              <dd className="text-sm font-semibold tabular-nums text-foreground">
                {money(totalWithInterest, currency)}
              </dd>
            </div>
          </dl>

          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-medium text-muted-foreground">
                Payment dates ({rows.length})
              </p>
              {!template ? (
                <button
                  type="button"
                  onClick={() => setShowAdvanced((prev) => !prev)}
                  className="text-xs font-medium text-primary hover:underline"
                >
                  {showAdvanced ? "Done editing rules" : "Adjust interest & fees"}
                </button>
              ) : null}
            </div>

            {showAdvanced && !template ? (
              <div className="space-y-3 rounded-xl border border-border bg-surface/35 p-3.5">
                <div className="grid gap-3 sm:grid-cols-2">
                  <Field label="Interval (units)">
                    <Input
                      type="number"
                      min={1}
                      max={52}
                      value={customTerms.interval}
                      onChange={(e) =>
                        setCustomTerms({
                          ...customTerms,
                          interval: Number(e.target.value),
                        })
                      }
                    />
                  </Field>
                  <Field label="Flat interest (%)">
                    <Input
                      type="number"
                      min={0}
                      max={100}
                      step="any"
                      value={customTerms.interest}
                      onChange={(e) =>
                        setCustomTerms({
                          ...customTerms,
                          interest: Number(e.target.value),
                        })
                      }
                    />
                  </Field>
                  <Field label={`Late fee (${currency})`}>
                    <Input
                      type="number"
                      min={0}
                      max={1e9}
                      step="any"
                      value={customTerms.late_fee}
                      onChange={(e) =>
                        setCustomTerms({
                          ...customTerms,
                          late_fee: Number(e.target.value),
                        })
                      }
                    />
                  </Field>
                  <Field label="Grace period (days)">
                    <Input
                      type="number"
                      min={0}
                      max={365}
                      value={customTerms.grace_period_days}
                      onChange={(e) =>
                        setCustomTerms({
                          ...customTerms,
                          grace_period_days: Number(e.target.value),
                        })
                      }
                    />
                  </Field>
                </div>
                <div className="flex flex-wrap items-center gap-5 pt-1">
                  <Toggle
                    checked={customTerms.partial_payment}
                    onChange={(partial_payment) =>
                      setCustomTerms({ ...customTerms, partial_payment })
                    }
                    label="Allow partial payments"
                  />
                  <Toggle
                    checked={customTerms.early_payment}
                    onChange={(early_payment) =>
                      setCustomTerms({ ...customTerms, early_payment })
                    }
                    label="Allow early payments"
                  />
                </div>
              </div>
            ) : null}

            <ul className="max-h-52 divide-y divide-border/60 overflow-y-auto rounded-xl border border-border bg-surface/25 text-xs">
              {rows.map((s, i) => (
                <li
                  key={i}
                  className="flex items-center justify-between gap-4 px-4 py-2.5"
                >
                  <div className="flex items-center gap-3">
                    <span className="font-medium text-foreground">
                      {s.initial ? "Initial deposit" : `Installment ${s.number}`}
                    </span>
                    <span className="tabular-nums text-muted-foreground">
                      {s.due_date}
                    </span>
                  </div>
                  <span className="font-semibold tabular-nums text-foreground">
                    {money(s.amount, currency)}
                  </span>
                </li>
              ))}
            </ul>
          </div>

          <div className="flex items-center justify-between gap-2 border-t border-border pt-4">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={submitting}
              onClick={() => setStep(1)}
            >
              Back
            </Button>
            <div className="flex items-center gap-2">
              {onCancel ? (
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  disabled={submitting}
                  onClick={onCancel}
                >
                  Cancel
                </Button>
              ) : null}
              <Button
                type="button"
                size="sm"
                loading={submitting}
                disabled={!canContinue}
                onClick={handleConfirm}
              >
                Create agreement
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
