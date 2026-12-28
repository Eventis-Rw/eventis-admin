"use server";

import { revalidatePath } from "next/cache";

import { ApiError, apiFetch, toResult } from "@/lib/api";
import { requireAdmin } from "@/lib/session";
import type { Result } from "@/types";
import type {
  ManualPaymentMethod,
  ManualPaymentMethodPlatform,
  ManualPaymentProvider,
} from "./types";

export interface ManualPaymentMethodCreateInput {
  provider: ManualPaymentProvider;
  platform: ManualPaymentMethodPlatform;
  account_name?: string | null;
  momo_code?: string | null;
  phone_number?: string | null;
  instructions?: string | null;
  currency?: string;
  is_active?: boolean;
  display_order?: number;
}

export type ManualPaymentMethodUpdateInput = Partial<ManualPaymentMethodCreateInput>;

function revalidateMethodPaths() {
  revalidatePath("/find-love/manual-payments/methods");
  revalidatePath("/find-love/payment-settings");
  revalidatePath("/eventis/manual-payments/methods");
  revalidatePath("/eventis/payment-settings");
}

function isLegacyMomoCodeRejection(error: unknown): boolean {
  if (!(error instanceof ApiError)) return false;
  if (error.status !== 400 && error.status !== 422) return false;
  return /momo_code|unrecognized key/i.test(error.message);
}

function toLegacyPayload<T extends ManualPaymentMethodUpdateInput>(
  input: T,
): Omit<T, "momo_code" | "phone_number"> & { phone_number?: string } {
  const { momo_code, phone_number, ...rest } = input;
  const trimmedCode = typeof momo_code === "string" ? momo_code.trim() : "";
  const trimmedPhone = typeof phone_number === "string" ? phone_number.trim() : "";
  if (trimmedCode && trimmedPhone) {
    throw new ApiError(
      "The live API has not been deployed with the MoMo code migration yet. Save either a MoMo code or a phone number for now, or deploy Eventis-api to save both.",
      422,
      "LEGACY_API_SCHEMA",
    );
  }
  const fallbackNumber = trimmedPhone || trimmedCode || undefined;
  return {
    ...rest,
    ...(fallbackNumber ? { phone_number: fallbackNumber } : {}),
  };
}

export async function createManualPaymentMethodAction(
  input: ManualPaymentMethodCreateInput,
): Promise<Result<ManualPaymentMethod>> {
  const { token } = await requireAdmin();
  const result = await toResult(async () => {
    try {
      return await apiFetch<ManualPaymentMethod>("/admin/manual-payment-methods", {
        method: "POST",
        token,
        body: input,
      });
    } catch (error) {
      if (!isLegacyMomoCodeRejection(error)) throw error;
      return await apiFetch<ManualPaymentMethod>("/admin/manual-payment-methods", {
        method: "POST",
        token,
        body: toLegacyPayload(input),
      });
    }
  });
  if (result.ok) revalidateMethodPaths();
  return result;
}

export async function updateManualPaymentMethodAction(
  id: string,
  input: ManualPaymentMethodUpdateInput,
): Promise<Result<ManualPaymentMethod>> {
  const { token } = await requireAdmin();
  const result = await toResult(async () => {
    try {
      return await apiFetch<ManualPaymentMethod>(
        `/admin/manual-payment-methods/${id}`,
        {
          method: "PATCH",
          token,
          body: input,
        },
      );
    } catch (error) {
      if (!isLegacyMomoCodeRejection(error)) throw error;
      return await apiFetch<ManualPaymentMethod>(
        `/admin/manual-payment-methods/${id}`,
        {
          method: "PATCH",
          token,
          body: toLegacyPayload(input),
        },
      );
    }
  });
  if (result.ok) revalidateMethodPaths();
  return result;
}

export async function setManualPaymentMethodStatusAction(
  id: string,
  isActive: boolean,
): Promise<Result<ManualPaymentMethod>> {
  const { token } = await requireAdmin();
  const result = await toResult(() =>
    apiFetch<ManualPaymentMethod>(`/admin/manual-payment-methods/${id}/status`, {
      method: "PATCH",
      token,
      body: { is_active: isActive },
    }),
  );
  if (result.ok) revalidateMethodPaths();
  return result;
}

export async function deleteManualPaymentMethodAction(
  id: string,
): Promise<Result<{ ok: true }>> {
  const { token } = await requireAdmin();
  const result = await toResult(() =>
    apiFetch<{ ok: true }>(`/admin/manual-payment-methods/${id}`, {
      method: "DELETE",
      token,
    }),
  );
  if (result.ok) revalidateMethodPaths();
  return result;
}
