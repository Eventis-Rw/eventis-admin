import type { LucideIcon } from "lucide-react";
import {
  Activity,
  BadgeCheck,
  BarChart3,
  Bell,
  CalendarDays,
  CreditCard,
  Flag,
  HeartHandshake,
  Images,
  LayoutDashboard,
  Building2,
  Coins,
  MessageCircle,
  MessageSquare,
  Gift,
  History,
  Radio,
  Receipt,
  ScrollText,
  Settings,
  ShieldAlert,
  ShieldCheck,
  Smartphone,
  SlidersHorizontal,
  Sparkles,
  Ticket,
  UserCog,
  UserX,
  Users,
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
  /** Groups consecutive items under a small header in the sidebar, e.g. "Live". */
  section?: string;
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
      { label: "Live Activity", href: "/eventis/activity", icon: Activity, status: "available" },
      { label: "Users", href: "/eventis/users", icon: Users, status: "available" },
      { label: "Account deletions", href: "/eventis/users/account-deletions", icon: UserX, status: "available" },
      { label: "Events", href: "/eventis/events", icon: CalendarDays, status: "available" },
      { label: "Stories", href: "/eventis/stories", icon: Sparkles, status: "available" },
      { label: "Bookings & tickets", href: "/eventis/bookings", icon: Ticket, status: "available" },
      { label: "Organisers", href: "/eventis/organisers", icon: Building2, status: "available" },
      { label: "Organiser applications", href: "/eventis/organisers/applications", icon: BadgeCheck, status: "available" },
      { label: "Plans & pricing", href: "/eventis/plans", icon: CreditCard, status: "available", section: "Payments" },
      { label: "Installments", href: "/eventis/installments", icon: Wallet, status: "available", section: "Payments" },
      { label: "Manual Payments", href: "/eventis/manual-payments", icon: Receipt, status: "available", section: "Payments" },
      { label: "Manual Payment Methods", href: "/eventis/manual-payments/methods", icon: Smartphone, status: "available", section: "Payments" },
      { label: "Automatic Payments", href: "/eventis/automatic-payments", icon: Zap, status: "available", section: "Payments" },
      { label: "Payment Settings", href: "/eventis/payment-settings", icon: SlidersHorizontal, status: "available", section: "Payments" },
      { label: "Live Control Center", href: "/eventis/live", icon: Radio, status: "available", section: "Live" },
      { label: "Go-live requests", href: "/eventis/live/host-requests", icon: Radio, status: "available", section: "Live" },
      { label: "Coin packages", href: "/eventis/live/packages", icon: Wallet, status: "available", section: "Live" },
      { label: "Gifts", href: "/eventis/live/gifts", icon: Gift, status: "available", section: "Live" },
      { label: "Coin wallets", href: "/eventis/live/wallets", icon: Coins, status: "available", section: "Live" },
      { label: "Coin purchases", href: "/eventis/live/purchases", icon: History, status: "available", section: "Live" },
      { label: "Payment Reconciliation", href: "/eventis/live/reconciliation", icon: ShieldCheck, status: "available", section: "Live" },
      { label: "Withdrawals", href: "/eventis/live/withdrawals", icon: Receipt, status: "available", section: "Live" },
      { label: "Chat Management", href: "/eventis/chat", icon: MessageCircle, status: "available", section: "Safety" },
      { label: "Reports & messages", href: "/eventis/moderation", icon: Flag, status: "available", section: "Safety" },
      { label: "Audit log", href: "/eventis/audit", icon: ScrollText, status: "available", section: "Safety" },
      { label: "Settings & roles", href: "/eventis/settings", icon: Settings, status: "available", section: "Safety" },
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
      { label: "Members & Access", href: "/find-love/users", icon: Users, status: "available" },
      { label: "Identity Verification", href: "/find-love/verification", icon: BadgeCheck, status: "available" },
      { label: "Profiles & Photos", href: "/find-love/profiles", icon: Images, status: "available" },
      { label: "Subscriptions & Pricing", href: "/find-love/subscriptions", icon: CreditCard, status: "available" },
      { label: "Membership Payments", href: "/find-love/payments", icon: Wallet, status: "available" },
      { label: "Manual Payments", href: "/find-love/manual-payments", icon: Receipt, status: "available" },
      { label: "Manual Payment Methods", href: "/find-love/manual-payments/methods", icon: Smartphone, status: "available" },
      { label: "Automatic Payments", href: "/find-love/automatic-payments", icon: Zap, status: "available" },
      { label: "Payment Settings", href: "/find-love/payment-settings", icon: SlidersHorizontal, status: "available" },
      { label: "Connections", href: "/find-love/connections", icon: HeartHandshake, status: "available" },
      { label: "Messages & Support", href: "/find-love/support", icon: MessageSquare, status: "available" },
      { label: "Reports & Safety", href: "/find-love/safety", icon: ShieldAlert, status: "available" },
      { label: "Statistics & Reports", href: "/find-love/statistics", icon: BarChart3, status: "available" },
      { label: "Notifications", href: "/find-love/notifications", icon: Bell, status: "available" },
      { label: "Admin Users & Permissions", href: "/find-love/admins", icon: UserCog, status: "available" },
      { label: "Audit Logs", href: "/find-love/audit", icon: ScrollText, status: "available" },
      { label: "Membership Rules", href: "/find-love/settings", icon: Settings, status: "available" },
    ],
  },
};

export function platformForPath(pathname: string): Platform {
  return pathname.startsWith("/find-love") ? platforms["find-love"] : platforms.eventis;
}
