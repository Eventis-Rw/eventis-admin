import type { Metadata } from "next";

import { AccountDeletionsView } from "@/components/eventis/account-deletions-view";
import { Card } from "@/components/ui/card";
import { EmptyState, ErrorState } from "@/components/ui/states";
import { USE_MOCK_DATA } from "@/lib/config";
import { loadAccountDeletions } from "@/lib/eventis/data";
import { requireAdmin } from "@/lib/session";

export const metadata: Metadata = { title: "Account deletions" };

function currentTimestamp(): number {
  return Date.now();
}

export default async function AccountDeletionsPage() {
  const { token } = await requireAdmin();

  if (USE_MOCK_DATA) {
    return (
      <div className="space-y-6">
        <h1 className="text-2xl font-bold tracking-tight text-foreground">Account deletions</h1>
        <Card className="p-8">
          <EmptyState
            title="Live data required"
            description="Account deletion tracking is available when connected to the Eventis API."
          />
        </Card>
      </div>
    );
  }

  const result = await loadAccountDeletions(token);
  if (!result.ok) {
    return <ErrorState title="Could not load account deletions" message={result.error} />;
  }

  return <AccountDeletionsView data={result.data} nowMs={currentTimestamp()} />;
}
