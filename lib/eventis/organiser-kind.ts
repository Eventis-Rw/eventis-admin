import type { AdminOrganisationRow, EnrichedAdminUser } from "@/lib/eventis/platform-data";

export type ResolvedOrganiserKind = "BUSINESS" | "INDIVIDUAL";

/**
 * Resolves the true stored organiser classification from the backend record.
 * Checks owner.posterKind first so admin updates to User.posterKind take effect
 * immediately even before Organisation.businessType is backfilled on older servers.
 */
export function resolveOrganisationKind(
  org: Pick<AdminOrganisationRow, "businessType" | "owner">,
): ResolvedOrganiserKind {
  if (org.owner.posterKind === "BUSINESS") return "BUSINESS";
  const raw = org.businessType?.trim().toUpperCase();
  if (raw && raw !== "INDIVIDUAL") return "BUSINESS";
  return "INDIVIDUAL";
}

export function indexOrganisationsByOwner(
  organisations: AdminOrganisationRow[],
): Map<string, AdminOrganisationRow[]> {
  const map = new Map<string, AdminOrganisationRow[]>();
  for (const org of organisations) {
    const existing = map.get(org.owner.id);
    if (existing) existing.push(org);
    else map.set(org.owner.id, [org]);
  }
  return map;
}

export function resolveOrganiserKind(
  user: EnrichedAdminUser,
  orgsByOwner: Map<string, AdminOrganisationRow[]>,
): ResolvedOrganiserKind {
  if (user.posterKind === "BUSINESS") return "BUSINESS";
  const owned = orgsByOwner.get(user.id) ?? [];
  if (owned.some((org) => resolveOrganisationKind(org) === "BUSINESS")) {
    return "BUSINESS";
  }
  return "INDIVIDUAL";
}
