"use client";

import { useMemo, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  ArrowUpRight,
  BadgeCheck,
  Globe,
  RefreshCw,
} from "lucide-react";

import { EventStatusBadge } from "@/components/eventis/events-table";
import { OrganiserPaymentsCard } from "@/components/eventis/organiser-payments-card";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardHeader } from "@/components/ui/card";
import { resolveOrganisationKind } from "@/lib/eventis/organiser-kind";
import type {
  AdminOrganisationRow,
  AdminStoriesPayload,
  UserOverview,
} from "@/lib/eventis/platform-data";
import type { AdminPaymentItem } from "@/lib/automatic-payments/types";
import { fmtDate, fmtDateTime, fmtNumber } from "@/lib/format";
import type { ManualPaymentAdmin } from "@/lib/manual-payments/types";
import { cn } from "@/lib/utils";
import type { AdminEvent } from "@/types";

const RECENT_LIMIT = 5;

function formatLabel(raw: string): string {
  return raw
    .replace(/_/g, " ")
    .toLowerCase()
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

function subscriptionHeadline(
  sub: UserOverview["organiserSubscriptions"][number] | null,
  daysLeft: number | null,
): { text: string; toneClass: string; meta: string } {
  if (!sub) {
    return {
      text: "No active plan",
      toneClass: "text-muted-foreground",
      meta: "Not subscribed",
    };
  }
  const isActive = sub.status === "ACTIVE";
  if (daysLeft !== null) {
    if (!isActive || daysLeft < 0) {
      const ago = Math.abs(daysLeft);
      return {
        text: ago > 0 ? `Expired ${ago}d ago` : "Expired",
        toneClass: "text-destructive",
        meta: `${sub.planName}${sub.expiresAt ? ` · Ended ${fmtDate(sub.expiresAt)}` : ""}`,
      };
    }
    if (daysLeft === 0) {
      return {
        text: "Expires today",
        toneClass: "text-warning",
        meta: `${sub.planName}${sub.expiresAt ? ` · ${fmtDate(sub.expiresAt)}` : ""}`,
      };
    }
    return {
      text: `${daysLeft} ${daysLeft === 1 ? "day" : "days"} left`,
      toneClass: daysLeft <= 5 ? "text-warning" : "text-foreground",
      meta: `${sub.planName}${sub.expiresAt ? ` · Ends ${fmtDate(sub.expiresAt)}` : ""}`,
    };
  }
  if (sub.postsRemaining !== null) {
    return {
      text: `${fmtNumber(sub.postsRemaining)} ${sub.postsRemaining === 1 ? "post" : "posts"} left`,
      toneClass: sub.postsRemaining > 0 && isActive ? "text-foreground" : "text-destructive",
      meta: sub.planName,
    };
  }
  return {
    text: isActive ? "Active" : formatLabel(sub.status),
    toneClass: isActive ? "text-foreground" : "text-muted-foreground",
    meta: sub.planName,
  };
}

export function OrganisationOverviewPanel({
  organisation,
  ownerAvatarUrl,
  events,
  stories,
  ordersSummary,
  activeSubDaysLeft,
  ownerOverview,
  manualPayments = [],
  automaticPayments = [],
  canManagePayments = false,
}: {
  organisation: AdminOrganisationRow;
  ownerAvatarUrl: string | null;
  events: AdminEvent[];
  stories: AdminStoriesPayload["items"];
  ordersSummary: {
    total: number;
    confirmed: number;
    totalPasses: number;
    checkedInPasses: number;
  };
  activeSubDaysLeft: number | null;
  ownerOverview: UserOverview | null;
  manualPayments?: ManualPaymentAdmin[];
  automaticPayments?: AdminPaymentItem[];
  canManagePayments?: boolean;
}) {
  const router = useRouter();
  const [refreshing, startRefresh] = useTransition();
  const orgKind = resolveOrganisationKind(organisation);

  const [showAllEvents, setShowAllEvents] = useState(false);
  const [showAllStories, setShowAllStories] = useState(false);
  const [showAllSubs, setShowAllSubs] = useState(false);
  const [showAllStaff, setShowAllStaff] = useState(false);

  const isVerified = organisation.verificationStatus !== "REJECTED";

  const stats = useMemo(() => {
    const published = events.filter((e) => e.status === "published").length;
    const totalEventViews = events.reduce((sum, e) => sum + (e.views_count || 0), 0);
    const activeStories = stories.filter((s) => !s.isExpired).length;
    const totalStoryViews = stories.reduce((sum, s) => sum + (s.viewsCount || 0), 0);
    return {
      published,
      totalEventViews,
      activeStories,
      totalStoryViews,
      combinedViews: totalEventViews + totalStoryViews,
    };
  }, [events, stories]);

  const subscriptions = ownerOverview?.organiserSubscriptions ?? [];
  const activeSub = subscriptions.find((s) => s.status === "ACTIVE") ?? subscriptions[0] ?? null;
  const subSummary = subscriptionHeadline(activeSub, activeSubDaysLeft);

  const scannerStaff = ownerOverview?.scannerStaff ?? [];
  const visibleEvents = showAllEvents ? events : events.slice(0, RECENT_LIMIT);
  const visibleStories = showAllStories ? stories : stories.slice(0, RECENT_LIMIT);
  const visibleSubs = showAllSubs ? subscriptions : subscriptions.slice(0, RECENT_LIMIT);
  const visibleStaff = showAllStaff ? scannerStaff : scannerStaff.slice(0, RECENT_LIMIT);

  return (
    <div className="space-y-6">
      {/* Minimal Breadcrumb Bar */}
      <div className="flex items-center justify-between gap-3">
        <Link
          href="/eventis/organisers"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden /> Organisers
        </Link>

        <Button
          variant="secondary"
          size="sm"
          onClick={() => startRefresh(() => router.refresh())}
          disabled={refreshing}
        >
          <RefreshCw className={cn("h-3.5 w-3.5", refreshing && "animate-spin")} />
          Refresh
        </Button>
      </div>

      {/* Clean Identity Header + Flat Operational Strip */}
      <Card className="overflow-hidden">
        <div className="flex flex-col gap-5 p-6 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-4">
            <Avatar
              name={organisation.name}
              src={organisation.logoUrl}
              fallbackSrc={ownerAvatarUrl}
              className="h-14 w-14 shrink-0 text-base ring-1 ring-border"
            />
            <div className="min-w-0 space-y-1">
              <div className="flex items-center gap-2">
                <h1 className="truncate text-2xl font-bold tracking-tight text-foreground">
                  {organisation.name}
                </h1>
                {isVerified ? (
                  <BadgeCheck className="h-5 w-5 shrink-0 text-primary" aria-label="Verified" />
                ) : null}
              </div>
              <p className="text-xs text-muted-foreground">
                {orgKind === "BUSINESS" ? "Organisation" : "Individual Host"}
                {organisation.location ? ` · ${organisation.location}` : ""}
                {` · Joined ${fmtDateTime(organisation.createdAt)}`}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <Link
              href={`/eventis/users/${organisation.owner.id}`}
              className="inline-flex items-center gap-2.5 rounded-xl border border-border bg-surface/60 px-3 py-2 text-left transition-colors hover:border-primary/45"
            >
              <Avatar
                name={organisation.owner.name}
                src={ownerAvatarUrl}
                fallbackSrc={organisation.logoUrl}
                className="h-7 w-7"
              />
              <div className="leading-tight">
                <span className="block max-w-[160px] truncate text-xs font-semibold text-foreground">
                  {organisation.owner.name}
                </span>
                <span className="block text-[11px] text-muted-foreground">Owner account</span>
              </div>
              <ArrowUpRight className="h-3.5 w-3.5 text-muted-foreground" aria-hidden />
            </Link>
          </div>
        </div>

        {/* Clean Hairline Metrics Strip — No Boxed Sub-Cards, No Decorative Icons */}
        <div className="grid grid-cols-2 divide-y divide-border border-t border-border sm:grid-cols-5 sm:divide-x sm:divide-y-0">
          <div className="px-5 py-4">
            <p className="text-[11px] font-medium text-muted-foreground">Subscription</p>
            <p className={cn("mt-1 text-base font-semibold tabular-nums", subSummary.toneClass)}>
              {subSummary.text}
            </p>
            <p className="mt-0.5 truncate text-[11px] text-muted-foreground">{subSummary.meta}</p>
          </div>

          <div className="px-5 py-4">
            <p className="text-[11px] font-medium text-muted-foreground">Events</p>
            <p className="mt-1 text-base font-semibold tabular-nums text-foreground">
              {fmtNumber(Math.max(organisation.eventsCount, events.length))}
            </p>
            <p className="mt-0.5 text-[11px] text-muted-foreground">
              {fmtNumber(stats.published)} published
            </p>
          </div>

          <div className="px-5 py-4">
            <p className="text-[11px] font-medium text-muted-foreground">Stories</p>
            <p className="mt-1 text-base font-semibold tabular-nums text-foreground">
              {fmtNumber(Math.max(organisation.storiesCount, stories.length))}
            </p>
            <p className="mt-0.5 text-[11px] text-muted-foreground">
              {fmtNumber(stats.activeStories)} active now
            </p>
          </div>

          <div className="px-5 py-4">
            <p className="text-[11px] font-medium text-muted-foreground">Ticket Bookings</p>
            <p className="mt-1 text-base font-semibold tabular-nums text-foreground">
              {fmtNumber(ordersSummary.total)}
            </p>
            <p className="mt-0.5 text-[11px] text-muted-foreground">
              {fmtNumber(ordersSummary.confirmed)} confirmed ·{" "}
              {fmtNumber(ordersSummary.checkedInPasses)}/{fmtNumber(ordersSummary.totalPasses)} in
            </p>
          </div>

          <div className="col-span-2 px-5 py-4 sm:col-span-1">
            <p className="text-[11px] font-medium text-muted-foreground">Audience Reach</p>
            <p className="mt-1 text-base font-semibold tabular-nums text-foreground">
              {fmtNumber(stats.combinedViews)}
            </p>
            <p className="mt-0.5 text-[11px] text-muted-foreground">
              {fmtNumber(stats.totalEventViews)} event · {fmtNumber(stats.totalStoryViews)} story
            </p>
          </div>
        </div>
      </Card>

      {/* Core Information Grid: Profile & Owner Contact + Subscriptions & Staff */}
      <div className="grid gap-6 lg:grid-cols-12">
        <Card className="lg:col-span-7">
          <CardHeader title="Organiser Profile & Contact" />
          <div className="divide-y divide-border/70 px-5 text-sm">
            <div className="grid gap-4 py-4 sm:grid-cols-2">
              <div>
                <p className="text-xs text-muted-foreground">Workspace name</p>
                <p className="mt-1 font-semibold text-foreground">{organisation.name}</p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground">Account type</p>
                <p className="mt-1 font-semibold text-foreground">
                  {orgKind === "BUSINESS" ? "Organisation" : "Individual Host"}
                </p>
              </div>
            </div>

            <div className="grid gap-4 py-4 sm:grid-cols-2">
              <div>
                <p className="text-xs text-muted-foreground">Owner email</p>
                <p className="mt-1 font-medium text-foreground">
                  {organisation.owner.email || "—"}
                </p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground">Owner phone</p>
                <p className="mt-1 font-medium text-foreground">
                  {organisation.owner.phone || "—"}
                </p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground">Location</p>
                <p className="mt-1 font-medium text-foreground">
                  {organisation.location || "—"}
                </p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground">Activities</p>
                <p className="mt-1 font-medium text-foreground">
                  {organisation.activities || "—"}
                </p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground">Account status</p>
                <p className="mt-1 font-medium text-foreground">
                  {formatLabel(ownerOverview?.user.status ?? organisation.owner.status)}
                  {ownerOverview?.activeSessions
                    ? ` · ${ownerOverview.activeSessions} active session${ownerOverview.activeSessions === 1 ? "" : "s"}`
                    : ""}
                </p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground">Last active</p>
                <p className="mt-1 font-medium text-foreground">
                  {ownerOverview?.user.lastSeenAt
                    ? fmtDateTime(ownerOverview.user.lastSeenAt)
                    : "Never"}
                </p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground">Team size</p>
                <p className="mt-1 font-medium text-foreground">
                  {fmtNumber(organisation.membersCount)} member
                  {organisation.membersCount === 1 ? "" : "s"}
                </p>
              </div>
              {organisation.website ? (
                <div>
                  <p className="text-xs text-muted-foreground">Website</p>
                  <a
                    href={
                      /^https?:\/\//i.test(organisation.website)
                        ? organisation.website
                        : `https://${organisation.website}`
                    }
                    target="_blank"
                    rel="noreferrer"
                    className="mt-1 inline-flex items-center gap-1 font-medium text-primary hover:underline"
                  >
                    <Globe className="h-3.5 w-3.5" aria-hidden />
                    {organisation.website}
                  </a>
                </div>
              ) : null}
            </div>

            {organisation.description ? (
              <div className="py-4">
                <p className="text-xs text-muted-foreground">About</p>
                <p className="mt-1.5 text-sm leading-relaxed text-foreground">
                  {organisation.description}
                </p>
              </div>
            ) : null}
          </div>
        </Card>

        {/* Right Column: Subscription History & Gate Scanner Staff */}
        <div className="space-y-6 lg:col-span-5">
          <Card>
            <CardHeader
              title={`Subscriptions (${fmtNumber(subscriptions.length)})`}
              action={
                subscriptions.length > RECENT_LIMIT ? (
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => setShowAllSubs((prev) => !prev)}
                  >
                    {showAllSubs ? "Show less" : `View all (${subscriptions.length})`}
                  </Button>
                ) : null
              }
            />
            {visibleSubs.length === 0 ? (
              <p className="p-5 text-xs text-muted-foreground">
                No subscription history recorded yet.
              </p>
            ) : (
              <ul className="divide-y divide-border">
                {visibleSubs.map((sub) => (
                  <li key={sub.id} className="flex items-center justify-between gap-3 px-5 py-3">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-foreground">
                        {sub.planName}
                      </p>
                      <p className="mt-0.5 text-xs text-muted-foreground">
                        {formatLabel(sub.interval)}
                        {sub.startsAt ? ` · ${fmtDate(sub.startsAt)}` : ""}
                        {sub.expiresAt ? ` → ${fmtDate(sub.expiresAt)}` : ""}
                        {sub.postsRemaining !== null
                          ? ` · ${sub.postsRemaining} posts left`
                          : ""}
                      </p>
                    </div>
                    <Badge tone={sub.status === "ACTIVE" ? "success" : "neutral"} dot>
                      {formatLabel(sub.status)}
                    </Badge>
                  </li>
                ))}
              </ul>
            )}
          </Card>

          <Card>
            <CardHeader
              title={`Gate Scanner Staff (${fmtNumber(scannerStaff.length)})`}
              action={
                scannerStaff.length > RECENT_LIMIT ? (
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => setShowAllStaff((prev) => !prev)}
                  >
                    {showAllStaff ? "Show less" : `View all (${scannerStaff.length})`}
                  </Button>
                ) : null
              }
            />
            {visibleStaff.length === 0 ? (
              <p className="p-5 text-xs text-muted-foreground">
                No gate scanner staff invited by this organiser.
              </p>
            ) : (
              <ul className="divide-y divide-border">
                {visibleStaff.map((staff) => (
                  <li key={staff.id} className="flex items-center justify-between gap-3 px-5 py-3">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-foreground">{staff.name}</p>
                      <p className="mt-0.5 truncate text-xs text-muted-foreground">
                        {staff.email} · {fmtNumber(staff.scansCount)} scans
                      </p>
                    </div>
                    <Badge tone={staff.status === "ACTIVE" ? "success" : "neutral"} dot>
                      {formatLabel(staff.status)}
                    </Badge>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
      </div>

      {/* Plan Payments (Manual & Automatic) */}
      <OrganiserPaymentsCard
        payments={manualPayments}
        automaticPayments={automaticPayments}
        canManage={canManagePayments}
      />

      {/* Recent Events & Recent Stories (capped at 5 with View all) */}
      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader
            title={`Recent Events (${fmtNumber(events.length)})`}
            action={
              events.length > RECENT_LIMIT ? (
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => setShowAllEvents((prev) => !prev)}
                >
                  {showAllEvents ? "Show less" : `View all (${events.length})`}
                </Button>
              ) : null
            }
          />
          {visibleEvents.length === 0 ? (
            <p className="p-6 text-center text-xs text-muted-foreground">
              No events posted by this organiser yet.
            </p>
          ) : (
            <ul className="divide-y divide-border">
              {visibleEvents.map((ev) => (
                <li key={ev.id} className="flex items-center justify-between gap-3 px-5 py-3">
                  <div className="min-w-0">
                    <Link
                      href={`/eventis/events/${ev.id}`}
                      className="block truncate text-sm font-semibold text-foreground hover:text-primary"
                    >
                      {ev.title}
                    </Link>
                    <p className="mt-0.5 text-xs text-muted-foreground">
                      {fmtDate(ev.start_date)} · {fmtNumber(ev.views_count)} views
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <EventStatusBadge status={ev.status} />
                    <Link
                      href={`/eventis/events/${ev.id}`}
                      className="inline-flex items-center gap-1 rounded-lg border border-border bg-surface/65 px-2 py-1 text-xs font-semibold text-foreground hover:border-primary/45 hover:text-primary"
                    >
                      View
                    </Link>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card>
          <CardHeader
            title={`Recent Stories (${fmtNumber(stories.length)})`}
            action={
              stories.length > RECENT_LIMIT ? (
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => setShowAllStories((prev) => !prev)}
                >
                  {showAllStories ? "Show less" : `View all (${stories.length})`}
                </Button>
              ) : null
            }
          />
          {visibleStories.length === 0 ? (
            <p className="p-6 text-center text-xs text-muted-foreground">
              No stories published by this organiser yet.
            </p>
          ) : (
            <ul className="divide-y divide-border">
              {visibleStories.map((st) => (
                <li key={st.id} className="flex items-center justify-between gap-3 px-5 py-3">
                  <div className="min-w-0">
                    <Link
                      href={`/eventis/stories/${st.id}`}
                      className="block truncate text-sm font-semibold text-foreground hover:text-primary"
                    >
                      {st.caption || `${st.mediaType.toUpperCase()} story`}
                    </Link>
                    <p className="mt-0.5 text-xs text-muted-foreground">
                      {fmtDateTime(st.createdAt)} · {fmtNumber(st.viewsCount)} views
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <Badge tone={st.isExpired ? "neutral" : "success"} dot>
                      {st.isExpired ? "Expired" : "Active"}
                    </Badge>
                    <Link
                      href={`/eventis/stories/${st.id}`}
                      className="inline-flex items-center gap-1 rounded-lg border border-border bg-surface/65 px-2 py-1 text-xs font-semibold text-foreground hover:border-primary/45 hover:text-primary"
                    >
                      View
                    </Link>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </div>
  );
}
