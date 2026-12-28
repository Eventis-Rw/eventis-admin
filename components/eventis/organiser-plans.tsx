"use client";

import {
  useMemo,
  useState,
  useSyncExternalStore,
  useTransition,
  type ReactNode,
} from "react";
import { Plus, Trash2, X } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input, SearchInput, Select } from "@/components/ui/input";
import { Dialog } from "@/components/ui/overlay";
import { Table, Td, Th } from "@/components/ui/table";
import {
  ORGANISER_PLANS_STORAGE_KEY,
  calculateVat,
  defaultOrganiserCatalog,
  formatPlanMoney,
  planEntitlement,
  planQuantity,
  resolvePlanVatRate,
  validateOrganiserCatalog,
  validateOrganiserPlan,
  type OrganiserCatalog,
  type OrganiserPlan,
  type PlanInterval,
} from "@/lib/organiser-plans";
import {
  saveOrganiserCatalog,
  type LiveOrganiserCatalog,
} from "@/lib/eventis/organiser-catalog-actions";
import { cn } from "@/lib/utils";

const CHANGE_EVENT = "eventis-organiser-plans-change";
const TEXTAREA_CLASS =
  "w-full rounded-xl border border-border bg-input px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus-visible:border-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

const INTERVAL_LABEL: Record<PlanInterval, string> = {
  post: "Per post",
  month: "Monthly",
  quarter: "Quarterly",
  year: "Yearly",
};

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="flex min-w-0 flex-col gap-1.5 text-xs font-medium text-muted-foreground">
      <span>{label}</span>
      {children}
    </label>
  );
}

function Switch({
  checked,
  onChange,
  ariaLabel,
  label,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  ariaLabel?: string;
  label?: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={ariaLabel ?? label}
      onClick={() => onChange(!checked)}
      className="inline-flex items-center gap-2.5 text-left text-xs font-medium text-foreground"
    >
      <span
        className={cn(
          "relative inline-flex h-5 w-9 shrink-0 items-center rounded-full border transition-colors",
          checked ? "border-primary bg-primary" : "border-border bg-surface",
        )}
      >
        <span
          className={cn(
            "inline-block h-3.5 w-3.5 rounded-full transition-transform",
            checked
              ? "translate-x-[18px] bg-primary-foreground"
              : "translate-x-[2px] bg-muted-foreground/70",
          )}
        />
      </span>
      {label ? <span>{label}</span> : null}
    </button>
  );
}

function snapshot() {
  try {
    return localStorage.getItem(ORGANISER_PLANS_STORAGE_KEY);
  } catch {
    return null;
  }
}

function subscribe(listener: () => void) {
  const storage = (event: StorageEvent) => {
    if (event.key === ORGANISER_PLANS_STORAGE_KEY || event.key === null) listener();
  };
  window.addEventListener("storage", storage);
  window.addEventListener(CHANGE_EVENT, listener);
  return () => {
    window.removeEventListener("storage", storage);
    window.removeEventListener(CHANGE_EVENT, listener);
  };
}

const serverSnapshot = () => null;

export function OrganiserPlans({
  initialCatalog,
}: {
  initialCatalog?: LiveOrganiserCatalog;
}) {
  const [liveCatalog, setLiveCatalog] = useState(initialCatalog);
  const raw = useSyncExternalStore(subscribe, snapshot, serverSnapshot);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [saving, startSaving] = useTransition();

  const loaded = useMemo(() => {
    if (liveCatalog) return { catalog: liveCatalog, invalid: false };
    if (!raw) return { catalog: defaultOrganiserCatalog(), invalid: false };
    try {
      const catalog: OrganiserCatalog = JSON.parse(raw);
      validateOrganiserCatalog(catalog);
      return { catalog, invalid: false };
    } catch {
      return { catalog: defaultOrganiserCatalog(), invalid: true };
    }
  }, [raw, liveCatalog]);

  function handleSave(catalog: OrganiserCatalog) {
    setMessage("");
    setError("");
    startSaving(async () => {
      try {
        validateOrganiserCatalog(catalog);
        if (liveCatalog) {
          const result = await saveOrganiserCatalog({
            ...catalog,
            revision: liveCatalog.revision,
          });
          if (!result.ok) throw new Error(result.error);
          setLiveCatalog(result.data);
        } else {
          localStorage.setItem(ORGANISER_PLANS_STORAGE_KEY, JSON.stringify(catalog));
          window.dispatchEvent(new Event(CHANGE_EVENT));
        }
        setMessage("Changes saved.");
      } catch (e) {
        setError(e instanceof Error ? e.message : "Could not save plan settings.");
      }
    });
  }

  return (
    <CatalogWorkspace
      key={liveCatalog ? `${liveCatalog.revision}-${liveCatalog.plans.length}` : (raw ?? "default")}
      initial={loaded.catalog}
      invalid={loaded.invalid}
      saving={saving}
      message={message}
      error={error}
      onDismissMessage={() => setMessage("")}
      onDismissError={() => setError("")}
      onSave={handleSave}
    />
  );
}

function CatalogWorkspace({
  initial,
  invalid,
  saving,
  message,
  error,
  onDismissMessage,
  onDismissError,
  onSave,
}: {
  initial: OrganiserCatalog;
  invalid: boolean;
  saving: boolean;
  message: string;
  error: string;
  onDismissMessage: () => void;
  onDismissError: () => void;
  onSave: (catalog: OrganiserCatalog) => void;
}) {
  const [draft, setDraft] = useState(() => structuredClone(initial));
  const [search, setSearch] = useState("");
  const [editing, setEditing] = useState<OrganiserPlan | null>(null);

  const dirty = JSON.stringify(draft) !== JSON.stringify(initial);
  const needle = search.trim().toLowerCase();

  const matchingPlans = useMemo(
    () =>
      needle
        ? draft.plans.filter((p) =>
            [p.name, p.description, p.badge, ...p.features].some((v) =>
              v?.toLowerCase().includes(needle),
            ),
          )
        : draft.plans,
    [draft.plans, needle],
  );

  const activeCount = draft.plans.filter((p) => p.active).length;

  function updatePlan(next: OrganiserPlan) {
    setDraft((prev) => ({
      ...prev,
      plans: prev.plans.some((p) => p.id === next.id)
        ? prev.plans.map((p) => (p.id === next.id ? next : p))
        : [...prev.plans, next],
    }));
  }

  function createPlan() {
    setEditing({
      id: `organiser_${crypto.randomUUID().slice(0, 8)}`,
      name: "",
      interval: "month",
      description: "",
      prices: [{ quantity: 1, total: 18000 }],
      features: ["Unlimited event listings"],
      badge: "",
      recommended: false,
      active: true,
      vat_rate_percent: 0,
    });
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-border pb-4">
        <div className="space-y-1">
          <h1 className="text-2xl font-bold tracking-tight text-foreground">
            Plans &amp; pricing
          </h1>
          <p className="text-xs text-muted-foreground tabular-nums">
            {activeCount} of {draft.plans.length} active · {draft.currency}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {dirty ? (
            <>
              <span className="mr-1 inline-flex items-center gap-1.5 text-xs font-medium text-warning">
                <span className="h-1.5 w-1.5 rounded-full bg-warning" aria-hidden />
                Unsaved changes
              </span>
              <Button
                variant="ghost"
                size="sm"
                disabled={saving}
                onClick={() => setDraft(structuredClone(initial))}
              >
                Discard
              </Button>
              <Button size="sm" loading={saving} onClick={() => onSave(draft)}>
                Save changes
              </Button>
            </>
          ) : null}

          <Button
            variant={dirty ? "secondary" : "primary"}
            size="sm"
            disabled={draft.plans.length >= 50}
            onClick={createPlan}
          >
            <Plus className="h-3.5 w-3.5" aria-hidden />
            Add plan
          </Button>
        </div>
      </div>

      {/* Inline Feedback */}
      {invalid ? (
        <p
          role="alert"
          className="rounded-lg border border-warning/25 bg-warning-soft px-3.5 py-2.5 text-xs font-medium text-warning"
        >
          Saved plan settings could not be parsed. Default rates are shown until saved.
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
            onClick={onDismissMessage}
            aria-label="Dismiss message"
            className="text-success/80 hover:text-success"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      ) : null}

      {error ? (
        <div
          role="alert"
          className="flex items-center justify-between gap-3 rounded-lg border border-destructive/25 bg-destructive-soft px-3.5 py-2.5 text-xs font-medium text-destructive"
        >
          <span>{error}</span>
          <button
            type="button"
            onClick={onDismissError}
            aria-label="Dismiss error"
            className="text-destructive/80 hover:text-destructive"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      ) : null}

      {/* Full-Width Unified Plans Table */}
      <div className="space-y-4">
        {draft.plans.length > 8 ? (
          <div className="max-w-xs">
            <SearchInput
              aria-label="Search plans"
              placeholder="Filter plans…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
        ) : null}

        <Card className="overflow-hidden">
          {matchingPlans.length === 0 ? (
            <p className="px-5 py-10 text-center text-sm text-muted-foreground">
              No plans match your filter.
            </p>
          ) : (
            <Table>
              <thead>
                <tr>
                  <Th>Plan</Th>
                  <Th>Billing</Th>
                  <Th className="text-right">Price</Th>
                  <Th className="text-right">VAT</Th>
                  <Th>Status</Th>
                  <Th className="text-right">Action</Th>
                </tr>
              </thead>
              <tbody>
                {matchingPlans.map((plan) => {
                  const vatRate = resolvePlanVatRate(plan, draft.vat);
                  const singlePrice = plan.prices.length === 1 ? plan.prices[0] : null;
                  const singleBreakdown = singlePrice
                    ? calculateVat(
                        singlePrice.total,
                        vatRate > 0 ? { enabled: true, rate_percent: vatRate } : undefined,
                      )
                    : null;

                  return (
                    <tr key={plan.id} className={cn(!plan.active && "opacity-65")}>
                      <Td>
                        <div className="min-w-0 max-w-[360px]">
                          <div className="flex flex-wrap items-baseline gap-2">
                            <span className="text-sm font-semibold text-foreground">
                              {plan.name}
                            </span>
                            {plan.recommended ? (
                              <span className="text-xs font-semibold text-primary">
                                Recommended
                              </span>
                            ) : plan.badge ? (
                              <span className="text-xs text-muted-foreground">
                                · {plan.badge}
                              </span>
                            ) : null}
                          </div>
                          {plan.description ? (
                            <p className="mt-0.5 truncate text-[13px] text-muted-foreground">
                              {plan.description}
                            </p>
                          ) : null}
                        </div>
                      </Td>

                      <Td className="whitespace-nowrap">
                        <span className="block text-sm font-medium text-foreground">
                          {INTERVAL_LABEL[plan.interval]}
                        </span>
                        <span className="block text-xs text-muted-foreground">
                          {plan.features.length}{" "}
                          {plan.features.length === 1 ? "benefit" : "benefits"}
                        </span>
                      </Td>

                      <Td className="whitespace-nowrap text-right">
                        {singlePrice ? (
                          <div>
                            <span className="block text-sm font-semibold tabular-nums text-foreground">
                              {formatPlanMoney(singlePrice.total)}
                            </span>
                            {singleBreakdown && singleBreakdown.vatAmount > 0 ? (
                              <span className="block text-xs tabular-nums text-muted-foreground">
                                {formatPlanMoney(singleBreakdown.total)} incl. VAT
                              </span>
                            ) : singlePrice.quantity > 1 ? (
                              <span className="block text-xs text-muted-foreground">
                                {planQuantity(plan, singlePrice.quantity)}
                              </span>
                            ) : null}
                          </div>
                        ) : (
                          <div className="space-y-0.5">
                            {plan.prices.map((tier) => (
                              <div key={tier.quantity} className="text-sm tabular-nums">
                                <span className="font-semibold text-foreground">
                                  {formatPlanMoney(tier.total)}
                                </span>
                                <span className="text-xs text-muted-foreground">
                                  {" "}
                                  / {planQuantity(plan, tier.quantity)}
                                </span>
                              </div>
                            ))}
                          </div>
                        )}
                      </Td>

                      <Td className="whitespace-nowrap text-right text-sm tabular-nums">
                        {vatRate > 0 ? (
                          <span className="font-medium text-foreground">{vatRate}%</span>
                        ) : (
                          <span className="text-muted-foreground">—</span>
                        )}
                      </Td>

                      <Td className="whitespace-nowrap">
                        <div className="flex items-center gap-2.5">
                          <Switch
                            checked={plan.active}
                            onChange={(active) => updatePlan({ ...plan, active })}
                            ariaLabel={
                              plan.active ? `Pause ${plan.name}` : `Activate ${plan.name}`
                            }
                          />
                          <span
                            className={cn(
                              "text-xs font-semibold",
                              plan.active ? "text-success" : "text-muted-foreground",
                            )}
                          >
                            {plan.active ? "Active" : "Paused"}
                          </span>
                        </div>
                      </Td>

                      <Td className="whitespace-nowrap text-right">
                        <Button
                          size="sm"
                          variant="secondary"
                          onClick={() => setEditing(structuredClone(plan))}
                        >
                          Edit
                        </Button>
                      </Td>
                    </tr>
                  );
                })}
              </tbody>
            </Table>
          )}
        </Card>
      </div>

      {/* Edit / Create Plan Modal */}
      {editing ? (
        <PlanEditorModal
          plan={editing}
          defaultVatRate={resolvePlanVatRate(editing, draft.vat)}
          onClose={() => setEditing(null)}
          onSave={(saved) => {
            updatePlan(saved);
            setEditing(null);
          }}
        />
      ) : null}
    </div>
  );
}

function PlanEditorModal({
  plan,
  defaultVatRate,
  onClose,
  onSave,
}: {
  plan: OrganiserPlan;
  defaultVatRate: number;
  onClose: () => void;
  onSave: (plan: OrganiserPlan) => void;
}) {
  const [draft, setDraft] = useState<OrganiserPlan>(() => ({
    ...structuredClone(plan),
    vat_rate_percent: defaultVatRate,
  }));
  const [vatEnabled, setVatEnabled] = useState(defaultVatRate > 0);
  const [vatRate, setVatRate] = useState(defaultVatRate > 0 ? defaultVatRate : 18);
  const [features, setFeatures] = useState(plan.features.join("\n"));
  const [error, setError] = useState("");

  const isNew = !plan.name.trim();

  const effectiveVatRate = vatEnabled ? vatRate : 0;
  const firstTierTotal = draft.prices[0]?.total || 0;
  const previewBreakdown = calculateVat(
    firstTierTotal,
    effectiveVatRate > 0 ? { enabled: true, rate_percent: effectiveVatRate } : undefined,
  );

  function updateTier(index: number, patch: Partial<{ quantity: number; total: number }>) {
    setDraft((prev) => ({
      ...prev,
      prices: prev.prices.map((item, i) => (i === index ? { ...item, ...patch } : item)),
    }));
  }

  function addTier() {
    setDraft((prev) => {
      const maxQty = prev.prices.reduce((m, p) => Math.max(m, p.quantity), 0);
      const lastPrice = prev.prices[prev.prices.length - 1]?.total ?? 5000;
      return {
        ...prev,
        prices: [...prev.prices, { quantity: maxQty + 1, total: lastPrice }],
      };
    });
  }

  function removeTier(index: number) {
    setDraft((prev) => ({
      ...prev,
      prices: prev.prices.filter((_, i) => i !== index),
    }));
  }

  return (
    <Dialog
      open
      onClose={onClose}
      size="2xl"
      title={isNew ? "Add plan" : `Edit ${plan.name}`}
      footer={
        <>
          <Button type="button" variant="ghost" size="sm" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" form="plan-editor-form" size="sm">
            {isNew ? "Add plan" : "Save plan"}
          </Button>
        </>
      }
    >
      <form
        id="plan-editor-form"
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          const next: OrganiserPlan = {
            ...draft,
            name: draft.name.trim(),
            badge: draft.badge.trim(),
            description: draft.description.trim(),
            vat_rate_percent: effectiveVatRate,
            features: features
              .split("\n")
              .map((f) => f.trim())
              .filter(Boolean),
          };
          try {
            validateOrganiserPlan(next);
            onSave(next);
          } catch (err) {
            setError(err instanceof Error ? err.message : "Review the plan fields.");
          }
        }}
      >
        {error ? (
          <p role="alert" className="text-xs font-medium text-destructive">
            {error}
          </p>
        ) : null}

        <div className="grid gap-6 lg:grid-cols-2 lg:gap-8">
          {/* Left: Details & Benefits */}
          <div className="space-y-4">
            <div className="grid gap-3.5 sm:grid-cols-2">
              <Field label="Plan name">
                <Input
                  autoFocus
                  value={draft.name}
                  required
                  maxLength={120}
                  onChange={(e) => setDraft({ ...draft, name: e.target.value })}
                />
              </Field>

              <Field label="Billing period">
                <Select
                  value={draft.interval}
                  onChange={(e) =>
                    setDraft({ ...draft, interval: e.target.value as PlanInterval })
                  }
                >
                  <option value="post">Per post / bundle</option>
                  <option value="month">Monthly</option>
                  <option value="quarter">Quarterly</option>
                  <option value="year">Yearly</option>
                </Select>
              </Field>
            </div>

            <Field label="Description">
              <textarea
                rows={2}
                className={TEXTAREA_CLASS}
                value={draft.description}
                maxLength={1000}
                onChange={(e) => setDraft({ ...draft, description: e.target.value })}
              />
            </Field>

            <Field label="Included benefits (one per line)">
              <textarea
                rows={3}
                className={TEXTAREA_CLASS}
                maxLength={4000}
                value={features}
                onChange={(e) => setFeatures(e.target.value)}
              />
            </Field>

            <Field label="Badge (optional)">
              <Input
                value={draft.badge}
                maxLength={80}
                onChange={(e) => setDraft({ ...draft, badge: e.target.value })}
              />
            </Field>
          </div>

          {/* Right: Pricing, VAT & Status */}
          <div className="flex flex-col justify-between space-y-5 border-t border-border/70 pt-5 lg:border-l lg:border-t-0 lg:pl-8 lg:pt-0">
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold uppercase tracking-[0.08em] text-muted-foreground">
                  {draft.interval === "post" ? "Post packs" : "Pricing"}
                </span>
                {draft.prices.length < 10 ? (
                  <button
                    type="button"
                    onClick={addTier}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline"
                  >
                    <Plus className="h-3 w-3" aria-hidden /> Add tier
                  </button>
                ) : null}
              </div>

              <div className="space-y-2.5">
                {draft.prices.map((tier, idx) => (
                  <div key={idx} className="grid grid-cols-12 items-end gap-2.5">
                    <div className="col-span-5">
                      <Field
                        label={
                          draft.interval === "post"
                            ? "Posts"
                            : `Duration (${draft.interval}s)`
                        }
                      >
                        <Input
                          required
                          type="number"
                          min="1"
                          max="100"
                          step="1"
                          value={tier.quantity}
                          onChange={(e) =>
                            updateTier(idx, { quantity: Number(e.target.value) })
                          }
                        />
                      </Field>
                    </div>
                    <div className={draft.prices.length > 1 ? "col-span-6" : "col-span-7"}>
                      <Field label="Base price (RWF)">
                        <Input
                          required
                          type="number"
                          min="1"
                          max="1000000000"
                          step="1"
                          value={tier.total}
                          onChange={(e) =>
                            updateTier(idx, { total: Number(e.target.value) })
                          }
                        />
                      </Field>
                    </div>
                    {draft.prices.length > 1 ? (
                      <div className="col-span-1 flex justify-end pb-1">
                        <button
                          type="button"
                          onClick={() => removeTier(idx)}
                          aria-label="Remove price tier"
                          className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-destructive-soft hover:text-destructive"
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden />
                        </button>
                      </div>
                    ) : null}
                  </div>
                ))}
              </div>

              <p className="text-xs text-muted-foreground">
                {planEntitlement(draft, draft.prices[0]?.quantity || 1)}
              </p>

              {/* VAT */}
              <div className="space-y-3 border-t border-border/70 pt-4">
                <div className="flex items-center justify-between gap-3">
                  <Switch
                    checked={vatEnabled}
                    onChange={setVatEnabled}
                    label="Add VAT at checkout"
                  />
                  {vatEnabled ? (
                    <div className="relative w-24">
                      <Input
                        id="plan-vat-rate"
                        type="number"
                        min="0"
                        max="50"
                        step="0.5"
                        aria-label="VAT rate percentage"
                        value={vatRate}
                        onChange={(e) => {
                          const val = Number(e.target.value);
                          if (Number.isFinite(val)) {
                            setVatRate(Math.max(0, Math.min(50, val)));
                          }
                        }}
                        className="pr-7 text-right tabular-nums"
                      />
                      <span className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-xs text-muted-foreground">
                        %
                      </span>
                    </div>
                  ) : null}
                </div>

                {firstTierTotal > 0 && previewBreakdown.vatAmount > 0 ? (
                  <p className="text-xs font-medium tabular-nums text-foreground">
                    {formatPlanMoney(previewBreakdown.subtotal)} +{" "}
                    {previewBreakdown.vatRatePercent}% VAT ={" "}
                    {formatPlanMoney(previewBreakdown.total)}
                  </p>
                ) : null}
              </div>
            </div>

            {/* Visibility */}
            <div className="flex flex-wrap items-center justify-between gap-4 border-t border-border/70 pt-4">
              <Switch
                checked={draft.active}
                onChange={(active) => setDraft({ ...draft, active })}
                label="Active"
              />
              <Switch
                checked={draft.recommended}
                onChange={(recommended) => setDraft({ ...draft, recommended })}
                label="Recommended"
              />
            </div>
          </div>
        </div>
      </form>
    </Dialog>
  );
}
