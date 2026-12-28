"use client";

import { useMemo, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Check, Copy, Eye, EyeOff, Plus, RefreshCw, UserPlus, X } from "lucide-react";

import { PAGE_SIZE, Pagination } from "@/components/shared/pagination";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input, SearchInput, Select } from "@/components/ui/input";
import { Dialog } from "@/components/ui/overlay";
import { Table, Td, Th } from "@/components/ui/table";
import {
  assignConsoleRoleAction,
  createAdministratorAction,
  deleteConsoleRoleAction,
  provisionStandardRolesAction,
  resetAdministratorPasswordAction,
  revokeAdministratorSessionsAction,
  saveConsoleRoleAction,
  setAdministratorStatusAction,
} from "@/lib/eventis/console-actions";
import {
  consolePermissions,
  EVENTIS_ROLE_PRESETS,
  type ConsoleAdministrator,
  type ConsolePermission,
  type ConsoleRoles,
} from "@/lib/eventis/console-settings";
import { fmtNumber } from "@/lib/format";
import { cn } from "@/lib/utils";

export type StaffTab = "accounts" | "roles";

const PERMISSION_GROUPS: {
  id: string;
  label: string;
  permissions: ConsolePermission[];
}[] = [
  {
    id: "users",
    label: "Users & Activity",
    permissions: ["users:read", "users:manage", "activity:read", "audit:read"],
  },
  {
    id: "events",
    label: "Events, Stories & Bookings",
    permissions: [
      "events:read",
      "events:manage",
      "stories:manage",
      "bookings:read",
      "bookings:manage",
    ],
  },
  {
    id: "organisers",
    label: "Organisers & Payments",
    permissions: [
      "organisers:verify",
      "promotions:manage",
      "subscriptions:activate",
      "catalog:manage",
      "installments:manage",
      "payments:subscriptions:manage",
    ],
  },
  {
    id: "chats",
    label: "Chats & Reports",
    permissions: [
      "reports:manage",
      "chat:view",
      "chat:direct:view",
      "chat:groups:view",
      "chat:groups:manage",
      "chat:groups:suspend",
      "chat:groups:delete",
      "chat:members:manage",
      "chat:reports:view",
      "chat:reports:manage",
      "chat:moderation:manage",
      "chat:analytics:view",
    ],
  },
  {
    id: "live",
    label: "Live Rooms",
    permissions: ["live:rooms:manage"],
  },
  {
    id: "platform",
    label: "Platform & Find Love",
    permissions: ["settings:manage", "findlove:manage"],
  },
];

export function StaffWorkspace({
  actorId,
  data,
  initialTab = "accounts",
}: {
  actorId: string;
  data: ConsoleRoles;
  initialTab?: StaffTab;
}) {
  const router = useRouter();
  const [tab, setTab] = useState<StaffTab>(initialTab);
  const [notice, setNotice] = useState<{ ok: boolean; message: string } | null>(null);

  const [staffQuery, setStaffQuery] = useState("");
  const [roleFilter, setRoleFilter] = useState("all");
  const [page, setPage] = useState(1);

  const [roleQuery, setRoleQuery] = useState("");

  const [addingStaff, setAddingStaff] = useState(false);
  const [managingStaff, setManagingStaff] = useState<ConsoleAdministrator | null>(null);
  const [editingRole, setEditingRole] = useState<
    ConsoleRoles["roles"][number] | "new" | null
  >(null);
  const [provisioningRoles, startProvisioningRoles] = useTransition();

  const roleMap = useMemo(
    () => new Map(data.roles.map((r) => [r.id, r])),
    [data.roles],
  );

  const missingPresetsCount = useMemo(() => {
    const existing = new Set(data.roles.map((r) => r.name.trim().toLowerCase()));
    return EVENTIS_ROLE_PRESETS.filter(
      (p) => !existing.has(p.name.toLowerCase()),
    ).length;
  }, [data.roles]);

  const filteredStaff = useMemo(() => {
    const q = staffQuery.trim().toLowerCase();
    return data.administrators.filter((a) => {
      if (roleFilter === "super" && a.consoleRoleId !== null) return false;
      if (roleFilter !== "all" && roleFilter !== "super" && a.consoleRoleId !== roleFilter) {
        return false;
      }
      if (!q) return true;
      const roleName = a.consoleRoleId
        ? (roleMap.get(a.consoleRoleId)?.name ?? "")
        : "super admin unrestricted";
      return [a.displayName ?? "", a.email ?? "", a.phone, roleName]
        .join(" ")
        .toLowerCase()
        .includes(q);
    });
  }, [data.administrators, staffQuery, roleFilter, roleMap]);

  const filteredRoles = useMemo(() => {
    const q = roleQuery.trim().toLowerCase();
    if (!q) return data.roles;
    return data.roles.filter((r) =>
      [r.name, ...r.permissions.map((p) => consolePermissions[p] ?? p)]
        .join(" ")
        .toLowerCase()
        .includes(q),
    );
  }, [data.roles, roleQuery]);

  const totalPages = Math.max(1, Math.ceil(filteredStaff.length / PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  const visibleStaff = filteredStaff.slice(
    (currentPage - 1) * PAGE_SIZE,
    currentPage * PAGE_SIZE,
  );
  const hasStaffFilters = Boolean(staffQuery.trim()) || roleFilter !== "all";

  function handleProvisionStandardRoles() {
    if (provisioningRoles) return;
    setNotice(null);
    startProvisioningRoles(async () => {
      const res = await provisionStandardRolesAction();
      setNotice(res);
      if (res.ok) router.refresh();
    });
  }

  return (
    <div className="space-y-6">
      {/* Clean Header */}
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-border pb-4">
        <div className="space-y-1">
          <h1 className="text-2xl font-bold tracking-tight text-foreground">Staff</h1>
          <p className="text-xs text-muted-foreground tabular-nums">
            {fmtNumber(data.administrators.length)}{" "}
            {data.administrators.length === 1 ? "account" : "accounts"} ·{" "}
            {fmtNumber(data.roles.length)}{" "}
            {data.roles.length === 1 ? "role" : "roles"}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {tab === "accounts" ? (
            <Button size="sm" onClick={() => setAddingStaff(true)}>
              <UserPlus className="h-3.5 w-3.5" />
              Add staff
            </Button>
          ) : (
            <>
              {missingPresetsCount > 0 ? (
                <Button
                  size="sm"
                  variant="secondary"
                  loading={provisioningRoles}
                  onClick={handleProvisionStandardRoles}
                >
                  Create standard roles ({missingPresetsCount})
                </Button>
              ) : null}
              <Button size="sm" onClick={() => setEditingRole("new")}>
                <Plus className="h-3.5 w-3.5" />
                New role
              </Button>
            </>
          )}
        </div>
      </div>

      {/* Inline Feedback */}
      {notice ? (
        <div
          role="status"
          className={cn(
            "flex items-center justify-between gap-3 rounded-lg border px-3.5 py-2.5 text-xs font-medium",
            notice.ok
              ? "border-success/25 bg-success-soft text-success"
              : "border-destructive/25 bg-destructive-soft text-destructive",
          )}
        >
          <span>{notice.message}</span>
          <button
            type="button"
            onClick={() => setNotice(null)}
            aria-label="Dismiss"
            className="opacity-80 hover:opacity-100"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      ) : null}

      <Card>
        {/* Underline Tabs */}
        <div className="flex items-center justify-between gap-4 border-b border-border px-4 sm:px-5">
          <div
            role="tablist"
            aria-label="Staff management"
            className="flex items-center gap-5 overflow-x-auto"
          >
            {(
              [
                {
                  id: "accounts" as const,
                  label: "Staff accounts",
                  count: data.administrators.length,
                },
                {
                  id: "roles" as const,
                  label: "Roles & permissions",
                  count: data.roles.length,
                },
              ] as const
            ).map((item) => {
              const active = tab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => {
                    setTab(item.id);
                    setNotice(null);
                  }}
                  className={cn(
                    "relative inline-flex shrink-0 items-center gap-2 whitespace-nowrap py-3.5 text-sm font-semibold transition-colors",
                    active
                      ? "text-foreground"
                      : "text-muted-foreground hover:text-foreground",
                  )}
                >
                  <span>{item.label}</span>
                  <span
                    className={cn(
                      "rounded-md px-1.5 py-0.5 text-[11px] font-semibold tabular-nums",
                      active
                        ? "bg-surface text-foreground"
                        : "bg-surface/60 text-muted-foreground",
                    )}
                  >
                    {fmtNumber(item.count)}
                  </span>
                  {active ? (
                    <span className="absolute inset-x-0 -bottom-px h-0.5 rounded-full bg-primary" />
                  ) : null}
                </button>
              );
            })}
          </div>
        </div>

        {/* Tab 1: Staff Accounts */}
        {tab === "accounts" ? (
          <div>
            {data.administrators.length > 1 || hasStaffFilters ? (
              <div className="flex flex-wrap items-center gap-2.5 border-b border-border bg-surface/25 px-4 py-3 sm:px-5">
                <div className="min-w-[220px] flex-1 sm:max-w-xs">
                  <SearchInput
                    aria-label="Search staff"
                    placeholder="Search name, email, phone, or role…"
                    value={staffQuery}
                    onChange={(e) => {
                      setStaffQuery(e.target.value);
                      setPage(1);
                    }}
                  />
                </div>

                <Select
                  aria-label="Filter by role"
                  value={roleFilter}
                  onChange={(e) => {
                    setRoleFilter(e.target.value);
                    setPage(1);
                  }}
                  className="w-auto min-w-[164px]"
                >
                  <option value="all">All roles</option>
                  <option value="super">Super Admin</option>
                  {data.roles.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.name}
                    </option>
                  ))}
                </Select>

                {hasStaffFilters ? (
                  <button
                    type="button"
                    onClick={() => {
                      setStaffQuery("");
                      setRoleFilter("all");
                      setPage(1);
                    }}
                    className="text-xs font-medium text-muted-foreground hover:text-foreground"
                  >
                    Clear filters
                  </button>
                ) : null}
              </div>
            ) : null}

            {visibleStaff.length === 0 ? (
              <div className="px-6 py-12 text-center text-xs text-muted-foreground">
                No staff accounts match your filters.
              </div>
            ) : (
              <Table>
                <thead>
                  <tr>
                    <Th>Staff member</Th>
                    <Th>Phone</Th>
                    <Th>Role</Th>
                    <Th>Status</Th>
                    <Th className="text-right">Action</Th>
                  </tr>
                </thead>
                <tbody>
                  {visibleStaff.map((member) => {
                    const isSelf = member.id === actorId;
                    const assignedRole = member.consoleRoleId
                      ? roleMap.get(member.consoleRoleId)
                      : null;
                    const label = member.displayName || member.email || member.phone;
                    const isActive = (member.status ?? "ACTIVE") === "ACTIVE";

                    return (
                      <tr key={member.id}>
                        <Td>
                          <div className="flex items-center gap-3">
                            <Avatar
                              name={label}
                              src={member.avatarUrl ?? null}
                              className="h-8 w-8 text-xs"
                            />
                            <div className="min-w-0">
                              <p className="truncate font-semibold text-foreground">
                                {label}
                                {isSelf ? (
                                  <span className="ml-1.5 text-xs font-normal text-muted-foreground">
                                    (You)
                                  </span>
                                ) : null}
                              </p>
                              {member.email ? (
                                <p className="truncate text-xs text-muted-foreground">
                                  {member.email}
                                </p>
                              ) : null}
                            </div>
                          </div>
                        </Td>
                        <Td className="whitespace-nowrap text-xs text-muted-foreground">
                          {member.phone || "—"}
                        </Td>
                        <Td className="whitespace-nowrap font-medium text-foreground">
                          {assignedRole ? assignedRole.name : "Super Admin"}
                        </Td>
                        <Td>
                          <Badge tone={isActive ? "success" : "danger"} dot>
                            {isActive ? "Active" : "Suspended"}
                          </Badge>
                        </Td>
                        <Td className="text-right">
                          {isSelf ? (
                            <Link
                              href="/eventis/settings?tab=account"
                              className="inline-flex h-8 items-center justify-center rounded-lg border border-border bg-surface/60 px-3 text-xs font-semibold text-foreground transition-colors hover:bg-surface"
                            >
                              My account
                            </Link>
                          ) : (
                            <Button
                              size="sm"
                              variant="secondary"
                              onClick={() => setManagingStaff(member)}
                            >
                              Manage
                            </Button>
                          )}
                        </Td>
                      </tr>
                    );
                  })}
                </tbody>
              </Table>
            )}

            {filteredStaff.length > PAGE_SIZE ? (
              <Pagination
                page={currentPage}
                total={filteredStaff.length}
                onPage={setPage}
              />
            ) : null}
          </div>
        ) : null}

        {/* Tab 2: Roles & Permissions */}
        {tab === "roles" ? (
          <div>
            {data.roles.length > 0 || roleQuery.trim() ? (
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border bg-surface/25 px-4 py-3 sm:px-5">
                <div className="min-w-[220px] flex-1 sm:max-w-xs">
                  <SearchInput
                    aria-label="Search roles"
                    placeholder="Search role or permission…"
                    value={roleQuery}
                    onChange={(e) => setRoleQuery(e.target.value)}
                  />
                </div>
                {roleQuery.trim() ? (
                  <button
                    type="button"
                    onClick={() => setRoleQuery("")}
                    className="text-xs font-medium text-muted-foreground hover:text-foreground"
                  >
                    Clear search
                  </button>
                ) : null}
              </div>
            ) : null}

            {filteredRoles.length === 0 ? (
              <div className="flex flex-col items-center justify-center gap-2 px-6 py-14 text-center">
                <p className="text-sm font-semibold text-foreground">
                  {roleQuery.trim() ? "No matching roles" : "No staff roles yet"}
                </p>
                <p className="max-w-sm text-xs leading-relaxed text-muted-foreground">
                  Create the 5 standard Eventis staff roles or define a custom role.
                </p>
                {!roleQuery.trim() ? (
                  <div className="mt-2 flex flex-wrap items-center justify-center gap-2">
                    <Button
                      size="sm"
                      loading={provisioningRoles}
                      onClick={handleProvisionStandardRoles}
                    >
                      Create 5 standard roles
                    </Button>
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => setEditingRole("new")}
                    >
                      <Plus className="h-3.5 w-3.5" />
                      Custom role
                    </Button>
                  </div>
                ) : null}
              </div>
            ) : (
              <Table>
                <thead>
                  <tr>
                    <Th>Role</Th>
                    <Th>Access areas</Th>
                    <Th className="text-right">Permissions</Th>
                    <Th className="text-right">Staff</Th>
                    <Th className="text-right">Action</Th>
                  </tr>
                </thead>
                <tbody>
                  {filteredRoles.map((role) => {
                    const assignedCount = data.administrators.filter(
                      (a) => a.consoleRoleId === role.id,
                    ).length;
                    const matchedGroups = PERMISSION_GROUPS.filter((g) =>
                      g.permissions.some((p) => role.permissions.includes(p)),
                    ).map((g) => g.label);

                    return (
                      <tr key={role.id}>
                        <Td className="whitespace-nowrap font-semibold text-foreground">
                          {role.name}
                        </Td>
                        <Td className="max-w-[360px] truncate text-xs text-muted-foreground">
                          {matchedGroups.length > 0 ? matchedGroups.join(", ") : "—"}
                        </Td>
                        <Td className="text-right font-medium tabular-nums">
                          {fmtNumber(role.permissions.length)}
                        </Td>
                        <Td className="text-right font-medium tabular-nums">
                          {fmtNumber(assignedCount)}
                        </Td>
                        <Td className="text-right">
                          <Button
                            size="sm"
                            variant="secondary"
                            onClick={() => setEditingRole(role)}
                          >
                            Edit
                          </Button>
                        </Td>
                      </tr>
                    );
                  })}
                </tbody>
              </Table>
            )}
          </div>
        ) : null}
      </Card>

      {/* Add Staff Modal */}
      {addingStaff ? (
        <AddStaffModal
          roles={data.roles}
          onClose={() => setAddingStaff(false)}
          onSaved={(msg) => {
            setAddingStaff(false);
            setNotice({ ok: true, message: msg });
            router.refresh();
          }}
        />
      ) : null}

      {/* Manage Staff Modal */}
      {managingStaff ? (
        <ManageStaffModal
          key={managingStaff.id}
          member={managingStaff}
          roles={data.roles}
          onClose={() => setManagingStaff(null)}
          onSaved={(msg) => {
            setManagingStaff(null);
            setNotice({ ok: true, message: msg });
            router.refresh();
          }}
        />
      ) : null}

      {/* Create / Edit Role Modal */}
      {editingRole !== null ? (
        <StaffRoleModal
          key={editingRole === "new" ? "new-role" : editingRole.id}
          role={editingRole === "new" ? null : editingRole}
          assignedCount={
            editingRole === "new"
              ? 0
              : data.administrators.filter((a) => a.consoleRoleId === editingRole.id).length
          }
          onClose={() => setEditingRole(null)}
          onSaved={(msg) => {
            setEditingRole(null);
            setNotice({ ok: true, message: msg });
            router.refresh();
          }}
        />
      ) : null}
    </div>
  );
}

function generateSecurePassword(length = 16): string {
  const upper = "ABCDEFGHJKLMNPQRSTUVWXYZ";
  const lower = "abcdefghijkmnopqrstuvwxyz";
  const digits = "23456789";
  const symbols = "!@#$%&*-_";
  const all = upper + lower + digits + symbols;
  const bytes = new Uint32Array(length);
  crypto.getRandomValues(bytes);
  // Guarantee at least one character from each set
  const chars = [
    upper[bytes[0] % upper.length],
    lower[bytes[1] % lower.length],
    digits[bytes[2] % digits.length],
    symbols[bytes[3] % symbols.length],
  ];
  for (let i = 4; i < length; i += 1) {
    chars.push(all[bytes[i] % all.length]);
  }
  // Fisher-Yates shuffle
  const shuffleBytes = new Uint32Array(chars.length);
  crypto.getRandomValues(shuffleBytes);
  for (let i = chars.length - 1; i > 0; i -= 1) {
    const j = shuffleBytes[i] % (i + 1);
    const tmp = chars[i];
    chars[i] = chars[j];
    chars[j] = tmp;
  }
  return chars.join("");
}

function AddStaffModal({
  roles,
  onClose,
  onSaved,
}: {
  roles: ConsoleRoles["roles"];
  onClose: () => void;
  onSaved: (message: string) => void;
}) {
  const roleOptions = useMemo(() => {
    const existingNames = new Set(roles.map((r) => r.name.trim().toLowerCase()));
    const list: { value: string; label: string }[] = roles.map((r) => ({
      value: r.id,
      label: r.name,
    }));
    for (const preset of EVENTIS_ROLE_PRESETS) {
      if (!existingNames.has(preset.name.toLowerCase())) {
        list.push({ value: `preset:${preset.id}`, label: preset.name });
      }
    }
    return list;
  }, [roles]);

  const [displayName, setDisplayName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [roleId, setRoleId] = useState(roleOptions[0]?.value ?? "");
  const [copiedBundle, setCopiedBundle] = useState(false);
  const [createdCredentials, setCreatedCredentials] = useState<{
    name: string;
    email: string;
    roleName: string;
    password: string;
  } | null>(null);
  const [error, setError] = useState("");
  const [pending, startTransition] = useTransition();

  const selectedRoleLabel = useMemo(
    () => roleOptions.find((r) => r.value === roleId)?.label ?? "Super Admin",
    [roleOptions, roleId],
  );

  const trimmedName = displayName.trim();
  const trimmedEmail = email.trim().toLowerCase();
  const emailValid = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail);
  const passwordValid = password.length >= 12;
  const canSubmit = trimmedName.length >= 2 && emailValid && passwordValid && !pending;

  async function copyCredentials(text: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedBundle(true);
      window.setTimeout(() => setCopiedBundle(false), 1800);
    } catch {
      // Clipboard unavailable
    }
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (trimmedName.length < 2) {
      setError("Enter a full name.");
      return;
    }
    if (!emailValid) {
      setError("Enter a valid email address.");
      return;
    }
    if (!passwordValid) {
      setError("Password must be at least 12 characters.");
      return;
    }
    setError("");
    startTransition(async () => {
      const res = await createAdministratorAction({
        displayName: trimmedName,
        email: trimmedEmail,
        phone: phone.trim() || null,
        password,
        roleId: roleId || null,
      });
      if (!res.ok) {
        setError(res.message);
        return;
      }
      setCreatedCredentials({
        name: trimmedName,
        email: trimmedEmail,
        roleName: selectedRoleLabel,
        password,
      });
    });
  }

  if (createdCredentials) {
    const handoffText = [
      `Name: ${createdCredentials.name}`,
      `Role: ${createdCredentials.roleName}`,
      `Email: ${createdCredentials.email}`,
      `Password: ${createdCredentials.password}`,
    ].join("\n");

    return (
      <Dialog
        open
        onClose={() => onSaved(`${createdCredentials.name} added.`)}
        size="md"
        title="Staff member added"
        footer={
          <>
            <Button
              size="sm"
              variant="secondary"
              onClick={() => copyCredentials(handoffText)}
            >
              {copiedBundle ? (
                <Check className="h-3.5 w-3.5 text-success" />
              ) : (
                <Copy className="h-3.5 w-3.5" />
              )}
              {copiedBundle ? "Copied" : "Copy credentials"}
            </Button>
            <Button size="sm" onClick={() => onSaved(`${createdCredentials.name} added.`)}>
              Done
            </Button>
          </>
        }
      >
        <dl className="divide-y divide-border/70 text-sm">
          <div className="flex items-center justify-between gap-4 py-2.5">
            <dt className="text-muted-foreground">Name</dt>
            <dd className="font-semibold text-foreground">{createdCredentials.name}</dd>
          </div>
          <div className="flex items-center justify-between gap-4 py-2.5">
            <dt className="text-muted-foreground">Role</dt>
            <dd className="font-medium text-foreground">{createdCredentials.roleName}</dd>
          </div>
          <div className="flex items-center justify-between gap-4 py-2.5">
            <dt className="text-muted-foreground">Email</dt>
            <dd className="text-foreground">{createdCredentials.email}</dd>
          </div>
          <div className="flex items-center justify-between gap-4 py-2.5">
            <dt className="text-muted-foreground">Password</dt>
            <dd className="font-semibold text-foreground tabular-nums">
              {createdCredentials.password}
            </dd>
          </div>
        </dl>
      </Dialog>
    );
  }

  return (
    <Dialog
      open
      onClose={onClose}
      size="xl"
      title="Add staff member"
      footer={
        <>
          <Button size="sm" variant="ghost" disabled={pending} onClick={onClose}>
            Cancel
          </Button>
          <Button
            type="submit"
            form="add-staff-form"
            size="sm"
            loading={pending}
            disabled={!canSubmit}
          >
            Add staff
          </Button>
        </>
      }
    >
      <form id="add-staff-form" onSubmit={handleSubmit} className="space-y-4">
        {error ? (
          <p role="alert" className="text-xs font-medium text-destructive">
            {error}
          </p>
        ) : null}

        <div className="grid gap-4 sm:grid-cols-2">
          <label className="block space-y-1.5 text-xs font-medium text-muted-foreground">
            <span>Full name</span>
            <Input
              autoFocus
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              required
              minLength={2}
              maxLength={60}
            />
          </label>

          <label className="block space-y-1.5 text-xs font-medium text-muted-foreground">
            <span>Email</span>
            <Input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              autoComplete="off"
              required
              maxLength={254}
            />
          </label>

          <label className="block space-y-1.5 text-xs font-medium text-muted-foreground">
            <span className="flex items-center justify-between">
              <span>Phone</span>
              <span className="font-normal opacity-75">Optional</span>
            </span>
            <Input
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              maxLength={30}
            />
          </label>

          <label className="block space-y-1.5 text-xs font-medium text-muted-foreground">
            <span>Role</span>
            <Select value={roleId} onChange={(e) => setRoleId(e.target.value)}>
              {roleOptions.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
              <option value="">Super Admin</option>
            </Select>
          </label>

          <div className="space-y-1.5 sm:col-span-2">
            <div className="flex items-center justify-between text-xs">
              <label
                htmlFor="new-staff-password"
                className="font-medium text-muted-foreground"
              >
                Password
              </label>
              <button
                type="button"
                onClick={() => {
                  setPassword(generateSecurePassword(16));
                  setShowPassword(true);
                }}
                className="inline-flex items-center gap-1 font-semibold text-primary hover:underline"
              >
                <RefreshCw className="h-3 w-3" />
                Generate
              </button>
            </div>
            <div className="relative">
              <Input
                id="new-staff-password"
                type={showPassword ? "text" : "password"}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Minimum 12 characters"
                autoComplete="new-password"
                minLength={12}
                required
                className="pr-10"
              />
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                aria-label={showPassword ? "Hide password" : "Show password"}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-1 text-muted-foreground hover:text-foreground"
              >
                {showPassword ? (
                  <EyeOff className="h-4 w-4" aria-hidden />
                ) : (
                  <Eye className="h-4 w-4" aria-hidden />
                )}
              </button>
            </div>
          </div>
        </div>
      </form>
    </Dialog>
  );
}

function ManageStaffModal({
  member,
  roles,
  onClose,
  onSaved,
}: {
  member: ConsoleAdministrator;
  roles: ConsoleRoles["roles"];
  onClose: () => void;
  onSaved: (message: string) => void;
}) {
  const [roleId, setRoleId] = useState(member.consoleRoleId ?? "");
  const [newPassword, setNewPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [pending, startTransition] = useTransition();

  const isActive = (member.status ?? "ACTIVE") === "ACTIVE";
  const label = member.displayName || member.email || member.phone;

  function runAction(fn: () => Promise<{ ok: boolean; message: string }>) {
    setError("");
    startTransition(async () => {
      const res = await fn();
      if (!res.ok) {
        setError(res.message);
        return;
      }
      onSaved(res.message);
    });
  }

  return (
    <Dialog
      open
      onClose={onClose}
      size="lg"
      title={label}
      description={[member.email, member.phone].filter(Boolean).join(" · ") || "Staff account"}
      footer={
        <Button size="sm" variant="secondary" disabled={pending} onClick={onClose}>
          Close
        </Button>
      }
    >
      <div className="space-y-5">
        {error ? (
          <div className="rounded-lg border border-destructive/30 bg-destructive-soft px-3.5 py-2.5 text-xs font-medium text-destructive">
            {error}
          </div>
        ) : null}

        <div className="space-y-3 rounded-xl border border-border/80 bg-surface/30 p-4">
          <p className="text-xs font-bold text-foreground">Role assignment</p>
          <div className="flex flex-col gap-2 sm:flex-row">
            <Select
              value={roleId}
              onChange={(e) => setRoleId(e.target.value)}
              className="flex-1"
              disabled={pending}
            >
              <option value="">Super Admin (full access)</option>
              {roles.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name} ({r.permissions.length} permissions)
                </option>
              ))}
            </Select>
            <Button
              size="sm"
              loading={pending}
              disabled={roleId === (member.consoleRoleId ?? "")}
              onClick={() => runAction(() => assignConsoleRoleAction(member.id, roleId || null))}
            >
              Save role
            </Button>
          </div>
        </div>

        <div className="space-y-3 rounded-xl border border-border/80 bg-surface/30 p-4">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs font-bold text-foreground">Reset password</p>
              <p className="text-[11px] text-muted-foreground">
                Sets a new password (12+ characters) and signs out active sessions.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowPassword((v) => !v)}
              className="text-xs font-semibold text-muted-foreground hover:text-foreground"
            >
              {showPassword ? "Hide" : "Show"}
            </button>
          </div>
          <div className="flex flex-col gap-2 sm:flex-row">
            <Input
              type={showPassword ? "text" : "password"}
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="New password (min 12 chars)"
              className="flex-1"
              disabled={pending}
            />
            <Button
              size="sm"
              variant="secondary"
              loading={pending}
              disabled={newPassword.length < 12}
              onClick={() =>
                runAction(() => resetAdministratorPasswordAction(member.id, newPassword))
              }
            >
              Reset password
            </Button>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border/80 bg-surface/30 p-4">
          <div className="space-y-0.5">
            <p className="text-xs font-bold text-foreground">Account access</p>
            <p className="text-[11px] text-muted-foreground">
              {isActive
                ? "Suspend immediately blocks sign-in and revokes all active sessions."
                : "This staff account is currently suspended."}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button
              size="sm"
              variant="secondary"
              disabled={pending}
              onClick={() => runAction(() => revokeAdministratorSessionsAction(member.id))}
            >
              Revoke sessions
            </Button>
            {isActive ? (
              <Button
                size="sm"
                variant="destructive"
                disabled={pending}
                onClick={() =>
                  runAction(() => setAdministratorStatusAction(member.id, "INACTIVE"))
                }
              >
                Suspend
              </Button>
            ) : (
              <Button
                size="sm"
                variant="success"
                disabled={pending}
                onClick={() =>
                  runAction(() => setAdministratorStatusAction(member.id, "ACTIVE"))
                }
              >
                Reactivate
              </Button>
            )}
          </div>
        </div>
      </div>
    </Dialog>
  );
}

function StaffRoleModal({
  role,
  assignedCount,
  onClose,
  onSaved,
}: {
  role: ConsoleRoles["roles"][number] | null;
  assignedCount: number;
  onClose: () => void;
  onSaved: (message: string) => void;
}) {
  const [name, setName] = useState(role?.name ?? "");
  const [selected, setSelected] = useState<Set<ConsolePermission>>(
    () => new Set(role?.permissions ?? []),
  );
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [error, setError] = useState("");
  const [pending, startTransition] = useTransition();

  function togglePermission(perm: ConsolePermission) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(perm)) next.delete(perm);
      else next.add(perm);
      return next;
    });
  }

  function toggleGroup(perms: ConsolePermission[]) {
    setSelected((prev) => {
      const next = new Set(prev);
      const allSelected = perms.every((p) => next.has(p));
      for (const p of perms) {
        if (allSelected) next.delete(p);
        else next.add(p);
      }
      return next;
    });
  }

  function handleSave() {
    setError("");
    startTransition(async () => {
      const res = await saveConsoleRoleAction({
        id: role?.id ?? null,
        name,
        permissions: [...selected],
      });
      if (!res.ok) {
        setError(res.message);
        return;
      }
      onSaved(res.message);
    });
  }

  function handleDelete() {
    if (!role) return;
    setError("");
    startTransition(async () => {
      const res = await deleteConsoleRoleAction(role.id);
      if (!res.ok) {
        setError(res.message);
        return;
      }
      onSaved(res.message);
    });
  }

  return (
    <Dialog
      open
      onClose={onClose}
      size="xl"
      title={role ? `Edit role: ${role.name}` : "Create staff role"}
      description="Choose the exact permissions staff members with this role are allowed to perform."
      footer={
        <div className="flex w-full flex-wrap items-center justify-between gap-2">
          <div>
            {role && assignedCount === 0 ? (
              confirmDelete ? (
                <div className="flex items-center gap-2">
                  <span className="text-xs text-destructive">Delete this role?</span>
                  <Button
                    size="sm"
                    variant="destructive"
                    loading={pending}
                    onClick={handleDelete}
                  >
                    Confirm delete
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    disabled={pending}
                    onClick={() => setConfirmDelete(false)}
                  >
                    Cancel
                  </Button>
                </div>
              ) : (
                <Button
                  size="sm"
                  variant="ghost"
                  disabled={pending}
                  className="text-destructive hover:bg-destructive-soft hover:text-destructive"
                  onClick={() => setConfirmDelete(true)}
                >
                  Delete role
                </Button>
              )
            ) : role && assignedCount > 0 ? (
              <span className="text-xs text-muted-foreground">
                Reassign {assignedCount} staff {assignedCount === 1 ? "member" : "members"}{" "}
                before deleting.
              </span>
            ) : null}
          </div>

          <div className="flex items-center gap-2">
            <Button size="sm" variant="ghost" disabled={pending} onClick={onClose}>
              Cancel
            </Button>
            <Button
              size="sm"
              loading={pending}
              disabled={name.trim().length < 2 || selected.size === 0}
              onClick={handleSave}
            >
              {role ? "Save role" : "Create role"}
            </Button>
          </div>
        </div>
      }
    >
      <div className="space-y-5">
        {error ? (
          <div className="rounded-lg border border-destructive/30 bg-destructive-soft px-3.5 py-2.5 text-xs font-medium text-destructive">
            {error}
          </div>
        ) : null}

        <div className="flex flex-wrap items-end justify-between gap-3">
          <label className="block flex-1 space-y-1.5 text-xs font-semibold text-foreground">
            <span>Role name</span>
            <Input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Operations Manager, Finance & Billing"
              maxLength={80}
              required
            />
          </label>
          <span className="pb-2 text-xs text-muted-foreground tabular-nums">
            {fmtNumber(selected.size)} selected
          </span>
        </div>

        {!role ? (
          <div className="space-y-2 rounded-xl border border-border/80 bg-surface/25 p-3.5">
            <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">
              Start from a standard Eventis staff template
            </p>
            <div className="flex flex-wrap gap-1.5">
              {EVENTIS_ROLE_PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => {
                    setName(preset.name);
                    setSelected(new Set(preset.permissions));
                  }}
                  title={preset.summary}
                  className={cn(
                    "rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors",
                    name.trim().toLowerCase() === preset.name.toLowerCase()
                      ? "border-primary bg-primary/15 text-primary"
                      : "border-border bg-card text-foreground hover:bg-surface",
                  )}
                >
                  {preset.name}
                </button>
              ))}
            </div>
          </div>
        ) : null}

        <div className="space-y-3">
          {PERMISSION_GROUPS.map((group) => {
            const countInGroup = group.permissions.filter((p) => selected.has(p)).length;
            const allInGroup = countInGroup === group.permissions.length;

            return (
              <div
                key={group.id}
                className="overflow-hidden rounded-xl border border-border/80 bg-surface/25"
              >
                <div className="flex items-center justify-between gap-3 border-b border-border/70 bg-surface/40 px-4 py-2.5">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-bold text-foreground">
                      {group.label}
                    </span>
                    <span className="text-[11px] text-muted-foreground tabular-nums">
                      {countInGroup}/{group.permissions.length}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => toggleGroup(group.permissions)}
                    className="text-xs font-semibold text-primary hover:underline"
                  >
                    {allInGroup ? "Clear all" : "Select all"}
                  </button>
                </div>

                <div className="grid gap-x-4 gap-y-2.5 p-4 sm:grid-cols-2">
                  {group.permissions.map((perm) => (
                    <label
                      key={perm}
                      className="flex cursor-pointer items-start gap-2.5 text-xs leading-relaxed text-foreground"
                    >
                      <input
                        type="checkbox"
                        checked={selected.has(perm)}
                        onChange={() => togglePermission(perm)}
                        className="mt-0.5 h-4 w-4 rounded border-border accent-primary"
                      />
                      <span>{consolePermissions[perm]}</span>
                    </label>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </Dialog>
  );
}
