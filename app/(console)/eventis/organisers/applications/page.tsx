import type { Metadata } from "next";

import {
  OrganiserApplicationsView,
  type OrganiserApplicationRow,
  type PosterKind,
} from "@/components/eventis/organiser-applications-view";
import { SectionTabs } from "@/components/shared/section-tabs";
import { ErrorState } from "@/components/ui/states";
import { apiFetch, toResult } from "@/lib/api";
import { USE_MOCK_DATA } from "@/lib/config";
import { loadConsoleAccess } from "@/lib/eventis/console-access";
import { loadOrganiserQueueCounts } from "@/lib/eventis/organiser-counts";
import { indexOrganisationsByOwner, resolveOrganiserKind } from "@/lib/eventis/organiser-kind";
import {
  loadEnrichedUsers,
  loadOrganisations,
  type EnrichedAdminUser,
} from "@/lib/eventis/platform-data";
import { fullName } from "@/lib/format";
import { requireAdmin } from "@/lib/session";

export const metadata: Metadata = { title: "Organiser Applications" };

export default async function ApplicationsPage({
  searchParams,
}: {
  searchParams: Promise<{ type?: string }>;
}) {
  const [{ token }, query] = await Promise.all([requireAdmin(), searchParams]);
  const access = await loadConsoleAccess(token);
  const unrestricted = !access || access.unrestricted;
  const canVerify = unrestricted || Boolean(access?.permissions.includes("organisers:verify"));

  const typeParam = query.type?.toUpperCase();
  const initialType: PosterKind | "ALL" =
    typeParam === "BUSINESS" || typeParam === "INDIVIDUAL" ? typeParam : "ALL";

  const [result, users, organisations, verificationsRes, queueCounts] = await Promise.all([
    toResult(async () => {
      const items: OrganiserApplicationRow[] = [];
      let total = 0;
      for (let page = 1; page <= 10; page += 1) {
        const res = await apiFetch<{ items: OrganiserApplicationRow[]; total: number }>(
          "/admin/organiser-applications",
          {
            token,
            query: { page, limit: 100 },
          },
        );
        items.push(...res.items);
        total = res.total;
        if (items.length >= total || res.items.length === 0) break;
      }
      return { items, total };
    }),
    loadEnrichedUsers(token),
    loadOrganisations(token),
    !USE_MOCK_DATA && canVerify
      ? toResult(() =>
          apiFetch<{ items: { organisationId?: string }[]; total: number }>(
            "/admin/business-verifications",
            { token, query: { page: 1, limit: 100 } },
          ),
        )
      : Promise.resolve(null),
    USE_MOCK_DATA
      ? Promise.resolve({ pendingApplications: 0, pendingRenewals: 0 })
      : loadOrganiserQueueCounts(token),
  ]);

  if (!result.ok) return <ErrorState message={result.error} />;

  const usersById = new Map<string, EnrichedAdminUser>();
  if (users.ok) {
    for (const u of users.data) usersById.set(u.id, u);
  }

  const orgsByOwner = indexOrganisationsByOwner(organisations.ok ? organisations.data : []);
  const businessVerifiedOrgIds = new Set(
    (verificationsRes?.ok ? verificationsRes.data.items : [])
      .map((v) => v.organisationId)
      .filter((id): id is string => Boolean(id)),
  );

  const hydratedItems: OrganiserApplicationRow[] = result.data.items
    .filter((item) => item.status !== "APPROVED")
    .map((item) => {
      const u = item.user?.id ? usersById.get(item.user.id) : undefined;
      const ownedOrgs = u ? orgsByOwner.get(u.id) ?? [] : [];
      const hasBusinessFiling = ownedOrgs.some((o) => businessVerifiedOrgIds.has(o.id));

      const resolvedKind: PosterKind =
        item.posterKind === "BUSINESS" ||
        item.user?.posterKind === "BUSINESS" ||
        hasBusinessFiling
          ? "BUSINESS"
          : u
            ? resolveOrganiserKind(u, orgsByOwner)
            : "INDIVIDUAL";

      return {
        ...item,
        posterKind: resolvedKind,
        user: item.user
          ? {
              ...item.user,
              displayName: item.user.displayName?.trim() || (u ? fullName(u) : null),
              email: item.user.email || u?.email || null,
              phone: item.user.phone || u?.phone || null,
              avatarUrl: u?.avatarUrl ?? null,
              joinedAt: u?.createdAt ?? null,
              posterKind: resolvedKind,
            }
          : null,
      };
    });

  return (
    <div className="space-y-6">
      <SectionTabs
        ariaLabel="Organisers sections"
        tabs={[
          { label: "Organisers", href: "/eventis/organisers" },
          {
            label: "Applications",
            href: "/eventis/organisers/applications",
            count: queueCounts.pendingApplications,
            highlight: true,
          },
          {
            label: "Renewals",
            href: "/eventis/organisers/renewals",
            count: queueCounts.pendingRenewals,
            highlight: true,
          },
        ]}
      />
      <OrganiserApplicationsView items={hydratedItems} initialType={initialType} />
    </div>
  );
}
