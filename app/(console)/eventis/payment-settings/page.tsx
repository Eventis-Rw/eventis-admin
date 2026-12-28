import type { Metadata } from "next";
import { AlertTriangle } from "lucide-react";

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
  title: "Payment Settings",
  description:
    "Configure checkout mode, Mobile Money receiving accounts, and Paypack integration for Eventis organisers.",
};

export default async function EventisPaymentSettingsPage() {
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
      ? loadManualPaymentMethods(token, "organiser")
      : Promise.resolve(null),
  ]);

  if (modesRes && !modesRes.ok && (!methodsRes || !methodsRes.ok)) {
    return <ErrorState title="Could not load payment settings" message={modesRes.error} />;
  }

  const organiserMode = modesRes?.ok
    ? modesRes.data.find((item) => item.platform === "organiser") ?? null
    : null;

  return (
    <div className="space-y-4">
      <div
        role="note"
        className="flex items-center justify-center gap-2 rounded-lg border border-warning/30 bg-warning-soft px-4 py-2.5 text-center text-sm font-semibold text-warning"
      >
        <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden />
        <span>Need more explanation</span>
      </div>
      <PaymentSettingsWorkspace
        modeSetting={organiserMode}
        paypackStatus={paypackRes?.ok ? paypackRes.data : null}
        methods={methodsRes?.ok ? methodsRes.data : []}
        canManageMode={canManageMode}
        canManageMethods={canManageMethods}
      />
    </div>
  );
}
