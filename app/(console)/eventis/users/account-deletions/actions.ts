"use server";

import { revalidatePath } from "next/cache";

import { ApiError, apiFetch } from "@/lib/api";
import { requirePermission } from "@/lib/session";

export interface ActionResult {
  ok: boolean;
  message: string;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export async function reactivateAccountDeletionAction(userId: string): Promise<ActionResult> {
  if (!UUID.test(userId)) return { ok: false, message: "Invalid request." };

  let session;
  try {
    session = await requirePermission("users:manage");
  } catch {
    return { ok: false, message: "You do not have permission to manage users." };
  }

  try {
    await apiFetch(`/admin/account-deletions/${userId}/reactivate`, { method: "POST", token: session.token });
  } catch (error) {
    if (error instanceof ApiError) {
      if (error.status === 401) return { ok: false, message: "Your session has expired. Reload and sign in again." };
      if (error.status === 403) return { ok: false, message: "The API refused this action for your role." };
      if (error.status === 404) return { ok: false, message: "That account isn't pending deletion anymore." };
      return { ok: false, message: error.message };
    }
    return { ok: false, message: "The action failed. Please try again." };
  }

  revalidatePath("/eventis/users/account-deletions");
  revalidatePath("/eventis/users");
  return { ok: true, message: "Account reactivated." };
}
