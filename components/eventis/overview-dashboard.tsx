"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  Activity,
  ArrowUpRight,
  Radio,
  Sparkles,
  Ticket,
  TrendingUp,
  Users,
} from "lucide-react";

import {
  AreaTrendChart,
  HorizontalBarChart,
  InteractiveDonutChart,
  SemiCircleGauge,
  WeeklyCapsuleBarChart,
  type CategoryBar,
  type DonutSlice,
  type SeriesPoint,
} from "@/components/eventis/overview-charts";
import { Card, CardHeader } from "@/components/ui/card";
import { EmptyState, ErrorState } from "@/components/ui/states";
import { fmtDateTime, fmtNumber } from "@/lib/format";
import { cn } from "@/lib/utils";

export interface OverviewActivityItem {
  id: string;
  action: string;
  target: string;
  actorName: string;
  detail: string;
  at: string;
}

export interface OverviewDashboardData {
  adminName: string;
  errors: { title: string; message: string }[];
  kpis: {
    totalUsers: number | null;
    activeUsers: number;
    newUsers7d: number;
    totalOrganisers: number | null;
    individualHosts: number;
    businessOrgs: number;
    totalEvents: number | null;
    publishedEvents: number;
    draftEvents: number;
    cancelledEvents: number;
    totalEventViews: number;
    totalOrders: number | null;
    checkedInPasses: number;
    totalPasses: number;
    confirmedOrders: number;
  };
  vitals: {
    activeStories: number | null;
    storyViews: number;
    liveRoomsCount: number | null;
    liveCapacity: number;
  };
  trends: {
    registrations: Record<"7d" | "14d" | "30d", SeriesPoint[]>;
    events: Record<"7d" | "14d" | "30d", SeriesPoint[]>;
    bookings: Record<"7d" | "14d" | "30d", SeriesPoint[]>;
  };
  weeklyRegistrations: SeriesPoint[];
  userBreakdown: DonutSlice[];
  eventStatusBreakdown: DonutSlice[];
  eventCategories: CategoryBar[];
  health: {
    activeAccountRate: number;
    eventPublishRate: number;
    bookingConfirmRate: number;
    ticketCheckInRate: number;
  };
  recentActivity: OverviewActivityItem[];
}

type TrendMetric = "registrations" | "events" | "bookings";
type TrendRange = "7d" | "14d" | "30d";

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

export function OverviewDashboard({ data }: { data: OverviewDashboardData }) {
  const [greeting, setGreeting] = useState<{ salutation: string; dateLabel: string }>({
    salutation: "Welcome back",
    dateLabel: "",
  });
  const [metric, setMetric] = useState<TrendMetric>("registrations");
  const [range, setRange] = useState<TrendRange>("14d");

  useEffect(() => {
    const id = requestAnimationFrame(() => setGreeting(computeGreeting()));
    return () => cancelAnimationFrame(id);
  }, []);

  const firstName = data.adminName.trim().split(/\s+/)[0] || "Admin";
  const activeSeries = data.trends[metric][range];
  const periodTotal = activeSeries.reduce((sum, point) => sum + point.value, 0);

  const metricConfig: Record<
    TrendMetric,
    { label: string; unit: string; color: string }
  > = {
    registrations: { label: "Registrations", unit: "users", color: "var(--primary)" },
    events: { label: "Events", unit: "events", color: "var(--success)" },
    bookings: { label: "Bookings", unit: "orders", color: "#38bdf8" },
  };

  const activeMetric = metricConfig[metric];
  const weeklyTotal = data.weeklyRegistrations.reduce((sum, p) => sum + p.value, 0);

  return (
    <div className="space-y-6">
      {data.errors.map((err) => (
        <ErrorState key={err.title} title={err.title} message={err.message} />
      ))}

      {/* Executive Greeting Header */}
      <section className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-sm font-medium text-muted-foreground">
            {greeting.dateLabel || "Eventis Admin Console"}
          </p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
            {greeting.salutation}, {firstName}
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Real-time overview of registrations, organisers, events, bookings, and live platform health.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <Link
            href="/eventis/activity"
            className="inline-flex h-10 items-center gap-2 rounded-full bg-primary px-4 text-sm font-semibold text-primary-foreground transition-opacity hover:opacity-90"
          >
            <Activity className="h-4 w-4" aria-hidden />
            <span>Live Activity</span>
          </Link>
          <Link
            href="/eventis/events"
            className="inline-flex h-10 items-center gap-1.5 rounded-full border border-border bg-card px-4 text-sm font-semibold text-foreground transition-colors hover:bg-muted"
          >
            <span>Manage Events</span>
            <ArrowUpRight className="h-4 w-4 text-muted-foreground" aria-hidden />
          </Link>
        </div>
      </section>

      {/* Hero 4-Card KPI Strip */}
      <section aria-label="Key metrics" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Link
          href="/eventis/users"
          className="glass-panel group relative flex flex-col justify-between overflow-hidden rounded-2xl border border-primary/40 bg-gradient-to-br from-primary/20 via-card/75 to-card/65 p-5 transition-all hover:border-primary/65"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-sm font-medium text-foreground/90">Total Users</span>
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-primary/30 bg-card/70 text-primary backdrop-blur-md transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5">
              <ArrowUpRight className="h-4 w-4" aria-hidden />
            </span>
          </div>
          <p className="mt-3 text-[34px] font-bold leading-none tracking-tight tabular-nums text-foreground">
            {data.kpis.totalUsers !== null ? fmtNumber(data.kpis.totalUsers) : "—"}
          </p>
          <div className="mt-3.5 flex items-center gap-2 text-sm">
            <span className="inline-flex items-center gap-1 font-semibold tabular-nums text-primary">
              <TrendingUp className="h-3.5 w-3.5" aria-hidden />
              +{fmtNumber(data.kpis.newUsers7d)} this week
            </span>
            <span className="text-muted-foreground/60" aria-hidden>·</span>
            <span className="truncate text-muted-foreground tabular-nums">
              {fmtNumber(data.kpis.activeUsers)} active
            </span>
          </div>
        </Link>

        <Link
          href="/eventis/events"
          className="glass-panel group flex flex-col justify-between rounded-2xl border p-5 transition-colors hover:border-primary/45"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-sm font-medium text-muted-foreground">Total Events</span>
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-border/80 bg-surface/70 text-foreground/80 transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-primary">
              <ArrowUpRight className="h-4 w-4" aria-hidden />
            </span>
          </div>
          <p className="mt-3 text-[34px] font-bold leading-none tracking-tight tabular-nums text-foreground">
            {data.kpis.totalEvents !== null ? fmtNumber(data.kpis.totalEvents) : "—"}
          </p>
          <div className="mt-3.5 flex items-center gap-2 text-sm text-muted-foreground">
            <span className="font-semibold tabular-nums text-success">
              {fmtNumber(data.kpis.publishedEvents)} published
            </span>
            <span className="text-muted-foreground/60" aria-hidden>·</span>
            <span className="truncate tabular-nums">
              {fmtNumber(data.kpis.draftEvents)} draft
            </span>
          </div>
        </Link>

        <Link
          href="/eventis/bookings"
          className="glass-panel group flex flex-col justify-between rounded-2xl border p-5 transition-colors hover:border-primary/45"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-sm font-medium text-muted-foreground">Bookings & Tickets</span>
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-border/80 bg-surface/70 text-foreground/80 transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-primary">
              <ArrowUpRight className="h-4 w-4" aria-hidden />
            </span>
          </div>
          <p className="mt-3 text-[34px] font-bold leading-none tracking-tight tabular-nums text-foreground">
            {data.kpis.totalOrders !== null ? fmtNumber(data.kpis.totalOrders) : "—"}
          </p>
          <div className="mt-3.5 flex items-center gap-2 text-sm text-muted-foreground">
            <span className="font-semibold tabular-nums text-success">
              {fmtNumber(data.kpis.confirmedOrders)} confirmed
            </span>
            <span className="text-muted-foreground/60" aria-hidden>·</span>
            <span className="truncate tabular-nums">
              {fmtNumber(data.kpis.checkedInPasses)} checked in
            </span>
          </div>
        </Link>

        <Link
          href="/eventis/organisers"
          className="glass-panel group flex flex-col justify-between rounded-2xl border p-5 transition-colors hover:border-primary/45"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-sm font-medium text-muted-foreground">Hosts & Organisers</span>
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-border/80 bg-surface/70 text-foreground/80 transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-primary">
              <ArrowUpRight className="h-4 w-4" aria-hidden />
            </span>
          </div>
          <p className="mt-3 text-[34px] font-bold leading-none tracking-tight tabular-nums text-foreground">
            {data.kpis.totalOrganisers !== null ? fmtNumber(data.kpis.totalOrganisers) : "—"}
          </p>
          <div className="mt-3.5 flex items-center gap-2 text-sm text-muted-foreground">
            <span className="font-semibold tabular-nums text-foreground">
              {fmtNumber(data.kpis.businessOrgs)} business
            </span>
            <span className="text-muted-foreground/60" aria-hidden>·</span>
            <span className="truncate tabular-nums">
              {fmtNumber(data.kpis.individualHosts)} individual
            </span>
          </div>
        </Link>
      </section>

      {/* Secondary Live Operational Telemetry Bar */}
      <section aria-label="Live platform vitals" className="grid gap-3 sm:grid-cols-3">
        <Link
          href="/eventis/stories"
          className="glass-panel flex items-center justify-between gap-3 rounded-2xl border px-4 py-3.5 transition-colors hover:border-primary/40"
        >
          <div className="flex items-center gap-3">
            <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-primary-soft text-primary">
              <Sparkles className="h-4 w-4" aria-hidden />
            </span>
            <div className="min-w-0">
              <p className="text-xs font-medium text-muted-foreground">Active Stories (24h)</p>
              <p className="mt-0.5 text-base font-bold tabular-nums text-foreground">
                {data.vitals.activeStories !== null ? fmtNumber(data.vitals.activeStories) : "—"}{" "}
                <span className="text-sm font-normal text-muted-foreground">
                  · {fmtNumber(data.vitals.storyViews)} views
                </span>
              </p>
            </div>
          </div>
          <ArrowUpRight className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden />
        </Link>

        <Link
          href="/eventis/live"
          className="glass-panel flex items-center justify-between gap-3 rounded-2xl border px-4 py-3.5 transition-colors hover:border-primary/40"
        >
          <div className="flex items-center gap-3">
            <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-success-soft text-success">
              <Radio className="h-4 w-4" aria-hidden />
            </span>
            <div className="min-w-0">
              <p className="text-xs font-medium text-muted-foreground">Live Rooms</p>
              <p className="mt-0.5 text-base font-bold tabular-nums text-foreground">
                {data.vitals.liveRoomsCount !== null
                  ? `${data.vitals.liveRoomsCount} active`
                  : "—"}
              </p>
            </div>
          </div>
          <ArrowUpRight className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden />
        </Link>

        <Link
          href="/eventis/events"
          className="glass-panel flex items-center justify-between gap-3 rounded-2xl border px-4 py-3.5 transition-colors hover:border-primary/40"
        >
          <div className="flex items-center gap-3">
            <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-surface/80 text-primary">
              <Ticket className="h-4 w-4" aria-hidden />
            </span>
            <div className="min-w-0">
              <p className="text-xs font-medium text-muted-foreground">Total Event Views</p>
              <p className="mt-0.5 text-base font-bold tabular-nums text-foreground">
                {fmtNumber(data.kpis.totalEventViews)}
              </p>
            </div>
          </div>
          <ArrowUpRight className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden />
        </Link>
      </section>

      {/* Primary Visual Row: Interactive Growth Trend + User Composition Donut */}
      <section className="grid gap-4 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-5 py-4">
            <div>
              <h2 className="text-base font-semibold tracking-tight text-foreground">
                Platform Growth Trend
              </h2>
              <p className="mt-0.5 text-sm text-muted-foreground">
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
                {(["registrations", "events", "bookings"] as TrendMetric[]).map((key) => (
                  <button
                    key={key}
                    type="button"
                    role="tab"
                    aria-selected={metric === key}
                    onClick={() => setMetric(key)}
                    className={cn(
                      "rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors",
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
                      "rounded-lg px-2.5 py-1.5 text-xs font-semibold uppercase transition-colors",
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
              ariaLabel={`${activeMetric.label} trend over ${range}`}
            />
          </div>
        </Card>

        <Card>
          <CardHeader
            title="Audience Composition"
            description="Accounts segmented by platform role"
          />
          <div className="p-5">
            <InteractiveDonutChart
              slices={data.userBreakdown}
              centerLabel="accounts"
              ariaLabel="Accounts by user role"
            />
          </div>
        </Card>
      </section>

      {/* Secondary Visual Row: Category Horizontal Bar + Event Status Pie + Health Gauge */}
      <section className="grid gap-4 lg:grid-cols-3">
        <Card>
          <CardHeader
            title="Events by Category"
            description="Distribution of events across top categories"
          />
          <div className="p-5">
            <HorizontalBarChart
              items={data.eventCategories}
              emptyLabel="No event categories recorded yet."
            />
          </div>
        </Card>

        <Card>
          <CardHeader
            title="Event Status Mix"
            description="Published, draft, and cancelled share"
          />
          <div className="p-5">
            <InteractiveDonutChart
              slices={data.eventStatusBreakdown}
              centerLabel="events"
              ariaLabel="Events by publication status"
            />
          </div>
        </Card>

        <Card>
          <CardHeader
            title="Platform Health"
            description="Active standing, publish rate & ticketing conversion"
          />
          <div className="p-5">
            <SemiCircleGauge
              percentage={data.health.activeAccountRate}
              label="Active account rate"
              sublabel="Active accounts"
              metrics={[
                {
                  label: "Event publish rate",
                  value: data.health.eventPublishRate,
                  color: "var(--success)",
                },
                {
                  label: "Booking confirmation rate",
                  value: data.health.bookingConfirmRate,
                  color: "var(--primary)",
                },
                {
                  label: "Ticket check-in rate",
                  value: data.health.ticketCheckInRate,
                  color: "#38bdf8",
                },
              ]}
            />
          </div>
        </Card>
      </section>

      {/* Bottom Row: Weekly Capsule Bar Chart + Live Platform Activity Stream */}
      <section className="grid gap-4 xl:grid-cols-3">
        <Card>
          <CardHeader
            title="Weekly Signups"
            description={`${fmtNumber(weeklyTotal)} new accounts over the last 7 days`}
            action={
              <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-primary-soft text-primary">
                <Users className="h-4 w-4" aria-hidden />
              </span>
            }
          />
          <div className="px-5 pb-5">
            <WeeklyCapsuleBarChart
              data={data.weeklyRegistrations}
              unitLabel="signups"
              ariaLabel="Daily signups for the last 7 days"
            />
          </div>
        </Card>

        <Card className="xl:col-span-2">
          <CardHeader
            title="Recent Platform Activity"
            description="Latest mobile & admin actions across registrations, events, bookings, stories, and live."
            action={
              <Link
                href="/eventis/activity"
                className="inline-flex items-center gap-1 text-sm font-semibold text-primary hover:underline"
              >
                <span>View all</span>
                <ArrowUpRight className="h-4 w-4" aria-hidden />
              </Link>
            }
          />
          {data.recentActivity.length === 0 ? (
            <EmptyState
              title="No recent activity yet"
              description="Registrations, bookings, stories, live streams, and admin actions appear here in real time."
            />
          ) : (
            <ol className="divide-y divide-border/70">
              {data.recentActivity.slice(0, 5).map((item) => (
                <li
                  key={item.id}
                  className="flex items-center justify-between gap-4 px-5 py-3.5 transition-colors hover:bg-muted/30"
                >
                  <div className="flex min-w-0 items-start gap-3">
                    <span
                      className="mt-2 h-2 w-2 shrink-0 rounded-full bg-primary"
                      aria-hidden
                    />
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-foreground">
                        {item.action}
                        {item.target ? (
                          <span className="font-normal text-muted-foreground">
                            {" "}
                            · {item.target}
                          </span>
                        ) : null}
                      </p>
                      <p className="mt-0.5 truncate text-[13px] text-muted-foreground">
                        <span className="font-medium text-foreground/80">
                          {item.actorName}
                        </span>
                        {item.detail ? ` · ${item.detail}` : ""}
                      </p>
                    </div>
                  </div>
                  <time className="shrink-0 text-xs font-medium tabular-nums text-muted-foreground">
                    {fmtDateTime(item.at)}
                  </time>
                </li>
              ))}
            </ol>
          )}
        </Card>
      </section>
    </div>
  );
}
