import type { Metadata } from "next";

import type { CategoryBar, SeriesPoint } from "@/components/eventis/overview-charts";
import {
  OverviewDashboard,
  type OverviewDashboardData,
} from "@/components/eventis/overview-dashboard";
import { loadConsoleAccess } from "@/lib/eventis/console-access";
import { loadEvents } from "@/lib/eventis/data";
import { indexOrganisationsByOwner, resolveOrganiserKind } from "@/lib/eventis/organiser-kind";
import {
  loadAdminBookings,
  loadAdminLiveRooms,
  loadAdminStories,
  loadEnrichedUsers,
  loadOrganisations,
  loadPlatformActivity,
} from "@/lib/eventis/platform-data";
import { fullName } from "@/lib/format";
import { requireAdmin } from "@/lib/session";

export const metadata: Metadata = { title: "Dashboard" };

const DAY_MS = 86_400_000;
const KIGALI_OFFSET_MS = 2 * 3_600_000;
const SHORT_DAYS = ["S", "M", "T", "W", "T", "F", "S"];
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

function buildDailySeries(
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

function buildCategoryBars(categories: (string | null)[]): CategoryBar[] {
  const palette = ["var(--primary)", "var(--success)", "#38bdf8", "#a855f7", "#ff1f6b", "#9ca3af"];
  const counts = new Map<string, number>();
  for (const raw of categories) {
    const label = raw?.trim() || "Uncategorized";
    counts.set(label, (counts.get(label) ?? 0) + 1);
  }
  const sorted = [...counts.entries()].sort((a, b) => b[1] - a[1]);
  const top = sorted.slice(0, 5);
  const rest = sorted.slice(5).reduce((sum, [, value]) => sum + value, 0);
  if (rest > 0) top.push(["Other", rest]);
  return top.map(([label, value], index) => ({
    label,
    value,
    color: palette[index % palette.length],
  }));
}

function currentTimestamp(): number {
  return Date.now();
}

export default async function OverviewPage() {
  const { user, token } = await requireAdmin();
  const access = await loadConsoleAccess(token);
  const unrestricted = !access || access.unrestricted;
  const has = (perm: string) =>
    unrestricted || Boolean(access?.permissions.includes(perm as never));

  const [users, events, organisations, bookings, stories, liveRooms, activity] = await Promise.all([
    has("users:read")
      ? loadEnrichedUsers(token)
      : { ok: false as const, error: "Your role does not include user metrics." },
    has("events:read")
      ? loadEvents(token)
      : { ok: false as const, error: "Your role does not include event metrics." },
    has("users:read") ? loadOrganisations(token) : Promise.resolve(null),
    has("bookings:read") ? loadAdminBookings(token) : Promise.resolve(null),
    has("stories:manage") ? loadAdminStories(token) : Promise.resolve(null),
    has("live:rooms:manage") ? loadAdminLiveRooms(token) : Promise.resolve(null),
    has("activity:read") ? loadPlatformActivity(token, { limit: 15 }) : Promise.resolve(null),
  ]);

  const nowMs = currentTimestamp();
  const rawUserList = users.ok ? users.data : [];
  const userList = rawUserList.filter((u) => u.accountType !== "LOVE");
  const orgsByOwner = indexOrganisationsByOwner(organisations?.ok ? organisations.data : []);
  const eventList = events.ok ? events.data.items : [];
  const bookingOrders = bookings?.ok ? bookings.data.orders : [];
  const recentFeed = (activity?.ok ? activity.data : []).filter((item) => {
    const text = `${item.action} ${item.target} ${item.detail}`.toLowerCase();
    return !text.includes("findlove") && !text.includes("find love");
  });

  const activeUsers = userList.filter((u) => u.status === "ACTIVE").length;
  const organisers = userList.filter((u) => u.accountType === "POSTER");
  const businessOrgs = organisers.filter(
    (u) => resolveOrganiserKind(u, orgsByOwner) === "BUSINESS",
  ).length;
  const individualHosts = organisers.length - businessOrgs;
  const scannerStaff = userList.filter((u) => u.isScannerStaff).length;
  const standardUsers = Math.max(0, userList.length - organisers.length - scannerStaff);

  const publishedEvents = eventList.filter((e) => e.status === "published").length;
  const draftEvents = eventList.filter((e) => e.status === "draft").length;
  const cancelledEvents = eventList.filter((e) => e.status === "cancelled").length;
  const totalEventViews = eventList.reduce((sum, e) => sum + (e.views_count || 0), 0);

  const userDates = userList.map((u) => u.createdAt);
  const eventDates = eventList.map((e) => e.created_at);
  const bookingDates = bookingOrders.map((o) => o.createdAt);

  const weeklyRegistrations = buildDailySeries(userDates, 7, nowMs, "weekday");
  const newUsers7d = weeklyRegistrations.reduce((sum, point) => sum + point.value, 0);

  const totalOrders = bookings?.ok ? bookings.data.summary.totalOrders : null;
  const confirmedOrders = bookings?.ok ? bookings.data.summary.confirmedOrders : 0;
  const totalPasses = bookings?.ok ? bookings.data.summary.totalPasses : 0;
  const checkedInPasses = bookings?.ok ? bookings.data.summary.checkedInPasses : 0;

  const activeAccountRate =
    userList.length > 0 ? Math.round((activeUsers / userList.length) * 100) : 0;
  const eventPublishRate =
    eventList.length > 0 ? Math.round((publishedEvents / eventList.length) * 100) : 0;
  const bookingConfirmRate =
    totalOrders && totalOrders > 0 ? Math.round((confirmedOrders / totalOrders) * 100) : 0;
  const ticketCheckInRate =
    totalPasses > 0 ? Math.round((checkedInPasses / totalPasses) * 100) : 0;

  const errors: { title: string; message: string }[] = [];
  if (!users.ok) errors.push({ title: "User metrics unavailable", message: users.error });
  if (!events.ok) errors.push({ title: "Event metrics unavailable", message: events.error });

  const adminName =
    user.displayName ??
    fullName({ firstName: null, lastName: null, displayName: null, phone: user.phone });

  const dashboardData: OverviewDashboardData = {
    adminName,
    errors,
    kpis: {
      totalUsers: users.ok ? userList.length : null,
      activeUsers,
      newUsers7d,
      totalOrganisers: users.ok ? organisers.length : null,
      individualHosts,
      businessOrgs,
      totalEvents: events.ok ? events.data.total : null,
      publishedEvents,
      draftEvents,
      cancelledEvents,
      totalEventViews,
      totalOrders,
      checkedInPasses,
      totalPasses,
      confirmedOrders,
    },
    vitals: {
      activeStories: stories?.ok ? stories.data.summary.active : null,
      storyViews: stories?.ok ? stories.data.summary.totalViews : 0,
      liveRoomsCount: liveRooms?.ok ? liveRooms.data.liveRooms.length : null,
      liveCapacity: liveRooms?.ok ? liveRooms.data.capacity : 0,
    },
    trends: {
      registrations: {
        "7d": buildDailySeries(userDates, 7, nowMs),
        "14d": buildDailySeries(userDates, 14, nowMs),
        "30d": buildDailySeries(userDates, 30, nowMs),
      },
      events: {
        "7d": buildDailySeries(eventDates, 7, nowMs),
        "14d": buildDailySeries(eventDates, 14, nowMs),
        "30d": buildDailySeries(eventDates, 30, nowMs),
      },
      bookings: {
        "7d": buildDailySeries(bookingDates, 7, nowMs),
        "14d": buildDailySeries(bookingDates, 14, nowMs),
        "30d": buildDailySeries(bookingDates, 30, nowMs),
      },
    },
    weeklyRegistrations,
    userBreakdown: [
      { label: "Attendees", value: standardUsers, color: "var(--primary)" },
      { label: "Business organisers", value: businessOrgs, color: "var(--success)" },
      { label: "Individual hosts", value: individualHosts, color: "#38bdf8" },
      ...(scannerStaff > 0
        ? [{ label: "Scanner staff", value: scannerStaff, color: "#a855f7" }]
        : []),
    ],
    eventStatusBreakdown: [
      { label: "Published", value: publishedEvents, color: "var(--success)" },
      { label: "Draft", value: draftEvents, color: "var(--primary)" },
      { label: "Cancelled", value: cancelledEvents, color: "var(--destructive)" },
    ],
    eventCategories: buildCategoryBars(eventList.map((e) => e.category)),
    health: {
      activeAccountRate,
      eventPublishRate,
      bookingConfirmRate,
      ticketCheckInRate,
    },
    recentActivity: recentFeed.map((item) => ({
      id: item.id,
      action: item.action,
      target: item.target,
      actorName: item.actorName,
      detail: item.detail,
      at: item.at,
    })),
  };

  return <OverviewDashboard data={dashboardData} />;
}
