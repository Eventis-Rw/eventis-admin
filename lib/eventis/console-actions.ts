"use server";

import { revalidatePath } from "next/cache";
import { apiFetch, toResult } from "@/lib/api";
import { USE_MOCK_DATA } from "@/lib/config";
import { requireAdmin, requirePermission } from "@/lib/session";
import { organiserWorkflows, type OrganiserWorkflow } from "./console-settings";
import type { PaymentRecheckResult } from "@/lib/automatic-payments/types";

type Feedback = { error?: string; message?: string };

function field(form: FormData, key: string) {
  const value = form.get(key);
  return typeof value === "string" ? value.trim() : "";
}

async function submit(path: string, method: "POST" | "PUT" | "PATCH" | "DELETE", body: unknown, refresh: string): Promise<Feedback> {
  const { token } = await requireAdmin();
  if (USE_MOCK_DATA) return { error: "Switch to API mode to save changes." };
  const result = await toResult(() => apiFetch(path, { token, method, body }));
  if (!result.ok) return { error: result.error };
  revalidatePath(refresh);
  return { message: "Saved." };
}

export async function saveEventisSettings(_: Feedback, form: FormData) {
  const displayName = field(form, "displayName");
  const supportEmail = field(form, "supportEmail") || null;
  const announcement = field(form, "announcement") || null;
  if (!displayName) return { error: "Enter the platform display name." };
  const payload: Record<string, unknown> = {
    displayName,
    supportEmail,
    announcement,
    revision: Number(field(form, "revision")),
  };
  if (form.has("includeFlags")) {
    payload.coinsEnabled = form.get("coinsEnabled") === "on";
    payload.giftsEnabled = form.get("giftsEnabled") === "on";
    payload.liveEnabled = form.get("liveEnabled") === "on";
    payload.storiesEnabled = form.get("storiesEnabled") === "on";
    payload.maintenanceMode = form.get("maintenanceMode") === "on";
  }
  const result = await submit("/admin/eventis/settings", "PUT", payload, "/eventis/settings");
  if (result.message) {
    revalidatePath("/eventis", "layout");
    revalidatePath("/eventis/live");
  }
  return result;
}

export async function saveConsoleRole(id: string | null, _: Feedback, form: FormData) {
  const name = field(form, "name");
  const permissions = form.getAll("permissions");
  if (field(form, "operation") === "delete" && id) {
    return submit(`/admin/console-roles/${encodeURIComponent(id)}`, "DELETE", undefined, "/eventis/settings");
  }
  if (name.length < 2 || !permissions.length) return { error: "Enter a role name and select at least one permission." };
  return submit(id ? `/admin/console-roles/${encodeURIComponent(id)}` : "/admin/console-roles",
    id ? "PUT" : "POST", { name, permissions }, "/eventis/settings");
}

export async function assignConsoleRole(id: string, _: Feedback, form: FormData) {
  return submit(`/admin/console-roles/assignments/${encodeURIComponent(id)}`, "PUT",
    { roleId: field(form, "roleId") || null }, "/eventis/settings");
}

export async function reviewOrganiser(workflow: OrganiserWorkflow, id: string, _: Feedback, form: FormData) {
  const operation = field(form, "operation");
  const path = `${organiserWorkflows[workflow].endpoint}/${encodeURIComponent(id)}`;
  const refresh = `/eventis/organisers/${workflow}`;
  if (operation === "activate" && workflow !== "verification") {
    if (workflow === "subscriptions" && !form.has("paymentConfirmed")) {
      return { error: "Confirm that you verified the payment before activating." };
    }

    return submit(`${path}/activate`, "POST", undefined, refresh);
  }
  if (workflow === "subscriptions" || !["approve", "reject"].includes(operation)) {
    return { error: "Choose a valid action." };
  }
  const rejectionReason = field(form, "rejectionReason");
  if (operation === "reject" && !rejectionReason) return { error: "Enter a rejection reason." };
  const status = operation === "reject" ? "REJECTED" : workflow === "verification" ? "VERIFIED" : "APPROVED";
  return submit(path, "PATCH", { status, rejectionReason: rejectionReason || null }, refresh);
}

export async function reviewApplication(id: string, _: Feedback, form: FormData) {
  const operation = field(form, "operation");
  if (operation !== "approve" && operation !== "reject") return { error: "Choose a valid decision." };
  const rejectionReason = field(form, "rejectionReason");
  if (operation === "reject" && !rejectionReason) return { error: "Enter a rejection reason." };
  const result = await submit(
    `/admin/organiser-applications/${encodeURIComponent(id)}/review`,
    "POST",
    operation === "approve" ? { status: "APPROVED" } : { status: "REJECTED", rejectionReason },
    "/eventis/organisers/applications",
  );
  if (result.message) {
    revalidatePath("/", "layout");
    revalidatePath("/eventis/organisers/applications", "layout");
    revalidatePath("/eventis/organisers");
    revalidatePath("/eventis/users");
    revalidatePath("/eventis");
  }
  return result;
}

const RECHECK_VERDICT_MESSAGE: Record<PaymentRecheckResult["verdict"], string> = {
  recovered: "Recovered — Paypack confirmed this payment succeeded. Approve the application below if its content is ready.",
  failed: "Paypack reports this payment failed.",
  expired: "Marked expired — past its payment window with no confirmation.",
  unchanged: "No change — still pending, or already settled.",
  resynced: "Already succeeded — re-synced its record. Approve the application below if its content is ready.",
  resync_failed: "Already succeeded, but re-syncing its record failed — see server logs.",
  check_failed: "Couldn't reach Paypack to verify this payment — try again shortly, or see server logs.",
};

/** Verifies an applicant's automatic (Paypack) payment against Paypack live and, if
 * confirmed successful, recovers it through the normal activation path — the same
 * safe recheck the automatic-payments screen offers, surfaced here too so an admin
 * never has to go hunting for the matching payment on another screen. */
// eslint-disable-next-line @typescript-eslint/no-unused-vars -- signature required for .bind(null, paymentId) usage with useActionState
export async function recheckApplicationPayment(paymentId: string, _: Feedback, _form: FormData): Promise<Feedback> {
  const { token } = await requirePermission("payments:subscriptions:manage");
  if (USE_MOCK_DATA) return { error: "Switch to API mode to save changes." };
  const result = await toResult(() =>
    apiFetch<PaymentRecheckResult>(`/admin/payments/${encodeURIComponent(paymentId)}/recheck`, { token, method: "POST" }),
  );
  if (!result.ok) return { error: result.error };
  revalidatePath("/eventis/organisers/applications", "layout");
  revalidatePath("/eventis/automatic-payments");
  return { message: RECHECK_VERDICT_MESSAGE[result.data.verdict] };
}
