"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { BadgeCheck, Building2, CheckCircle2, ExternalLink, ShieldAlert, User } from "lucide-react";

import { PAGE_SIZE, Pagination } from "@/components/shared/pagination";
import { StatusBadge } from "@/components/eventis/users-table";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { SearchInput, Select } from "@/components/ui/input";
import { Drawer } from "@/components/ui/overlay";
import { EmptyState } from "@/components/ui/states";
import { Table, Td, Th } from "@/components/ui/table";
import { setOrganisationVerificationAction } from "@/lib/eventis/platform-actions";
import type { AdminOrganisationRow, EnrichedAdminUser } from "@/lib/eventis/platform-data";
import { fmtDate, fmtDateTime, fullName } from "@/lib/format";

export interface OrganiserRow {
  user: EnrichedAdminUser;
  events: number;
  published: number;
}

function resolveOrganisationKind(org: AdminOrganisationRow): "BUSINESS" | "INDIVIDUAL" {
  const raw = org.businessType?.trim().toUpperCase();
  if (raw === "INDIVIDUAL") return "INDIVIDUAL";
  if (raw) return "BUSINESS";
  return org.owner.posterKind === "BUSINESS" ? "BUSINESS" : "INDIVIDUAL";
}

export function OrganisersTable({
  rows: all,
  organisations,
  eventsAvailable,
  canVerify,
}: {
  rows: OrganiserRow[];
  organisations: AdminOrganisationRow[];
  eventsAvailable: boolean;
  canVerify: boolean;
}) {
  const [tab, setTab] = useState<"organisations" | "accounts">(
    organisations.length > 0 ? "organisations" : "accounts",
  );
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("all");
  const [kindFilter, setKindFilter] = useState("all");
  const [page, setPage] = useState(1);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ ok: boolean; message: string } | null>(null);
  const [pending, startTransition] = useTransition();

  const needle = query.trim().toLowerCase();

  const orgBusinessCount = organisations.filter((org) => resolveOrganisationKind(org) === "BUSINESS").length;
  const orgIndividualCount = organisations.length - orgBusinessCount;
  const accountBusinessCount = all.filter(({ user }) => user.posterKind === "BUSINESS").length;
  const accountIndividualCount = all.length - accountBusinessCount;

  const filteredOrgs = organisations.filter((org) => {
    if (status !== "all" && org.verificationStatus !== status) return false;
    const orgKind = resolveOrganisationKind(org);
    if (kindFilter === "INDIVIDUAL" && orgKind !== "INDIVIDUAL") return false;
    if (kindFilter === "BUSINESS" && orgKind !== "BUSINESS") return false;
    if (!needle) return true;
    return [org.name, org.location, org.owner.name, org.owner.email, org.owner.phone].some((v) =>
      v?.toLowerCase().includes(needle),
    );
  });

  const filteredAccounts = all.filter(({ user }) => {
    if (status !== "all" && user.status !== status) return false;
    if (kindFilter === "INDIVIDUAL" && user.posterKind === "BUSINESS") return false;
    if (kindFilter === "BUSINESS" && user.posterKind !== "BUSINESS") return false;
    if (!needle) return true;
    return [user.organizationName, fullName(user), user.phone, user.email].some((value) =>
      value?.toLowerCase().includes(needle),
    );
  });

  const activeListLength = tab === "organisations" ? filteredOrgs.length : filteredAccounts.length;
  const pages = Math.max(1, Math.ceil(activeListLength / PAGE_SIZE));
  const current = Math.min(page, pages);
  const orgRows = filteredOrgs.slice((current - 1) * PAGE_SIZE, current * PAGE_SIZE);
  const accountRows = filteredAccounts.slice((current - 1) * PAGE_SIZE, current * PAGE_SIZE);
  const selected = all.find(({ user }) => user.id === selectedId) ?? null;

  function toggleVerify(org: AdminOrganisationRow) {
    const next = org.verificationStatus === "VERIFIED" ? "UNVERIFIED" : "VERIFIED";
    startTransition(async () => {
      const res = await setOrganisationVerificationAction(org.id, next);
      setNotice(res);
    });
  }

  return (
    <div className="space-y-4">
      {notice ? (
        <div
          role="status"
          className={`flex items-center justify-between gap-3 rounded-xl px-4 py-3 text-sm font-medium ${
            notice.ok ? "bg-success-soft text-success" : "bg-destructive-soft text-destructive"
          }`}
        >
          <span className="flex items-center gap-2">
            {notice.ok ? <CheckCircle2 className="h-4 w-4" /> : <ShieldAlert className="h-4 w-4" />}
            {notice.message}
          </span>
          <button type="button" className="text-xs underline" onClick={() => setNotice(null)}>
            Dismiss
          </button>
        </div>
      ) : null}

      <div className="flex flex-wrap gap-2">
        <Button
          variant={tab === "organisations" ? "primary" : "secondary"}
          size="sm"
          onClick={() => {
            setTab("organisations");
            setStatus("all");
            setPage(1);
          }}
        >
          <Building2 className="h-4 w-4" /> Organisations ({organisations.length})
        </Button>
        <Button
          variant={tab === "accounts" ? "primary" : "secondary"}
          size="sm"
          onClick={() => {
            setTab("accounts");
            setStatus("all");
            setPage(1);
          }}
        >
          <User className="h-4 w-4" /> Hosts &amp; Organiser Accounts ({all.length})
        </Button>
      </div>

      {tab === "organisations" ? (
        <Card>
          <div className="grid gap-3 border-b border-border p-4 sm:grid-cols-[1fr_190px_190px]">
            <SearchInput
              aria-label="Search organisations"
              placeholder="Search organisation name, owner, location…"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setPage(1);
              }}
            />
            <Select
              aria-label="Filter by host type"
              value={kindFilter}
              onChange={(e) => {
                setKindFilter(e.target.value);
                setPage(1);
              }}
            >
              <option value="all">All types ({organisations.length})</option>
              <option value="BUSINESS">Organisations ({orgBusinessCount})</option>
              <option value="INDIVIDUAL">Individual Hosts ({orgIndividualCount})</option>
            </Select>
            <Select
              aria-label="Filter by verification"
              value={status}
              onChange={(e) => {
                setStatus(e.target.value);
                setPage(1);
              }}
            >
              <option value="all">All verification states</option>
              <option value="VERIFIED">Verified</option>
              <option value="UNVERIFIED">Unverified</option>
              <option value="PENDING">Pending</option>
              <option value="REJECTED">Rejected</option>
            </Select>
          </div>

          {orgRows.length === 0 ? (
            <EmptyState
              title="No organisations found"
              description="Organiser workspaces created by organisations and individual hosts appear here."
            />
          ) : (
            <Table>
              <thead>
                <tr>
                  <Th>Workspace</Th>
                  <Th>Type</Th>
                  <Th>Owner</Th>
                  <Th>Activity</Th>
                  <Th>Verification</Th>
                  <Th className="text-right">Badge Control</Th>
                </tr>
              </thead>
              <tbody>
                {orgRows.map((org) => {
                  const verified = org.verificationStatus === "VERIFIED";
                  const orgKind = resolveOrganisationKind(org);
                  return (
                    <tr key={org.id}>
                      <Td>
                        <div className="flex items-center gap-3">
                          <Avatar name={org.name} src={org.logoUrl} />
                          <div className="min-w-0">
                            <p className="flex items-center gap-1.5 font-semibold">
                              <span className="max-w-[200px] truncate">{org.name}</span>
                              {verified ? <BadgeCheck className="h-4 w-4 shrink-0 text-primary" /> : null}
                            </p>
                            <p className="max-w-[220px] truncate text-xs text-muted-foreground">
                              {org.location}
                              {org.owner.activePlan ? ` · ${org.owner.activePlan}` : ""}
                            </p>
                          </div>
                        </div>
                      </Td>
                      <Td>
                        <Badge tone={orgKind === "BUSINESS" ? "info" : "warning"}>
                          {orgKind === "BUSINESS" ? "Organisation" : "Individual Host"}
                        </Badge>
                      </Td>
                      <Td>
                        <Link
                          href={`/eventis/users/${org.owner.id}`}
                          className="font-medium text-primary hover:underline"
                        >
                          {org.owner.name}
                        </Link>
                        <span className="block text-xs text-muted-foreground">
                          {org.owner.email ?? org.owner.phone ?? "—"}
                        </span>
                      </Td>
                      <Td className="whitespace-nowrap text-xs text-muted-foreground tabular-nums">
                        {org.eventsCount} events · {org.storiesCount} stories · {org.membersCount} members
                      </Td>
                      <Td>
                        <Badge tone={verified ? "success" : org.verificationStatus === "REJECTED" ? "danger" : "neutral"}>
                          {org.verificationStatus}
                        </Badge>
                      </Td>
                      <Td className="text-right">
                        {canVerify ? (
                          <Button
                            size="sm"
                            variant={verified ? "secondary" : "primary"}
                            disabled={pending}
                            onClick={() => toggleVerify(org)}
                          >
                            {verified ? "Revoke badge" : "Verify badge"}
                          </Button>
                        ) : null}
                      </Td>
                    </tr>
                  );
                })}
              </tbody>
            </Table>
          )}
          <Pagination page={current} total={filteredOrgs.length} onPage={setPage} />
        </Card>
      ) : (
        <Card>
          <div className="grid gap-3 border-b border-border p-4 sm:grid-cols-[1fr_210px_180px]">
            <SearchInput
              aria-label="Search organisers"
              placeholder="Search host, organisation, phone, email…"
              value={query}
              onChange={(event) => {
                setQuery(event.target.value);
                setPage(1);
              }}
            />
            <Select
              aria-label="Filter by host kind"
              value={kindFilter}
              onChange={(e) => {
                setKindFilter(e.target.value);
                setPage(1);
              }}
            >
              <option value="all">All host types ({all.length})</option>
              <option value="BUSINESS">Organisations ({accountBusinessCount})</option>
              <option value="INDIVIDUAL">Individual Hosts ({accountIndividualCount})</option>
            </Select>
            <Select
              aria-label="Filter by status"
              value={status}
              onChange={(event) => {
                setStatus(event.target.value);
                setPage(1);
              }}
            >
              <option value="all">All statuses</option>
              <option value="ACTIVE">Active</option>
              <option value="INACTIVE">Suspended</option>
            </Select>
          </div>

          {accountRows.length === 0 ? (
            <EmptyState
              title="No organiser accounts match"
              description="Individual hosts and business organiser accounts appear here."
            />
          ) : (
            <Table>
              <thead>
                <tr>
                  <Th>Host / Organisation</Th>
                  <Th>Type</Th>
                  <Th>Contact</Th>
                  <Th>Events</Th>
                  <Th>Registered</Th>
                  <Th>Status</Th>
                  <Th className="text-right">Inspect</Th>
                </tr>
              </thead>
              <tbody>
                {accountRows.map(({ user, events, published }) => (
                  <tr
                    key={user.id}
                    className="cursor-pointer hover:bg-muted/60"
                    onClick={() => setSelectedId(user.id)}
                  >
                    <Td>
                      <div className="flex items-center gap-3">
                        <Avatar name={user.organizationName ?? fullName(user)} src={user.avatarUrl} />
                        <div className="min-w-0">
                          <span className="flex max-w-[200px] items-center gap-1 truncate font-semibold">
                            <span className="truncate">
                              {user.posterKind === "INDIVIDUAL"
                                ? fullName(user)
                                : user.organizationName ?? fullName(user)}
                            </span>
                            {(user.verifiedOrganisationsCount ?? 0) > 0 ? (
                              <BadgeCheck className="h-3.5 w-3.5 shrink-0 text-primary" />
                            ) : null}
                          </span>
                          <span className="block text-xs text-muted-foreground">
                            {user.organisationsCount ?? 0} orgs
                          </span>
                        </div>
                      </div>
                    </Td>
                    <Td>
                      <Badge tone={user.posterKind === "BUSINESS" ? "info" : "warning"}>
                        {user.posterKind === "BUSINESS" ? "Organisation" : "Individual Host"}
                      </Badge>
                    </Td>
                    <Td>
                      <span className="block">{fullName(user)}</span>
                      <span className="block text-xs text-muted-foreground">
                        {user.email ?? user.phone ?? "No contact"}
                      </span>
                    </Td>
                    <Td className="tabular-nums">
                      {eventsAvailable ? `${events} (${published} published)` : "—"}
                    </Td>
                    <Td className="whitespace-nowrap text-muted-foreground">{fmtDate(user.createdAt)}</Td>
                    <Td>
                      <StatusBadge status={user.status} />
                    </Td>
                    <Td className="text-right" onClick={(e) => e.stopPropagation()}>
                      <Link
                        href={`/eventis/users/${user.id}`}
                        className="inline-flex items-center gap-1 rounded-lg border border-border px-2.5 py-1 text-xs font-semibold hover:bg-muted"
                      >
                        360° <ExternalLink className="h-3 w-3" />
                      </Link>
                    </Td>
                  </tr>
                ))}
              </tbody>
            </Table>
          )}
          <Pagination page={current} total={filteredAccounts.length} onPage={setPage} />
        </Card>
      )}

      <Drawer
        open={selected !== null}
        onClose={() => setSelectedId(null)}
        title={selected?.user.organizationName ?? (selected ? fullName(selected.user) : "")}
        description={selected ? `Account ${selected.user.id}` : undefined}
      >
        {selected ? (
          <div className="space-y-5">
            <div className="flex flex-wrap gap-2">
              <StatusBadge status={selected.user.status} />
              <Badge tone={selected.user.posterKind === "BUSINESS" ? "info" : "warning"}>
                {selected.user.posterKind === "BUSINESS" ? "Organisation" : "Individual Host"}
              </Badge>
            </div>
            <dl className="grid grid-cols-[120px_1fr] gap-x-3 gap-y-3 text-sm">
              {[
                ["Contact person", fullName(selected.user)],
                ["Phone", selected.user.phone],
                ["Email", selected.user.email],
                ["Location", selected.user.location],
                ["Registered", fmtDateTime(selected.user.createdAt)],
                ["Events", eventsAvailable ? `${selected.events} total, ${selected.published} published` : null],
                ["Description", selected.user.organizationDescription],
              ].map(([label, value]) => (
                <div key={label} className="contents">
                  <dt className="text-muted-foreground">{label}</dt>
                  <dd className="break-words font-medium">{value || "—"}</dd>
                </div>
              ))}
            </dl>
            <Link
              href={`/eventis/users/${selected.user.id}`}
              className="inline-flex items-center gap-1.5 text-sm font-semibold text-primary hover:underline"
            >
              Manage roles, sessions &amp; organisations <ExternalLink className="h-3.5 w-3.5" />
            </Link>
          </div>
        ) : null}
      </Drawer>
    </div>
  );
}
