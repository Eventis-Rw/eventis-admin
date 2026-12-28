import type { Metadata } from "next";
import { AlertTriangle } from "lucide-react";

import { InstallmentWorkspace } from "@/components/installments/workspace";
import { ErrorState } from "@/components/ui/states";
import { apiFetch, toResult } from "@/lib/api";
import { USE_MOCK_DATA } from "@/lib/config";
import { loadUsers } from "@/lib/eventis/data";
import type { LiveOrganiserCatalog } from "@/lib/eventis/organiser-catalog-actions";
import { fullName } from "@/lib/format";
import type { LiveInstallmentSnapshot } from "@/lib/installments/actions";
import { businessDate } from "@/lib/installments/engine";
import { requireAdmin } from "@/lib/session";

export const metadata: Metadata = { title: "Installments" };

export default async function InstallmentsPage({
  searchParams,
}: {
  searchParams: Promise<{ product?: string; quantity?: string }>;
}) {
  const [{ token, user }, params] = await Promise.all([requireAdmin(), searchParams]);

  const [users, liveRes, catalogRes] = await Promise.all([
    loadUsers(token),
    USE_MOCK_DATA
      ? Promise.resolve(null)
      : toResult(() =>
          apiFetch<LiveInstallmentSnapshot>("/admin/installment-workspace", { token }),
        ),
    USE_MOCK_DATA
      ? Promise.resolve(null)
      : toResult(() =>
          apiFetch<LiveOrganiserCatalog>("/admin/organiser-catalog", { token }),
        ),
  ]);

  if (!users.ok) return <ErrorState message={users.error} />;
  if (liveRes && !liveRes.ok) return <ErrorState message={liveRes.error} />;
  if (catalogRes && !catalogRes.ok) return <ErrorState message={catalogRes.error} />;

  const customers = users.data
    .filter((u) => u.role === "CUSTOMER")
    .map((u) => ({
      id: u.id,
      name: fullName(u),
      phone: u.phone,
      email: u.email,
    }));

  return (
    <div className="space-y-4">
      <div
        role="note"
        className="flex items-center justify-center gap-2 rounded-lg border border-warning/30 bg-warning-soft px-4 py-2.5 text-center text-sm font-semibold text-warning"
      >
        <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden />
        <span>Need more explanation</span>
      </div>
      <InstallmentWorkspace
        initialSnapshot={liveRes?.ok ? liveRes.data : undefined}
        initialCatalog={catalogRes?.ok ? catalogRes.data : undefined}
        customers={customers}
        actor={user.displayName ?? user.phone}
        today={businessDate(new Date().toISOString())}
        productId={typeof params.product === "string" ? params.product : undefined}
        quantity={Number(params.quantity) || 1}
      />
    </div>
  );
}
