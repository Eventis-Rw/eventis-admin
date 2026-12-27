import type { Metadata } from "next";

import { BookingsTable, type HydratedBookingsPayload } from "@/components/eventis/bookings-table";
import { ErrorState } from "@/components/ui/states";
import { loadConsoleAccess } from "@/lib/eventis/console-access";
import { loadUsers } from "@/lib/eventis/data";
import { loadAdminBookings } from "@/lib/eventis/platform-data";
import { fullName } from "@/lib/format";
import { requireAdmin } from "@/lib/session";
import type { AdminUser } from "@/types";

export const metadata: Metadata = { title: "Bookings" };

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

export default async function BookingsPage() {
  const { token } = await requireAdmin();
  const [data, users, access] = await Promise.all([
    loadAdminBookings(token),
    loadUsers(token),
    loadConsoleAccess(token),
  ]);

  if (!data.ok) return <ErrorState message={data.error} />;

  const usersById = new Map<string, AdminUser>();
  if (users.ok) {
    for (const u of users.data) usersById.set(u.id, u);
  }

  const hydrated: HydratedBookingsPayload = {
    ...data.data,
    orders: data.data.orders.map((order) => {
      const u = usersById.get(order.userId);
      return {
        ...order,
        userName: resolvePersonName(order.userId, order.userName, usersById),
        userAvatarUrl: u?.avatarUrl ?? null,
      };
    }),
  };

  const canManage =
    !access || access.unrestricted || access.permissions.includes("bookings:manage");

  return <BookingsTable payload={hydrated} canManage={canManage} />;
}
