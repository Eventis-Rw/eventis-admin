import "server-only";

import { apiFetch, toResult } from "@/lib/api";
import type { Result } from "@/types";
import type { LiveCoinPackage, LiveGift } from "./types";

export async function loadCoinPackages(token: string): Promise<Result<LiveCoinPackage[]>> {
  return toResult(
    async () => (await apiFetch<{ items: LiveCoinPackage[] }>("/admin/live/coins/packages", { token })).items,
  );
}

export async function loadGifts(token: string): Promise<Result<LiveGift[]>> {
  return toResult(async () => (await apiFetch<{ items: LiveGift[] }>("/admin/live/gifts", { token })).items);
}
