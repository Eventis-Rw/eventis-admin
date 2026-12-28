import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, ExternalLink } from "lucide-react";

import { ApplicationPaymentStep } from "@/components/eventis/application-payment-step";
import type {
  OrganiserApplicationRow,
  PosterKind,
} from "@/components/eventis/organiser-applications-view";
import { Avatar } from "@/components/ui/avatar";
import { Card } from "@/components/ui/card";
import { ErrorState } from "@/components/ui/states";
import { apiFetch, toResult } from "@/lib/api";
import { USE_MOCK_DATA } from "@/lib/config";
import { loadConsoleAccess } from "@/lib/eventis/console-access";
import { indexOrganisationsByOwner, resolveOrganiserKind } from "@/lib/eventis/organiser-kind";
import { loadEnrichedUsers, loadOrganisations } from "@/lib/eventis/platform-data";
import { fmtDateTime, fmtNumber, fullName } from "@/lib/format";
import { requireAdmin } from "@/lib/session";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Application Overview" };

function formatStatus(raw: string): string {
  return raw
    .replace(/_/g, " ")
    .toLowerCase()
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

function statusDotClass(status: OrganiserApplicationRow["status"]): string {
  if (status === "APPROVED") return "bg-success";
  if (status === "REJECTED") return "bg-destructive";
  if (status === "IN_REVIEW") return "bg-primary";
  return "bg-warning";
}

export default async function ApplicationDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const [{ token }, { id }] = await Promise.all([requireAdmin(), params]);
  const access = await loadConsoleAccess(token);
  const unrestricted = !access || access.unrestricted;
  const canVerify = unrestricted || Boolean(access?.permissions.includes("organisers:verify"));

  const [result, users, organisations, verificationsRes] = await Promise.all([
    toResult(async () => {
      const items: OrganiserApplicationRow[] = [];
      let total = 0;
      for (let page = 1; page <= 10; page += 1) {
        const res = await apiFetch<{ items: OrganiserApplicationRow[]; total: number }>(
          "/admin/organiser-applications",
          { token, query: { page, limit: 100 } },
        );
        items.push(...res.items);
        total = res.total;
        if (items.length >= total || res.items.length === 0) break;
      }
      return { items, total };
    }),
    loadEnrichedUsers(token),
    loadOrganisations(token),
    !USE_MOCK_DATA && canVerify
      ? toResult(() =>
          apiFetch<{ items: { organisationId?: string }[]; total: number }>(
            "/admin/business-verifications",
            { token, query: { page: 1, limit: 100 } },
          ),
        )
      : Promise.resolve(null),
  ]);

  if (!result.ok) return <ErrorState message={result.error} />;

  const app = result.data.items.find((item) => item.id === id);
  if (!app) notFound();

  const applicantUser =
    app.user?.id && users.ok
      ? users.data.find((u) => u.id === app.user?.id) ?? null
      : null;

  const orgsByOwner = indexOrganisationsByOwner(organisations.ok ? organisations.data : []);
  const businessVerifiedOrgIds = new Set(
    (verificationsRes?.ok ? verificationsRes.data.items : [])
      .map((v) => v.organisationId)
      .filter((orgId): orgId is string => Boolean(orgId)),
  );

  const ownedOrgs = applicantUser ? orgsByOwner.get(applicantUser.id) ?? [] : [];
  const hasBusinessFiling = ownedOrgs.some((o) => businessVerifiedOrgIds.has(o.id));

  const applicantName =
    app.user?.displayName?.trim() ||
    (applicantUser ? fullName(applicantUser) : null) ||
    app.user?.email ||
    app.user?.phone ||
    "Applicant";

  const kind: PosterKind =
    app.posterKind === "BUSINESS" ||
    app.user?.posterKind === "BUSINESS" ||
    hasBusinessFiling
      ? "BUSINESS"
      : applicantUser
        ? resolveOrganiserKind(applicantUser, orgsByOwner)
        : "INDIVIDUAL";

  const isBusiness = kind === "BUSINESS";
  const joinedAt = applicantUser?.createdAt ?? null;
  const email = app.user?.email || applicantUser?.email || null;
  const phone = app.user?.phone || applicantUser?.phone || null;

  const paymentAmount = app.payment
    ? `${fmtNumber(Number(app.payment.amountMinor))} ${app.payment.currency}`
    : app.automaticPayment
      ? `${fmtNumber(Number(app.automaticPayment.amountMinor))} ${app.automaticPayment.currency}`
      : null;
  const paymentStatusLabel = app.payment
    ? formatStatus(app.payment.status)
    : app.automaticPayment
      ? formatStatus(app.automaticPayment.status)
      : "Not submitted";

  return (
    <div className="space-y-6">
      {/* Minimal Breadcrumb Bar */}
      <div className="flex items-center gap-2.5 text-sm">
        <Link
          href="/eventis/organisers/applications"
          className="inline-flex items-center gap-1.5 font-medium text-muted-foreground transition-colors hover:text-foreground"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden />
          Applications
        </Link>
        <span className="text-border">/</span>
        <span className="truncate font-semibold text-foreground">{app.name}</span>
      </div>

      {/* Header + Flat Hairline Summary Strip */}
      <Card className="overflow-hidden">
        <div className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-3">
              <h1 className="text-xl font-bold tracking-tight text-foreground sm:text-2xl">
                {app.name}
              </h1>
              <span className="inline-flex items-center gap-1.5 text-xs font-medium text-foreground">
                <span
                  className={cn("h-1.5 w-1.5 rounded-full", statusDotClass(app.status))}
                  aria-hidden
                />
                {formatStatus(app.status)}
              </span>
            </div>
            <p className="text-xs text-muted-foreground">
              {isBusiness ? "Organisation" : "Individual Host"}
              {app.location ? ` · ${app.location}` : ""}
            </p>
          </div>

          {app.user?.id ? (
            <Link
              href={`/eventis/users/${app.user.id}`}
              className="flex shrink-0 items-center gap-2.5 rounded-lg border border-border bg-surface/50 px-3 py-2 transition-colors hover:border-primary/40"
            >
              <Avatar
                name={applicantName}
                src={applicantUser?.avatarUrl ?? null}
                className="h-8 w-8 shrink-0"
              />
              <div className="min-w-0 leading-tight">
                <p className="max-w-[170px] truncate text-xs font-semibold text-foreground">
                  {applicantName}
                </p>
                <p className="max-w-[170px] truncate text-[11px] text-muted-foreground">
                  {email ?? phone ?? "View account"}
                </p>
              </div>
            </Link>
          ) : null}
        </div>

        <div className="grid grid-cols-2 divide-y divide-border border-t border-border sm:grid-cols-4 sm:divide-x sm:divide-y-0">
          <div className="px-5 py-3.5 sm:px-6">
            <p className="text-[11px] font-medium text-muted-foreground">Account Type</p>
            <p className="mt-1 text-sm font-semibold text-foreground">
              {isBusiness ? "Organisation" : "Individual Host"}
            </p>
          </div>
          <div className="px-5 py-3.5 sm:px-6">
            <p className="text-[11px] font-medium text-muted-foreground">Payment</p>
            <p className="mt-1 text-sm font-semibold text-foreground">{paymentStatusLabel}</p>
            {paymentAmount ? (
              <p className="text-[11px] tabular-nums text-muted-foreground">{paymentAmount}</p>
            ) : null}
          </div>
          <div className="px-5 py-3.5 sm:px-6">
            <p className="text-[11px] font-medium text-muted-foreground">Account Joined</p>
            <p className="mt-1 text-xs font-medium tabular-nums text-foreground">
              {joinedAt ? fmtDateTime(joinedAt) : "—"}
            </p>
          </div>
          <div className="px-5 py-3.5 sm:px-6">
            <p className="text-[11px] font-medium text-muted-foreground">Submitted</p>
            <p className="mt-1 text-xs font-medium tabular-nums text-foreground">
              {app.submittedAt
                ? fmtDateTime(app.submittedAt)
                : app.createdAt
                  ? fmtDateTime(app.createdAt)
                  : "—"}
            </p>
          </div>
        </div>
      </Card>

      {/* Main 2-Column Workspace */}
      <div className="grid items-start gap-6 lg:grid-cols-12">
        {/* Left: Application Details */}
        <Card className="divide-y divide-border lg:col-span-7">
          <div className="px-5 py-4">
            <h2 className="text-sm font-semibold text-foreground">Application Details</h2>
          </div>

          <dl className="grid gap-x-8 gap-y-4 p-5 text-sm sm:grid-cols-2">
            <div>
              <dt className="text-xs text-muted-foreground">Workspace name</dt>
              <dd className="mt-1 font-medium text-foreground">{app.name}</dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">Account type</dt>
              <dd className="mt-1 font-medium text-foreground">
                {isBusiness ? "Organisation" : "Individual Host"}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">Location</dt>
              <dd className="mt-1 text-foreground">{app.location || "—"}</dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">Activities</dt>
              <dd className="mt-1 text-foreground">{app.activities || "—"}</dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">Applicant email</dt>
              <dd className="mt-1 text-foreground">{email ?? "—"}</dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">Applicant phone</dt>
              <dd className="mt-1 tabular-nums text-foreground">{phone ?? "—"}</dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">Application created</dt>
              <dd className="mt-1 text-xs tabular-nums text-foreground">
                {app.createdAt ? fmtDateTime(app.createdAt) : "—"}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">Submitted for review</dt>
              <dd className="mt-1 text-xs tabular-nums text-foreground">
                {app.submittedAt ? fmtDateTime(app.submittedAt) : "Pending payment"}
              </dd>
            </div>
            {app.reviewedAt ? (
              <div>
                <dt className="text-xs text-muted-foreground">Reviewed</dt>
                <dd className="mt-1 text-xs tabular-nums text-foreground">
                  {fmtDateTime(app.reviewedAt)}
                </dd>
              </div>
            ) : null}
            {app.website ? (
              <div className="sm:col-span-2">
                <dt className="text-xs text-muted-foreground">Website</dt>
                <dd className="mt-1">
                  <a
                    href={
                      /^https?:\/\//i.test(app.website) ? app.website : `https://${app.website}`
                    }
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-sm font-medium text-primary hover:underline"
                  >
                    {app.website}
                    <ExternalLink className="h-3.5 w-3.5" aria-hidden />
                  </a>
                </dd>
              </div>
            ) : null}
          </dl>

          <div className="p-5">
            <p className="text-xs text-muted-foreground">About</p>
            <p className="mt-1.5 text-sm leading-relaxed text-foreground">
              {app.description || "No description provided."}
            </p>
          </div>
        </Card>

        {/* Right: Unified 2-Step Review Rail (Step 1 Payment Verification + Step 2 Application Decision) */}
        <div className="lg:sticky lg:top-20 lg:col-span-5">
          <ApplicationPaymentStep app={app} />
        </div>
      </div>
    </div>
  );
}
