import type { Metadata } from "next";

import { OrganiserPlans } from "@/components/eventis/organiser-plans";
import { ErrorState } from "@/components/ui/states";
import { apiFetch, toResult } from "@/lib/api";
import { USE_MOCK_DATA } from "@/lib/config";
import type { LiveOrganiserCatalog } from "@/lib/eventis/organiser-catalog-actions";
import { requireAdmin } from "@/lib/session";

export const metadata: Metadata = { title: "Plans & pricing" };

export default async function OrganiserPlansPage() {
  const { token } = await requireAdmin();
  if (USE_MOCK_DATA) return <OrganiserPlans />;

  const res = await toResult(() =>
    apiFetch<LiveOrganiserCatalog>("/admin/organiser-catalog", { token }),
  );
  if (!res.ok) return <ErrorState message={res.error} />;

  return <OrganiserPlans initialCatalog={res.data} />;
}
