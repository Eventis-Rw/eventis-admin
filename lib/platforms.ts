import type { LucideIcon } from "lucide-react";
import {
  Activity,
  BadgeCheck,
  BarChart3,
  Bell,
  Building2,
  CalendarDays,
  Coins,
  CreditCard,
  Flag,
  Gift,
  HeartHandshake,
  History,
  Images,
  LayoutDashboard,
  MessageCircle,
  MessageSquare,
  Radio,
  Receipt,
  RefreshCw,
  ScrollText,
  Settings,
  ShieldAlert,
  ShieldCheck,
  SlidersHorizontal,
  Smartphone,
  Sparkles,
  Ticket,
  UserCog,
  Users,
  UserX,
  Wallet,
  Zap,
} from "lucide-react";

export type PlatformId = "eventis" | "find-love";

export interface NavItem {
  label: string;
  href: string;
  icon: LucideIcon;
  status?: "available" | "partial" | "unavailable";
  /** Small numeric badge next to the label, e.g. a pending-review count. Omit or 0 to hide it. */
  count?: number;
  /** Groups consecutive items under a section header in the sidebar, e.g. "Live". */
  section?: string;
  /** Optional parent route href to render this item neatly nested under its parent with a tree guide line. */
  parentHref?: string;
}

export interface Platform {
  id: PlatformId;
  name: string;
  tagline: string;
  basePath: string;
  enabled: boolean;
  nav: NavItem[];
}

export const platforms: Record<PlatformId, Platform> = {
  eventis: {
    id: "eventis",
    name: "Eventis",
    tagline: "Events, tickets & organisers",
    basePath: "/eventis",
    enabled: true,
    nav: [
      { label: "Overview", href: "/eventis", icon: LayoutDashboard, status: "available" },
      { label: "Activity", href: "/eventis/activity", icon: Activity, status: "available" },
      { label: "Users", href: "/eventis/users", icon: Users, status: "available" },
      {
        label: "Deletions",
        href: "/eventis/users/account-deletions",
        icon: UserX,
        status: "available",
        parentHref: "/eventis/users",
      },
      { label: "Events", href: "/eventis/events", icon: CalendarDays, status: "available" },
      { label: "Stories", href: "/eventis/stories", icon: Sparkles, status: "available" },
      { label: "Bookings", href: "/eventis/bookings", icon: Ticket, status: "available" },
      { label: "Organisers", href: "/eventis/organisers", icon: Building2, status: "available" },
      {
        label: "Applications",
        href: "/eventis/organisers/applications",
        icon: BadgeCheck,
        status: "available",
        parentHref: "/eventis/organisers",
      },
      {
        label: "Renewals",
        href: "/eventis/organisers/renewals",
        icon: RefreshCw,
        status: "available",
        parentHref: "/eventis/organisers",
      },
      { label: "Plans & pricing", href: "/eventis/plans", icon: CreditCard, status: "available", section: "Payments" },
      { label: "Installments", href: "/eventis/installments", icon: Wallet, status: "available", section: "Payments" },
      {
        label: "Payment methods",
        href: "/eventis/manual-payments/methods",
        icon: Smartphone,
        status: "available",
        section: "Payments",
      },
      { label: "Payment settings", href: "/eventis/payment-settings", icon: SlidersHorizontal, status: "available", section: "Payments" },
      { label: "Live rooms", href: "/eventis/live", icon: Radio, status: "available", section: "Live" },
      { label: "Go-live requests", href: "/eventis/live/host-requests", icon: BadgeCheck, status: "available", section: "Live" },
      { label: "Coin packages", href: "/eventis/live/packages", icon: Wallet, status: "available", section: "Live" },
      { label: "Gifts", href: "/eventis/live/gifts", icon: Gift, status: "available", section: "Live" },
      { label: "Coin wallets", href: "/eventis/live/wallets", icon: Coins, status: "available", section: "Live" },
      { label: "Coin purchases", href: "/eventis/live/purchases", icon: History, status: "available", section: "Live" },
      { label: "Reconciliation", href: "/eventis/live/reconciliation", icon: ShieldCheck, status: "available", section: "Live" },
      { label: "Withdrawals", href: "/eventis/live/withdrawals", icon: Receipt, status: "available", section: "Live" },
      { label: "Chats", href: "/eventis/chat", icon: MessageCircle, status: "available", section: "Trust & Safety" },
      { label: "Moderation", href: "/eventis/moderation", icon: Flag, status: "available", section: "Trust & Safety" },
      { label: "Audit log", href: "/eventis/audit", icon: ScrollText, status: "available", section: "Trust & Safety" },
      { label: "Settings", href: "/eventis/settings", icon: Settings, status: "available", section: "Trust & Safety" },
    ],
  },
  "find-love": {
    id: "find-love",
    name: "Find Love",
    tagline: "Dating & connections",
    basePath: "/find-love",
    enabled: true,
    nav: [
      { label: "Dashboard", href: "/find-love", icon: LayoutDashboard, status: "available" },
      { label: "Members", href: "/find-love/users", icon: Users, status: "available" },
      { label: "Verifications", href: "/find-love/verification", icon: BadgeCheck, status: "available" },
      { label: "Profiles", href: "/find-love/profiles", icon: Images, status: "available" },
      { label: "Connections", href: "/find-love/connections", icon: HeartHandshake, status: "available" },
      { label: "Analytics", href: "/find-love/statistics", icon: BarChart3, status: "available" },
      { label: "Subscriptions", href: "/find-love/subscriptions", icon: CreditCard, status: "available", section: "Payments" },
      { label: "Memberships", href: "/find-love/payments", icon: Wallet, status: "available", section: "Payments" },
      { label: "Manual payments", href: "/find-love/manual-payments", icon: Receipt, status: "available", section: "Payments" },
      {
        label: "Payment methods",
        href: "/find-love/manual-payments/methods",
        icon: Smartphone,
        status: "available",
        section: "Payments",
        parentHref: "/find-love/manual-payments",
      },
      { label: "Auto payments", href: "/find-love/automatic-payments", icon: Zap, status: "available", section: "Payments" },
      { label: "Payment settings", href: "/find-love/payment-settings", icon: SlidersHorizontal, status: "available", section: "Payments" },
      { label: "Support", href: "/find-love/support", icon: MessageSquare, status: "available", section: "Trust & Safety" },
      { label: "Safety reports", href: "/find-love/safety", icon: ShieldAlert, status: "available", section: "Trust & Safety" },
      { label: "Notifications", href: "/find-love/notifications", icon: Bell, status: "available", section: "Trust & Safety" },
      { label: "Admins", href: "/find-love/admins", icon: UserCog, status: "available", section: "Trust & Safety" },
      { label: "Audit log", href: "/find-love/audit", icon: ScrollText, status: "available", section: "Trust & Safety" },
      { label: "Settings", href: "/find-love/settings", icon: Settings, status: "available", section: "Trust & Safety" },
    ],
  },
};

export function platformForPath(pathname: string): Platform {
  return pathname.startsWith("/find-love") ? platforms["find-love"] : platforms.eventis;
}
