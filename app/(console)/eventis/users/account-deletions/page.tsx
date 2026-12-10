import type { Metadata } from "next";

import { AccountDeletionsView } from "@/components/eventis/account-deletions-view";
import { ErrorState } from "@/components/ui/states";
import { USE_MOCK_DATA } from "@/lib/config";
import { loadAccountDeletions } from "@/lib/eventis/data";
import { requireAdmin } from "@/lib/session";

export const metadata: Metadata = { title: "Account deletions" };

export default async function AccountDeletionsPage() {
  const { token } = await requireAdmin();

  if (USE_MOCK_DATA) {
    return (
      <div className="space-y-6">
        <Header />
        <p className="text-sm text-muted-foreground">
          Account deletion tracking is driven by the live API and is available in API mode.
        </p>
      </div>
    );
  }

  const result = await loadAccountDeletions(token);
  if (!result.ok) return <ErrorState title="Could not load account deletions" message={result.error} />;

  return (
    <div className="space-y-6">
      <Header />
      <AccountDeletionsView data={result.data} />
    </div>
  );
}

function Header() {
  return (
    <div className="border-b border-border pb-4">
      <h1 className="text-xl font-bold tracking-tight text-foreground sm:text-2xl">Account deletions</h1>
      <p className="mt-1 text-sm text-muted-foreground">
        Accounts a user has asked to delete have a 30-day recovery window, enforced entirely by the backend.
        Signing back in during that window cancels the deletion automatically. If someone can&apos;t sign in, they
        can submit a &quot;request to reopen&quot; form from a link in their deletion email — those show up below for you
        to review and reactivate manually. After 30 days, a scheduled job permanently anonymizes the account
        with no way back.
      </p>
    </div>
  );
}
