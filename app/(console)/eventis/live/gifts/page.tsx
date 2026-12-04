import type { Metadata } from "next";

import { GiftsTable } from "@/components/live/gifts-table";
import { ErrorState } from "@/components/ui/states";
import { USE_MOCK_DATA } from "@/lib/config";
import { loadGifts } from "@/lib/live/catalog-data";
import { requirePermission } from "@/lib/session";

export const metadata: Metadata = {
  title: "Gifts",
  description: "Manage the gifts viewers can send during a Live.",
};

export default async function LiveGiftsPage() {
  const { token } = await requirePermission("live:catalog:manage");

  if (USE_MOCK_DATA) {
    return (
      <div className="space-y-6">
        <Header />
        <p className="text-sm text-muted-foreground">Gifts are driven by the live API and are available in API mode.</p>
      </div>
    );
  }

  const result = await loadGifts(token);
  if (!result.ok) return <ErrorState title="Could not load gifts" message={result.error} />;

  return (
    <div className="space-y-6">
      <Header />
      <GiftsTable initialItems={result.data} />
    </div>
  );
}

function Header() {
  return (
    <div className="border-b border-border pb-4">
      <h1 className="text-xl font-bold tracking-tight text-foreground sm:text-2xl">Gifts</h1>
      <p className="mt-1 text-sm text-muted-foreground">
        Changes here are visible to viewers on their next load of the Live gift picker.
      </p>
    </div>
  );
}
