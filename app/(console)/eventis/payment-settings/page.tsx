import type { Metadata } from "next";

import { PaymentModeCard } from "@/components/payment-settings/payment-mode-card";
import { PaypackStatusCard } from "@/components/payment-settings/paypack-status-card";
import { ErrorState } from "@/components/ui/states";
import { USE_MOCK_DATA } from "@/lib/config";
import { loadPaymentModes, loadPaypackSubscriptionsStatus } from "@/lib/payment-settings/data";
import { requirePermission } from "@/lib/session";

export const metadata: Metadata = {
  title: "Payment Settings",
  description: "Choose Manual or Automatic payments for Eventis organiser plans.",
};

export default async function EventisPaymentSettingsPage() {
  const { token } = await requirePermission("payments:subscriptions:manage");

  if (USE_MOCK_DATA) {
    return (
      <div className="space-y-6">
        <Header />
        <p className="text-sm text-muted-foreground">
          Payment settings are driven by the live API and are available in API mode.
        </p>
      </div>
    );
  }

  const [modes, status] = await Promise.all([
    loadPaymentModes(token),
    loadPaypackSubscriptionsStatus(token),
  ]);

  if (!modes.ok) return <ErrorState title="Could not load payment modes" message={modes.error} />;
  if (!status.ok) {
    return <ErrorState title="Could not load the Paypack subscriptions status" message={status.error} />;
  }

  const organiserMode = modes.data.find((item) => item.platform === "organiser");
  if (!organiserMode) {
    return <ErrorState title="Could not load payment modes" message="No setting was returned for organiser." />;
  }

  return (
    <div className="space-y-6">
      <Header />
      <PaymentModeCard platform="organiser" initial={organiserMode} />
      <PaypackStatusCard initial={status.data} />
    </div>
  );
}

function Header() {
  return (
    <div className="border-b border-border pb-4">
      <h1 className="text-xl font-bold tracking-tight text-foreground sm:text-2xl">Payment Settings</h1>
      <p className="mt-1 text-sm text-muted-foreground">
        Switch Eventis organiser plan purchases between the existing manual (screenshot + approval) flow and
        automatic Mobile Money payments via Paypack. Defaults to Manual; switching to Automatic requires the
        subscriptions Paypack application to be configured below.
      </p>
    </div>
  );
}
