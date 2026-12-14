"use server";

import { revalidatePath } from "next/cache";

import { apiFetch, toResult } from "@/lib/api";
import { requirePermission } from "@/lib/session";
import type { Result } from "@/types";

import type {
  PaymentMode,
  PaymentModeSetting,
  PaymentPlatform,
  PaypackSubscriptionsStatus,
  TestConnectionResult,
} from "./types";

function revalidatePaymentSettingsPaths() {
  revalidatePath("/eventis/payment-settings");
  revalidatePath("/find-love/payment-settings");
}

export async function updatePaymentModeAction(
  platform: PaymentPlatform,
  mode: PaymentMode,
): Promise<Result<PaymentModeSetting>> {
  const { token } = await requirePermission("payments:subscriptions:manage");
  const result = await toResult(() =>
    apiFetch<PaymentModeSetting>(`/admin/payments/settings/modes/${platform}`, {
      method: "PATCH",
      token,
      body: { mode },
    }),
  );
  if (result.ok) revalidatePaymentSettingsPaths();
  return result;
}

export async function testPaypackConnectionAction(): Promise<Result<TestConnectionResult>> {
  const { token } = await requirePermission("payments:subscriptions:manage");
  return toResult(() =>
    apiFetch<TestConnectionResult>("/admin/payments/settings/paypack-subscriptions/test-connection", {
      method: "POST",
      token,
    }),
  );
}

export async function loadPaypackSubscriptionsStatusAction(): Promise<Result<PaypackSubscriptionsStatus>> {
  const { token } = await requirePermission("payments:subscriptions:manage");
  return toResult(() =>
    apiFetch<PaypackSubscriptionsStatus>("/admin/payments/settings/paypack-subscriptions", { token }),
  );
}
