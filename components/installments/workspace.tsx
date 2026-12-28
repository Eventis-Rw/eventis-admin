"use client";

import { useMemo, useState } from "react";
import { Download, Plus, X } from "lucide-react";

import { PAGE_SIZE, Pagination } from "@/components/shared/pagination";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { SearchInput, Select } from "@/components/ui/input";
import { Dialog, Drawer } from "@/components/ui/overlay";
import { EmptyState } from "@/components/ui/states";
import { Table, Td, Th } from "@/components/ui/table";
import { saveBrowserRecord, useBrowserRecord } from "@/lib/browser-record";
import { fmtNumber } from "@/lib/format";
import {
  saveInstallmentCommand,
  type LiveInstallmentSnapshot,
} from "@/lib/installments/actions";
import {
  INSTALLMENTS_STORAGE_KEY,
  agreementStatus,
  applyCommand,
  balance,
  businessDate,
  check,
  initialInstallmentStore,
  money,
  paid,
  parseInstallmentStore,
  scheduleStatus,
} from "@/lib/installments/engine";
import type {
  Customer,
  RepaymentPlan,
  Schedule,
} from "@/lib/installments/types";
import {
  ORGANISER_PLANS_STORAGE_KEY,
  defaultOrganiserCatalog,
  validateOrganiserCatalog,
  type OrganiserCatalog,
} from "@/lib/organiser-plans";
import { cn } from "@/lib/utils";
import { AssignmentForm, RepaymentPlanForm, type Run } from "./forms";
import { OperationDialog, type Operation } from "./operation-dialog";

type TabId = "agreements" | "schedules" | "payments" | "templates";

function readCatalog(raw: string | null): OrganiserCatalog {
  const value = raw ? JSON.parse(raw) : defaultOrganiserCatalog();
  validateOrganiserCatalog(value);
  return value;
}

function formatStatusLabel(value: string): string {
  return value
    .replaceAll("_", " ")
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

function statusDotClass(value: string): string {
  if (["paid", "completed", "active", "recorded", "sent"].includes(value)) {
    return "bg-success";
  }
  if (["overdue", "cancelled", "refunded", "failed"].includes(value)) {
    return "bg-destructive";
  }
  if (["due", "partial", "partially_refunded", "pending"].includes(value)) {
    return "bg-warning";
  }
  return "bg-muted-foreground/60";
}

function paymentStatusOf(p: { amount: number; refunded: number }): string {
  return p.refunded >= p.amount
    ? "refunded"
    : p.refunded > 0
      ? "partially_refunded"
      : "recorded";
}

function StatusDot({ value }: { value: string }) {
  return (
    <span className="inline-flex items-center gap-1.5 whitespace-nowrap text-xs font-medium text-foreground">
      <span
        className={cn("h-1.5 w-1.5 rounded-full", statusDotClass(value))}
        aria-hidden
      />
      {formatStatusLabel(value)}
    </span>
  );
}

export function InstallmentWorkspace({
  customers,
  actor,
  today,
  productId,
  quantity,
  initialSnapshot,
  initialCatalog,
}: {
  customers: Customer[];
  actor: string;
  today: string;
  productId?: string;
  quantity: number;
  initialSnapshot?: LiveInstallmentSnapshot;
  initialCatalog?: OrganiserCatalog;
}) {
  const [liveSnapshot, setLiveSnapshot] = useState(initialSnapshot);
  const raw = useBrowserRecord(INSTALLMENTS_STORAGE_KEY);
  const catalogRaw = useBrowserRecord(
    ORGANISER_PLANS_STORAGE_KEY,
    "eventis-organiser-plans-change",
  );

  const loaded = useMemo(() => {
    try {
      if (liveSnapshot) return { store: liveSnapshot.state, error: "" };
      return { store: parseInstallmentStore(raw), error: "" };
    } catch {
      return {
        store: initialInstallmentStore(),
        error: "Saved installment records could not be loaded.",
      };
    }
  }, [raw, liveSnapshot]);

  const catalogData = useMemo(() => {
    try {
      if (initialCatalog) return { catalog: initialCatalog, error: "" };
      return { catalog: readCatalog(catalogRaw), error: "" };
    } catch {
      return {
        catalog: defaultOrganiserCatalog(),
        error: "Saved organiser pricing could not be loaded.",
      };
    }
  }, [catalogRaw, initialCatalog]);

  const store = loaded.store;
  const catalog = catalogData.catalog;

  const [tab, setTab] = useState<TabId>("agreements");
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [page, setPage] = useState(1);

  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [assignModalOpen, setAssignModalOpen] = useState(Boolean(productId));
  const [planModal, setPlanModal] = useState<RepaymentPlan | "new" | null>(null);
  const [operation, setOperation] = useState<Operation | null>(null);
  const [detailId, setDetailId] = useState<string | null>(null);

  const customerMap = useMemo(
    () => new Map(customers.map((c) => [c.id, c])),
    [customers],
  );
  const agreementMap = useMemo(
    () => new Map(store.agreements.map((a) => [a.id, a])),
    [store.agreements],
  );

  const customerName = (id: string) => customerMap.get(id)?.name ?? id;
  const aFor = (id: string) => agreementMap.get(id)!;

  const run: Run = async (command, success) => {
    setError("");
    setMessage("");
    try {
      check(!loaded.error, loaded.error);
      if (liveSnapshot) {
        const result = await saveInstallmentCommand(
          command,
          liveSnapshot.revision,
          crypto.randomUUID(),
        );
        if (!result.ok) throw new Error(result.error);
        setLiveSnapshot(result.data);
        setMessage(success);
        return true;
      }
      const latest = parseInstallmentStore(
        localStorage.getItem(INSTALLMENTS_STORAGE_KEY),
      );
      const prices =
        command.type === "assign" && command.product_id
          ? readCatalog(localStorage.getItem(ORGANISER_PLANS_STORAGE_KEY))
          : catalog;
      const next = applyCommand(latest, command, customers, prices, actor);
      saveBrowserRecord(INSTALLMENTS_STORAGE_KEY, next);
      setMessage(success);
      return true;
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not save installment update.");
      return false;
    }
  };

  function openOp(op: Operation) {
    setError("");
    setOperation(op);
  }

  function switchTab(next: TabId) {
    setTab(next);
    setStatusFilter("all");
    setPage(1);
  }

  function resetFilters() {
    setQuery("");
    setStatusFilter("all");
    setPage(1);
  }

  // High-level summary across primary currency (RWF fallback)
  const summary = useMemo(() => {
    const primaryCurrency = store.agreements[0]?.currency ?? catalog.currency ?? "RWF";
    const activeSchedules = store.schedules.filter((s) => {
      if (s.voided) return false;
      const ag = agreementMap.get(s.agreement_id);
      return Boolean(ag && !ag.cancelled);
    });
    const overdueSchedules = activeSchedules.filter(
      (s) => scheduleStatus(store, s, today) === "overdue",
    );

    const sameCurrencyIds = new Set(
      store.agreements
        .filter((a) => a.currency === primaryCurrency)
        .map((a) => a.id),
    );
    const gross = store.payments
      .filter((p) => sameCurrencyIds.has(p.agreement_id))
      .reduce((sum, p) => sum + p.amount, 0);
    const refunded = store.refunds
      .filter((r) => {
        const pay = store.payments.find((p) => p.id === r.payment_id);
        return Boolean(pay && sameCurrencyIds.has(pay.agreement_id));
      })
      .reduce((sum, r) => sum + r.amount, 0);
    const outstanding = activeSchedules
      .filter((s) => sameCurrencyIds.has(s.agreement_id))
      .reduce((sum, s) => sum + balance(store, s), 0);
    const overdueAmount = overdueSchedules
      .filter((s) => sameCurrencyIds.has(s.agreement_id))
      .reduce((sum, s) => sum + balance(store, s), 0);

    const completedCount = store.agreements.filter(
      (a) => agreementStatus(store, a, today) === "completed",
    ).length;
    const activeCount = store.agreements.filter(
      (a) => agreementStatus(store, a, today) === "active",
    ).length;

    return {
      currency: primaryCurrency,
      totalAgreements: store.agreements.length,
      activeCount,
      completedCount,
      netCollected: gross - refunded,
      outstanding,
      overdueCount: overdueSchedules.length,
      overdueAmount,
      openSchedulesCount: activeSchedules.length,
      paymentsCount: store.payments.length,
      templatesCount: store.plans.length,
    };
  }, [store, agreementMap, catalog.currency, today]);

  const needle = query.trim().toLowerCase();

  const filteredAgreements = useMemo(
    () =>
      store.agreements.filter((a) => {
        const st = agreementStatus(store, a, today);
        if (statusFilter !== "all" && st !== statusFilter) return false;
        if (!needle) return true;
        const cust = customerMap.get(a.customer_id);
        return [cust?.name, cust?.phone, cust?.email, a.product_name, a.terms.frequency].some(
          (v) => v?.toLowerCase().includes(needle),
        );
      }),
    [store, today, statusFilter, needle, customerMap],
  );

  const filteredSchedules = useMemo(
    () =>
      store.schedules
        .filter((s) => {
          if (s.voided) return false;
          const st = scheduleStatus(store, s, today);
          if (statusFilter !== "all" && st !== statusFilter) return false;
          if (!needle) return true;
          const ag = agreementMap.get(s.agreement_id);
          const cust = ag ? customerMap.get(ag.customer_id) : undefined;
          return [cust?.name, cust?.phone, ag?.product_name, s.due_date].some((v) =>
            v?.toLowerCase().includes(needle),
          );
        })
        .sort((a, b) => a.due_date.localeCompare(b.due_date)),
    [store, today, statusFilter, needle, agreementMap, customerMap],
  );

  const filteredPayments = useMemo(
    () =>
      [...store.payments]
        .reverse()
        .filter((p) => {
          const st = paymentStatusOf(p);
          if (statusFilter !== "all" && st !== statusFilter) return false;
          if (!needle) return true;
          const ag = agreementMap.get(p.agreement_id);
          const cust = ag ? customerMap.get(ag.customer_id) : undefined;
          return [
            cust?.name,
            ag?.product_name,
            p.transaction_reference,
            p.payment_method,
          ].some((v) => v?.toLowerCase().includes(needle));
        }),
    [store.payments, statusFilter, needle, agreementMap, customerMap],
  );

  const filteredTemplates = useMemo(
    () =>
      store.plans.filter((p) => {
        if (statusFilter === "active" && !p.active) return false;
        if (statusFilter === "inactive" && p.active) return false;
        if (!needle) return true;
        return [p.name, p.description, p.terms.frequency].some((v) =>
          v?.toLowerCase().includes(needle),
        );
      }),
    [store.plans, statusFilter, needle],
  );

  const statusOptions: string[] =
    tab === "agreements"
      ? ["active", "overdue", "completed", "cancelled"]
      : tab === "schedules"
        ? ["overdue", "due", "partial", "upcoming", "paid", "cancelled"]
        : tab === "payments"
          ? ["recorded", "partially_refunded", "refunded"]
          : ["active", "inactive"];

  const activeListLength =
    tab === "agreements"
      ? filteredAgreements.length
      : tab === "schedules"
        ? filteredSchedules.length
        : tab === "payments"
          ? filteredPayments.length
          : filteredTemplates.length;

  const totalPages = Math.max(1, Math.ceil(activeListLength / PAGE_SIZE));
  const current = Math.min(page, totalPages);
  const startIdx = (current - 1) * PAGE_SIZE;
  const hasFilters = Boolean(query.trim()) || statusFilter !== "all";

  function exportCsv() {
    const activeRows = store.schedules.filter((s) => !s.voided);
    const rows: (string | number)[][] = [
      [
        "Agreement",
        "Customer",
        "Product",
        "Currency",
        "Due date",
        "Amount",
        "Fee",
        "Net paid",
        "Outstanding",
        "Status",
      ],
    ];
    for (const s of activeRows) {
      const a = aFor(s.agreement_id);
      rows.push([
        a.id,
        customerName(a.customer_id),
        a.product_name,
        a.currency,
        s.due_date,
        s.amount,
        s.fee,
        paid(store, s),
        a.cancelled ? 0 : balance(store, s),
        scheduleStatus(store, s, today),
      ]);
    }
    const csv = rows
      .map((row) =>
        row
          .map((v) => {
            const value = String(v);
            return `"${(/^[\s]*[=+@-]|^[\t\r]/.test(value) ? "'" : "") + value.replaceAll('"', '""')}"`;
          })
          .join(","),
      )
      .join("\r\n");
    const url = URL.createObjectURL(
      new Blob([csv], { type: "text/csv;charset=utf-8" }),
    );
    const link = document.createElement("a");
    link.href = url;
    link.download = `eventis-installments-${today}.csv`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 0);
  }

  const detail = store.agreements.find((a) => a.id === detailId) ?? null;

  function renderScheduleTable(rows: Schedule[], showActions = true) {
    if (!rows.length) {
      return (
        <EmptyState
          title="No scheduled payments"
          description="Create an installment agreement to generate scheduled payment dates."
        />
      );
    }
    return (
      <Table>
        <thead>
          <tr>
            <Th>Customer</Th>
            <Th>Installment</Th>
            <Th>Due Date</Th>
            <Th className="text-right">Amount</Th>
            <Th className="text-right">Balance</Th>
            <Th>Status</Th>
            {showActions ? <Th className="text-right">Action</Th> : null}
          </tr>
        </thead>
        <tbody>
          {rows.map((s) => {
            const a = aFor(s.agreement_id);
            const remaining = balance(store, s);
            const st = scheduleStatus(store, s, today);
            return (
              <tr key={s.id}>
                <Td>
                  <button
                    type="button"
                    onClick={() => setDetailId(a.id)}
                    className="block max-w-[185px] truncate text-left text-sm font-semibold text-foreground hover:text-primary"
                  >
                    {customerName(a.customer_id)}
                  </button>
                  <span className="block max-w-[185px] truncate text-xs text-muted-foreground">
                    {a.product_name}
                  </span>
                </Td>
                <Td className="whitespace-nowrap text-xs font-medium text-foreground">
                  {s.initial ? "Initial payment" : `Installment #${s.number}`}
                </Td>
                <Td className="whitespace-nowrap text-xs tabular-nums text-muted-foreground">
                  {s.due_date}
                </Td>
                <Td className="whitespace-nowrap text-right text-xs tabular-nums">
                  <span className="block font-semibold text-foreground">
                    {money(s.amount, a.currency)}
                  </span>
                  {s.fee > 0 ? (
                    <span className="block text-[11px] text-muted-foreground">
                      +{money(s.fee, a.currency)} fee
                    </span>
                  ) : null}
                </Td>
                <Td className="whitespace-nowrap text-right text-xs tabular-nums">
                  <span className="block font-semibold text-foreground">
                    {money(a.cancelled ? 0 : remaining, a.currency)}
                  </span>
                  <span className="block text-[11px] text-muted-foreground">
                    Paid {money(paid(store, s), a.currency)}
                  </span>
                </Td>
                <Td>
                  <StatusDot value={st} />
                </Td>
                {showActions ? (
                  <Td className="whitespace-nowrap text-right">
                    {remaining > 0 && !a.cancelled ? (
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => openOp({ kind: "pay", id: s.id })}
                          className="inline-flex items-center rounded-lg bg-primary px-2.5 py-1 text-xs font-semibold text-primary-foreground transition-colors hover:bg-primary/90"
                        >
                          Pay
                        </button>
                        <button
                          type="button"
                          onClick={() => openOp({ kind: "due_date", id: s.id })}
                          className="inline-flex items-center rounded-lg border border-border bg-surface/65 px-2 py-1 text-xs font-medium text-foreground transition-colors hover:border-primary/45 hover:text-primary"
                        >
                          Reschedule
                        </button>
                        {st === "overdue" && !s.fee ? (
                          <button
                            type="button"
                            onClick={() => openOp({ kind: "fee", id: s.id })}
                            className="inline-flex items-center rounded-lg px-2 py-1 text-xs font-medium text-muted-foreground transition-colors hover:bg-surface hover:text-foreground"
                          >
                            Late fee
                          </button>
                        ) : null}
                        <button
                          type="button"
                          onClick={() => openOp({ kind: "notify", id: s.id })}
                          className="inline-flex items-center rounded-lg px-2 py-1 text-xs font-medium text-muted-foreground transition-colors hover:bg-surface hover:text-foreground"
                        >
                          Remind
                        </button>
                      </div>
                    ) : (
                      <span className="text-xs text-muted-foreground">—</span>
                    )}
                  </Td>
                ) : null}
              </tr>
            );
          })}
        </tbody>
      </Table>
    );
  }

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-3 border-b border-border pb-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">
            Installments
          </h1>
          <p className="mt-1 text-xs text-muted-foreground">
            Scheduled organiser repayment agreements, collections, and templates.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {store.agreements.length > 0 ? (
            <Button variant="secondary" size="sm" onClick={exportCsv}>
              <Download className="h-3.5 w-3.5" aria-hidden />
              Export CSV
            </Button>
          ) : null}
          <Button
            size="sm"
            onClick={() => {
              setError("");
              setAssignModalOpen(true);
            }}
          >
            <Plus className="h-3.5 w-3.5" aria-hidden />
            New agreement
          </Button>
        </div>
      </div>

      {/* Notices */}
      {loaded.error ? (
        <p
          role="alert"
          className="rounded-lg border border-destructive/25 bg-destructive-soft px-3.5 py-2.5 text-xs font-medium text-destructive"
        >
          {loaded.error}
        </p>
      ) : null}
      {catalogData.error ? (
        <p
          role="alert"
          className="rounded-lg border border-warning/25 bg-warning-soft px-3.5 py-2.5 text-xs font-medium text-warning"
        >
          {catalogData.error}
        </p>
      ) : null}
      {message ? (
        <div
          role="status"
          className="flex items-center justify-between gap-3 rounded-lg border border-success/25 bg-success-soft px-3.5 py-2.5 text-xs font-medium text-success"
        >
          <span>{message}</span>
          <button
            type="button"
            onClick={() => setMessage("")}
            aria-label="Dismiss message"
            className="text-success/80 hover:text-success"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      ) : null}
      {error && !planModal && !operation && !assignModalOpen ? (
        <div
          role="alert"
          className="flex items-center justify-between gap-3 rounded-lg border border-destructive/25 bg-destructive-soft px-3.5 py-2.5 text-xs font-medium text-destructive"
        >
          <span>{error}</span>
          <button
            type="button"
            onClick={() => setError("")}
            aria-label="Dismiss error"
            className="text-destructive/80 hover:text-destructive"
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
            onClick={() => switchTab("agreements")}
            className="px-5 py-4 text-left transition-colors hover:bg-surface/60"
          >
            <p className="text-xs font-medium text-muted-foreground">Agreements</p>
            <p className="mt-1.5 text-2xl font-bold tracking-tight tabular-nums text-foreground">
              {fmtNumber(summary.totalAgreements)}
            </p>
            <p className="mt-0.5 text-xs text-muted-foreground">
              {fmtNumber(summary.activeCount)} active · {fmtNumber(summary.completedCount)}{" "}
              completed
            </p>
          </button>

          <button
            type="button"
            onClick={() => switchTab("payments")}
            className="px-5 py-4 text-left transition-colors hover:bg-surface/60"
          >
            <p className="text-xs font-medium text-muted-foreground">Net Collected</p>
            <p className="mt-1.5 text-2xl font-bold tracking-tight tabular-nums text-foreground">
              {money(summary.netCollected, summary.currency)}
            </p>
            <p className="mt-0.5 text-xs text-muted-foreground">
              {fmtNumber(summary.paymentsCount)} payment receipts
            </p>
          </button>

          <button
            type="button"
            onClick={() => switchTab("schedules")}
            className="px-5 py-4 text-left transition-colors hover:bg-surface/60"
          >
            <p className="text-xs font-medium text-muted-foreground">Outstanding</p>
            <p className="mt-1.5 text-2xl font-bold tracking-tight tabular-nums text-foreground">
              {money(summary.outstanding, summary.currency)}
            </p>
            <p className="mt-0.5 text-xs text-muted-foreground">Remaining balance</p>
          </button>

          <button
            type="button"
            onClick={() => {
              setTab("schedules");
              setStatusFilter("overdue");
              setPage(1);
            }}
            className="px-5 py-4 text-left transition-colors hover:bg-surface/60"
          >
            <p className="text-xs font-medium text-muted-foreground">Overdue</p>
            <p
              className={cn(
                "mt-1.5 text-2xl font-bold tracking-tight tabular-nums",
                summary.overdueCount > 0 ? "text-destructive" : "text-foreground",
              )}
            >
              {fmtNumber(summary.overdueCount)}
            </p>
            <p className="mt-0.5 text-xs tabular-nums text-muted-foreground">
              {money(summary.overdueAmount, summary.currency)} past due
            </p>
          </button>
        </div>
      </Card>

      {/* Unified Bordered Workspace Card */}
      <Card>
        <div className="flex flex-col border-b border-border lg:flex-row lg:items-center lg:justify-between">
          <div className="flex items-center gap-1 overflow-x-auto px-4 pt-1">
            {(
              [
                { id: "agreements" as const, label: "Agreements", count: summary.totalAgreements },
                { id: "schedules" as const, label: "Schedules", count: summary.openSchedulesCount },
                { id: "payments" as const, label: "Payments", count: summary.paymentsCount },
                { id: "templates" as const, label: "Templates", count: summary.templatesCount },
              ] as const
            ).map((item) => {
              const active = tab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => switchTab(item.id)}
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
            <div className="w-full sm:w-56">
              <SearchInput
                aria-label="Search installments"
                placeholder="Search customer, plan, ref…"
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setPage(1);
                }}
              />
            </div>
            <div className="w-full sm:w-40">
              <Select
                aria-label="Filter by status"
                value={statusFilter}
                onChange={(e) => {
                  setStatusFilter(e.target.value);
                  setPage(1);
                }}
              >
                <option value="all">All statuses</option>
                {statusOptions.map((st) => (
                  <option key={st} value={st}>
                    {formatStatusLabel(st)}
                  </option>
                ))}
              </Select>
            </div>
            {tab === "payments" ? (
              <Button size="sm" variant="secondary" onClick={() => openOp({ kind: "pay" })}>
                Record payment
              </Button>
            ) : null}
            {tab === "templates" ? (
              <Button
                size="sm"
                variant="secondary"
                onClick={() => {
                  setError("");
                  setPlanModal("new");
                }}
              >
                <Plus className="h-3.5 w-3.5" aria-hidden />
                New template
              </Button>
            ) : null}
            {hasFilters ? (
              <Button size="sm" variant="ghost" onClick={resetFilters}>
                <X className="h-3.5 w-3.5" /> Clear
              </Button>
            ) : null}
          </div>
        </div>

        {/* Tab 1: Agreements */}
        {tab === "agreements" ? (
          filteredAgreements.length === 0 ? (
            <EmptyState
              title="No installment agreements"
              description="Click New agreement to split an organiser plan into scheduled payments."
            />
          ) : (
            <Table>
              <thead>
                <tr>
                  <Th>Customer</Th>
                  <Th>Plan / Purchase</Th>
                  <Th>Cadence</Th>
                  <Th className="text-right">Principal</Th>
                  <Th className="text-right">Balance</Th>
                  <Th>Status</Th>
                  <Th className="text-right">Action</Th>
                </tr>
              </thead>
              <tbody>
                {filteredAgreements.slice(startIdx, startIdx + PAGE_SIZE).map((a) => {
                  const remaining = store.schedules
                    .filter((s) => s.agreement_id === a.id && !s.voided)
                    .reduce((n, s) => n + balance(store, s), 0);
                  const st = agreementStatus(store, a, today);
                  const cust = customerMap.get(a.customer_id);
                  return (
                    <tr key={a.id}>
                      <Td>
                        <button
                          type="button"
                          onClick={() => setDetailId(a.id)}
                          className="block max-w-[190px] truncate text-left text-sm font-semibold text-foreground hover:text-primary"
                        >
                          {customerName(a.customer_id)}
                        </button>
                        <span className="block max-w-[190px] truncate text-xs text-muted-foreground">
                          {cust?.phone ?? cust?.email ?? "—"}
                        </span>
                      </Td>
                      <Td>
                        <span className="block max-w-[190px] truncate text-[13px] font-medium text-foreground">
                          {a.product_name}
                        </span>
                        <span className="block text-[11.5px] text-muted-foreground">
                          Qty {a.quantity} · From {a.start_date}
                        </span>
                      </Td>
                      <Td className="whitespace-nowrap text-xs text-foreground">
                        {formatStatusLabel(a.terms.frequency)} · {a.terms.installment_count}x
                      </Td>
                      <Td className="whitespace-nowrap text-right text-sm font-semibold tabular-nums text-foreground">
                        {money(a.total_amount, a.currency)}
                      </Td>
                      <Td className="whitespace-nowrap text-right text-sm font-semibold tabular-nums text-foreground">
                        {money(a.cancelled ? 0 : remaining, a.currency)}
                      </Td>
                      <Td>
                        <StatusDot value={st} />
                      </Td>
                      <Td className="whitespace-nowrap text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => setDetailId(a.id)}
                            className="inline-flex items-center rounded-lg border border-border bg-surface/65 px-2.5 py-1.5 text-xs font-semibold text-foreground transition-colors hover:border-primary/45 hover:text-primary"
                          >
                            View
                          </button>
                          {!a.cancelled && remaining > 0 ? (
                            <>
                              <button
                                type="button"
                                onClick={() => openOp({ kind: "revise", id: a.id })}
                                className="inline-flex items-center rounded-lg px-2 py-1.5 text-xs font-medium text-muted-foreground transition-colors hover:bg-surface hover:text-foreground"
                              >
                                Revise
                              </button>
                              <button
                                type="button"
                                onClick={() => openOp({ kind: "cancel", id: a.id })}
                                className="inline-flex items-center rounded-lg px-2 py-1.5 text-xs font-medium text-muted-foreground transition-colors hover:bg-destructive-soft hover:text-destructive"
                              >
                                Cancel
                              </button>
                            </>
                          ) : null}
                        </div>
                      </Td>
                    </tr>
                  );
                })}
              </tbody>
            </Table>
          )
        ) : null}

        {/* Tab 2: Schedules */}
        {tab === "schedules"
          ? renderScheduleTable(filteredSchedules.slice(startIdx, startIdx + PAGE_SIZE), true)
          : null}

        {/* Tab 3: Payments */}
        {tab === "payments" ? (
          filteredPayments.length === 0 ? (
            <EmptyState
              title="No payment receipts"
              description="Recorded installment payments appear here."
            />
          ) : (
            <Table>
              <thead>
                <tr>
                  <Th>Customer</Th>
                  <Th>Reference</Th>
                  <Th>Date</Th>
                  <Th className="text-right">Amount</Th>
                  <Th className="text-right">Refunded</Th>
                  <Th>Status</Th>
                  <Th className="text-right">Action</Th>
                </tr>
              </thead>
              <tbody>
                {filteredPayments.slice(startIdx, startIdx + PAGE_SIZE).map((p) => {
                  const a = aFor(p.agreement_id);
                  const st = paymentStatusOf(p);
                  return (
                    <tr key={p.id}>
                      <Td>
                        <button
                          type="button"
                          onClick={() => setDetailId(a.id)}
                          className="block max-w-[185px] truncate text-left text-sm font-semibold text-foreground hover:text-primary"
                        >
                          {customerName(a.customer_id)}
                        </button>
                        <span className="block max-w-[185px] truncate text-xs text-muted-foreground">
                          {a.product_name}
                        </span>
                      </Td>
                      <Td>
                        <span className="block font-mono text-xs font-semibold text-foreground">
                          {p.transaction_reference}
                        </span>
                        <span className="block text-[11.5px] text-muted-foreground">
                          {p.payment_method}
                        </span>
                      </Td>
                      <Td className="whitespace-nowrap text-xs tabular-nums text-muted-foreground">
                        {businessDate(p.created_at)}
                      </Td>
                      <Td className="whitespace-nowrap text-right text-sm font-semibold tabular-nums text-foreground">
                        {money(p.amount, a.currency)}
                      </Td>
                      <Td className="whitespace-nowrap text-right text-xs tabular-nums text-muted-foreground">
                        {p.refunded > 0 ? money(p.refunded, a.currency) : "—"}
                      </Td>
                      <Td>
                        <StatusDot value={st} />
                      </Td>
                      <Td className="whitespace-nowrap text-right">
                        {p.refunded < p.amount ? (
                          <button
                            type="button"
                            onClick={() => openOp({ kind: "refund", id: p.id })}
                            className="inline-flex items-center rounded-lg border border-border bg-surface/65 px-2.5 py-1.5 text-xs font-semibold text-foreground transition-colors hover:border-primary/45 hover:text-primary"
                          >
                            Refund
                          </button>
                        ) : (
                          <span className="text-xs text-muted-foreground">—</span>
                        )}
                      </Td>
                    </tr>
                  );
                })}
              </tbody>
            </Table>
          )
        ) : null}

        {/* Tab 4: Repayment Templates */}
        {tab === "templates" ? (
          filteredTemplates.length === 0 ? (
            <EmptyState
              title="No repayment templates"
              description="Create a repayment template to standardize installment counts, grace periods, and fees."
            />
          ) : (
            <Table>
              <thead>
                <tr>
                  <Th>Template</Th>
                  <Th>Schedule</Th>
                  <Th>Terms</Th>
                  <Th>Options</Th>
                  <Th>Status</Th>
                  <Th className="text-right">Action</Th>
                </tr>
              </thead>
              <tbody>
                {filteredTemplates.slice(startIdx, startIdx + PAGE_SIZE).map((p) => (
                  <tr key={p.id} className={cn(!p.active && "opacity-65")}>
                    <Td>
                      <span className="block text-sm font-semibold text-foreground">
                        {p.name}
                      </span>
                      <span className="block max-w-[240px] truncate text-xs text-muted-foreground">
                        {p.description || "—"}
                      </span>
                    </Td>
                    <Td className="whitespace-nowrap text-xs">
                      <span className="block font-medium text-foreground">
                        {formatStatusLabel(p.terms.frequency)} · every {p.terms.interval}
                      </span>
                      <span className="block text-muted-foreground">
                        {p.terms.installment_count} installments
                      </span>
                    </Td>
                    <Td className="whitespace-nowrap text-xs">
                      <span className="block text-foreground">
                        Initial {fmtNumber(p.terms.initial_payment)} · Interest {p.terms.interest}%
                      </span>
                      <span className="block text-muted-foreground">
                        Late fee {fmtNumber(p.terms.late_fee)} · Grace {p.terms.grace_period_days}d
                      </span>
                    </Td>
                    <Td className="whitespace-nowrap text-xs text-muted-foreground">
                      {[
                        p.terms.partial_payment ? "Partial" : null,
                        p.terms.early_payment ? "Early" : null,
                      ]
                        .filter(Boolean)
                        .join(" · ") || "Standard"}
                    </Td>
                    <Td>
                      <StatusDot value={p.active ? "active" : "inactive"} />
                    </Td>
                    <Td className="whitespace-nowrap text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            setError("");
                            setPlanModal(p);
                          }}
                          className="inline-flex items-center rounded-lg border border-border bg-surface/65 px-2.5 py-1.5 text-xs font-semibold text-foreground transition-colors hover:border-primary/45 hover:text-primary"
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            run(
                              { type: "toggle_plan", id: p.id },
                              p.active ? "Template paused." : "Template activated.",
                            )
                          }
                          className="inline-flex items-center rounded-lg px-2 py-1.5 text-xs font-medium text-muted-foreground transition-colors hover:bg-surface hover:text-foreground"
                        >
                          {p.active ? "Pause" : "Activate"}
                        </button>
                      </div>
                    </Td>
                  </tr>
                ))}
              </tbody>
            </Table>
          )
        ) : null}

        <Pagination page={current} total={activeListLength} onPage={setPage} />
      </Card>

      {/* Secondary Log Tables Only When Relevant Records Exist */}
      {tab === "schedules" && store.notices.length > 0 ? (
        <Card className="overflow-hidden">
          <div className="border-b border-border bg-surface/35 px-5 py-3">
            <h2 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              Reminder Log ({fmtNumber(store.notices.length)})
            </h2>
          </div>
          <Table>
            <thead>
              <tr>
                <Th>Customer</Th>
                <Th>Type</Th>
                <Th>Channels</Th>
                <Th>Date</Th>
                <Th>Status</Th>
              </tr>
            </thead>
            <tbody>
              {store.notices.slice(0, 10).map((n) => (
                <tr key={n.id}>
                  <Td>
                    <span className="block text-sm font-medium text-foreground">
                      {customerName(aFor(n.agreement_id).customer_id)}
                    </span>
                    <span className="block text-xs text-muted-foreground">
                      {aFor(n.agreement_id).product_name}
                    </span>
                  </Td>
                  <Td className="text-xs text-foreground">{formatStatusLabel(n.type)}</Td>
                  <Td className="text-xs text-muted-foreground">
                    {n.channels.join(", ").toUpperCase()}
                  </Td>
                  <Td className="whitespace-nowrap text-xs tabular-nums text-muted-foreground">
                    {businessDate(n.created_at)}
                  </Td>
                  <Td>
                    <StatusDot value={n.status} />
                  </Td>
                </tr>
              ))}
            </tbody>
          </Table>
        </Card>
      ) : null}

      {tab === "payments" && store.refunds.length > 0 ? (
        <Card className="overflow-hidden">
          <div className="border-b border-border bg-surface/35 px-5 py-3">
            <h2 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              Refund History ({fmtNumber(store.refunds.length)})
            </h2>
          </div>
          <Table>
            <thead>
              <tr>
                <Th>Reference</Th>
                <Th>Date</Th>
                <Th className="text-right">Amount</Th>
                <Th>Reason</Th>
              </tr>
            </thead>
            <tbody>
              {store.refunds.slice(0, 10).map((r) => {
                const p = store.payments.find((pay) => pay.id === r.payment_id)!;
                return (
                  <tr key={r.id}>
                    <Td className="font-mono text-xs font-semibold text-foreground">
                      {p.transaction_reference}
                    </Td>
                    <Td className="whitespace-nowrap text-xs tabular-nums text-muted-foreground">
                      {businessDate(r.created_at)}
                    </Td>
                    <Td className="whitespace-nowrap text-right text-sm font-semibold tabular-nums text-foreground">
                      {money(r.amount, aFor(p.agreement_id).currency)}
                    </Td>
                    <Td className="text-xs text-muted-foreground">{r.reason}</Td>
                  </tr>
                );
              })}
            </tbody>
          </Table>
        </Card>
      ) : null}

      {/* New Agreement Modal */}
      <Dialog
        open={assignModalOpen}
        size="lg"
        title="New installment agreement"
        onClose={() => setAssignModalOpen(false)}
      >
        {error ? (
          <p
            role="alert"
            className="mb-3 rounded-lg border border-destructive/25 bg-destructive-soft px-3 py-2 text-xs font-medium text-destructive"
          >
            {error}
          </p>
        ) : null}
        <AssignmentForm
          catalog={catalog}
          plans={store.plans}
          customers={customers}
          today={today}
          productId={productId}
          quantity={quantity}
          run={run}
          onCancel={() => setAssignModalOpen(false)}
          onDone={() => {
            setAssignModalOpen(false);
            setTab("agreements");
          }}
        />
      </Dialog>

      {/* Template Create / Edit Modal */}
      <Dialog
        open={Boolean(planModal)}
        size="lg"
        title={planModal === "new" ? "New repayment template" : "Edit repayment template"}
        onClose={() => setPlanModal(null)}
      >
        {error ? (
          <p
            role="alert"
            className="mb-3 rounded-lg border border-destructive/25 bg-destructive-soft px-3 py-2 text-xs font-medium text-destructive"
          >
            {error}
          </p>
        ) : null}
        {planModal ? (
          <RepaymentPlanForm
            key={planModal === "new" ? "new" : planModal.id}
            plan={planModal === "new" ? undefined : planModal}
            run={run}
            onDone={() => setPlanModal(null)}
          />
        ) : null}
      </Dialog>

      {/* Operation Modal (Pay, Reschedule, Late Fee, Remind, Revise, Cancel, Refund) */}
      {operation ? (
        <OperationDialog
          key={`${operation.kind}-${operation.id ?? ""}`}
          operation={operation}
          store={store}
          customers={customers}
          today={today}
          run={run}
          error={error}
          onClose={() => setOperation(null)}
        />
      ) : null}

      {/* Agreement Details Drawer */}
      <Drawer
        open={Boolean(detail)}
        title={detail ? customerName(detail.customer_id) : "Agreement"}
        description={detail ? `${detail.product_name} · Started ${detail.start_date}` : undefined}
        onClose={() => setDetailId(null)}
      >
        {detail ? (
          <div className="space-y-6">
            <dl className="divide-y divide-border/70 rounded-xl border border-border bg-surface/35 text-xs">
              <div className="flex items-center justify-between gap-4 px-4 py-2.5">
                <dt className="text-muted-foreground">Status</dt>
                <dd>
                  <StatusDot value={agreementStatus(store, detail, today)} />
                </dd>
              </div>
              <div className="flex items-center justify-between gap-4 px-4 py-2.5">
                <dt className="text-muted-foreground">Principal</dt>
                <dd className="font-semibold tabular-nums text-foreground">
                  {money(detail.total_amount, detail.currency)}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-4 px-4 py-2.5">
                <dt className="text-muted-foreground">Initial payment</dt>
                <dd className="tabular-nums text-foreground">
                  {money(detail.terms.initial_payment, detail.currency)}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-4 px-4 py-2.5">
                <dt className="text-muted-foreground">Schedule</dt>
                <dd className="text-foreground">
                  {detail.terms.installment_count}x {detail.terms.frequency} (every{" "}
                  {detail.terms.interval})
                </dd>
              </div>
              <div className="flex items-center justify-between gap-4 px-4 py-2.5">
                <dt className="text-muted-foreground">Interest / Late fee</dt>
                <dd className="tabular-nums text-foreground">
                  {detail.terms.interest}% · {money(detail.terms.late_fee, detail.currency)} (
                  {detail.terms.grace_period_days}d grace)
                </dd>
              </div>
            </dl>

            <div className="space-y-2.5">
              <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                Payment Schedule
              </h3>
              {renderScheduleTable(
                store.schedules.filter((s) => !s.voided && s.agreement_id === detail.id),
                false,
              )}
            </div>

            {store.payments.some((p) => p.agreement_id === detail.id) ? (
              <div className="space-y-2.5">
                <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  Receipts
                </h3>
                <div className="divide-y divide-border rounded-xl border border-border">
                  {store.payments
                    .filter((p) => p.agreement_id === detail.id)
                    .map((p) => (
                      <div
                        key={p.id}
                        className="flex items-center justify-between gap-3 px-4 py-3 text-xs"
                      >
                        <div>
                          <p className="font-mono font-semibold text-foreground">
                            {p.transaction_reference}
                          </p>
                          <p className="text-muted-foreground">
                            {p.payment_method} · {businessDate(p.created_at)}
                          </p>
                        </div>
                        <div className="text-right tabular-nums">
                          <p className="font-semibold text-foreground">
                            {money(p.amount, detail.currency)}
                          </p>
                          {p.refunded > 0 ? (
                            <p className="text-destructive">
                              Refunded {money(p.refunded, detail.currency)}
                            </p>
                          ) : null}
                        </div>
                      </div>
                    ))}
                </div>
              </div>
            ) : null}

            {store.audit.some((a) => a.agreement_id === detail.id) ? (
              <div className="space-y-2.5">
                <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  Activity Log
                </h3>
                <div className="space-y-2.5 border-l border-border pl-3.5 text-xs">
                  {store.audit
                    .filter((a) => a.agreement_id === detail.id)
                    .map((a) => (
                      <div key={a.id}>
                        <p className="font-medium text-foreground">
                          {formatStatusLabel(a.action)}
                        </p>
                        {a.reason ? (
                          <p className="text-muted-foreground">{a.reason}</p>
                        ) : null}
                        <p className="text-[11px] text-muted-foreground/80">
                          {a.actor} · {businessDate(a.created_at)}
                        </p>
                      </div>
                    ))}
                </div>
              </div>
            ) : null}
          </div>
        ) : null}
      </Drawer>
    </div>
  );
}
