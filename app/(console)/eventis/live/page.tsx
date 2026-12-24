import type { Metadata } from "next";

import { LiveControlCenter } from "@/components/eventis/live-control-center";
import { ErrorState } from "@/components/ui/states";
import { loadConsoleAccess } from "@/lib/eventis/console-access";
import { loadAdminLiveRooms } from "@/lib/eventis/platform-data";
import { requireAdmin } from "@/lib/session";

export const metadata: Metadata = { title: "Live Control Center" };

export default async function LiveControlCenterPage() {
  const { token } = await requireAdmin();
  const [rooms, access] = await Promise.all([
    loadAdminLiveRooms(token),
    loadConsoleAccess(token),
  ]);

  if (!rooms.ok) return <ErrorState message={rooms.error} />;

  const unrestricted = !access || access.unrestricted;
  const canManageSettings = unrestricted || Boolean(access?.permissions.includes("settings:manage"));
  const canManageRooms = unrestricted || Boolean(access?.permissions.includes("live:rooms:manage"));

  return (
    <LiveControlCenter
      data={rooms.data}
      canManageSettings={canManageSettings}
      canManageRooms={canManageRooms}
    />
  );
}
