import type { Metadata } from "next";

import { SafetySupportWorkspace } from "@/components/find-love/safety-support-workspace";
import { ErrorState } from "@/components/ui/states";
import { apiFetch, toResult } from "@/lib/api";
import { USE_MOCK_DATA } from "@/lib/config";
import type { LiveMembershipSnapshot } from "@/lib/find-love/membership-actions";
import { seedMembershipDemo } from "@/lib/find-love/membership-demo";
import { getFindLoveStore } from "@/lib/find-love/store";
import type { SupportTicket } from "@/lib/find-love/types";
import { requireAdmin } from "@/lib/session";

export const metadata: Metadata = {
  title: "Safety & support — Find Love",
  description:
    "Review safety reports, enforce account restrictions, and manage member support tickets.",
};

export default async function FindLoveSafetyPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string }>;
}) {
  const [{ token }, params] = await Promise.all([requireAdmin(), searchParams]);
  const initialTab = params.tab === "support" ? "support" : "reports";

  if (USE_MOCK_DATA) {
    return (
      <SafetySupportWorkspace
        initialDemo={seedMembershipDemo()}
        initialTickets={getFindLoveStore().tickets}
        initialTab={initialTab}
        live={false}
      />
    );
  }

  const [snapshotRes, ticketsRes] = await Promise.all([
    toResult(() =>
      apiFetch<LiveMembershipSnapshot>("/admin/findlove-workspace", { token }),
    ),
    toResult(() =>
      apiFetch<SupportTicket[]>("/admin/findlove/support", { token }),
    ),
  ]);

  if (!snapshotRes.ok && !ticketsRes.ok) {
    return (
      <ErrorState
        title="Could not load safety and support"
        message={snapshotRes.error}
      />
    );
  }

  return (
    <SafetySupportWorkspace
      initialSnapshot={snapshotRes.ok ? snapshotRes.data : undefined}
      initialTickets={ticketsRes.ok ? ticketsRes.data : []}
      initialTab={initialTab}
      live
    />
  );
}
