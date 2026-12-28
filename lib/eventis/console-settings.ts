export const consolePermissions = {
  "users:read": "View users and organiser accounts",
  "users:manage": "Suspend, reactivate, and manage user roles & sessions",
  "events:read": "View events",
  "events:manage": "Publish, pause, cancel, delete events and moderate comments",
  "bookings:read": "View ticket bookings, passes, and gate check-ins",
  "bookings:manage": "Cancel or refund ticket bookings",
  "stories:manage": "View and moderate organiser stories",
  "activity:read": "View live platform activity across all mobile actions",
  "catalog:manage": "Manage organiser plans and pricing",
  "installments:manage": "Manage Eventis installments",
  "reports:manage": "Review Eventis reports",
  "audit:read": "View the Eventis audit log",
  "findlove:manage": "Manage FindLove",
  "organisers:verify": "Verify or unverify organisations and review applications",
  "promotions:manage": "Review and activate promotions",
  "subscriptions:activate": "View and activate organiser subscriptions",
  "settings:manage": "Edit global Eventis settings and feature flags",
  "chat:view": "View chat overview and analytics",
  "chat:direct:view": "View direct conversations",
  "chat:groups:view": "View groups and their members",
  "chat:groups:manage": "Edit groups and transfer ownership",
  "chat:groups:suspend": "Suspend or restore groups",
  "chat:groups:delete": "Permanently delete groups",
  "chat:members:manage": "Remove or ban group members",
  "chat:reports:view": "View chat and group reports",
  "chat:reports:manage": "Assign and annotate chat reports",
  "chat:moderation:manage": "Action or dismiss chat reports",
  "chat:analytics:view": "View chat platform analytics",
  "live:rooms:manage": "Monitor active Live rooms and force-end streams",
  "live:host-requests:manage": "Review and decide Live go-live requests",
  "live:catalog:manage": "Manage Live coin packages and gifts",
  "live:wallets:read": "View Live coin wallets",
  "live:transactions:read": "View Live coin purchase transactions",
  "live:withdrawals:manage": "Review and approve creator cash-out requests",
  "live:reconciliation:manage": "Verify and reconcile stuck Live coin purchases against Paypack",
  "payments:subscriptions:manage": "Manage automatic payment mode and Paypack subscription settings",
} as const;

export type ConsolePermission = keyof typeof consolePermissions;
export type ConsoleAccess = { unrestricted: boolean; permissions: ConsolePermission[] };
export type PublicEventisSettings = {
  displayName: string;
  supportEmail: string | null;
  announcement: string | null;
  coinsEnabled?: boolean;
  giftsEnabled?: boolean;
  liveEnabled?: boolean;
  storiesEnabled?: boolean;
  maintenanceMode?: boolean;
};
export type EventisSettings = PublicEventisSettings & { revision: number };
export type AdminAccountProfile = {
  id: string;
  displayName: string | null;
  email: string | null;
  phone: string;
  avatarUrl: string | null;
  status: string;
  consoleRoleId: string | null;
  consoleRoleName: string | null;
  unrestricted: boolean;
  hasPassword: boolean;
  activeSessions: number;
  lastSeenAt: string | null;
  createdAt: string;
};

export type ConsoleAdministrator = {
  id: string;
  displayName: string | null;
  email?: string | null;
  phone: string;
  avatarUrl?: string | null;
  status?: string;
  consoleRoleId: string | null;
  hasPassword?: boolean;
  activeSessions?: number;
  lastSeenAt?: string | null;
  createdAt?: string;
};

export type ConsoleRoles = {
  roles: { id: string; name: string; permissions: ConsolePermission[] }[];
  administrators: ConsoleAdministrator[];
};

export interface StaffRolePreset {
  id: string;
  name: string;
  summary: string;
  permissions: ConsolePermission[];
}

export const EVENTIS_ROLE_PRESETS: StaffRolePreset[] = [
  {
    id: "operations-manager",
    name: "Operations Manager",
    summary: "Daily operations: users, events, stories, bookings, organisers, and live rooms.",
    permissions: [
      "users:read",
      "activity:read",
      "events:read",
      "events:manage",
      "stories:manage",
      "bookings:read",
      "organisers:verify",
      "promotions:manage",
      "subscriptions:activate",
      "live:rooms:manage",
    ],
  },
  {
    id: "finance-billing",
    name: "Finance & Billing",
    summary: "Organiser renewals, payment verification, plans & VAT, installments, and booking refunds.",
    permissions: [
      "users:read",
      "bookings:read",
      "bookings:manage",
      "organisers:verify",
      "subscriptions:activate",
      "catalog:manage",
      "installments:manage",
      "payments:subscriptions:manage",
      "audit:read",
    ],
  },
  {
    id: "trust-safety",
    name: "Trust & Safety",
    summary: "Reports, chats, audited legal evidence & exports, live moderation, and account suspensions.",
    permissions: [
      "users:read",
      "users:manage",
      "activity:read",
      "events:read",
      "events:manage",
      "stories:manage",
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
      "live:rooms:manage",
      "audit:read",
    ],
  },
  {
    id: "customer-support",
    name: "Customer Support",
    summary: "Frontline helpdesk: view users, events, bookings, and triage reports.",
    permissions: [
      "users:read",
      "activity:read",
      "events:read",
      "bookings:read",
      "chat:view",
      "chat:groups:view",
      "chat:reports:view",
    ],
  },
  {
    id: "readonly-auditor",
    name: "Read-Only Auditor",
    summary: "Leadership and compliance visibility across activity, analytics, and audit logs with no edits.",
    permissions: [
      "users:read",
      "activity:read",
      "events:read",
      "bookings:read",
      "chat:view",
      "chat:analytics:view",
      "audit:read",
    ],
  },
];

export const organiserWorkflows = {
  verification: { title: "Business verification", endpoint: "/admin/business-verifications", permission: "organisers:verify" },
  promotions: { title: "Event promotions", endpoint: "/admin/promotions", permission: "promotions:manage" },
  subscriptions: { title: "Organiser subscriptions", endpoint: "/admin/organiser-subscriptions", permission: "subscriptions:activate" },
} as const;

export type OrganiserWorkflow = keyof typeof organiserWorkflows;
