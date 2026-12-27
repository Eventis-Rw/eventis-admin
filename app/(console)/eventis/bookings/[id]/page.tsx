import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { BookingDetailView } from "@/components/eventis/booking-detail-view";
import type { HydratedBookingOrder } from "@/components/eventis/bookings-table";
import { ErrorState } from "@/components/ui/states";
import { loadConsoleAccess } from "@/lib/eventis/console-access";
import { loadUsers } from "@/lib/eventis/data";
import { loadAdminBookings } from "@/lib/eventis/platform-data";
import { fullName } from "@/lib/format";
import { requireAdmin } from "@/lib/session";
import type { AdminUser } from "@/types";

export const metadata: Metadata = { title: "Booking Overview" };

function resolvePersonName(
  userId: string,
  existingName: string | null | undefined,
  usersById: Map<string, AdminUser>,
): string {
  const cleaned = existingName?.trim();
  if (cleaned && cleaned.toLowerCase() !== "user" && cleaned.toLowerCase() !== "unknown") {
    return cleaned;
  }
  const u = usersById.get(userId);
  if (u) return fullName(u);
  return cleaned || "Eventis Member";
}

export default async function BookingDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const [{ token }, { id }] = await Promise.all([requireAdmin(), params]);
  const [bookings, users, access] = await Promise.all([
    loadAdminBookings(token),
    loadUsers(token),
    loadConsoleAccess(token),
  ]);

  if (!bookings.ok) return <ErrorState message={bookings.error} />;

  const rawOrder = bookings.data.orders.find((o) => o.id === id);
  if (!rawOrder) notFound();

  const usersById = new Map<string, AdminUser>();
  if (users.ok) {
    for (const u of users.data) usersById.set(u.id, u);
  }

  const buyer = usersById.get(rawOrder.userId);
  const order: HydratedBookingOrder = {
    ...rawOrder,
    userName: resolvePersonName(rawOrder.userId, rawOrder.userName, usersById),
    userAvatarUrl: buyer?.avatarUrl ?? null,
  };

  const passCodes = new Set(order.tickets.map((t) => t.code));
  const orderCheckIns = bookings.data.recentCheckIns.filter(
    (log) =>
      log.eventId === order.eventId &&
      log.ticketCode !== null &&
      passCodes.has(log.ticketCode),
  );

  const siblingOrders = bookings.data.orders
    .filter((o) => o.userId === order.userId && o.id !== order.id)
    .slice(0, 5)
    .map((o) => ({
      ...o,
      userName: resolvePersonName(o.userId, o.userName, usersById),
      userAvatarUrl: buyer?.avatarUrl ?? null,
    }));

  const canManage =
    !access || access.unrestricted || access.permissions.includes("bookings:manage");

  return (
    <BookingDetailView
      order={order}
      checkIns={orderCheckIns}
      siblingOrders={siblingOrders}
      canManage={canManage}
    />
  );
}
