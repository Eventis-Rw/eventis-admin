"use server";

import { revalidatePath } from "next/cache";
import { apiFetch, toResult } from "@/lib/api";
import { USE_MOCK_DATA } from "@/lib/config";
import {
  invalidateConsoleAccessCache,
  invalidatePublicEventisSettingsCache,
} from "@/lib/eventis/console-access";
import { invalidateOrganiserQueueCounts } from "@/lib/eventis/organiser-counts";
import { requireAdmin, requirePermission } from "@/lib/session";
import {
  EVENTIS_ROLE_PRESETS,
  organiserWorkflows,
  type ConsoleRoles,
  type OrganiserWorkflow,
} from "./console-settings";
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
    invalidatePublicEventisSettingsCache();
    revalidatePath("/eventis", "layout");
    revalidatePath("/eventis/live");
  }
  return result;
}

export async function saveConsoleRole(id: string | null, _: Feedback, form: FormData) {
  const name = field(form, "name");
  const permissions = form.getAll("permissions");
  if (field(form, "operation") === "delete" && id) {
    const res = await submit(`/admin/console-roles/${encodeURIComponent(id)}`, "DELETE", undefined, "/eventis/settings");
    if (res.message) invalidateConsoleAccessCache();
    return res;
  }
  if (name.length < 2 || !permissions.length) return { error: "Enter a role name and select at least one permission." };
  const res = await submit(id ? `/admin/console-roles/${encodeURIComponent(id)}` : "/admin/console-roles",
    id ? "PUT" : "POST", { name, permissions }, "/eventis/settings");
  if (res.message) invalidateConsoleAccessCache();
  return res;
}

export async function assignConsoleRole(id: string, _: Feedback, form: FormData) {
  const res = await submit(`/admin/console-roles/assignments/${encodeURIComponent(id)}`, "PUT",
    { roleId: field(form, "roleId") || null }, "/eventis/settings");
  if (res.message) invalidateConsoleAccessCache();
  return res;
}

export async function saveEventisSettingsAction(input: {
  displayName: string;
  supportEmail: string | null;
  announcement: string | null;
  liveEnabled: boolean;
  storiesEnabled: boolean;
  maintenanceMode: boolean;
  coinsEnabled?: boolean;
  giftsEnabled?: boolean;
  revision: number;
}): Promise<{ ok: boolean; message: string }> {
  const displayName = input.displayName.trim();
  if (!displayName) return { ok: false, message: "Enter the platform display name." };
  const result = await submit(
    "/admin/eventis/settings",
    "PUT",
    {
      displayName,
      supportEmail: input.supportEmail?.trim() || null,
      announcement: input.announcement?.trim() || null,
      coinsEnabled: Boolean(input.coinsEnabled),
      giftsEnabled: Boolean(input.giftsEnabled),
      liveEnabled: input.liveEnabled,
      storiesEnabled: input.storiesEnabled,
      maintenanceMode: input.maintenanceMode,
      revision: input.revision,
    },
    "/eventis/settings",
  );
  if (result.error) return { ok: false, message: result.error };
  invalidatePublicEventisSettingsCache();
  revalidatePath("/eventis", "layout");
  revalidatePath("/eventis/live");
  revalidatePath("/eventis/audit");
  return { ok: true, message: "Platform settings saved." };
}

export async function saveConsoleRoleAction(input: {
  id?: string | null;
  name: string;
  permissions: string[];
}): Promise<{ ok: boolean; message: string }> {
  const name = input.name.trim();
  if (name.length < 2) return { ok: false, message: "Enter a role name (at least 2 characters)." };
  if (input.permissions.length === 0) {
    return { ok: false, message: "Select at least one permission for this role." };
  }
  const result = await submit(
    input.id ? `/admin/console-roles/${encodeURIComponent(input.id)}` : "/admin/console-roles",
    input.id ? "PUT" : "POST",
    { name, permissions: input.permissions },
    "/eventis/settings",
  );
  if (result.error) return { ok: false, message: result.error };
  invalidateConsoleAccessCache();
  revalidatePath("/eventis/staff");
  revalidatePath("/eventis/audit");
  return { ok: true, message: input.id ? "Role updated." : "Role created." };
}

export async function deleteConsoleRoleAction(
  id: string,
): Promise<{ ok: boolean; message: string }> {
  const result = await submit(
    `/admin/console-roles/${encodeURIComponent(id)}`,
    "DELETE",
    undefined,
    "/eventis/settings",
  );
  if (result.error) return { ok: false, message: result.error };
  invalidateConsoleAccessCache();
  revalidatePath("/eventis/staff");
  revalidatePath("/eventis/audit");
  return { ok: true, message: "Role deleted." };
}

export async function assignConsoleRoleAction(
  adminId: string,
  roleId: string | null,
): Promise<{ ok: boolean; message: string }> {
  const result = await submit(
    `/admin/console-roles/assignments/${encodeURIComponent(adminId)}`,
    "PUT",
    { roleId: roleId || null },
    "/eventis/settings",
  );
  if (result.error) return { ok: false, message: result.error };
  invalidateConsoleAccessCache();
  revalidatePath("/eventis/staff");
  revalidatePath("/eventis/audit");
  return { ok: true, message: "Staff role updated." };
}

export async function changeMyPasswordAction(input: {
  currentPassword: string;
  newPassword: string;
}): Promise<{ ok: boolean; message: string }> {
  if (!input.currentPassword) {
    return { ok: false, message: "Enter your current password." };
  }
  if (input.newPassword.length < 12) {
    return { ok: false, message: "New password must be at least 12 characters." };
  }
  const result = await submit(
    "/admin/me/change-password",
    "POST",
    {
      currentPassword: input.currentPassword,
      newPassword: input.newPassword,
    },
    "/eventis/settings",
  );
  if (result.error) return { ok: false, message: result.error };
  return { ok: true, message: "Password updated successfully." };
}

export async function revokeMySessionsAction(): Promise<{ ok: boolean; message: string }> {
  const result = await submit(
    "/admin/me/revoke-sessions",
    "POST",
    undefined,
    "/eventis/settings",
  );
  if (result.error) return { ok: false, message: result.error };
  return { ok: true, message: "All active refresh sessions have been revoked." };
}

export async function createAdministratorAction(input: {
  displayName: string;
  email: string;
  phone: string | null;
  password: string;
  roleId: string | null;
}): Promise<{ ok: boolean; message: string }> {
  const displayName = input.displayName.trim();
  const email = input.email.trim().toLowerCase();
  if (displayName.length < 2) {
    return { ok: false, message: "Enter a display name (at least 2 characters)." };
  }
  if (!email || !email.includes("@")) {
    return { ok: false, message: "Enter a valid email address." };
  }
  if (input.password.length < 12) {
    return { ok: false, message: "Password must be at least 12 characters." };
  }

  let resolvedRoleId = input.roleId || null;

  // If the admin picked a built-in preset role that isn't in the DB yet, create it first.
  if (resolvedRoleId && resolvedRoleId.startsWith("preset:")) {
    const presetId = resolvedRoleId.slice("preset:".length);
    const preset = EVENTIS_ROLE_PRESETS.find((p) => p.id === presetId);
    if (!preset) {
      return { ok: false, message: "Selected staff role template was not found." };
    }
    const { token } = await requireAdmin();
    if (USE_MOCK_DATA) {
      return { ok: false, message: "Switch to API mode to save changes." };
    }
    const existing = await toResult(() =>
      apiFetch<ConsoleRoles>("/admin/console-roles", { token }),
    );
    const matched = existing.ok
      ? existing.data.roles.find(
          (r) => r.name.trim().toLowerCase() === preset.name.toLowerCase(),
        )
      : undefined;
    if (matched) {
      resolvedRoleId = matched.id;
    } else {
      const createdRole = await toResult(() =>
        apiFetch<{ id: string }>("/admin/console-roles", {
          token,
          method: "POST",
          body: { name: preset.name, permissions: preset.permissions },
        }),
      );
      if (!createdRole.ok) {
        return { ok: false, message: `Could not create role ${preset.name}: ${createdRole.error}` };
      }
      resolvedRoleId = createdRole.data.id;
    }
  }

  const result = await submit(
    "/admin/console-roles/administrators",
    "POST",
    {
      displayName,
      email,
      phone: input.phone?.trim() || null,
      password: input.password,
      roleId: resolvedRoleId,
    },
    "/eventis/staff",
  );
  if (result.error) return { ok: false, message: result.error };
  revalidatePath("/eventis/settings");
  return { ok: true, message: "Staff account saved." };
}

export async function resetAdministratorPasswordAction(
  adminId: string,
  newPassword: string,
): Promise<{ ok: boolean; message: string }> {
  if (newPassword.length < 12) {
    return { ok: false, message: "Password must be at least 12 characters." };
  }
  const result = await submit(
    `/admin/console-roles/administrators/${encodeURIComponent(adminId)}/reset-password`,
    "POST",
    { newPassword },
    "/eventis/staff",
  );
  if (result.error) return { ok: false, message: result.error };
  return { ok: true, message: "Password reset and active sessions signed out." };
}

export async function setAdministratorStatusAction(
  adminId: string,
  status: "ACTIVE" | "INACTIVE",
): Promise<{ ok: boolean; message: string }> {
  const result = await submit(
    `/admin/console-roles/administrators/${encodeURIComponent(adminId)}/status`,
    "PATCH",
    { status },
    "/eventis/staff",
  );
  if (result.error) return { ok: false, message: result.error };
  return {
    ok: true,
    message:
      status === "INACTIVE"
        ? "Staff member suspended and signed out."
        : "Staff member reactivated.",
  };
}

export async function revokeAdministratorSessionsAction(
  adminId: string,
): Promise<{ ok: boolean; message: string }> {
  const result = await submit(
    `/admin/console-roles/administrators/${encodeURIComponent(adminId)}/revoke-sessions`,
    "POST",
    undefined,
    "/eventis/staff",
  );
  if (result.error) return { ok: false, message: result.error };
  return { ok: true, message: "All active sessions revoked for this staff member." };
}

export async function provisionStandardRolesAction(): Promise<{
  ok: boolean;
  message: string;
}> {
  const { token } = await requireAdmin();
  if (USE_MOCK_DATA) return { ok: false, message: "Switch to API mode to create roles." };

  const existing = await toResult(() =>
    apiFetch<ConsoleRoles>("/admin/console-roles", { token }),
  );
  if (!existing.ok) return { ok: false, message: existing.error };

  const existingNames = new Set(
    existing.data.roles.map((r) => r.name.trim().toLowerCase()),
  );
  const missing = EVENTIS_ROLE_PRESETS.filter(
    (preset) => !existingNames.has(preset.name.toLowerCase()),
  );

  if (missing.length === 0) {
    return { ok: true, message: "All 5 standard Eventis staff roles already exist." };
  }

  let created = 0;
  for (const preset of missing) {
    const res = await toResult(() =>
      apiFetch("/admin/console-roles", {
        token,
        method: "POST",
        body: { name: preset.name, permissions: preset.permissions },
      }),
    );
    if (!res.ok) {
      if (created > 0) revalidatePath("/eventis/settings");
      return {
        ok: false,
        message: `Created ${created} of ${missing.length} roles before error: ${res.error}`,
      };
    }
    created += 1;
  }

  revalidatePath("/eventis/staff");
  revalidatePath("/eventis/settings");
  return {
    ok: true,
    message: `Created ${created} standard Eventis staff ${created === 1 ? "role" : "roles"}.`,
  };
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
    invalidateOrganiserQueueCounts();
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
