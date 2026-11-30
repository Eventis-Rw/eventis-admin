"use server";

import { ApiError, apiFetch } from "@/lib/api";

export interface ReactivationDescription {
  firstName: string | null;
  maskedEmail: string | null;
  maskedPhone: string | null;
  scheduledPurgeAt: string | null;
  alreadyRequested: boolean;
}

export interface DescribeResult {
  ok: boolean;
  data?: ReactivationDescription;
  error?: string;
}

export async function describeReactivationAction(token: string): Promise<DescribeResult> {
  try {
    const data = await apiFetch<ReactivationDescription>("/account-reactivation", { query: { token } });
    return { ok: true, data };
  } catch (error) {
    return {
      ok: false,
      error: error instanceof ApiError ? error.message : "This link is invalid or has expired.",
    };
  }
}

export interface SubmitState {
  status: "idle" | "ok" | "error";
  message?: string;
}

export async function submitReactivationAction(
  _prev: SubmitState,
  formData: FormData,
): Promise<SubmitState> {
  const token = String(formData.get("token") ?? "");
  const message = String(formData.get("message") ?? "").trim();
  if (!token) return { status: "error", message: "This link is invalid or has expired." };

  try {
    await apiFetch("/account-reactivation", {
      method: "POST",
      query: { token },
      body: { message: message || undefined },
    });
    return { status: "ok" };
  } catch (error) {
    return {
      status: "error",
      message: error instanceof ApiError ? error.message : "Could not submit your request. Please try again.",
    };
  }
}
