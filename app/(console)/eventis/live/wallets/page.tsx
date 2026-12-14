import type { Metadata } from "next";

import { WalletsTable } from "@/components/live/wallets-table";
import { ErrorState } from "@/components/ui/states";
import { USE_MOCK_DATA } from "@/lib/config";
import { loadWalletsPage } from "@/lib/live/wallets-data";
import { requirePermission } from "@/lib/session";

export const metadata: Metadata = {
  title: "Coin wallets",
  description: "Read-only view of member coin balances.",
};

export default async function LiveWalletsPage() {
  const { token } = await requirePermission("live:wallets:read");

  if (USE_MOCK_DATA) {
    return (
      <div className="space-y-6">
        <Header />
        <p className="text-sm text-muted-foreground">Wallets are driven by the live API and are available in API mode.</p>
      </div>
    );
  }

  const page = await loadWalletsPage(token);
  if (!page.ok) return <ErrorState title="Could not load wallets" message={page.error} />;

  return (
    <div className="space-y-6">
      <Header />
      <WalletsTable initialPage={page.data} />
    </div>
  );
}

function Header() {
  return (
    <div className="border-b border-border pb-4">
      <h1 className="text-xl font-bold tracking-tight text-foreground sm:text-2xl">Coin wallets</h1>
      <p className="mt-1 text-sm text-muted-foreground">
        Read-only. Balances are credited automatically by confirmed Paypack coin purchases — see Coin purchases for the transaction trail.
      </p>
    </div>
  );
}
