import type { LucideIcon } from "lucide-react";
import {
  Activity,
  BadgeCheck,
  Bell,
  Building2,
  CalendarDays,
  CreditCard,
  Flag,
  LayoutDashboard,
  Mail,
  MessageCircle,
  Radio,
  Settings,
  ShieldAlert,
  SlidersHorizontal,
  Sparkles,
  Ticket,
  UserCog,
  Users,
  Wallet,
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
      { label: "Dashboard", href: "/eventis", icon: LayoutDashboard, status: "available" },
      { label: "Activity", href: "/eventis/activity", icon: Activity, status: "available" },
      { label: "Users", href: "/eventis/users", icon: Users, status: "available" },
      { label: "Events", href: "/eventis/events", icon: CalendarDays, status: "available" },
      { label: "Stories", href: "/eventis/stories", icon: Sparkles, status: "available" },
      { label: "Bookings", href: "/eventis/bookings", icon: Ticket, status: "available" },
      { label: "Organisers", href: "/eventis/organisers", icon: Building2, status: "available" },
      { label: "Plans & pricing", href: "/eventis/plans", icon: CreditCard, status: "available", section: "Payments" },
      { label: "Installments", href: "/eventis/installments", icon: Wallet, status: "available", section: "Payments" },
      { label: "Payment settings", href: "/eventis/payment-settings", icon: SlidersHorizontal, status: "available", section: "Payments" },
      { label: "Live rooms", href: "/eventis/live", icon: Radio, status: "available", section: "Live" },
      { label: "Chats", href: "/eventis/chat", icon: MessageCircle, status: "available", section: "Trust & Safety" },
      { label: "Contact inbox", href: "/eventis/contact-inbox", icon: Mail, status: "available", section: "Trust & Safety" },
      { label: "Complaints", href: "/eventis/moderation", icon: Flag, status: "available", section: "Trust & Safety" },
      { label: "Staff", href: "/eventis/staff", icon: UserCog, status: "available", section: "Trust & Safety" },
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
      { label: "Notifications", href: "/find-love/notifications", icon: Bell, status: "available" },
      { label: "Members", href: "/find-love/users", icon: Users, status: "available" },
      { label: "Verifications", href: "/find-love/verification", icon: BadgeCheck, status: "available" },
      { label: "Plans & pricing", href: "/find-love/subscriptions", icon: CreditCard, status: "available", section: "Payments" },
      { label: "Payment settings", href: "/find-love/payment-settings", icon: SlidersHorizontal, status: "available", section: "Payments" },
      { label: "Safety & support", href: "/find-love/safety", icon: ShieldAlert, status: "available", section: "Trust & Safety" },
      { label: "Settings", href: "/find-love/settings", icon: Settings, status: "available", section: "Trust & Safety" },
    ],
  },
};

export function platformForPath(pathname: string): Platform {
  return pathname.startsWith("/find-love") ? platforms["find-love"] : platforms.eventis;
}
