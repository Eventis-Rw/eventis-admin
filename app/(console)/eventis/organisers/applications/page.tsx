import Link from "next/link";

import { AdminActionForm } from "@/components/eventis/admin-action-form";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardHeader } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { EmptyState, ErrorState } from "@/components/ui/states";
import { apiFetch, toResult } from "@/lib/api";
import { recheckApplicationPayment, reviewApplication } from "@/lib/eventis/console-actions";
import { requireAdmin } from "@/lib/session";

type PosterKind = "INDIVIDUAL" | "BUSINESS";

type Application = {
  id: string;
  status: "PENDING_PAYMENT" | "IN_REVIEW" | "APPROVED" | "REJECTED";
  posterKind?: PosterKind;
  name: string;
  description: string;
  activities: string;
  location: string;
  website: string | null;
  submittedAt: string | null;
  rejectionReason: string | null;
  user: {
    id?: string;
    displayName: string | null;
    email: string | null;
    phone: string | null;
    posterKind?: PosterKind;
  } | null;
  payment: { id: string; reference: string; status: string; amountMinor: string; currency: string; plan: unknown; paymentMethod: unknown; reviewedAt: string | null; verifiedTransactionId: string | null } | null;
  automaticPayment: {
    id: string; reference: string; status: string; amountMinor: string; currency: string;
    planName: string | null; providerTransactionId: string | null; failureReason: string | null;
    expiresAt: string; paidAt: string | null;
  } | null;
};

function statusTone(status: Application["status"]): "success" | "danger" | "info" | "warning" {
  if (status === "APPROVED") return "success";
  if (status === "REJECTED") return "danger";
  if (status === "IN_REVIEW") return "info";
  return "warning";
}

function formatPlanSnapshot(plan: unknown): string {
  if (!plan || typeof plan !== "object") return "Organiser plan";
  const record = plan as Record<string, unknown>;
  const name = typeof record.name === "string" ? record.name : typeof record.code === "string" ? record.code : "Plan";
  const interval = typeof record.interval === "string" ? record.interval.replace(/_/g, " ") : "";
  return interval ? `${name} (${interval})` : name;
}

function formatMethodSnapshot(method: unknown): string {
  if (!method || typeof method !== "object") return "Manual payment";
  const record = method as Record<string, unknown>;
  const provider = typeof record.provider === "string" ? record.provider.replace(/_/g, " ") : "Mobile Money";
  const phone = typeof record.phoneNumber === "string" ? record.phoneNumber : "";
  const account = typeof record.accountName === "string" ? record.accountName : "";
  return [provider, account, phone].filter(Boolean).join(" · ");
}

function buildPageHref(page: number, type: PosterKind | "ALL") {
  const params = new URLSearchParams();
  if (page > 1) params.set("page", String(page));
  if (type !== "ALL") params.set("type", type);
  const qs = params.toString();
  return qs ? `?${qs}` : "?";
}

export default async function ApplicationsPage({
  searchParams,
}: {
  searchParams: Promise<{ page?: string; type?: string }>;
}) {
  const [{ token }, query] = await Promise.all([requireAdmin(), searchParams]);
  const number = Number(query.page);
  const page = Number.isSafeInteger(number) && number > 0 && number <= 10000 ? number : 1;
  const typeParam = query.type?.toUpperCase();
  const activeType: PosterKind | "ALL" =
    typeParam === "BUSINESS" || typeParam === "INDIVIDUAL" ? typeParam : "ALL";
  const limit = 20;
  const result = await toResult(() =>
    apiFetch<{ items: Application[]; total: number }>("/admin/organiser-applications", {
      token,
      query: {
        page,
        limit,
        ...(activeType !== "ALL" ? { posterKind: activeType } : {}),
      },
    }),
  );
  return (
    <div className="space-y-4">
      <Link href="/eventis/organisers" className="text-sm font-semibold text-primary">← Organisers</Link>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold">Organiser applications</h1>
          <p className="text-sm text-muted-foreground">Verify receipts in Manual Payments first. Application approval is a separate decision.</p>
        </div>
        <div className="flex flex-wrap gap-2" role="tablist" aria-label="Filter applications by host type">
          {(
            [
              { id: "ALL", label: "All applications" },
              { id: "BUSINESS", label: "Organisations" },
              { id: "INDIVIDUAL", label: "Individual Hosts" },
            ] as const
          ).map((item) => {
            const active = activeType === item.id;
            return (
              <Link
                key={item.id}
                href={buildPageHref(1, item.id)}
                className={`rounded-xl border px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                  active
                    ? "border-primary bg-primary text-primary-foreground"
                    : "border-border bg-card text-foreground hover:bg-muted"
                }`}
              >
                {item.label}
              </Link>
            );
          })}
        </div>
      </div>
      {!result.ok ? <ErrorState message={result.error} /> : (
        <>
          {result.data.items.length === 0 ? <EmptyState title="No applications on this page" /> : null}
          {result.data.items.map((row) => {
            const kind: PosterKind = row.posterKind ?? row.user?.posterKind ?? "INDIVIDUAL";
            const isOrganisation = kind === "BUSINESS";
            return (
            <Card key={row.id}>
              <CardHeader
                title={row.name}
                action={
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge tone={isOrganisation ? "info" : "warning"}>
                      {isOrganisation ? "Organisation" : "Individual Host"}
                    </Badge>
                    <Badge tone={statusTone(row.status)}>{row.status.replace(/_/g, " ")}</Badge>
                  </div>
                }
              />
              <div className="space-y-3 p-5 text-sm">
                <p>
                  Applicant:{" "}
                  {row.user?.id ? (
                    <Link href={`/eventis/users/${row.user.id}`} className="font-medium text-primary hover:underline">
                      {row.user.displayName || row.user.email || row.user.phone || "View account"}
                    </Link>
                  ) : (
                    row.user?.displayName || "—"
                  )}{" "}
                  · {row.user?.email || "—"} · {row.user?.phone || "—"}
                </p>
                <p>
                  Applied as:{" "}
                  <span className="font-semibold">
                    {isOrganisation ? "Organisation (Business)" : "Individual Host"}
                  </span>
                </p>
                <p>Description: {row.description}</p>
                <p>Activities: {row.activities} · Location: {row.location}</p>
                {row.website ? <p>Website: {row.website}</p> : null}
                <p>Submitted: {row.submittedAt || "Awaiting payment verification"}</p>
                {row.payment ? (
                  <div>
                    <p>Payment: {row.payment.reference} · {row.payment.status} · {row.payment.currency} {row.payment.amountMinor}</p>
                    <p>Verified: {row.payment.reviewedAt || "Not verified"}</p>
                    <p>Provider transaction: {row.payment.verifiedTransactionId || "Not recorded"}</p>
                    <p>Plan: {formatPlanSnapshot(row.payment.plan)} · Method: {formatMethodSnapshot(row.payment.paymentMethod)}</p>
                    <a href={`/api/manual-payments/${encodeURIComponent(row.payment.id)}/receipt`} target="_blank" rel="noreferrer" className="text-primary underline">View receipt</a>
                  </div>
                ) : row.automaticPayment ? (
                  <div>
                    <p>
                      Automatic payment: {row.automaticPayment.reference} · {row.automaticPayment.status} ·{" "}
                      {row.automaticPayment.currency} {row.automaticPayment.amountMinor}
                    </p>
                    <p>Plan: {row.automaticPayment.planName ?? "Organiser subscription"}</p>
                    <p>Provider transaction: {row.automaticPayment.providerTransactionId || "Not recorded"}</p>
                    {row.automaticPayment.failureReason ? <p>Note: {row.automaticPayment.failureReason}</p> : null}
                    {row.status !== "APPROVED" ? (
                      <AdminActionForm action={recheckApplicationPayment.bind(null, row.automaticPayment.id)}>
                        <Button type="submit">Recheck payment now</Button>
                      </AdminActionForm>
                    ) : null}
                  </div>
                ) : <p>No payment submitted.</p>}
                {row.rejectionReason ? <p>Rejection reason: {row.rejectionReason}</p> : null}
                {row.status === "PENDING_PAYMENT" && row.payment ? (
                  <p className="rounded-xl bg-muted px-3 py-2 text-sm text-muted-foreground">
                    Verify the linked manual payment in{" "}
                    <Link href="/eventis/manual-payments" className="font-semibold text-primary underline">
                      Manual Payments
                    </Link>{" "}
                    first to unlock application approval.
                  </p>
                ) : null}
                {row.status === "IN_REVIEW" || (row.status === "PENDING_PAYMENT" && !row.payment) ? (
                  <AdminActionForm key={row.status} action={reviewApplication.bind(null, row.id)}>
                    <label className="block max-w-lg space-y-1">Reason for rejection<Input name="rejectionReason" maxLength={1000} /></label>
                    <div className="flex gap-2">
                      <Button type="submit" name="operation" value="approve" variant="success">Approve application</Button>
                      <Button type="submit" name="operation" value="reject" variant="destructive">Reject application</Button>
                    </div>
                  </AdminActionForm>
                ) : null}
              </div>
            </Card>
            );
          })}
          <nav aria-label="Result pages" className="flex gap-4 text-sm">
            {page > 1 ? <Link href={buildPageHref(page - 1, activeType)}>Previous</Link> : null}
            <span>Page {page}</span>
            {page * limit < result.data.total ? <Link href={buildPageHref(page + 1, activeType)}>Next</Link> : null}
          </nav>
        </>
      )}
    </div>
  );
}
