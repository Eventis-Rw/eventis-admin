import type { Metadata } from "next";

import { PayoutRateSettingsCard } from "@/components/live/payout-rate-settings-card";
import { PlatformFeeSettingsCard } from "@/components/live/platform-fee-settings-card";
import { WithdrawalSettingsCard } from "@/components/live/withdrawal-settings-card";
import { WithdrawalsTable } from "@/components/live/withdrawals-table";
import { ErrorState } from "@/components/ui/states";
import { USE_MOCK_DATA } from "@/lib/config";
import { loadWithdrawalSettings, loadWithdrawalsPage } from "@/lib/live/withdrawals-data";
import { requirePermission } from "@/lib/session";

export const metadata: Metadata = {
  title: "Withdrawals",
  description: "Creator cash-out requests awaiting approval, and every Paypack cash-out already sent.",
};

export default async function LiveWithdrawalsPage() {
  const { token } = await requirePermission("live:withdrawals:manage");

  if (USE_MOCK_DATA) {
    return (
      <div className="space-y-6">
        <Header />
        <p className="text-sm text-muted-foreground">Withdrawals are driven by the live API and are available in API mode.</p>
      </div>
    );
  }

  const [page, settings] = await Promise.all([loadWithdrawalsPage(token), loadWithdrawalSettings(token)]);
  if (!page.ok) return <ErrorState title="Could not load withdrawals" message={page.error} />;
  if (!settings.ok) return <ErrorState title="Could not load withdrawal settings" message={settings.error} />;

  return (
    <div className="space-y-6">
      <Header />
      <WithdrawalSettingsCard initial={settings.data} />
      <PayoutRateSettingsCard initial={settings.data} />
      <PlatformFeeSettingsCard initial={settings.data} />
      <WithdrawalsTable initialPage={page.data} />
    </div>
  );
}

function Header() {
  return (
    <div className="border-b border-border pb-4">
      <h1 className="text-xl font-bold tracking-tight text-foreground sm:text-2xl">Withdrawals</h1>
      <p className="mt-1 text-sm text-muted-foreground">
        Any user can cash out their own live gift earnings — never their purchased coin balance — on their own
        Mobile Money number, as long as it meets the minimum below. Every request needs your approval before any
        money moves — approving sends a real Paypack cash-out immediately. Cross-check the Paypack ref against{" "}
        <a
          href="https://payments.paypack.rw/merchant/transactions"
          target="_blank"
          rel="noreferrer"
          className="underline underline-offset-2"
        >
          the Paypack merchant dashboard
        </a>{" "}
        to verify a payout end to end.
      </p>
    </div>
  );
}
