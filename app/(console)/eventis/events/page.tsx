import type { Metadata } from "next";
import { redirect } from "next/navigation";

import {
  EventsTable,
  type EventMetricsMap,
  type OrganiserInfo,
} from "@/components/eventis/events-table";
import { ErrorState } from "@/components/ui/states";
import { loadConsoleAccess } from "@/lib/eventis/console-access";
import { loadEvents, loadUsers } from "@/lib/eventis/data";
import { loadAdminBookings } from "@/lib/eventis/platform-data";
import { fullName } from "@/lib/format";
import { requireAdmin } from "@/lib/session";

export const metadata: Metadata = { title: "Events" };

export default async function EventsPage({
  searchParams,
}: {
  searchParams: Promise<{ event?: string }>;
}) {
  const [{ token }, resolvedParams] = await Promise.all([requireAdmin(), searchParams]);
  if (resolvedParams.event) {
    redirect(`/eventis/events/${encodeURIComponent(resolvedParams.event)}`);
  }

  const access = await loadConsoleAccess(token);
  const unrestricted = !access || access.unrestricted;
  const canReadBookings =
    unrestricted || Boolean(access?.permissions.includes("bookings:read"));

  const [events, users, bookings] = await Promise.all([
    loadEvents(token),
    loadUsers(token),
    canReadBookings ? loadAdminBookings(token) : Promise.resolve(null),
  ]);

  if (!events.ok) return <ErrorState message={events.error} />;

  const organisers: Record<string, OrganiserInfo> = {};
  if (users.ok) {
    for (const user of users.data) {
      organisers[user.id] = {
        id: user.id,
        name: user.organizationName ?? fullName(user),
        phone: user.phone,
        email: user.email,
        avatarUrl: user.avatarUrl,
        suspended: user.status === "INACTIVE",
      };
    }
  }

  const eventMetrics: EventMetricsMap = {};
  if (bookings?.ok) {
    for (const order of bookings.data.orders) {
      const current = eventMetrics[order.eventId] ?? {
        orders: 0,
        confirmedOrders: 0,
        passes: 0,
        checkedIn: 0,
      };
      current.orders += 1;
      if (order.status === "CONFIRMED") {
        current.confirmedOrders += 1;
      }
      current.passes += order.tickets.length || order.quantity || 0;
      current.checkedIn += order.tickets.filter((t) => t.status === "CHECKED_IN").length;
      eventMetrics[order.eventId] = current;
    }
  }

  const canManage = unrestricted || Boolean(access?.permissions.includes("events:manage"));

  return (
    <div className="space-y-4">
      {!users.ok ? (
        <ErrorState title="Organiser details unavailable" message={users.error} />
      ) : null}
      <EventsTable
        events={events.data.items}
        organisers={organisers}
        eventMetrics={eventMetrics}
        bookingsAvailable={Boolean(bookings?.ok)}
        canManage={canManage}
        truncatedTotal={events.data.truncated ? events.data.total : undefined}
      />
    </div>
  );
}
