import type { Metadata } from "next";

import { AutomaticPaymentsTable } from "@/components/automatic-payments/automatic-payments-table";
import { ErrorState } from "@/components/ui/states";
import { loadAutomaticPaymentsBatch } from "@/lib/automatic-payments/data";
import { USE_MOCK_DATA } from "@/lib/config";
import { requirePermission } from "@/lib/session";

export const metadata: Metadata = {
  title: "Automatic Payments",
  description: "Read-only view of Eventis organiser plan payments made automatically via Paypack.",
};

export default async function EventisAutomaticPaymentsPage() {
  const { token } = await requirePermission("payments:subscriptions:manage");

  if (USE_MOCK_DATA) {
    return (
      <div className="space-y-6">
        <Header />
        <p className="text-sm text-muted-foreground">
          Automatic payments are driven by the live API and are available in API mode.
        </p>
      </div>
    );
  }

  const batch = await loadAutomaticPaymentsBatch(token, "organiser");
  if (!batch.ok) return <ErrorState title="Could not load automatic payments" message={batch.error} />;

  return (
    <div className="space-y-6">
      <Header />
      <AutomaticPaymentsTable platform="organiser" initialBatch={batch.data} />
    </div>
  );
}

function Header() {
  return (
    <div className="border-b border-border pb-4">
      <h1 className="text-xl font-bold tracking-tight text-foreground sm:text-2xl">Automatic Payments</h1>
      <p className="mt-1 text-sm text-muted-foreground">
        Organiser plan purchases paid automatically via Paypack Mobile Money — confirmed by a verified webhook, no
        admin approval involved. Read-only; manual (screenshot) submissions are reviewed separately under Manual
        Payments.
      </p>
    </div>
  );
}
