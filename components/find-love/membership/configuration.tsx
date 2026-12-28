"use client";

import { useState } from "react";
import { Crown, Users } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input, Select } from "@/components/ui/input";
import { Dialog } from "@/components/ui/overlay";
import {
  type Plan,
  type Tier,
  activeMembership,
  connectionDecision,
  memberTier,
  money,
} from "@/lib/find-love/membership-demo";
import { cn } from "@/lib/utils";
import {
  type ViewProps,
  Field,
  Reason,
  MemberOptions,
} from "./shared";

function ToggleSwitch({
  checked,
  onChange,
  label,
  disabled,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  label?: string;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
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

const PERIOD_LABEL: Record<Plan["period"], string> = {
  week: "Weekly",
  month: "Monthly",
  year: "Yearly",
};

const TIER_META: Record<
  Tier,
  { title: string; summary: string; Icon: typeof Users }
> = {
  public: {
    title: "Public",
    summary: "Public discovery, basic filters, text & photo chat.",
    Icon: Users,
  },
  private: {
    title: "Private VIP",
    summary: "Hidden from Public, priority discovery, calls, voice notes & passcode lock.",
    Icon: Crown,
  },
};

export function Plans({ state, now, mutate }: ViewProps) {
  const [editing, setEditing] = useState<Plan | null>(null);
  const [priceDraft, setPriceDraft] = useState("");
  const [activeDraft, setActiveDraft] = useState(true);
  const [reasonDraft, setReasonDraft] = useState("");
  const [saving, setSaving] = useState(false);

  const activePlansCount = state.plans.filter((p) => p.active).length;

  function openEdit(plan: Plan) {
    setEditing(plan);
    setPriceDraft(String(plan.price));
    setActiveDraft(plan.active);
    setReasonDraft("");
  }

  async function handleSavePlan(e?: React.FormEvent) {
    e?.preventDefault();
    if (!editing || saving) return;
    const parsedPrice = Number(priceDraft);
    if (!Number.isFinite(parsedPrice) || parsedPrice < 1) return;
    setSaving(true);
    const ok = await mutate({
      type: "plan",
      id: editing.id,
      price: Math.round(parsedPrice),
      active: activeDraft,
      reason: reasonDraft.trim() || "Updated plan pricing",
    });
    setSaving(false);
    if (ok) setEditing(null);
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-border pb-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">
            Plans &amp; pricing
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Manage Public and Private VIP membership plans. Price changes apply to new checkouts immediately.
          </p>
        </div>
        <div className="flex items-center gap-2 text-[13px] tabular-nums text-muted-foreground">
          <span className="h-1.5 w-1.5 rounded-full bg-success" aria-hidden />
          <span className="font-semibold text-foreground">{activePlansCount}</span>
          <span>of {state.plans.length} plans active</span>
        </div>
      </div>

      {/* Tier Catalog Cards */}
      <div className="grid gap-5 lg:grid-cols-2">
        {(["public", "private"] as const).map((tier) => {
          const meta = TIER_META[tier];
          const Icon = meta.Icon;
          const tierMembers = state.members.filter((m) => memberTier(m) === tier);
          const activeCount = tierMembers.filter((m) =>
            activeMembership(m, now),
          ).length;
          const tierPlans = state.plans.filter((p) => p.tier === tier);

          return (
            <Card key={tier} className="overflow-hidden">
              <div className="flex items-start justify-between gap-4 border-b border-border px-5 py-4">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <Icon
                      className="h-4 w-4 shrink-0 text-muted-foreground"
                      aria-hidden
                    />
                    <h2 className="text-base font-bold text-foreground">
                      {meta.title}
                    </h2>
                  </div>
                  <p className="mt-1 text-[13px] text-muted-foreground">
                    {meta.summary}
                  </p>
                </div>
                <div className="shrink-0 text-right text-[13px] tabular-nums">
                  <p className="font-semibold text-foreground">
                    {activeCount} active
                  </p>
                  <p className="text-muted-foreground">
                    {tierMembers.length} total
                  </p>
                </div>
              </div>

              <div className="divide-y divide-border/80">
                {tierPlans.map((plan) => (
                  <div
                    key={plan.id}
                    className={cn(
                      "flex flex-wrap items-center justify-between gap-4 px-5 py-4 transition-colors hover:bg-surface/40",
                      !plan.active && "opacity-65",
                    )}
                  >
                    <div className="min-w-0">
                      <div className="flex items-baseline gap-2">
                        <span className="text-[15px] font-semibold text-foreground">
                          {PERIOD_LABEL[plan.period]}
                        </span>
                        <span className="text-[13px] tabular-nums text-muted-foreground">
                          {plan.days} days
                        </span>
                      </div>
                      <p className="mt-1 text-xl font-bold tabular-nums tracking-tight text-foreground">
                        {money(plan.price)}
                      </p>
                    </div>

                    <div className="flex items-center gap-4">
                      <span
                        className={cn(
                          "inline-flex items-center gap-1.5 text-[13px] font-semibold",
                          plan.active ? "text-success" : "text-muted-foreground",
                        )}
                      >
                        <span
                          className={cn(
                            "h-1.5 w-1.5 rounded-full",
                            plan.active ? "bg-success" : "bg-muted-foreground/60",
                          )}
                          aria-hidden
                        />
                        {plan.active ? "Active" : "Paused"}
                      </span>
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        onClick={() => openEdit(plan)}
                      >
                        Edit
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            </Card>
          );
        })}
      </div>

      {/* Edit Plan Dialog */}
      <Dialog
        open={Boolean(editing)}
        onClose={() => {
          if (!saving) setEditing(null);
        }}
        size="xl"
        title={
          editing
            ? `Edit ${TIER_META[editing.tier].title} · ${PERIOD_LABEL[editing.period]}`
            : "Edit plan"
        }
        description="Updates apply immediately to future checkouts without affecting active members."
        footer={
          <div className="flex w-full flex-wrap items-center justify-between gap-3">
            <ToggleSwitch
              checked={activeDraft}
              disabled={saving}
              onChange={setActiveDraft}
              label="Available for new checkouts"
            />
            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="secondary"
                size="sm"
                disabled={saving}
                onClick={() => setEditing(null)}
              >
                Cancel
              </Button>
              <Button
                type="button"
                size="sm"
                loading={saving}
                disabled={
                  !priceDraft.trim() ||
                  Number(priceDraft) < 1 ||
                  !reasonDraft.trim()
                }
                onClick={() => void handleSavePlan()}
              >
                Save plan
              </Button>
            </div>
          </div>
        }
      >
        {editing ? (
          <form className="space-y-4" onSubmit={handleSavePlan}>
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-surface/60 px-4 py-3 text-[13px]">
              <div className="flex items-center gap-2 font-semibold text-foreground">
                <span>{TIER_META[editing.tier].title}</span>
                <span className="text-muted-foreground">·</span>
                <span>{PERIOD_LABEL[editing.period]}</span>
                <span className="text-muted-foreground">·</span>
                <span className="tabular-nums text-muted-foreground">
                  {editing.days} days
                </span>
              </div>
              <span className="font-mono text-xs text-muted-foreground">
                {editing.id}
              </span>
            </div>

            <div className="grid gap-4 sm:grid-cols-12">
              <div className="sm:col-span-5">
                <Field label="Full price (RWF)">
                  <Input
                    name="price"
                    type="number"
                    min={1}
                    step={1}
                    required
                    value={priceDraft}
                    onChange={(e) => setPriceDraft(e.target.value)}
                  />
                </Field>
              </div>
              <div className="sm:col-span-7">
                <Field label="Reason for change">
                  <Input
                    name="reason"
                    required
                    placeholder="Reason recorded in the audit log"
                    value={reasonDraft}
                    onChange={(e) => setReasonDraft(e.target.value)}
                  />
                </Field>
              </div>
            </div>
          </form>
        ) : null}
      </Dialog>
    </div>
  );
}

export function Rules({ state, now, mutate }: ViewProps) {
  const [sender, setSender] = useState(
    state.members[1]?.id ?? state.members[0]?.id ?? "",
  );
  const [target, setTarget] = useState(state.members[0]?.id ?? "");
  const [draft, setDraft] = useState(() => structuredClone(state.permissions));
  const [reason, setReason] = useState("");
  const [saving, setSaving] = useState(false);

  const from = state.members.find((m) => m.id === sender);
  const to = state.members.find((m) => m.id === target);

  const dirty = (["public", "private"] as Tier[]).some((a) =>
    (["public", "private"] as Tier[]).some(
      (b) => draft[a][b] !== state.permissions[a][b],
    ),
  );

  async function handleSaveRules(e: React.FormEvent) {
    e.preventDefault();
    if (saving || !reason.trim()) return;
    setSaving(true);
    const ok = await mutate({
      type: "rules",
      permissions: structuredClone(draft),
      reason: reason.trim(),
    });
    setSaving(false);
    if (ok) setReason("");
  }

  return (
    <div className="grid items-start gap-6 xl:grid-cols-12">
      <Card className="overflow-hidden xl:col-span-7">
        <div className="border-b border-border px-5 py-4">
          <h2 className="text-[15px] font-semibold text-foreground">
            Connection permissions
          </h2>
          <p className="mt-0.5 text-[13px] text-muted-foreground">
            Control which tiers can initiate connections. Applies to new memberships.
          </p>
        </div>
        <form className="space-y-5 p-5" onSubmit={handleSaveRules}>
          <div className="grid gap-3 sm:grid-cols-2">
            {(["public", "private"] as Tier[]).flatMap((a) =>
              (["public", "private"] as Tier[]).map((b) => (
                <div
                  key={`${a}-${b}`}
                  className="flex items-center justify-between gap-3 rounded-xl border border-border px-4 py-3.5"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-foreground">
                      {TIER_META[a].title} → {TIER_META[b].title}
                    </p>
                    <p className="text-[12px] text-muted-foreground">
                      {draft[a][b] ? "Allowed" : "Blocked"}
                    </p>
                  </div>
                  <ToggleSwitch
                    checked={draft[a][b]}
                    disabled={saving}
                    onChange={(next) =>
                      setDraft((prev) => ({
                        ...prev,
                        [a]: { ...prev[a], [b]: next },
                      }))
                    }
                  />
                </div>
              )),
            )}
          </div>

          <div className="flex flex-col gap-3 border-t border-border pt-4 sm:flex-row sm:items-end">
            <div className="flex-1">
              <Field label="Reason for change">
                <Input
                  required
                  placeholder="Reason recorded in the audit log"
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                />
              </Field>
            </div>
            <div className="flex items-center gap-2">
              {dirty ? (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  disabled={saving}
                  onClick={() => setDraft(structuredClone(state.permissions))}
                >
                  Reset
                </Button>
              ) : null}
              <Button
                type="submit"
                size="sm"
                loading={saving}
                disabled={!dirty || !reason.trim()}
              >
                Save rules
              </Button>
            </div>
          </div>
        </form>
      </Card>

      <Card className="overflow-hidden xl:col-span-5">
        <div className="border-b border-border px-5 py-4">
          <h2 className="text-[15px] font-semibold text-foreground">
            Access checker
          </h2>
          <p className="mt-0.5 text-[13px] text-muted-foreground">
            Verify whether one member can connect with another right now.
          </p>
        </div>
        <div className="space-y-4 p-5">
          <Field label="Initiating member">
            <Select
              value={sender}
              onChange={(e) => setSender(e.target.value)}
            >
              <MemberOptions members={state.members} />
            </Select>
          </Field>
          <Field label="Recipient">
            <Select
              value={target}
              onChange={(e) => setTarget(e.target.value)}
            >
              <MemberOptions members={state.members} />
            </Select>
          </Field>
          <div
            role="status"
            className="rounded-xl border border-border bg-surface/60 p-4 text-sm text-foreground"
          >
            <p className="font-semibold">
              {from && to
                ? connectionDecision(from, to, now)
                : "Choose two members to check access."}
            </p>
            {from && to ? (
              <p className="mt-1.5 text-[13px] leading-relaxed text-muted-foreground">
                {connectionDecision(from, to, now, true)}
              </p>
            ) : null}
          </div>
        </div>
      </Card>
    </div>
  );
}

// Keep Reason exported/used cleanly if needed elsewhere
export { Reason };
