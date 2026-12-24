import type { Metadata } from "next";

import { BookingsTable } from "@/components/eventis/bookings-table";
import { ErrorState } from "@/components/ui/states";
import { loadConsoleAccess } from "@/lib/eventis/console-access";
import { loadAdminBookings } from "@/lib/eventis/platform-data";
import { requireAdmin } from "@/lib/session";

export const metadata: Metadata = { title: "Bookings, tickets & gates" };

export default async function BookingsPage() {
  const { token } = await requireAdmin();
  const [data, access] = await Promise.all([
    loadAdminBookings(token),
    loadConsoleAccess(token),
  ]);

  if (!data.ok) return <ErrorState message={data.error} />;

  const canManage = !access || access.unrestricted || access.permissions.includes("bookings:manage");

  return <BookingsTable payload={data.data} canManage={canManage} />;
}
