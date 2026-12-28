import type { Metadata } from "next";

import { NotificationsView } from "@/components/find-love/notifications-view";
import { ErrorState } from "@/components/ui/states";
import { apiFetch, toResult } from "@/lib/api";
import { USE_MOCK_DATA } from "@/lib/config";
import { getFindLoveStore } from "@/lib/find-love/store";
import type { NotificationTemplate } from "@/lib/find-love/types";
import { requireAdmin } from "@/lib/session";

export const metadata: Metadata = {
  title: "Notifications — Find Love",
  description:
    "Manage automated member notification templates and delivery status.",
};

export default async function FindLoveNotificationsPage() {
  const { token } = await requireAdmin();
  const result = USE_MOCK_DATA
    ? {
        ok: true as const,
        data: { templates: getFindLoveStore().notifications, stats: undefined },
      }
    : await toResult(() =>
        apiFetch<{
          templates: NotificationTemplate[];
          stats: { sent: number; deliveryRate: string; reminders: number };
        }>("/admin/findlove/notifications", { token }),
      );
  if (!result.ok) {
    return (
      <ErrorState
        title="Could not load notifications"
        message={result.error}
      />
    );
  }

  return (
    <div className="space-y-6">
      <div className="border-b border-border pb-4">
        <h1 className="text-2xl font-bold tracking-tight text-foreground">
          Notifications
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Review automated templates for verification outcomes, payments, and renewals.
        </p>
      </div>

      <NotificationsView
        templates={result.data.templates}
        stats={result.data.stats}
      />
    </div>
  );
}
