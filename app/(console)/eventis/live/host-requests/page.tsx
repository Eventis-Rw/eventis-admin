import type { Metadata } from "next";

import { HostRequestsTable } from "@/components/live/host-requests-table";
import { ErrorState } from "@/components/ui/states";
import { USE_MOCK_DATA } from "@/lib/config";
import { loadHostRequestsPage } from "@/lib/live/host-requests-data";
import { requirePermission } from "@/lib/session";

export const metadata: Metadata = {
  title: "Go-live requests",
  description: "Review and decide requests from users asking for Live hosting access.",
};

export default async function LiveHostRequestsPage() {
  const { token } = await requirePermission("live:host-requests:manage");

  if (USE_MOCK_DATA) {
    return (
      <div className="space-y-6">
        <Header />
        <p className="text-sm text-muted-foreground">
          Go-live requests are driven by the live API and are available in API mode.
        </p>
      </div>
    );
  }

  const page = await loadHostRequestsPage(token);
  if (!page.ok) return <ErrorState title="Could not load go-live requests" message={page.error} />;

  return (
    <div className="space-y-6">
      <Header />
      <HostRequestsTable initialPage={page.data} />
    </div>
  );
}

function Header() {
  return (
    <div className="border-b border-border pb-4">
      <h1 className="text-xl font-bold tracking-tight text-foreground sm:text-2xl">Go-live requests</h1>
      <p className="mt-1 text-sm text-muted-foreground">
        Users who don&apos;t meet the automatic hosting rule (verified organisation, or a 7-day verified account with a
        published event and 500 views) can ask for manual approval. Approving bypasses the automatic rule; revoking
        removes that bypass.
      </p>
    </div>
  );
}
