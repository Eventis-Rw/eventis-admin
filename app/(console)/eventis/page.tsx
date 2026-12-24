import type { Metadata } from "next";
import {
  Activity,
  Building2,
  CalendarDays,
  Radio,
  Sparkles,
  Ticket,
  UserCheck,
  Users,
} from "lucide-react";
import Link from "next/link";

import { BarChart, DonutChart, dailyCounts } from "@/components/shared/charts";
import { StatCard } from "@/components/shared/stat-card";
import { Badge } from "@/components/ui/badge";
import { Card, CardHeader } from "@/components/ui/card";
import { EmptyState, ErrorState } from "@/components/ui/states";
import { loadConsoleAccess } from "@/lib/eventis/console-access";
import { loadEvents } from "@/lib/eventis/data";
import {
  loadAdminBookings,
  loadAdminLiveRooms,
  loadAdminStories,
  loadEnrichedUsers,
  loadPlatformActivity,
} from "@/lib/eventis/platform-data";
import { fmtDateTime, fmtNumber } from "@/lib/format";
import { requireAdmin } from "@/lib/session";

export const metadata: Metadata = { title: "Overview" };

export default async function OverviewPage() {
  const { token } = await requireAdmin();
  const access = await loadConsoleAccess(token);
  const unrestricted = !access || access.unrestricted;
  const has = (perm: string) =>
    unrestricted || Boolean(access?.permissions.includes(perm as never));

  const [users, events, bookings, stories, liveRooms, activity] = await Promise.all([
    has("users:read")
      ? loadEnrichedUsers(token)
      : { ok: false as const, error: "Your role does not include user metrics." },
    has("events:read")
      ? loadEvents(token)
      : { ok: false as const, error: "Your role does not include event metrics." },
    has("bookings:read") ? loadAdminBookings(token) : Promise.resolve(null),
    has("stories:manage") ? loadAdminStories(token) : Promise.resolve(null),
    has("live:rooms:manage") ? loadAdminLiveRooms(token) : Promise.resolve(null),
    has("activity:read") ? loadPlatformActivity(token, { limit: 15 }) : Promise.resolve(null),
  ]);

  const userList = users.ok ? users.data : [];
  const eventList = events.ok ? events.data.items : [];

  const active = userList.filter((user) => user.status === "ACTIVE").length;
  const suspended = userList.length - active;
  const organisers = userList.filter((user) => user.accountType === "POSTER");
  const individualHosts = organisers.filter((u) => u.posterKind === "INDIVIDUAL").length;
  const businessOrgs = organisers.length - individualHosts;
  const published = eventList.filter((event) => event.status === "published").length;
  const draft = eventList.filter((event) => event.status === "draft").length;
  const cancelled = eventList.filter((event) => event.status === "cancelled").length;

  const recentFeed = activity?.ok ? activity.data : [];

  return (
    <div className="space-y-6">
      {!users.ok ? <ErrorState title="User metrics unavailable" message={users.error} /> : null}
      {!events.ok ? <ErrorState title="Event metrics unavailable" message={events.error} /> : null}

      <section aria-label="Key metrics" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Total users"
          value={users.ok ? fmtNumber(userList.length) : "—"}
          icon={Users}
          hint={users.ok ? `${fmtNumber(active)} active · ${fmtNumber(suspended)} inactive` : undefined}
          href="/eventis/users"
        />
        <StatCard
          label="Hosts & Organisers"
          value={users.ok ? fmtNumber(organisers.length) : "—"}
          icon={Building2}
          hint={users.ok ? `${individualHosts} individual · ${businessOrgs} business` : undefined}
          href="/eventis/organisers"
        />
        <StatCard
          label="Events"
          value={events.ok ? fmtNumber(events.data.total) : "—"}
          icon={CalendarDays}
          hint={events.ok ? `${published} published · ${draft} draft · ${cancelled} cancelled` : undefined}
          href="/eventis/events"
        />
        <StatCard
          label="Bookings & Tickets"
          value={bookings?.ok ? fmtNumber(bookings.data.summary.totalOrders) : "—"}
          icon={Ticket}
          tone="success"
          hint={
            bookings?.ok
              ? `${fmtNumber(Number(bookings.data.summary.totalRevenueMinor))} ${bookings.data.summary.currency} · ${bookings.data.summary.checkedInPasses} checked in`
              : undefined
          }
          href="/eventis/bookings"
        />
        <StatCard
          label="Active Stories (24h)"
          value={stories?.ok ? fmtNumber(stories.data.summary.active) : "—"}
          icon={Sparkles}
          hint={stories?.ok ? `${fmtNumber(stories.data.summary.totalViews)} views across ${stories.data.summary.total} stories` : undefined}
          href="/eventis/stories"
        />
        <StatCard
          label="Active Live Rooms"
          value={liveRooms?.ok ? `${liveRooms.data.liveRooms.length} / ${liveRooms.data.capacity}` : "—"}
          icon={Radio}
          tone={liveRooms?.ok && liveRooms.data.liveRooms.length > 0 ? "success" : "neutral"}
          hint={
            liveRooms?.ok
              ? `Coins ${liveRooms.data.config.coinsEnabled ? "ON" : "OFF"} · Gifts ${liveRooms.data.config.giftsEnabled ? "ON" : "OFF"}`
              : undefined
          }
          href="/eventis/live"
        />
        <StatCard
          label="Active Accounts"
          value={users.ok ? fmtNumber(active) : "—"}
          icon={UserCheck}
          tone="success"
          hint="Accounts in good standing"
          href="/eventis/users"
        />
        <StatCard
          label="Live Activity Feed"
          value={recentFeed.length ? `${recentFeed.length}+ recent` : "Live"}
          icon={Activity}
          hint="All mobile & admin actions"
          href="/eventis/activity"
        />
      </section>

      <section className="grid gap-4 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <CardHeader
            title="New registrations"
            description="Accounts created per day, last 14 days (Kigali time)"
          />
          <div className="p-5">
            {users.ok ? (
              <BarChart
                data={dailyCounts(
                  userList.map((user) => user.createdAt),
                  14,
                )}
                ariaLabel="Registrations per day for the last 14 days"
              />
            ) : (
              <EmptyState title="No data" />
            )}
          </div>
        </Card>
        <Card>
          <CardHeader title="Account status" description="Users by standing" />
          <div className="p-5">
            <DonutChart
              ariaLabel="Active versus suspended accounts"
              centerLabel="users"
              slices={[
                { label: "Active", value: active, color: "var(--success)" },
                { label: "Inactive / Suspended", value: suspended, color: "var(--destructive)" },
              ]}
            />
          </div>
        </Card>
      </section>

      <section className="grid gap-4 xl:grid-cols-3">
        <Card>
          <CardHeader title="Events by status" description="All events, including drafts" />
          <div className="p-5">
            <DonutChart
              ariaLabel="Events by status"
              centerLabel="events"
              slices={[
                { label: "Published", value: published, color: "var(--success)" },
                { label: "Draft", value: draft, color: "var(--accent)" },
                { label: "Cancelled", value: cancelled, color: "var(--destructive)" },
              ]}
            />
          </div>
        </Card>

        <Card className="xl:col-span-2">
          <CardHeader
            title="Live platform activity"
            description="Every recent mobile & admin action across registrations, bookings, check-ins, stories, live, chat, and payments."
            action={
              <Link
                href="/eventis/activity"
                className="text-xs font-semibold text-primary hover:underline"
              >
                Open full Activity Monitor →
              </Link>
            }
          />
          {recentFeed.length === 0 ? (
            <EmptyState
              title="No activity yet"
              description="Registrations, bookings, stories, live broadcasts, and moderation actions appear here."
            />
          ) : (
            <ol className="divide-y divide-border">
              {recentFeed.slice(0, 10).map((item) => (
                <li
                  key={item.id}
                  className="flex items-start justify-between gap-4 px-5 py-3"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium">
                      {item.action}{" "}
                      <span className="font-normal text-muted-foreground">· {item.target}</span>
                    </p>
                    <p className="truncate text-xs text-muted-foreground">
                      {item.actorName} · {item.detail}
                    </p>
                  </div>
                  <Badge tone="neutral" className="shrink-0 font-medium">
                    {fmtDateTime(item.at)}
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
