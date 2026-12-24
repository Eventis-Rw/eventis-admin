"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import {
  BadgeCheck,
  CheckCircle2,
  LogOut,
  ShieldAlert,
  UserCheck,
  UserX,
} from "lucide-react";

import { setUserStatusAction } from "@/app/(console)/eventis/users/actions";
import { StatusBadge } from "@/components/eventis/users-table";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardHeader } from "@/components/ui/card";
import { Select } from "@/components/ui/input";
import { EmptyState } from "@/components/ui/states";
import { Table, Td, Th } from "@/components/ui/table";
import {
  revokeUserSessionsAction,
  setOrganisationVerificationAction,
  updateUserRoleAction,
} from "@/lib/eventis/platform-actions";
import type { UserOverview } from "@/lib/eventis/platform-data";
import { fmtDateTime, fmtNumber, fullName } from "@/lib/format";

export function UserOverviewPanel({
  overview,
  currentUserId,
  canManage,
  canVerifyOrgs,
  canManageAdmins,
}: {
  overview: UserOverview;
  currentUserId: string;
  canManage: boolean;
  canVerifyOrgs: boolean;
  canManageAdmins: boolean;
}) {
  const { user } = overview;
  const [accountType, setAccountType] = useState(user.accountType);
  const [posterKind, setPosterKind] = useState(user.posterKind);
  const [role, setRole] = useState(user.role);
  const [notice, setNotice] = useState<{ ok: boolean; message: string } | null>(null);
  const [pending, startTransition] = useTransition();

  const isSelf = user.id === currentUserId;
  const displayName = fullName({
    firstName: user.firstName,
    lastName: user.lastName,
    displayName: user.displayName,
    phone: user.phone ?? user.email ?? user.id,
  });

  function saveRole() {
    startTransition(async () => {
      const res = await updateUserRoleAction(user.id, {
        accountType,
        posterKind,
        ...(canManageAdmins ? { role } : {}),
      });
      setNotice(res);
    });
  }

  function toggleStatus() {
    startTransition(async () => {
      const res = await setUserStatusAction(
        user.id,
        user.status === "ACTIVE" ? "suspend" : "activate",
      );
      setNotice(res);
    });
  }

  function revokeSessions() {
    startTransition(async () => {
      const res = await revokeUserSessionsAction(user.id);
      setNotice(res);
    });
  }

  function toggleOrgVerify(orgId: string, currentlyVerified: boolean) {
    startTransition(async () => {
      const res = await setOrganisationVerificationAction(
        orgId,
        currentlyVerified ? "UNVERIFIED" : "VERIFIED",
      );
      setNotice(res);
    });
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link href="/eventis/users" className="text-sm font-semibold text-primary hover:underline">
          ← Back to Users
        </Link>
        <Link
          href={`/eventis/activity?userId=${encodeURIComponent(user.id)}`}
          className="text-sm font-semibold text-primary hover:underline"
        >
          View all actions by this user →
        </Link>
      </div>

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

      <Card>
        <div className="flex flex-wrap items-start justify-between gap-4 p-5">
          <div className="flex items-center gap-4">
            <Avatar name={displayName} src={user.avatarUrl} className="h-16 w-16 text-lg" />
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-xl font-bold">{displayName}</h2>
                <StatusBadge status={user.status} />
                <Badge tone="info">
                  {user.role === "ADMIN"
                    ? "Administrator"
                    : user.accountType === "POSTER"
                      ? user.posterKind === "INDIVIDUAL"
                        ? "Individual Host"
                        : "Business Organiser"
                      : user.accountType === "LOVE"
                        ? "Find Love"
                        : "Customer"}
                </Badge>
              </div>
              <p className="text-sm text-muted-foreground">
                {user.email ?? "No email"} · {user.phone ?? "No phone"} · Registered {fmtDateTime(user.createdAt)}
              </p>
              <div className="flex flex-wrap gap-1.5 pt-1">
                {overview.authProviders.map((provider) => (
                  <Badge key={provider} tone="neutral" className="capitalize">
                    Auth: {provider}
                  </Badge>
                ))}
                <Badge tone="neutral">Active sessions: {overview.activeSessions}</Badge>
                <Badge tone="neutral">
                  Last active: {user.lastSeenAt ? fmtDateTime(user.lastSeenAt) : "Never"}
                </Badge>
                {user.termsVersion ? <Badge tone="neutral">Terms v{user.termsVersion}</Badge> : null}
              </div>
            </div>
          </div>

          {canManage ? (
            <div className="flex flex-wrap gap-2">
              <Button variant="secondary" size="sm" disabled={pending} onClick={revokeSessions}>
                <LogOut className="h-3.5 w-3.5" /> Force sign-out ({overview.activeSessions})
              </Button>
              {!isSelf && (user.role !== "ADMIN" || canManageAdmins) ? (
                user.status === "ACTIVE" ? (
                  <Button variant="destructive" size="sm" disabled={pending} onClick={toggleStatus}>
                    <UserX className="h-3.5 w-3.5" /> Suspend
                  </Button>
                ) : (
                  <Button variant="success" size="sm" disabled={pending} onClick={toggleStatus}>
                    <UserCheck className="h-3.5 w-3.5" /> Reactivate
                  </Button>
                )
              ) : null}
            </div>
          ) : null}
        </div>
      </Card>

      {canManage ? (
        <Card>
          <CardHeader
            title="Role & Account Type Control"
            description="Assign whether this user is a Customer, Individual Host, Business Organiser, or Administrator."
          />
          <div className="grid gap-4 p-5 sm:grid-cols-4">
            <label className="block space-y-1 text-sm">
              Account type
              <Select
                value={accountType}
                onChange={(e) => setAccountType(e.target.value as typeof accountType)}
              >
                <option value="CUSTOMER">Customer</option>
                <option value="POSTER">Organiser / Host</option>
                <option value="LOVE">Find Love</option>
              </Select>
            </label>
            <label className="block space-y-1 text-sm">
              Host / Organiser kind
              <Select
                value={posterKind}
                onChange={(e) => setPosterKind(e.target.value as typeof posterKind)}
              >
                <option value="INDIVIDUAL">Individual Host (no org)</option>
                <option value="BUSINESS">Business Organisation</option>
              </Select>
            </label>
            {canManageAdmins ? (
              <label className="block space-y-1 text-sm">
                System role
                <Select
                  value={role}
                  disabled={isSelf}
                  onChange={(e) => setRole(e.target.value as typeof role)}
                >
                  <option value="CUSTOMER">Standard user</option>
                  <option value="ADMIN">Administrator</option>
                </Select>
              </label>
            ) : null}
            <div className="flex items-end">
              <Button onClick={saveRole} loading={pending}>
                Save role changes
              </Button>
            </div>
          </div>
        </Card>
      ) : null}

      <div className="grid gap-6 xl:grid-cols-2">
        <Card>
          <CardHeader
            title={`Owned Organisations (${overview.organisations.length})`}
            description="Manage Eventis verified badge per organisation."
          />
          {overview.organisations.length === 0 ? (
            <EmptyState
              title="No organisations"
              description="Individual hosts and customers do not own a business organisation."
            />
          ) : (
            <div className="divide-y divide-border">
              {overview.organisations.map((org) => {
                const verified = org.verificationStatus === "VERIFIED";
                return (
                  <div key={org.id} className="flex items-center justify-between gap-3 px-5 py-3.5 text-sm">
                    <div className="min-w-0">
                      <p className="flex items-center gap-1.5 font-semibold">
                        <span className="truncate">{org.name}</span>
                        {verified ? <BadgeCheck className="h-4 w-4 text-primary" /> : null}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {org.location} · {org.eventsCount} events · {org.storiesCount} stories · {org.membersCount} members
                      </p>
                    </div>
                    {canVerifyOrgs ? (
                      <Button
                        size="sm"
                        variant={verified ? "secondary" : "primary"}
                        disabled={pending}
                        onClick={() => toggleOrgVerify(org.id, verified)}
                      >
                        {verified ? "Unverify" : "Verify badge"}
                      </Button>
                    ) : (
                      <Badge tone={verified ? "success" : "neutral"}>{org.verificationStatus}</Badge>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </Card>

        <Card>
          <CardHeader
            title="Live, Find Love & Scanner Roles"
            description="Cross-platform memberships and staff assignments."
          />
          <div className="space-y-4 p-5 text-sm">
            <div className="flex items-center justify-between">
              <span className="text-muted-foreground">Live Host access</span>
              <Badge tone={overview.liveHostRequests.some((r) => r.status === "APPROVED") ? "success" : "neutral"}>
                {overview.liveHostRequests[0]?.status ?? "None"}
              </Badge>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-muted-foreground">Live Coin Wallet</span>
              <span className="font-medium tabular-nums">
                {overview.liveWallet
                  ? `${fmtNumber(Number(overview.liveWallet.balance))} coins · ${fmtNumber(Number(overview.liveWallet.earningsMinor))} RWF earnings`
                  : "No wallet"}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-muted-foreground">Find Love profile</span>
              <span className="font-medium">
                {overview.loveProfile
                  ? `@${overview.loveProfile.username} (${overview.loveProfile.city})`
                  : "None"}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-muted-foreground">Gate Scanner Staff</span>
              <span className="font-medium">
                {overview.scannerStaff.length > 0
                  ? `${overview.scannerStaff[0].status} · ${overview.scannerStaff[0].scansCount} scans`
                  : "Not assigned"}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-muted-foreground">Reports received</span>
              <Badge tone={overview.counts.reportsReceived > 0 ? "danger" : "neutral"}>
                {overview.counts.reportsReceived}
              </Badge>
            </div>
          </div>
        </Card>
      </div>

      <div className="grid gap-6 xl:grid-cols-2">
        <Card>
          <CardHeader title={`Recent Events (${overview.counts.events})`} />
          {overview.recentEvents.length === 0 ? (
            <EmptyState title="No events posted" />
          ) : (
            <Table>
              <thead>
                <tr>
                  <Th>Event</Th>
                  <Th>Date</Th>
                  <Th>Status</Th>
                  <Th className="text-right">Views</Th>
                </tr>
              </thead>
              <tbody>
                {overview.recentEvents.map((ev) => (
                  <tr key={ev.id}>
                    <Td className="max-w-[200px] truncate font-medium">{ev.title}</Td>
                    <Td className="whitespace-nowrap text-muted-foreground">{ev.startDate}</Td>
                    <Td><Badge tone="neutral">{ev.status}</Badge></Td>
                    <Td className="text-right tabular-nums">{ev.viewsCount}</Td>
                  </tr>
                ))}
              </tbody>
            </Table>
          )}
        </Card>

        <Card>
          <CardHeader title={`Recent Ticket Orders (${overview.counts.ticketOrders})`} />
          {overview.recentTicketOrders.length === 0 ? (
            <EmptyState title="No ticket orders" />
          ) : (
            <Table>
              <thead>
                <tr>
                  <Th>Code</Th>
                  <Th>Event</Th>
                  <Th className="text-right">Total</Th>
                  <Th>Status</Th>
                </tr>
              </thead>
              <tbody>
                {overview.recentTicketOrders.map((ord) => (
                  <tr key={ord.id}>
                    <Td className="font-mono text-xs font-semibold">{ord.orderCode}</Td>
                    <Td className="max-w-[180px] truncate">{ord.eventTitle}</Td>
                    <Td className="whitespace-nowrap text-right tabular-nums">
                      {fmtNumber(Number(ord.totalPriceMinor))} {ord.currency}
                    </Td>
                    <Td><Badge tone="neutral">{ord.status}</Badge></Td>
                  </tr>
                ))}
              </tbody>
            </Table>
          )}
        </Card>
      </div>

      <Card>
        <CardHeader title={`Recent Audit Trail (${overview.auditTrail.length})`} />
        {overview.auditTrail.length === 0 ? (
          <EmptyState title="No audit events recorded for this user" />
        ) : (
          <Table>
            <thead>
              <tr>
                <Th>Action</Th>
                <Th>Subject</Th>
                <Th>When</Th>
              </tr>
            </thead>
            <tbody>
              {overview.auditTrail.map((entry) => (
                <tr key={entry.id}>
                  <Td className="font-medium">{entry.action}</Td>
                  <Td className="text-muted-foreground">{entry.subjectType}</Td>
                  <Td className="whitespace-nowrap text-muted-foreground">{fmtDateTime(entry.createdAt)}</Td>
                </tr>
              ))}
            </tbody>
          </Table>
        )}
      </Card>
    </div>
  );
}
