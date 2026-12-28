import type { Metadata } from "next";

import { ActivityMonitor } from "@/components/eventis/activity-monitor";
import { ErrorState } from "@/components/ui/states";
import { loadPlatformActivity } from "@/lib/eventis/platform-data";
import { requireAdmin } from "@/lib/session";

export const metadata: Metadata = { title: "Activity" };

export default async function ActivityPage({
  searchParams,
}: {
  searchParams: Promise<{ userId?: string; category?: string }>;
}) {
  const [{ token }, query] = await Promise.all([requireAdmin(), searchParams]);
  const activity = await loadPlatformActivity(token, {
    ...(query.userId ? { userId: query.userId } : {}),
    ...(query.category ? { category: query.category } : {}),
    limit: 200,
  });

  if (!activity.ok) return <ErrorState message={activity.error} />;

  const eventisItems = activity.data.filter((item) => {
    const text = `${item.category} ${item.action} ${item.target} ${item.detail}`.toLowerCase();
    return !text.includes("findlove") && !text.includes("find love");
  });

  return (
    <ActivityMonitor
      items={eventisItems}
      filteredUserId={query.userId}
      initialCategory={query.category}
    />
  );
}
