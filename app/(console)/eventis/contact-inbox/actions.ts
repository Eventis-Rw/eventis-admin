"use server";

import { revalidatePath } from "next/cache";

import { apiFetch } from "@/lib/api";
import { USE_MOCK_DATA } from "@/lib/config";
import type {
  ContactMessageItem,
  ContactMessageStatus,
} from "@/lib/eventis/contact-data";
import { requirePermission } from "@/lib/session";

export interface ContactActionResult {
  ok: boolean;
  message: string;
  item?: ContactMessageItem;
}

const VALID_STATUSES: ReadonlySet<ContactMessageStatus> = new Set([
  "OPEN",
  "IN_PROGRESS",
  "RESOLVED",
]);

export async function updateContactMessageAction(
  messageId: string,
  input: {
    status?: ContactMessageStatus;
    adminNote?: string | null;
  },
): Promise<ContactActionResult> {
  if (input.status !== undefined && !VALID_STATUSES.has(input.status)) {
    return { ok: false, message: "Invalid status." };
  }
  if (input.status === undefined && input.adminNote === undefined) {
    return { ok: false, message: "Nothing to update." };
  }

  let token: string;
  try {
    const session = await requirePermission("reports:manage");
    token = session.token;
  } catch {
    return {
      ok: false,
      message: "You do not have permission to manage contact messages.",
    };
  }

  if (USE_MOCK_DATA) {
    return {
      ok: false,
      message: "Switch to API mode to update contact messages.",
    };
  }

  try {
    const updated = await apiFetch<ContactMessageItem>(
      `/admin/contact-messages/${encodeURIComponent(messageId)}`,
      {
        token,
        method: "PATCH",
        body: {
          ...(input.status !== undefined ? { status: input.status } : {}),
          ...(input.adminNote !== undefined
            ? { adminNote: input.adminNote }
            : {}),
        },
      },
    );
    revalidatePath("/eventis/contact-inbox");
    revalidatePath("/eventis", "layout");
    return {
      ok: true,
      message:
        input.status !== undefined
          ? `Marked as ${input.status.replace("_", " ").toLowerCase()}.`
          : "Staff note saved.",
      item: updated,
    };
  } catch (error) {
    return {
      ok: false,
      message:
        error instanceof Error
          ? error.message
          : "Could not update contact message.",
    };
  }
}
