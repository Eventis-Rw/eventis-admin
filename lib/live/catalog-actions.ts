"use server";

import { revalidatePath } from "next/cache";

import { ApiError, apiFetch, toResult } from "@/lib/api";
import { API_BASE_URL } from "@/lib/config";
import { requireAdmin } from "@/lib/session";
import type { Result } from "@/types";
import type { LiveCoinPackage, LiveGift } from "./types";

function revalidateCatalogPaths() {
  revalidatePath("/eventis/live/packages");
  revalidatePath("/eventis/live/gifts");
}

/**
 * apiFetch (lib/api.ts) only knows how to send JSON. Gift create/update can
 * include a file, so this sends a FormData body directly (letting fetch set
 * its own multipart boundary) while still attaching the admin's bearer token
 * and normalizing errors the same way toResult/apiFetch do.
 */
async function multipartFetch<T>(path: string, method: "POST" | "PATCH", token: string, formData: FormData): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`${API_BASE_URL}/api/v1${path}`, {
      method,
      headers: { Authorization: `Bearer ${token}` },
      body: formData,
      cache: "no-store",
      signal: AbortSignal.timeout(20_000),
    });
  } catch {
    throw new ApiError("The Eventis API is unreachable. Check that the backend is running.", 503, "UNREACHABLE");
  }
  const payload: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    const body = (payload ?? {}) as { message?: string; code?: string };
    throw new ApiError(body.message ?? `Request failed (${response.status})`, response.status, body.code);
  }
  return payload as T;
}

export interface CoinPackageInput {
  name: string;
  coins: number;
  priceMinor: string;
  currency: "RWF";
  badge?: string | null;
}

export async function createCoinPackageAction(input: CoinPackageInput): Promise<Result<LiveCoinPackage>> {
  const { token } = await requireAdmin();
  const result = await toResult(() =>
    apiFetch<LiveCoinPackage>("/admin/live/coins/packages", { method: "POST", token, body: input }),
  );
  if (result.ok) revalidateCatalogPaths();
  return result;
}

export async function updateCoinPackageAction(
  id: string,
  input: Partial<CoinPackageInput> & { isActive?: boolean; sortOrder?: number },
): Promise<Result<LiveCoinPackage>> {
  const { token } = await requireAdmin();
  const result = await toResult(() =>
    apiFetch<LiveCoinPackage>(`/admin/live/coins/packages/${id}`, { method: "PATCH", token, body: input }),
  );
  if (result.ok) revalidateCatalogPaths();
  return result;
}

export interface GiftTextInput {
  name: string;
  coinCost: number;
  animationKey?: string | null;
  emoji?: string | null;
  isActive?: boolean;
  sortOrder?: number;
}

function giftFormData(input: Partial<GiftTextInput>, icon?: File | null): FormData {
  const formData = new FormData();
  if (input.name !== undefined) formData.set("name", input.name);
  if (input.coinCost !== undefined) formData.set("coinCost", String(input.coinCost));
  if (input.animationKey) formData.set("animationKey", input.animationKey);
  if (input.emoji) formData.set("emoji", input.emoji);
  if (input.isActive !== undefined) formData.set("isActive", String(input.isActive));
  if (input.sortOrder !== undefined) formData.set("sortOrder", String(input.sortOrder));
  if (icon) formData.set("icon", icon);
  return formData;
}

export async function createGiftAction(input: GiftTextInput, icon?: File | null): Promise<Result<LiveGift>> {
  const { token } = await requireAdmin();
  const result = await toResult(() => multipartFetch<LiveGift>("/admin/live/gifts", "POST", token, giftFormData(input, icon)));
  if (result.ok) revalidateCatalogPaths();
  return result;
}

export async function updateGiftAction(
  id: string,
  input: Partial<GiftTextInput>,
  icon?: File | null,
): Promise<Result<LiveGift>> {
  const { token } = await requireAdmin();
  const result = await toResult(() =>
    multipartFetch<LiveGift>(`/admin/live/gifts/${id}`, "PATCH", token, giftFormData(input, icon)),
  );
  if (result.ok) revalidateCatalogPaths();
  return result;
}
