"use client";

import { useState, useTransition, type ReactNode } from "react";
import { Check, Copy, Plus, X } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input, Select } from "@/components/ui/input";
import { Dialog } from "@/components/ui/overlay";
import { EmptyState } from "@/components/ui/states";
import { Table, Td, Th } from "@/components/ui/table";
import { fmtDateTime } from "@/lib/format";
import {
  createManualPaymentMethodAction,
  deleteManualPaymentMethodAction,
  setManualPaymentMethodStatusAction,
  updateManualPaymentMethodAction,
} from "@/lib/manual-payments/methods-actions";
import {
  PROVIDER_LABEL,
  type ManualPaymentMethod,
  type ManualPaymentProvider,
} from "@/lib/manual-payments/types";
import {
  testPaypackConnectionAction,
  updatePaymentModeAction,
} from "@/lib/payment-settings/actions";
import type {
  PaymentMode,
  PaymentModeSetting,
  PaypackSubscriptionsStatus,
  TestConnectionResult,
} from "@/lib/payment-settings/types";
import { cn } from "@/lib/utils";

const TEXTAREA_CLASS =
  "min-h-[64px] w-full resize-none rounded-lg border border-border bg-input px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

function Field({
  label,
  hint,
  children,
}: {
  label: string;
  hint?: string;
  children: ReactNode;
}) {
  return (
    <label className="flex min-w-0 flex-col gap-1.5">
      <span className="text-xs font-medium text-muted-foreground">{label}</span>
      {children}
      {hint ? (
        <span className="text-[11px] tabular-nums text-muted-foreground">{hint}</span>
      ) : null}
    </label>
  );
}

function Switch({
  checked,
  disabled,
  onChange,
  ariaLabel,
  label,
}: {
  checked: boolean;
  disabled?: boolean;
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
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className="inline-flex items-center gap-2.5 text-left text-sm font-medium text-foreground disabled:opacity-55"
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

function StatusText({ ok, label }: { ok: boolean; label: string }) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 text-xs font-semibold",
        ok ? "text-success" : "text-muted-foreground",
      )}
    >
      <span
        className={cn(
          "h-1.5 w-1.5 rounded-full",
          ok ? "bg-success" : "bg-muted-foreground/60",
        )}
        aria-hidden
      />
      {label}
    </span>
  );
}

function formatDialPreview(
  provider: ManualPaymentProvider,
  code: string | null | undefined,
): string | null {
  const raw = code?.trim();
  if (!raw) return null;
  if (raw.startsWith("*")) return raw.endsWith("#") ? raw : `${raw}#`;
  const clean = raw.replace(/\s+/g, "");
  return provider === "mtn_momo" ? `*182*8*1*${clean}#` : `*185*9*${clean}#`;
}

type MethodDraft = {
  provider: ManualPaymentProvider;
  account_name: string;
  momo_code: string;
  phone_number: string;
  instructions: string;
  currency: string;
  is_active: boolean;
  display_order: number;
};

function emptyDraft(): MethodDraft {
  return {
    provider: "mtn_momo",
    account_name: "",
    momo_code: "",
    phone_number: "",
    instructions: "",
    currency: "RWF",
    is_active: true,
    display_order: 0,
  };
}

function looksLikeMerchantCode(value: string | null | undefined): boolean {
  const raw = value?.trim();
  if (!raw) return false;
  if (raw.startsWith("*")) return true;
  const digits = raw.replace(/\D/g, "");
  if (!digits) return false;
  const isRwandaMobile =
    (digits.length === 10 && digits.startsWith("07")) ||
    (digits.length === 12 && digits.startsWith("2507")) ||
    (digits.length === 9 && digits.startsWith("7"));
  return !isRwandaMobile;
}

function resolveMethodFields(method: ManualPaymentMethod): {
  momoCode: string | null;
  phoneNumber: string | null;
} {
  const explicitCode = method.momo_code?.trim() || null;
  const rawPhone = method.phone_number?.trim() || null;
  if (explicitCode) {
    return { momoCode: explicitCode, phoneNumber: rawPhone };
  }
  if (rawPhone && looksLikeMerchantCode(rawPhone)) {
    return { momoCode: rawPhone, phoneNumber: null };
  }
  return { momoCode: null, phoneNumber: rawPhone };
}

function toDraft(method: ManualPaymentMethod): MethodDraft {
  const { momoCode, phoneNumber } = resolveMethodFields(method);
  return {
    provider: method.provider,
    account_name: method.account_name ?? "",
    momo_code: momoCode ?? "",
    phone_number: phoneNumber ?? "",
    instructions: method.instructions ?? "",
    currency: method.currency || "RWF",
    is_active: method.is_active,
    display_order: method.display_order,
  };
}

export function PaymentSettingsWorkspace({
  platform = "organiser",
  modeSetting,
  paypackStatus,
  methods,
  canManageMode,
  canManageMethods,
}: {
  platform?: "organiser" | "findlove";
  modeSetting: PaymentModeSetting | null;
  paypackStatus: PaypackSubscriptionsStatus | null;
  methods: ManualPaymentMethod[];
  canManageMode: boolean;
  canManageMethods: boolean;
}) {
  const audiencePlural = platform === "findlove" ? "members" : "organisers";
  const audienceSingular = platform === "findlove" ? "member" : "organiser";
  // Checkout Mode state
  const [savedMode, setSavedMode] = useState<PaymentModeSetting | null>(modeSetting);
  const [draftMode, setDraftMode] = useState<PaymentMode>(modeSetting?.mode ?? "manual");
  const [modePending, startModeTransition] = useTransition();

  // Paypack test state
  const [testResult, setTestResult] = useState<TestConnectionResult | null>(null);
  const [testPending, startTestTransition] = useTransition();

  // Receiving accounts state (optimistic local list for zero-lag toggles & saves)
  const [items, setItems] = useState<ManualPaymentMethod[]>(methods);
  const [editing, setEditing] = useState<ManualPaymentMethod | "new" | null>(null);
  const [deleting, setDeleting] = useState<ManualPaymentMethod | null>(null);
  const [togglingId, setTogglingId] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [formError, setFormError] = useState("");
  const [methodPending, startMethodTransition] = useTransition();

  // Global feedback
  const [notice, setNotice] = useState<{ ok: boolean; message: string } | null>(null);

  const sortedMethods = [...items].sort((a, b) => a.display_order - b.display_order);
  const activeCount = sortedMethods.filter((m) => m.is_active).length;
  const modeDirty = Boolean(savedMode && draftMode !== savedMode.mode);
  const paypackReady = Boolean(
    paypackStatus?.configured &&
      paypackStatus?.webhookSecretConfigured &&
      paypackStatus?.killSwitchEnabled,
  );

  function copyValue(key: string, value: string) {
    if (typeof navigator === "undefined" || !navigator.clipboard) return;
    void navigator.clipboard.writeText(value).then(() => {
      setCopiedKey(key);
      window.setTimeout(() => {
        setCopiedKey((current) => (current === key ? null : current));
      }, 1800);
    });
  }

  function handleSaveMode() {
    if (!savedMode || modePending || !modeDirty) return;
    setNotice(null);
    startModeTransition(async () => {
      const res = await updatePaymentModeAction(platform, draftMode);
      if (!res.ok) {
        setNotice({ ok: false, message: res.error });
        return;
      }
      setSavedMode(res.data);
      setDraftMode(res.data.mode);
      setNotice({
        ok: true,
        message:
          res.data.mode === "automatic"
            ? "Switched mobile checkout to Automatic (Paypack)."
            : "Switched mobile checkout to Manual Mobile Money.",
      });
    });
  }

  function handleTestPaypack() {
    if (testPending) return;
    setTestResult(null);
    startTestTransition(async () => {
      const res = await testPaypackConnectionAction();
      if (!res.ok) {
        setTestResult({ ok: false, detail: res.error });
        return;
      }
      setTestResult(res.data);
    });
  }

  function handleSaveMethod(draft: MethodDraft) {
    setFormError("");
    const momoCode = draft.momo_code.trim() || null;
    const phone = draft.phone_number.trim() || null;
    if (!momoCode && !phone) {
      setFormError("Provide a MoMo code, a phone number, or both.");
      return;
    }
    const payload = {
      provider: draft.provider,
      platform,
      account_name: draft.account_name.trim() || null,
      momo_code: momoCode,
      phone_number: phone,
      instructions: draft.instructions.trim() || null,
      currency: draft.currency.trim().toUpperCase() || "RWF",
      is_active: draft.is_active,
      display_order: draft.display_order,
    };
    startMethodTransition(async () => {
      const isEditingExisting = Boolean(editing && editing !== "new");
      const res =
        editing && editing !== "new"
          ? await updateManualPaymentMethodAction(editing.id, payload)
          : await createManualPaymentMethodAction(payload);
      if (!res.ok) {
        setFormError(res.error);
        return;
      }
      setItems((prev) =>
        isEditingExisting
          ? prev.map((row) => (row.id === res.data.id ? res.data : row))
          : [...prev, res.data],
      );
      setEditing(null);
      setNotice({
        ok: true,
        message: isEditingExisting
          ? "Receiving account updated and synced to mobile checkout."
          : "Receiving account added and synced to mobile checkout.",
      });
    });
  }

  function handleToggleMethod(method: ManualPaymentMethod, nextActive: boolean) {
    setNotice(null);
    setTogglingId(method.id);
    // Instant optimistic switch; rolls back cleanly if the API rejects.
    setItems((prev) =>
      prev.map((row) =>
        row.id === method.id ? { ...row, is_active: nextActive } : row,
      ),
    );
    startMethodTransition(async () => {
      const res = await setManualPaymentMethodStatusAction(method.id, nextActive);
      setTogglingId(null);
      if (!res.ok) {
        setItems((prev) =>
          prev.map((row) =>
            row.id === method.id ? { ...row, is_active: method.is_active } : row,
          ),
        );
        setNotice({ ok: false, message: res.error });
        return;
      }
      setItems((prev) =>
        prev.map((row) => (row.id === res.data.id ? res.data : row)),
      );
      setNotice({
        ok: true,
        message: nextActive
          ? `${PROVIDER_LABEL[method.provider]} enabled on mobile checkout.`
          : `${PROVIDER_LABEL[method.provider]} disabled on mobile checkout.`,
      });
    });
  }

  function handleDeleteMethod() {
    if (!deleting || methodPending) return;
    const targetId = deleting.id;
    setNotice(null);
    startMethodTransition(async () => {
      const res = await deleteManualPaymentMethodAction(targetId);
      if (!res.ok) {
        setNotice({ ok: false, message: res.error });
        setDeleting(null);
        return;
      }
      setItems((prev) => prev.filter((row) => row.id !== targetId));
      setDeleting(null);
      setNotice({ ok: true, message: "Receiving account removed." });
    });
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-border pb-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">
            Payment settings
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Control mobile checkout mode, MoMo codes, and individual Mobile Money providers.
          </p>
        </div>

        <div className="flex items-center gap-3 text-xs text-muted-foreground tabular-nums">
          {savedMode ? (
            <StatusText
              ok={savedMode.mode === "automatic" ? paypackReady : activeCount > 0}
              label={
                savedMode.mode === "automatic"
                  ? "Automatic (Paypack)"
                  : "Manual Mobile Money"
              }
            />
          ) : null}
          {canManageMethods ? (
            <>
              <span aria-hidden>·</span>
              <span>
                {activeCount} of {sortedMethods.length} active
              </span>
            </>
          ) : null}
        </div>
      </div>

      {/* Inline Feedback */}
      {notice ? (
        <div
          role="status"
          className={cn(
            "flex items-center justify-between gap-3 rounded-lg border px-4 py-2.5 text-sm font-medium",
            notice.ok
              ? "border-success/25 bg-success-soft text-success"
              : "border-destructive/25 bg-destructive-soft text-destructive",
          )}
        >
          <span>{notice.message}</span>
          <button
            type="button"
            onClick={() => setNotice(null)}
            aria-label="Dismiss"
            className="opacity-80 hover:opacity-100"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      ) : null}

      {/* Main 2-Column Workspace */}
      <div className="grid items-start gap-6 lg:grid-cols-12">
        {/* Left: Checkout Mode + Manual Payment Accounts */}
        <div className={cn("space-y-6", paypackStatus ? "lg:col-span-8" : "lg:col-span-12")}>
          {/* Section 1: Checkout Mode */}
          {canManageMode && savedMode ? (
            <Card className="overflow-hidden">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-5 py-3.5">
                <div>
                  <h2 className="text-sm font-semibold text-foreground">
                    Checkout mode
                  </h2>
                  <p className="text-xs text-muted-foreground">
                    Changes take effect immediately on {audienceSingular} checkout in the mobile app.
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  {modeDirty ? (
                    <>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        disabled={modePending}
                        onClick={() => setDraftMode(savedMode.mode)}
                      >
                        Cancel
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        loading={modePending}
                        onClick={handleSaveMode}
                      >
                        Save mode
                      </Button>
                    </>
                  ) : (
                    <span className="text-xs tabular-nums text-muted-foreground">
                      Updated {fmtDateTime(savedMode.updatedAt)}
                    </span>
                  )}
                </div>
              </div>

              <div className="grid gap-3.5 p-5 sm:grid-cols-2">
                {(
                  [
                    {
                      id: "manual" as const,
                      title: "Manual payment",
                      description:
                        platform === "findlove"
                          ? "Members send via your active MTN or Airtel accounts below and upload a receipt."
                          : "Organisers send via your active MTN or Airtel accounts below and upload a receipt.",
                      note:
                        activeCount === 0
                          ? "Enable at least one receiving account below."
                          : null,
                    },
                    {
                      id: "automatic" as const,
                      title: "Automatic (Paypack)",
                      description:
                        "Direct Mobile Money push prompt with automatic plan activation via Paypack.",
                      note:
                        paypackStatus && !paypackReady
                          ? "Configure Paypack credentials and enable the gateway switch first."
                          : null,
                    },
                  ] as const
                ).map((option) => {
                  const active = draftMode === option.id;
                  return (
                    <button
                      key={option.id}
                      type="button"
                      onClick={() => setDraftMode(option.id)}
                      className={cn(
                        "flex flex-col rounded-xl border p-4 text-left transition-colors",
                        active
                          ? "border-primary bg-primary/[0.06]"
                          : "border-border bg-transparent hover:border-border/90 hover:bg-surface/40",
                      )}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-semibold text-foreground">
                          {option.title}
                        </span>
                        <span
                          className={cn(
                            "flex h-4 w-4 items-center justify-center rounded-full border",
                            active ? "border-primary" : "border-border",
                          )}
                        >
                          {active ? (
                            <span className="h-2 w-2 rounded-full bg-primary" />
                          ) : null}
                        </span>
                      </div>
                      <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">
                        {option.description}
                      </p>
                      {option.note ? (
                        <p className="mt-2 text-xs font-medium text-warning">
                          {option.note}
                        </p>
                      ) : null}
                    </button>
                  );
                })}
              </div>
            </Card>
          ) : null}

          {/* Section 2: Manual Payment Accounts */}
          {canManageMethods ? (
            <Card className="overflow-hidden">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-5 py-3.5">
                <div>
                  <h2 className="text-sm font-semibold text-foreground">
                    Manual payment accounts
                  </h2>
                  <p className="text-xs text-muted-foreground">
                    Enable or disable MTN and Airtel independently — paused accounts are hidden on mobile.
                  </p>
                </div>
                <Button
                  type="button"
                  size="sm"
                  onClick={() => {
                    setFormError("");
                    setEditing("new");
                  }}
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden />
                  Add account
                </Button>
              </div>

              {savedMode?.mode === "automatic" ? (
                <div className="border-b border-border px-5 py-2.5 text-xs text-muted-foreground">
                  Automatic checkout is active — these accounts remain saved and take effect whenever checkout mode is set to Manual.
                </div>
              ) : null}

              {sortedMethods.length === 0 ? (
                <EmptyState
                  title="No receiving accounts"
                  description={`Add an MTN Mobile Money or Airtel Money code or phone number for ${audienceSingular} checkout.`}
                />
              ) : (
                <Table className="min-w-0">
                  <thead>
                    <tr>
                      <Th>Provider</Th>
                      <Th>MoMo code &amp; number</Th>
                      <Th>Status</Th>
                      <Th className="text-right">Action</Th>
                    </tr>
                  </thead>
                  <tbody>
                    {sortedMethods.map((method) => {
                      const { momoCode, phoneNumber } = resolveMethodFields(method);
                      const dialPreview = formatDialPreview(
                        method.provider,
                        momoCode,
                      );
                      const isRowToggling = togglingId === method.id;
                      return (
                        <tr
                          key={method.id}
                          className={cn(!method.is_active && "opacity-65")}
                        >
                          <Td>
                            <div className="flex items-center gap-2">
                              <span className="text-sm font-semibold text-foreground">
                                {PROVIDER_LABEL[method.provider]}
                              </span>
                              <span className="text-xs text-muted-foreground">
                                {method.currency}
                              </span>
                            </div>
                            <span className="block max-w-[220px] truncate text-xs text-muted-foreground">
                              {method.account_name || "No account name"}
                            </span>
                            {method.instructions ? (
                              <span className="block max-w-[220px] truncate text-[11px] text-muted-foreground/80">
                                {method.instructions}
                              </span>
                            ) : null}
                          </Td>
                          <Td className="tabular-nums">
                            <div className="space-y-1">
                              {momoCode ? (
                                <div className="flex items-center gap-2">
                                  <span className="text-sm font-semibold text-foreground">
                                    {momoCode}
                                  </span>
                                  {dialPreview && dialPreview !== momoCode ? (
                                    <span className="text-xs text-muted-foreground">
                                      {dialPreview}
                                    </span>
                                  ) : null}
                                  <button
                                    type="button"
                                    onClick={() =>
                                      copyValue(
                                        `code:${method.id}`,
                                        dialPreview || momoCode,
                                      )
                                    }
                                    aria-label="Copy MoMo code"
                                    className="text-muted-foreground transition-colors hover:text-foreground"
                                  >
                                    {copiedKey === `code:${method.id}` ? (
                                      <Check className="h-3.5 w-3.5 text-success" />
                                    ) : (
                                      <Copy className="h-3.5 w-3.5" />
                                    )}
                                  </button>
                                </div>
                              ) : null}
                              {phoneNumber ? (
                                <div className="flex items-center gap-2">
                                  <span
                                    className={cn(
                                      momoCode
                                        ? "text-xs text-muted-foreground"
                                        : "text-sm font-semibold text-foreground",
                                    )}
                                  >
                                    {phoneNumber}
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      copyValue(`phone:${method.id}`, phoneNumber)
                                    }
                                    aria-label="Copy phone number"
                                    className="text-muted-foreground transition-colors hover:text-foreground"
                                  >
                                    {copiedKey === `phone:${method.id}` ? (
                                      <Check className="h-3.5 w-3.5 text-success" />
                                    ) : (
                                      <Copy className="h-3.5 w-3.5" />
                                    )}
                                  </button>
                                </div>
                              ) : null}
                              {!momoCode && !phoneNumber ? (
                                <span className="text-sm text-muted-foreground">—</span>
                              ) : null}
                            </div>
                          </Td>
                          <Td className="whitespace-nowrap">
                            <div className="flex items-center gap-2.5">
                              <Switch
                                checked={method.is_active}
                                disabled={methodPending && isRowToggling}
                                onChange={(next) => handleToggleMethod(method, next)}
                                ariaLabel={
                                  method.is_active
                                    ? `Disable ${PROVIDER_LABEL[method.provider]}`
                                    : `Enable ${PROVIDER_LABEL[method.provider]}`
                                }
                              />
                              <span
                                className={cn(
                                  "text-xs font-semibold",
                                  method.is_active
                                    ? "text-success"
                                    : "text-muted-foreground",
                                )}
                              >
                                {method.is_active ? "Active" : "Disabled"}
                              </span>
                            </div>
                          </Td>
                          <Td className="whitespace-nowrap text-right">
                            <div className="inline-flex items-center gap-1.5">
                              <Button
                                type="button"
                                variant="secondary"
                                size="sm"
                                onClick={() => {
                                  setFormError("");
                                  setEditing(method);
                                }}
                              >
                                Edit
                              </Button>
                              <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                onClick={() => setDeleting(method)}
                              >
                                Delete
                              </Button>
                            </div>
                          </Td>
                        </tr>
                      );
                    })}
                  </tbody>
                </Table>
              )}
            </Card>
          ) : null}
        </div>

        {/* Right: Paypack Integration Status */}
        {paypackStatus ? (
          <div className="lg:sticky lg:top-20 lg:col-span-4">
            <Card className="divide-y divide-border overflow-hidden">
              <div className="flex items-center justify-between gap-3 px-5 py-3.5">
                <h2 className="text-sm font-semibold text-foreground">
                  Paypack integration
                </h2>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  loading={testPending}
                  onClick={handleTestPaypack}
                >
                  Test
                </Button>
              </div>

              <dl className="divide-y divide-border/70 text-sm">
                <div className="flex items-center justify-between gap-4 px-5 py-3">
                  <dt className="text-xs text-muted-foreground">Credentials</dt>
                  <dd>
                    <StatusText
                      ok={paypackStatus.configured}
                      label={paypackStatus.configured ? "Configured" : "Not set"}
                    />
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-4 px-5 py-3">
                  <dt className="text-xs text-muted-foreground">Webhook secret</dt>
                  <dd>
                    <StatusText
                      ok={paypackStatus.webhookSecretConfigured}
                      label={
                        paypackStatus.webhookSecretConfigured
                          ? "Configured"
                          : "Not set"
                      }
                    />
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-4 px-5 py-3">
                  <dt className="text-xs text-muted-foreground">Gateway switch</dt>
                  <dd>
                    <StatusText
                      ok={paypackStatus.killSwitchEnabled}
                      label={paypackStatus.killSwitchEnabled ? "Enabled" : "Disabled"}
                    />
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-4 px-5 py-3">
                  <dt className="text-xs text-muted-foreground">Environment</dt>
                  <dd className="text-xs font-semibold capitalize text-foreground">
                    {paypackStatus.environment}
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-4 px-5 py-3">
                  <dt className="text-xs text-muted-foreground">Last webhook</dt>
                  <dd className="text-xs tabular-nums text-foreground">
                    {paypackStatus.lastWebhookReceivedAt
                      ? fmtDateTime(paypackStatus.lastWebhookReceivedAt)
                      : "None yet"}
                  </dd>
                </div>
                {paypackStatus.lastWebhookEventType ? (
                  <div className="flex items-center justify-between gap-4 px-5 py-3">
                    <dt className="text-xs text-muted-foreground">Last event</dt>
                    <dd className="text-xs font-medium text-foreground">
                      {paypackStatus.lastWebhookEventType}
                    </dd>
                  </div>
                ) : null}
              </dl>

              {testResult ? (
                <div className="px-5 py-3.5">
                  <p
                    role="status"
                    className={cn(
                      "rounded-lg border px-3 py-2 text-xs font-medium",
                      testResult.ok
                        ? "border-success/25 bg-success-soft text-success"
                        : "border-destructive/25 bg-destructive-soft text-destructive",
                    )}
                  >
                    {testResult.detail}
                  </p>
                </div>
              ) : null}
            </Card>
          </div>
        ) : null}
      </div>

      {/* Add / Edit Receiving Account Modal */}
      {editing ? (
        <MethodModal
          key={editing === "new" ? "new" : editing.id}
          initial={editing === "new" ? emptyDraft() : toDraft(editing)}
          audiencePlural={audiencePlural}
          title={
            editing === "new"
              ? "Add receiving account"
              : `Edit ${PROVIDER_LABEL[editing.provider]}`
          }
          error={formError}
          pending={methodPending}
          onClose={() => {
            if (!methodPending) {
              setEditing(null);
              setFormError("");
            }
          }}
          onSave={handleSaveMethod}
        />
      ) : null}

      {/* Delete Confirmation Modal */}
      <Dialog
        open={deleting !== null}
        onClose={() => {
          if (!methodPending) setDeleting(null);
        }}
        title="Delete receiving account?"
        description={
          deleting
            ? `${PROVIDER_LABEL[deleting.provider]} · ${deleting.momo_code || deleting.phone_number || ""}`
            : undefined
        }
        footer={
          <>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              disabled={methodPending}
              onClick={() => setDeleting(null)}
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="destructive"
              size="sm"
              loading={methodPending}
              onClick={handleDeleteMethod}
            >
              Delete
            </Button>
          </>
        }
      >
        <p className="text-sm leading-relaxed text-muted-foreground">
          Accounts that already have submitted receipts cannot be deleted — disable them
          instead to hide them from mobile checkout.
        </p>
      </Dialog>
    </div>
  );
}

function MethodModal({
  initial,
  audiencePlural,
  title,
  error,
  pending,
  onClose,
  onSave,
}: {
  initial: MethodDraft;
  audiencePlural: string;
  title: string;
  error: string;
  pending: boolean;
  onClose: () => void;
  onSave: (draft: MethodDraft) => void;
}) {
  const [draft, setDraft] = useState(initial);
  const dialPreview = formatDialPreview(draft.provider, draft.momo_code);

  return (
    <Dialog
      open
      onClose={onClose}
      size="xl"
      title={title}
      description="Provide a MoMo merchant code, a phone number, or both. Changes sync immediately to mobile checkout."
      footer={
        <div className="flex w-full flex-wrap items-center justify-between gap-3">
          <Switch
            checked={draft.is_active}
            onChange={(is_active) => setDraft({ ...draft, is_active })}
            label="Active on mobile checkout"
          />
          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              disabled={pending}
              onClick={onClose}
            >
              Cancel
            </Button>
            <Button
              type="button"
              size="sm"
              loading={pending}
              onClick={() => onSave(draft)}
            >
              Save account
            </Button>
          </div>
        </div>
      }
    >
      <form
        id="receiving-account-form"
        className="space-y-4"
        onSubmit={(event) => {
          event.preventDefault();
          onSave(draft);
        }}
      >
        {error ? (
          <p
            role="alert"
            className="rounded-lg border border-destructive/25 bg-destructive-soft px-3.5 py-2 text-sm font-medium text-destructive"
          >
            {error}
          </p>
        ) : null}

        <div className="grid gap-4 sm:grid-cols-12">
          <div className="sm:col-span-4">
            <Field label="Provider">
              <Select
                value={draft.provider}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    provider: e.target.value as ManualPaymentProvider,
                  })
                }
              >
                <option value="mtn_momo">MTN Mobile Money</option>
                <option value="airtel_money">Airtel Money</option>
              </Select>
            </Field>
          </div>

          <div className="sm:col-span-6">
            <Field label="Account / Merchant name">
              <Input
                maxLength={120}
                placeholder="Travelis Rwanda Ltd"
                value={draft.account_name}
                onChange={(e) =>
                  setDraft({ ...draft, account_name: e.target.value })
                }
              />
            </Field>
          </div>

          <div className="sm:col-span-2">
            <Field label="Currency">
              <Input
                maxLength={3}
                value={draft.currency}
                onChange={(e) =>
                  setDraft({ ...draft, currency: e.target.value.toUpperCase() })
                }
              />
            </Field>
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <Field
            label="MoMo / Merchant code"
            hint={
              dialPreview
                ? `Mobile dial code: ${dialPreview}`
                : "Enter short merchant code or full USSD string."
            }
          >
            <Input
              maxLength={40}
              placeholder={draft.provider === "mtn_momo" ? "0202565" : "33918481"}
              value={draft.momo_code}
              onChange={(e) =>
                setDraft({ ...draft, momo_code: e.target.value })
              }
            />
          </Field>

          <Field
            label="Phone number"
            hint="Optional if a MoMo code is set. Shown on mobile checkout."
          >
            <Input
              maxLength={30}
              placeholder={
                draft.provider === "mtn_momo" ? "0788 000 000" : "0733 000 000"
              }
              value={draft.phone_number}
              onChange={(e) =>
                setDraft({ ...draft, phone_number: e.target.value })
              }
            />
          </Field>
        </div>

        <div className="grid gap-4 sm:grid-cols-12">
          <div className="sm:col-span-9">
            <Field label="Transfer instructions (optional)">
              <textarea
                className={TEXTAREA_CLASS}
                maxLength={500}
                placeholder={`Optional note displayed to ${audiencePlural} before uploading their receipt.`}
                value={draft.instructions}
                onChange={(e) =>
                  setDraft({ ...draft, instructions: e.target.value })
                }
              />
            </Field>
          </div>

          <div className="sm:col-span-3">
            <Field label="Display order" hint="Lower appears first.">
              <Input
                type="number"
                min="0"
                max="999"
                value={draft.display_order}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    display_order: Number(e.target.value) || 0,
                  })
                }
              />
            </Field>
          </div>
        </div>
      </form>
    </Dialog>
  );
}
