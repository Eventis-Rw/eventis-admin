import type { Metadata } from "next";

import { PaymentSettingsWorkspace } from "@/components/eventis/payment-settings-workspace";
import { ErrorState } from "@/components/ui/states";
import { USE_MOCK_DATA } from "@/lib/config";
import { loadConsoleAccess } from "@/lib/eventis/console-access";
import { loadManualPaymentMethods } from "@/lib/manual-payments/data";
import {
  loadPaymentModes,
  loadPaypackSubscriptionsStatus,
} from "@/lib/payment-settings/data";
import { requireAdmin } from "@/lib/session";

export const metadata: Metadata = {
  title: "Payment Settings — Find Love",
  description:
    "Configure checkout mode, Mobile Money receiving accounts, and Paypack integration for Find Love memberships.",
};

export default async function FindLovePaymentSettingsPage() {
  const { token } = await requireAdmin();
  const access = await loadConsoleAccess(token);
  const unrestricted = !access || access.unrestricted;
  const canManageMode =
    unrestricted ||
    Boolean(access?.permissions.includes("payments:subscriptions:manage"));
  const canManageMethods =
    unrestricted || Boolean(access?.permissions.includes("catalog:manage"));

  if (USE_MOCK_DATA) {
    return (
      <PaymentSettingsWorkspace
        platform="findlove"
        modeSetting={null}
        paypackStatus={null}
        methods={[]}
        canManageMode={canManageMode}
        canManageMethods={canManageMethods}
      />
    );
  }

  const [modesRes, paypackRes, methodsRes] = await Promise.all([
    canManageMode ? loadPaymentModes(token) : Promise.resolve(null),
    canManageMode ? loadPaypackSubscriptionsStatus(token) : Promise.resolve(null),
    canManageMethods
      ? loadManualPaymentMethods(token, "findlove")
      : Promise.resolve(null),
  ]);

  if (modesRes && !modesRes.ok && (!methodsRes || !methodsRes.ok)) {
    return (
      <ErrorState
        title="Could not load payment settings"
        message={modesRes.error}
      />
    );
  }

  const findloveMode = modesRes?.ok
    ? modesRes.data.find((item) => item.platform === "findlove") ?? null
    : null;

  return (
    <PaymentSettingsWorkspace
      platform="findlove"
      modeSetting={findloveMode}
      paypackStatus={paypackRes?.ok ? paypackRes.data : null}
      methods={methodsRes?.ok ? methodsRes.data : []}
      canManageMode={canManageMode}
      canManageMethods={canManageMethods}
    />
  );
}
