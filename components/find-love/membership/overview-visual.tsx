"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowUpRight,
  BadgeCheck,
  Crown,
  Heart,
  ShieldCheck,
  Sparkles,
  Users,
} from "lucide-react";

import {
  AreaTrendChart,
  HorizontalBarChart,
  InteractiveDonutChart,
  SemiCircleGauge,
  WeeklyCapsuleBarChart,
  type CategoryBar,
  type SeriesPoint,
} from "@/components/eventis/overview-charts";
import { Badge } from "@/components/ui/badge";
import { Card, CardHeader } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/states";
import {
  accessReason,
  activeMembership,
  memberTier,
  type Demo,
} from "@/lib/find-love/membership-demo";
import { fmtDateTime, fmtNumber } from "@/lib/format";
import { cn } from "@/lib/utils";

const DAY_MS = 86_400_000;
const KIGALI_OFFSET_MS = 2 * 3_600_000;
const SHORT_DAYS = ["S", "M", "T", "W", "T", "F", "S"];
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

type TrendMetric = "payments" | "activity";
type TrendRange = "7d" | "14d" | "30d";

function buildSeries(
  dates: string[],
  days: number,
  nowMs: number,
  mode: "short-date" | "weekday" = "short-date",
): SeriesPoint[] {
  const dayKey = (ms: number) => Math.floor((ms + KIGALI_OFFSET_MS) / DAY_MS);
  const today = dayKey(nowMs);
  const counts = new Map<number, number>();
  for (const raw of dates) {
    const parsed = Date.parse(raw);
    if (!Number.isNaN(parsed)) {
      const key = dayKey(parsed);
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }
  }

  return Array.from({ length: days }, (_, index) => {
    const key = today - (days - 1 - index);
    const utcDate = new Date(key * DAY_MS);
    const day = utcDate.getUTCDate();
    const month = MONTHS[utcDate.getUTCMonth()] ?? "";
    const weekday = SHORT_DAYS[utcDate.getUTCDay()] ?? "";
    return {
      key: `${key}-${mode}`,
      label: mode === "weekday" ? weekday : `${day} ${month}`,
      fullLabel: `${day} ${month} ${utcDate.getUTCFullYear()}`,
      value: counts.get(key) ?? 0,
    };
  });
}

function computeGreeting(): { salutation: string; dateLabel: string } {
  const now = new Date();
  const hour = now.getHours();
  const salutation =
    hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";
  const dateLabel = new Intl.DateTimeFormat("en-US", {
    weekday: "long",
    month: "short",
    day: "numeric",
    year: "numeric",
  }).format(now);
  return { salutation, dateLabel };
}

export function FindLoveOverviewVisual({
  state,
  now,
  adminName,
}: {
  state: Demo;
  now: number;
  adminName?: string;
}) {
  const [greeting, setGreeting] = useState<{ salutation: string; dateLabel: string }>({
    salutation: "Welcome back",
    dateLabel: "",
  });
  const [metric, setMetric] = useState<TrendMetric>("payments");
  const [range, setRange] = useState<TrendRange>("14d");

  useEffect(() => {
    const id = requestAnimationFrame(() => setGreeting(computeGreeting()));
    return () => cancelAnimationFrame(id);
  }, []);

  const firstName = (adminName || "Admin").trim().split(/\s+/)[0] || "Admin";

  const metrics = useMemo(() => {
    const totalMembers = state.members.length;
    const activeAccounts = state.members.filter((m) => m.account === "active").length;
    const verifiedMembers = state.members.filter((m) => m.verification === "verified").length;
    const pendingVerifications = state.members.filter((m) => m.verification === "pending").length;
    const resubmissionRequired = state.members.filter(
      (m) => m.verification === "resubmission_required",
    ).length;
    const rejectedVerifications = state.members.filter(
      (m) => m.verification === "rejected",
    ).length;

    const activeMemberships = state.members.filter((m) => activeMembership(m, now));
    const publicMembers = state.members.filter((m) => memberTier(m) === "public").length;
    const privateMembers = state.members.filter((m) => memberTier(m) === "private").length;
    const activePublic = activeMemberships.filter((m) => memberTier(m) === "public").length;
    const activePrivate = activeMemberships.filter((m) => memberTier(m) === "private").length;
    const accessEnabled = state.members.filter(
      (m) => accessReason(m, now) === "Access enabled",
    ).length;

    const openReports = state.reports.filter((r) => r.status === "open").length;
    const resolvedReports = state.reports.filter((r) => r.status !== "open").length;

    const countryCounts = new Map<string, number>();
    for (const member of state.members) {
      const label = member.country?.trim() || "Unknown";
      countryCounts.set(label, (countryCounts.get(label) ?? 0) + 1);
    }
    const palette = ["var(--primary)", "#f5b82e", "var(--success)", "#38bdf8", "#a855f7", "#9ca3af"];
    const sortedCountries = [...countryCounts.entries()].sort((a, b) => b[1] - a[1]);
    const topCountries = sortedCountries.slice(0, 5);
    const otherCountries = sortedCountries.slice(5).reduce((sum, [, count]) => sum + count, 0);
    if (otherCountries > 0) topCountries.push(["Other", otherCountries]);
    const countryBars: CategoryBar[] = topCountries.map(([label, value], index) => ({
      label,
      value,
      color: palette[index % palette.length],
    }));

    const paymentDates = state.payments
      .filter((p) => p.status === "success")
      .map((p) => p.createdAt);
    const auditDates = state.audit.map((entry) => entry.at);

    const trends = {
      payments: {
        "7d": buildSeries(paymentDates, 7, now),
        "14d": buildSeries(paymentDates, 14, now),
        "30d": buildSeries(paymentDates, 30, now),
      },
      activity: {
        "7d": buildSeries(auditDates, 7, now),
        "14d": buildSeries(auditDates, 14, now),
        "30d": buildSeries(auditDates, 30, now),
      },
    };

    const weeklyActivity = buildSeries(
      [...paymentDates, ...auditDates],
      7,
      now,
      "weekday",
    );

    const accessRate =
      totalMembers > 0 ? Math.round((accessEnabled / totalMembers) * 100) : 0;
    const verificationRate =
      totalMembers > 0 ? Math.round((verifiedMembers / totalMembers) * 100) : 0;
    const activeAccountRate =
      totalMembers > 0 ? Math.round((activeAccounts / totalMembers) * 100) : 0;
    const reportResolutionRate =
      state.reports.length > 0
        ? Math.round((resolvedReports / state.reports.length) * 100)
        : 100;

    return {
      totalMembers,
      activeAccounts,
      verifiedMembers,
      pendingVerifications,
      resubmissionRequired,
      rejectedVerifications,
      activeMembershipsCount: activeMemberships.length,
      publicMembers,
      privateMembers,
      activePublic,
      activePrivate,
      accessEnabled,
      openReports,
      resolvedReports,
      countryBars,
      trends,
      weeklyActivity,
      accessRate,
      verificationRate,
      activeAccountRate,
      reportResolutionRate,
    };
  }, [state, now]);

  const activeSeries = metrics.trends[metric][range];
  const periodTotal = activeSeries.reduce((sum, p) => sum + p.value, 0);
  const weeklyTotal = metrics.weeklyActivity.reduce((sum, p) => sum + p.value, 0);

  const metricConfig: Record<TrendMetric, { label: string; unit: string; color: string }> = {
    payments: { label: "Memberships", unit: "confirmed", color: "var(--primary)" },
    activity: { label: "Operations", unit: "actions", color: "#38bdf8" },
  };
  const activeMetric = metricConfig[metric];

  return (
    <div className="space-y-6">
      {/* Executive Greeting Header */}
      <section className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-medium text-muted-foreground">
            {greeting.dateLabel || "Find Love Console"}
          </p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-foreground sm:text-[28px]">
            {greeting.salutation}, {firstName}
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Visual summary of Find Love memberships, verification pipeline, tier mix, and safety standing.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <Link
            href="/find-love/verification"
            className="inline-flex h-10 items-center gap-2 rounded-full bg-primary px-4 text-xs font-semibold text-primary-foreground transition-opacity hover:opacity-90"
          >
            <BadgeCheck className="h-3.5 w-3.5" aria-hidden />
            <span>Review Verifications</span>
          </Link>
          <Link
            href="/find-love/users"
            className="glass-panel inline-flex h-10 items-center gap-1.5 rounded-full border px-4 text-xs font-semibold text-foreground transition-colors hover:border-primary/40"
          >
            <span>Manage Members</span>
            <ArrowUpRight className="h-3.5 w-3.5 text-muted-foreground" aria-hidden />
          </Link>
        </div>
      </section>

      {/* Hero 4-Card Glass KPI Strip */}
      <section aria-label="Find Love metrics" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Link
          href="/find-love/users"
          className="glass-panel group relative flex flex-col justify-between overflow-hidden rounded-2xl border border-primary/40 bg-gradient-to-br from-primary/20 via-card/75 to-card/65 p-5 transition-all hover:border-primary/65"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-foreground/90">Total Members</span>
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-primary/30 bg-card/70 text-primary backdrop-blur-md transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5">
              <ArrowUpRight className="h-4 w-4" aria-hidden />
            </span>
          </div>
          <p className="mt-3 text-3xl font-bold tracking-tight tabular-nums text-foreground">
            {fmtNumber(metrics.totalMembers)}
          </p>
          <div className="mt-3 flex items-center gap-2 text-xs">
            <span className="rounded-md bg-primary-soft px-2 py-0.5 font-semibold text-primary">
              {fmtNumber(metrics.accessEnabled)} access enabled
            </span>
            <span className="truncate text-muted-foreground">
              {fmtNumber(metrics.activeAccounts)} active
            </span>
          </div>
        </Link>

        <Link
          href="/find-love/verification"
          className="glass-panel group flex flex-col justify-between rounded-2xl border p-5 transition-colors hover:border-primary/45"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-muted-foreground">Verified Adults (18+)</span>
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-border/80 bg-surface/70 text-foreground/80 transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-primary">
              <ArrowUpRight className="h-4 w-4" aria-hidden />
            </span>
          </div>
          <p className="mt-3 text-3xl font-bold tracking-tight tabular-nums text-foreground">
            {fmtNumber(metrics.verifiedMembers)}
          </p>
          <div className="mt-3 flex items-center gap-2 text-xs text-muted-foreground">
            <span
              className={cn(
                "rounded-md px-2 py-0.5 font-semibold",
                metrics.pendingVerifications > 0
                  ? "bg-warning-soft text-warning"
                  : "bg-success-soft text-success",
              )}
            >
              {fmtNumber(metrics.pendingVerifications)} pending
            </span>
            <span className="truncate">{metrics.verificationRate}% verified</span>
          </div>
        </Link>

        <Link
          href="/find-love/subscriptions"
          className="glass-panel group flex flex-col justify-between rounded-2xl border p-5 transition-colors hover:border-primary/45"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-muted-foreground">Active Memberships</span>
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-border/80 bg-surface/70 text-foreground/80 transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-primary">
              <ArrowUpRight className="h-4 w-4" aria-hidden />
            </span>
          </div>
          <p className="mt-3 text-3xl font-bold tracking-tight tabular-nums text-foreground">
            {fmtNumber(metrics.activeMembershipsCount)}
          </p>
          <div className="mt-3 flex items-center gap-2 text-xs text-muted-foreground">
            <span className="rounded-md bg-primary-soft px-2 py-0.5 font-semibold text-primary">
              {fmtNumber(metrics.activePrivate)} Private VIP
            </span>
            <span className="truncate">{fmtNumber(metrics.activePublic)} Public</span>
          </div>
        </Link>

        <Link
          href="/find-love/safety"
          className="glass-panel group flex flex-col justify-between rounded-2xl border p-5 transition-colors hover:border-primary/45"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-muted-foreground">Safety & Reports</span>
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-border/80 bg-surface/70 text-foreground/80 transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-primary">
              <ArrowUpRight className="h-4 w-4" aria-hidden />
            </span>
          </div>
          <p className="mt-3 text-3xl font-bold tracking-tight tabular-nums text-foreground">
            {fmtNumber(metrics.openReports)}
          </p>
          <div className="mt-3 flex items-center gap-2 text-xs text-muted-foreground">
            <span className="rounded-md bg-success-soft px-2 py-0.5 font-semibold text-success">
              {fmtNumber(metrics.resolvedReports)} resolved
            </span>
            <span className="truncate">open queue</span>
          </div>
        </Link>
      </section>

      {/* Secondary Tier Vitals */}
      <section aria-label="Tier breakdown" className="grid gap-3 sm:grid-cols-3">
        <Link
          href="/find-love/users"
          className="glass-panel flex items-center justify-between gap-3 rounded-2xl border px-4 py-3 transition-colors hover:border-primary/40"
        >
          <div className="flex items-center gap-3">
            <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-primary-soft text-primary">
              <Heart className="h-4 w-4" aria-hidden />
            </span>
            <div className="min-w-0">
              <p className="text-xs text-muted-foreground">Public Tier Members</p>
              <p className="text-sm font-bold tabular-nums text-foreground">
                {fmtNumber(metrics.publicMembers)}
              </p>
            </div>
          </div>
          <ArrowUpRight className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden />
        </Link>

        <Link
          href="/find-love/users"
          className="glass-panel flex items-center justify-between gap-3 rounded-2xl border px-4 py-3 transition-colors hover:border-primary/40"
        >
          <div className="flex items-center gap-3">
            <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-warning-soft text-warning">
              <Crown className="h-4 w-4" aria-hidden />
            </span>
            <div className="min-w-0">
              <p className="text-xs text-muted-foreground">Private VIP Members</p>
              <p className="text-sm font-bold tabular-nums text-foreground">
                {fmtNumber(metrics.privateMembers)}
              </p>
            </div>
          </div>
          <ArrowUpRight className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden />
        </Link>

        <Link
          href="/find-love/settings"
          className="glass-panel flex items-center justify-between gap-3 rounded-2xl border px-4 py-3 transition-colors hover:border-primary/40"
        >
          <div className="flex items-center gap-3">
            <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-success-soft text-success">
              <ShieldCheck className="h-4 w-4" aria-hidden />
            </span>
            <div className="min-w-0">
              <p className="text-xs text-muted-foreground">Verified & Active</p>
              <p className="text-sm font-bold tabular-nums text-foreground">
                {fmtNumber(metrics.accessEnabled)} / {fmtNumber(metrics.totalMembers)}
              </p>
            </div>
          </div>
          <ArrowUpRight className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden />
        </Link>
      </section>

      {/* Primary Visual Row: Interactive Activity Trend + Tier Mix Donut */}
      <section className="grid gap-4 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-5 py-4">
            <div>
              <h2 className="text-[15px] font-semibold tracking-tight text-foreground">
                Membership & Operations Trend
              </h2>
              <p className="mt-0.5 text-xs text-muted-foreground">
                {fmtNumber(periodTotal)} {activeMetric.unit} over the last{" "}
                {range === "7d" ? "7 days" : range === "14d" ? "14 days" : "30 days"} (Kigali time)
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div
                role="tablist"
                aria-label="Select metric"
                className="inline-flex rounded-xl border border-border bg-surface p-0.5"
              >
                {(["payments", "activity"] as TrendMetric[]).map((key) => (
                  <button
                    key={key}
                    type="button"
                    role="tab"
                    aria-selected={metric === key}
                    onClick={() => setMetric(key)}
                    className={cn(
                      "rounded-lg px-2.5 py-1 text-xs font-semibold transition-colors",
                      metric === key
                        ? "bg-card text-foreground shadow-sm"
                        : "text-muted-foreground hover:text-foreground",
                    )}
                  >
                    {metricConfig[key].label}
                  </button>
                ))}
              </div>

              <div
                role="tablist"
                aria-label="Select date range"
                className="inline-flex rounded-xl border border-border bg-surface p-0.5"
              >
                {(["7d", "14d", "30d"] as TrendRange[]).map((key) => (
                  <button
                    key={key}
                    type="button"
                    role="tab"
                    aria-selected={range === key}
                    onClick={() => setRange(key)}
                    className={cn(
                      "rounded-lg px-2 py-1 text-[11px] font-semibold uppercase transition-colors",
                      range === key
                        ? "bg-card text-primary shadow-sm"
                        : "text-muted-foreground hover:text-foreground",
                    )}
                  >
                    {key}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="p-5">
            <AreaTrendChart
              series={activeSeries}
              accentColor={activeMetric.color}
              unitLabel={activeMetric.unit}
              ariaLabel={`Find Love ${activeMetric.label} trend over ${range}`}
            />
          </div>
        </Card>

        <Card>
          <CardHeader
            title="Tier Composition"
            description="Public vs Private VIP membership distribution"
          />
          <div className="p-5">
            <InteractiveDonutChart
              slices={[
                { label: "Public", value: metrics.publicMembers, color: "var(--primary)" },
                { label: "Private VIP", value: metrics.privateMembers, color: "#f5b82e" },
              ]}
              centerLabel="members"
              ariaLabel="Find Love tier distribution"
            />
          </div>
        </Card>
      </section>

      {/* Secondary Visual Row: Country Bar + Verification Pie + Trust Gauge */}
      <section className="grid gap-4 lg:grid-cols-3">
        <Card>
          <CardHeader
            title="Members by Country"
            description="Geographic distribution of Find Love members"
          />
          <div className="p-5">
            <HorizontalBarChart
              items={metrics.countryBars}
              emptyLabel="No member locations recorded yet."
            />
          </div>
        </Card>

        <Card>
          <CardHeader
            title="Verification Status"
            description="Adult identity verification pipeline"
          />
          <div className="p-5">
            <InteractiveDonutChart
              slices={[
                { label: "Verified", value: metrics.verifiedMembers, color: "var(--success)" },
                { label: "Pending", value: metrics.pendingVerifications, color: "#f5b82e" },
                {
                  label: "Resubmission",
                  value: metrics.resubmissionRequired,
                  color: "#38bdf8",
                },
                {
                  label: "Rejected",
                  value: metrics.rejectedVerifications,
                  color: "var(--destructive)",
                },
              ]}
              centerLabel="profiles"
              ariaLabel="Find Love verification statuses"
            />
          </div>
        </Card>

        <Card>
          <CardHeader
            title="Trust & Access Health"
            description="Access readiness, verification & safety resolution"
          />
          <div className="p-5">
            <SemiCircleGauge
              percentage={metrics.accessRate}
              label="Access enabled rate"
              sublabel="Access enabled"
              metrics={[
                {
                  label: "Identity verification rate",
                  value: metrics.verificationRate,
                  color: "var(--success)",
                },
                {
                  label: "Active accounts standing",
                  value: metrics.activeAccountRate,
                  color: "var(--primary)",
                },
                {
                  label: "Safety report resolution",
                  value: metrics.reportResolutionRate,
                  color: "#38bdf8",
                },
              ]}
            />
          </div>
        </Card>
      </section>

      {/* Bottom Row: Weekly Capsule Bar + Recent Find Love Activity */}
      <section className="grid gap-4 xl:grid-cols-3">
        <Card>
          <CardHeader
            title="Weekly Activity"
            description={`${fmtNumber(weeklyTotal)} events across the last 7 days`}
            action={
              <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-primary-soft text-primary">
                <Sparkles className="h-4 w-4" aria-hidden />
              </span>
            }
          />
          <div className="px-5 pb-5">
            <WeeklyCapsuleBarChart
              data={metrics.weeklyActivity}
              unitLabel="events"
              ariaLabel="Find Love daily activity over the last 7 days"
            />
          </div>
        </Card>

        <Card className="xl:col-span-2">
          <CardHeader
            title="Recent Find Love Activity"
            description="Latest verification reviews, membership updates, and safety actions."
            action={
              <Link
                href="/find-love/audit"
                className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline"
              >
                <span>View audit log</span>
                <ArrowUpRight className="h-3.5 w-3.5" aria-hidden />
              </Link>
            }
          />
          {state.audit.length === 0 ? (
            <EmptyState
              title="No activity recorded yet"
              description="Membership updates, verification decisions, and moderation actions appear here."
            />
          ) : (
            <ol className="divide-y divide-border/70">
              {state.audit.slice(0, 5).map((entry) => (
                <li
                  key={entry.id}
                  className="flex items-center justify-between gap-4 px-5 py-3 transition-colors hover:bg-muted/30"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-surface text-primary ring-1 ring-border/70">
                      <Users className="h-3.5 w-3.5" aria-hidden />
                    </span>
                    <div className="min-w-0">
                      <p className="truncate text-[13px] font-semibold text-foreground">
                        {entry.action}{" "}
                        <span className="font-normal text-muted-foreground">· {entry.target}</span>
                      </p>
                      <p className="truncate text-xs text-muted-foreground">
                        {entry.actorName ? `${entry.actorName} · ` : ""}
                        {entry.details || entry.reason}
                      </p>
                    </div>
                  </div>
                  <Badge tone="neutral" className="shrink-0 font-medium">
                    {fmtDateTime(entry.at)}
                  </Badge>
                </li>
              ))}
            </ol>
          )}
        </Card>
      </section>
    </div>
  );
}
