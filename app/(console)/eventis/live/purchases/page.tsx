import type { Metadata } from "next";

import { PurchasesTable } from "@/components/live/purchases-table";
import { ErrorState } from "@/components/ui/states";
import { USE_MOCK_DATA } from "@/lib/config";
import { loadPurchasesPage } from "@/lib/live/purchases-data";
import { requirePermission } from "@/lib/session";

export const metadata: Metadata = {
  title: "Coin purchases",
  description: "Every Paypack cash-in attempt for Live coins, with its status and Paypack reference.",
};

export default async function LivePurchasesPage() {
  const { token } = await requirePermission("live:transactions:read");

  if (USE_MOCK_DATA) {
    return (
      <div className="space-y-6">
        <Header />
        <p className="text-sm text-muted-foreground">Purchases are driven by the live API and are available in API mode.</p>
      </div>
    );
  }

  const page = await loadPurchasesPage(token);
  if (!page.ok) return <ErrorState title="Could not load purchases" message={page.error} />;

  return (
    <div className="space-y-6">
      <Header />
      <PurchasesTable initialPage={page.data} />
    </div>
  );
}

function Header() {
  return (
    <div className="border-b border-border pb-4">
      <h1 className="text-xl font-bold tracking-tight text-foreground sm:text-2xl">Coin purchases</h1>
      <p className="mt-1 text-sm text-muted-foreground">
        One row per Paypack cash-in attempt, including failed and expired ones. Cross-check the Paypack ref against{" "}
        <a
          href="https://payments.paypack.rw/merchant/transactions"
          target="_blank"
          rel="noreferrer"
          className="underline underline-offset-2"
        >
          the Paypack merchant dashboard
        </a>{" "}
        to verify a transaction end to end.
      </p>
    </div>
  );
}
