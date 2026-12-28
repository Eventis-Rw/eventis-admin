import type { Metadata } from "next";

import { SearchResultsView } from "@/components/eventis/search-results";
import { runGlobalSearch } from "@/lib/eventis/search";
import { requireAdmin } from "@/lib/session";

export const metadata: Metadata = { title: "Search" };

export default async function SearchPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string }>;
}) {
  const [{ user, token }, params] = await Promise.all([requireAdmin(), searchParams]);
  const query = (params.q ?? "").trim();
  const results = await runGlobalSearch({
    userId: user.id,
    token,
    query,
  });

  return <SearchResultsView results={results} />;
}
