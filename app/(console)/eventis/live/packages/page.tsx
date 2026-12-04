import type { Metadata } from "next";

import { PackagesTable } from "@/components/live/packages-table";
import { ErrorState } from "@/components/ui/states";
import { USE_MOCK_DATA } from "@/lib/config";
import { loadCoinPackages } from "@/lib/live/catalog-data";
import { requirePermission } from "@/lib/session";

export const metadata: Metadata = {
  title: "Coin packages",
  description: "Manage the coin packages members can buy in the Live recharge screen.",
};

export default async function LiveCoinPackagesPage() {
  const { token } = await requirePermission("live:catalog:manage");

  if (USE_MOCK_DATA) {
    return (
      <div className="space-y-6">
        <Header />
        <p className="text-sm text-muted-foreground">
          Coin packages are driven by the live API and are available in API mode.
        </p>
      </div>
    );
  }

  const result = await loadCoinPackages(token);
  if (!result.ok) return <ErrorState title="Could not load coin packages" message={result.error} />;

  return (
    <div className="space-y-6">
      <Header />
      <PackagesTable initialItems={result.data} />
    </div>
  );
}

function Header() {
  return (
    <div className="border-b border-border pb-4">
      <h1 className="text-xl font-bold tracking-tight text-foreground sm:text-2xl">Coin packages</h1>
      <p className="mt-1 text-sm text-muted-foreground">
        Changes here are visible to members on their next load of the Live recharge screen. Coin purchases are not
        live yet — members see these packages but cannot buy until that feature ships.
      </p>
    </div>
  );
}
