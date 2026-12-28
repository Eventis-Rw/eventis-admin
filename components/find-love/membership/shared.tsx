"use client";

import type { ReactNode } from "react";
import { BadgeCheck, Crown, Users } from "lucide-react";
import { Input, Select } from "@/components/ui/input";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  type Demo,
  type Member,
  type Command,
  type Tier,
  activeMembership,
  accessReason,
  memberTier,
  money,
} from "@/lib/find-love/membership-demo";
export type Mutate = (command: Command) => boolean | Promise<boolean>;
export type ViewProps = {
  live?: boolean;
  state: Demo;
  now: number;
  mutate: Mutate;
};
export function Field({
  label,
  children,
}: {
  label: string;
  children: ReactNode;
}) {
  return (
    <label className="block space-y-2 text-sm font-medium">
      <span>{label}</span>
      {children}
    </label>
  );
}
export function Reason({
  label = "Reason for the audit log",
  placeholder = "Explain this change…",
}: { label?: string; placeholder?: string } = {}) {
  return (
    <Field label={label}>
      <Input
        name="reason"
        required
        minLength={5}
        maxLength={500}
        placeholder={placeholder}
      />
    </Field>
  );
}
export function MemberOptions({ members }: { members: Member[] }) {
  return (
    <>
      {members.map((m) => (
        <option key={m.id} value={m.id}>
          {m.name} ({memberTier(m) === "private" ? "Private VIP" : "Public"}) · {m.id}
        </option>
      ))}
    </>
  );
}
export function PlanSelect({
  state,
  name = "planId",
  defaultValue,
}: {
  state: Demo;
  name?: string;
  defaultValue?: string;
}) {
  return (
    <Select name={name} required defaultValue={defaultValue}>
      {state.plans
        .filter((p) => p.active)
        .map((p) => (
          <option key={p.id} value={p.id}>
            {p.tier === "private" ? "Private VIP" : "Public"} · {p.period} ·{" "}
            {money(p.price)} · {p.days} days
          </option>
        ))}
    </Select>
  );
}
export function TierBadge({ tier }: { tier: Tier }) {
  if (tier === "private") {
    return (
      <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-foreground">
        <Crown className="h-3.5 w-3.5 shrink-0 text-primary" aria-hidden />
        Private VIP
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 text-sm font-medium text-muted-foreground">
      <Users className="h-3.5 w-3.5 shrink-0 text-muted-foreground/80" aria-hidden />
      Public
    </span>
  );
}
export function VerifiedTierIcon({ tier }: { tier: Tier }) {
  return (
    <BadgeCheck
      className="h-4 w-4 shrink-0 text-primary"
      aria-label={
        tier === "private" ? "Verified Private VIP" : "Verified Public"
      }
    />
  );
}
export function Status({ value }: { value: string }) {
  const lower = value.toLowerCase();
  const tone = [
    "success",
    "verified",
    "active",
    "access enabled",
    "resolved",
  ].includes(lower)
    ? "success"
    : ["failed", "banned", "suspended", "revoked", "rejected"].includes(lower)
      ? "danger"
      : ["pending", "resubmission_required"].includes(lower)
        ? "warning"
        : "neutral";
  const label = value.replaceAll("_", " ");
  const formatted = label.charAt(0).toUpperCase() + label.slice(1);
  return (
    <Badge tone={tone} dot>
      {formatted}
    </Badge>
  );
}
export function Metrics({
  state,
  now,
  live,
}: Pick<ViewProps, "state" | "now" | "live">) {
  const publicMembers = state.members.filter((m) => memberTier(m) === "public");
  const privateMembers = state.members.filter(
    (m) => memberTier(m) === "private",
  );
  const activePublic = publicMembers.filter((m) =>
    activeMembership(m, now),
  ).length;
  const activePrivate = privateMembers.filter((m) =>
    activeMembership(m, now),
  ).length;
  const paidPayments = state.payments.filter((p) => p.status === "success");
  const publicRevenue = paidPayments
    .filter((p) => p.plan.tier === "public")
    .reduce((sum, p) => sum + p.amount, 0);
  const privateRevenue = paidPayments
    .filter((p) => p.plan.tier === "private")
    .reduce((sum, p) => sum + p.amount, 0);
  const totalRevenue = publicRevenue + privateRevenue;
  const pendingPayments = state.payments.filter(
    (p) => p.status === "pending",
  ).length;
  const accessEnabled = state.members.filter(
    (m) => accessReason(m, now) === "Access enabled",
  ).length;

  const metrics = [
    {
      label: "Public accounts",
      value: `${publicMembers.length}`,
      detail: `${activePublic} active paid · ${publicMembers.length - activePublic} awaiting/expired · ${money(publicRevenue)}`,
      accent: "",
    },
    {
      label: "Private VIP accounts",
      value: `${privateMembers.length}`,
      detail: `${activePrivate} active paid · ${privateMembers.length - activePrivate} awaiting/expired · ${money(privateRevenue)}`,
      accent: "border-primary/35",
    },
    {
      label: "Membership revenue",
      value: money(totalRevenue),
      detail: live
        ? `Public ${money(publicRevenue)} · Private ${money(privateRevenue)}`
        : `Demo total · Public ${money(publicRevenue)} · Private ${money(privateRevenue)}`,
      accent: "",
    },
    {
      label: "Access enabled",
      value: `${accessEnabled} / ${state.members.length}`,
      detail: `${pendingPayments} pending payment${pendingPayments === 1 ? "" : "s"} awaiting review`,
      accent: "",
    },
  ];
  return (
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      {metrics.map((metric) => (
        <Card className={`p-5 ${metric.accent}`} key={metric.label}>
          <p className="text-xs font-medium text-muted-foreground">
            {metric.label}
          </p>
          <p className="mt-3 text-2xl font-semibold tracking-tight tabular-nums">
            {metric.value}
          </p>
          <p className="mt-2 text-xs text-muted-foreground">{metric.detail}</p>
        </Card>
      ))}
    </div>
  );
}
export function Empty({
  children = "No matching records.",
}: {
  children?: ReactNode;
}) {
  return (
    <p className="px-5 py-10 text-center text-sm text-muted-foreground">
      {children}
    </p>
  );
}
export function formString(form: HTMLFormElement, key: string) {
  return String(new FormData(form).get(key) ?? "");
}
