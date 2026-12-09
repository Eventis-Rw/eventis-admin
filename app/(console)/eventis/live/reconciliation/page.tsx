import type { Metadata } from "next";

import { ReconciliationTable } from "@/components/live/reconciliation-table";
import { ErrorState } from "@/components/ui/states";
import { USE_MOCK_DATA } from "@/lib/config";
import { loadReconciliationPage } from "@/lib/live/reconciliation-data";
import { requirePermission } from "@/lib/session";

export const metadata: Metadata = {
  title: "Payment Reconciliation",
  description: "Verify stuck Live coin purchases against Paypack and reconcile them safely.",
};

export default async function LiveReconciliationPage() {
  const { token } = await requirePermission("live:reconciliation:manage");

  if (USE_MOCK_DATA) {
    return (
      <div className="space-y-6">
        <Header />
        <p className="text-sm text-muted-foreground">Reconciliation is driven by the live API and is available in API mode.</p>
      </div>
    );
  }

  const page = await loadReconciliationPage(token);
  if (!page.ok) return <ErrorState title="Could not load reconciliation data" message={page.error} />;

  return (
    <div className="space-y-6">
      <Header />
      <ReconciliationTable initialPage={page.data} />
    </div>
  );
}

function Header() {
  return (
    <div className="border-b border-border pb-4">
      <h1 className="text-xl font-bold tracking-tight text-foreground sm:text-2xl">Payment Reconciliation</h1>
      <p className="mt-1 text-sm text-muted-foreground">
        A purchase stuck as &quot;Pending&quot; here even though Paypack reports it successful usually means our own
        webhook processing missed it — recheck it against Paypack&apos;s live API and reconcile it safely; the credited
        amount always comes from the purchase itself, never from anything entered here.
      </p>
    </div>
  );
}
