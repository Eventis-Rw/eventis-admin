"use server";

import { revalidatePath } from "next/cache";

import { apiFetch } from "@/lib/api";
import { USE_MOCK_DATA } from "@/lib/config";
import { getMockStore, recordMockAudit } from "@/lib/mock/data";
import { requirePermission } from "@/lib/session";
import type { ActionResult } from "../users/actions";

export async function resolveReportAction(
  reportId: string,
  outcome: "resolved" | "dismissed",
): Promise<ActionResult> {
  if (outcome !== "resolved" && outcome !== "dismissed") {
    return { ok: false, message: "Invalid request." };
  }
  let token: string;
  try {
    const session = await requirePermission("reports:manage");
    token = session.token;
  } catch {
    return {
      ok: false,
      message: "You do not have permission to manage reports.",
    };
  }

  if (!USE_MOCK_DATA) {
    try {
      await apiFetch(`/admin/reports/${encodeURIComponent(reportId)}`, {
        token,
        method: "PATCH",
        body: { outcome },
      });
      revalidatePath("/eventis/moderation");
      revalidatePath("/eventis/audit");
      return {
        ok: true,
        message: outcome === "resolved" ? "Event report resolved." : "Event report dismissed.",
      };
    } catch (error) {
      return {
        ok: false,
        message: error instanceof Error ? error.message : "Could not update report.",
      };
    }
  }

  const report = getMockStore().reports.find((item) => item.id === reportId);
  if (!report) return { ok: false, message: "That report no longer exists." };
  report.status = outcome;
  recordMockAudit(
    outcome === "resolved" ? "Resolved report" : "Dismissed report",
    `${report.id} · ${report.reason}`,
  );
  revalidatePath("/eventis/moderation");
  return {
    ok: true,
    message: outcome === "resolved" ? "Report resolved." : "Report dismissed.",
  };
}

export async function updateSupportTicketStatusAction(
  ticketId: string,
  status: "OPEN" | "IN_PROGRESS" | "RESOLVED",
  reason?: string,
): Promise<ActionResult> {
  let token: string;
  try {
    const session = await requirePermission("reports:manage");
    token = session.token;
  } catch {
    return {
      ok: false,
      message: "You do not have permission to update safety tickets.",
    };
  }

  if (USE_MOCK_DATA) {
    return { ok: false, message: "Switch to API mode to update tickets." };
  }

  try {
    await apiFetch(`/admin/moderation/support/${encodeURIComponent(ticketId)}`, {
      token,
      method: "PATCH",
      body: { status, ...(reason?.trim() ? { reason: reason.trim() } : {}) },
    });
    revalidatePath("/eventis/moderation");
    revalidatePath("/eventis/audit");
    return {
      ok: true,
      message:
        status === "RESOLVED"
          ? "Ticket marked resolved."
          : status === "IN_PROGRESS"
            ? "Ticket moved to in progress."
            : "Ticket reopened.",
    };
  } catch (error) {
    return {
      ok: false,
      message: error instanceof Error ? error.message : "Could not update ticket status.",
    };
  }
}
