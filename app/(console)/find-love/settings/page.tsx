import type { Metadata } from "next";

import { FindLoveSettingsWorkspace } from "@/components/find-love/settings-workspace";
import { ErrorState } from "@/components/ui/states";
import { apiFetch, toResult } from "@/lib/api";
import { USE_MOCK_DATA } from "@/lib/config";
import type { LiveMembershipSnapshot } from "@/lib/find-love/membership-actions";
import { seedMembershipDemo } from "@/lib/find-love/membership-demo";
import { requireAdmin } from "@/lib/session";

export const metadata: Metadata = {
  title: "Settings — Find Love",
  description:
    "Manage Find Love membership connection rules and administrative audit log.",
};

export default async function FindLoveSettingsPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string }>;
}) {
  const [{ token }, params] = await Promise.all([requireAdmin(), searchParams]);
  const initialTab = params.tab === "audit" ? "audit" : "rules";

  if (USE_MOCK_DATA) {
    return (
      <FindLoveSettingsWorkspace
        initialDemo={seedMembershipDemo()}
        initialTab={initialTab}
        live={false}
      />
    );
  }

  const snapshotRes = await toResult(() =>
    apiFetch<LiveMembershipSnapshot>("/admin/findlove-workspace", { token }),
  );

  if (!snapshotRes.ok) {
    return (
      <ErrorState
        title="Could not load Find Love settings"
        message={snapshotRes.error}
      />
    );
  }

  return (
    <FindLoveSettingsWorkspace
      initialSnapshot={snapshotRes.data}
      initialTab={initialTab}
      live
    />
  );
}
