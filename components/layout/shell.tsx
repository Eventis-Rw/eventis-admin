"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  ArrowLeftRight,
  LogOut,
  PanelLeftClose,
  PanelLeftOpen,
  X,
} from "lucide-react";

import { logoutAction } from "@/app/login/actions";
import { ConsoleTopbar, type CommandItem, type TopbarUser } from "@/components/layout/topbar";
import {
  platformForPath,
  platforms,
  type NavItem,
  type Platform,
  type PlatformId,
} from "@/lib/platforms";
import { cn } from "@/lib/utils";

import {
  type ConsoleAccess,
  type ConsolePermission,
  type PublicEventisSettings,
} from "@/lib/eventis/console-settings";

const SIDEBAR_STORAGE_KEY = "eventis-admin-sidebar-collapsed";

const eventisAccess: Record<string, ConsolePermission[]> = {
  "/eventis/activity": ["activity:read", "audit:read"],
  "/eventis/users": ["users:read"],
  "/eventis/users/account-deletions": ["users:read"],
  "/eventis/events": ["events:read", "events:manage"],
  "/eventis/stories": ["stories:manage", "events:read"],
  "/eventis/bookings": ["bookings:read", "bookings:manage"],
  "/eventis/plans": ["catalog:manage"],
  "/eventis/installments": ["users:read", "catalog:manage", "installments:manage"],
  "/eventis/manual-payments": ["subscriptions:activate"],
  "/eventis/manual-payments/methods": ["catalog:manage"],
  "/eventis/automatic-payments": ["payments:subscriptions:manage"],
  "/eventis/payment-settings": ["payments:subscriptions:manage", "catalog:manage"],
  "/eventis/organisers": ["users:read", "organisers:verify", "promotions:manage", "subscriptions:activate"],
  "/eventis/organisers/applications": ["organisers:verify", "subscriptions:activate"],
  "/eventis/organisers/renewals": ["subscriptions:activate", "organisers:verify"],
  "/eventis/moderation": ["reports:manage"],
  "/eventis/audit": ["audit:read"],
  "/eventis/chat": ["chat:view", "chat:groups:view", "chat:direct:view", "chat:reports:view"],
  "/eventis/live": ["live:rooms:manage", "live:host-requests:manage", "settings:manage"],
  "/eventis/live/host-requests": ["live:host-requests:manage"],
  "/eventis/live/packages": ["live:catalog:manage"],
  "/eventis/live/gifts": ["live:catalog:manage"],
  "/eventis/live/wallets": ["live:wallets:read"],
  "/eventis/live/purchases": ["live:transactions:read"],
  "/eventis/live/reconciliation": ["live:reconciliation:manage"],
  "/eventis/live/withdrawals": ["live:withdrawals:manage"],
};

function canAccessNavItem(
  platformId: PlatformId,
  item: NavItem,
  consoleAccess: ConsoleAccess | null,
): boolean {
  if (!consoleAccess || consoleAccess.unrestricted) return true;
  if (platformId === "find-love") return consoleAccess.permissions.includes("findlove:manage");
  const required = eventisAccess[item.href];
  if (!required) return item.href !== "/eventis/bookings";
  return item.href === "/eventis/installments"
    ? required.every((permission) => consoleAccess.permissions.includes(permission))
    : required.some((permission) => consoleAccess.permissions.includes(permission));
}

interface NavGroup {
  key: string;
  label: string;
  items: NavItem[];
}

interface RailTooltip {
  label: string;
  top: number;
  left: number;
}

export function ConsoleShell({
  user,
  mock,
  consoleAccess,
  eventisSettings,
  pendingLiveHostRequests,
  pendingOrganiserApplications,
  pendingOrganiserRenewals,
  children,
}: {
  user: TopbarUser;
  mock: boolean;
  consoleAccess: ConsoleAccess | null;
  eventisSettings: PublicEventisSettings | null;
  pendingLiveHostRequests?: number;
  pendingOrganiserApplications?: number;
  pendingOrganiserRenewals?: number;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const platform = platformForPath(pathname);
  const platformName =
    platform.id === "eventis" ? eventisSettings?.displayName ?? platform.name : platform.name;

  const navigation = useMemo(
    () => platform.nav.filter((item) => canAccessNavItem(platform.id, item, consoleAccess)),
    [platform, consoleAccess],
  );

  const visibleHrefs = useMemo(
    () => new Set(navigation.map((item) => item.href)),
    [navigation],
  );

  const liveBadgeCounts = useMemo<Record<string, number | undefined>>(
    () => ({
      "/eventis/live/host-requests": pendingLiveHostRequests,
      "/eventis/organisers/applications": pendingOrganiserApplications,
      "/eventis/organisers/renewals": pendingOrganiserRenewals,
    }),
    [pendingLiveHostRequests, pendingOrganiserApplications, pendingOrganiserRenewals],
  );

  const commandItems = useMemo<CommandItem[]>(() => {
    const entries: CommandItem[] = [];
    for (const candidate of Object.values(platforms)) {
      const candidateName =
        candidate.id === "eventis"
          ? eventisSettings?.displayName ?? candidate.name
          : candidate.name;
      for (const item of candidate.nav) {
        if (!canAccessNavItem(candidate.id, item, consoleAccess)) continue;
        const count = liveBadgeCounts[item.href] ?? item.count;
        entries.push({
          platformId: candidate.id,
          platformName: candidateName,
          item,
          count,
        });
      }
    }
    return entries;
  }, [consoleAccess, eventisSettings?.displayName, liveBadgeCounts]);

  const canSwitchPlatform = useMemo(() => {
    const ids = new Set(commandItems.map((entry) => entry.platformId));
    return ids.size > 1;
  }, [commandItems]);

  const [openAt, setOpenAt] = useState<string | null>(null);
  const menuOpen = openAt === pathname;
  const setMenuOpen = (open: boolean) => setOpenAt(open ? pathname : null);

  const [collapsed, setCollapsed] = useState(false);
  const [tooltip, setTooltip] = useState<RailTooltip | null>(null);

  useEffect(() => {
    try {
      const stored = localStorage.getItem(SIDEBAR_STORAGE_KEY);
      if (stored === "1") {
        const id = requestAnimationFrame(() => setCollapsed(true));
        return () => cancelAnimationFrame(id);
      }
    } catch {}
  }, []);

  function toggleCollapsed() {
    setTooltip(null);
    setCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(SIDEBAR_STORAGE_KEY, next ? "1" : "0");
      } catch {}
      return next;
    });
  }

  const isSearchPage = pathname === "/eventis/search" || pathname.startsWith("/eventis/search/");

  const current =
    [...platform.nav]
      .reverse()
      .find((item) => pathname === item.href || pathname.startsWith(`${item.href}/`)) ??
    platform.nav[0];

  const activeNavHref = isSearchPage ? null : current.href;

  const groups = useMemo<NavGroup[]>(() => {
    const result: NavGroup[] = [];
    for (const item of navigation) {
      const label = item.section ?? "General";
      const key = `${platform.id}:${label}`;
      const existing = result[result.length - 1];
      if (existing && existing.key === key) {
        existing.items.push(item);
      } else {
        result.push({ key, label, items: [item] });
      }
    }
    return result;
  }, [navigation, platform.id]);

  function showRailTooltip(event: React.MouseEvent<HTMLElement>, label: string) {
    if (!collapsed) return;
    const rect = event.currentTarget.getBoundingClientRect();
    setTooltip({
      label,
      top: rect.top + rect.height / 2,
      left: rect.right + 12,
    });
  }

  const findLove = platform.id === "find-love";
  const otherPlatform = findLove ? platforms.eventis : platforms["find-love"];

  useEffect(() => {
    document.documentElement.classList.toggle("find-love", findLove);
    return () => document.documentElement.classList.remove("find-love");
  }, [findLove]);

  return (
    <div className={cn("console-canvas min-h-screen", findLove && "find-love")}>
      {menuOpen ? (
        <div
          className="fixed inset-0 z-30 bg-overlay backdrop-blur-[1px] lg:hidden"
          onClick={() => setMenuOpen(false)}
          aria-hidden
        />
      ) : null}

      <aside
        className={cn(
          "fixed inset-y-0 left-0 z-40 flex flex-col overflow-hidden border-r border-border/80 bg-surface/80 backdrop-blur-2xl transition-[transform,width] duration-200 lg:z-30 lg:translate-x-0",
          collapsed ? "w-[256px] lg:w-[72px]" : "w-[256px]",
          menuOpen ? "translate-x-0" : "-translate-x-full",
        )}
      >
        <div
          className={cn(
            "flex h-[68px] shrink-0 items-center gap-2 border-b border-border",
            collapsed ? "px-3.5 lg:justify-center lg:px-2" : "px-3.5",
          )}
        >
          {canSwitchPlatform ? (
            <div className={cn("min-w-0 flex-1", collapsed && "lg:hidden")}>
              <PlatformToggle platform={platform} onSelect={() => setMenuOpen(false)} />
            </div>
          ) : (
            <div className={cn("flex-1", collapsed && "lg:hidden")} />
          )}

          <button
            type="button"
            onClick={toggleCollapsed}
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            onMouseEnter={(event) =>
              showRailTooltip(event, collapsed ? "Expand sidebar" : "Collapse sidebar")
            }
            onMouseLeave={() => setTooltip(null)}
            className="hidden h-8 w-8 shrink-0 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-muted hover:text-foreground lg:inline-flex"
          >
            {collapsed ? (
              <PanelLeftOpen className="h-[18px] w-[18px]" aria-hidden />
            ) : (
              <PanelLeftClose className="h-[18px] w-[18px]" aria-hidden />
            )}
          </button>

          <button
            type="button"
            onClick={() => setMenuOpen(false)}
            aria-label="Close navigation"
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-muted hover:text-foreground lg:hidden"
          >
            <X className="h-4 w-4" aria-hidden />
          </button>
        </div>

        {collapsed && canSwitchPlatform ? (
          <div className="hidden border-b border-border/60 py-2.5 lg:flex lg:justify-center">
            <Link
              href={otherPlatform.basePath}
              aria-label={`Switch to ${otherPlatform.name}`}
              onMouseEnter={(event) =>
                showRailTooltip(event, `Switch to ${otherPlatform.name}`)
              }
              onMouseLeave={() => setTooltip(null)}
              className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-card text-muted-foreground ring-1 ring-border/70 transition-colors hover:bg-muted hover:text-foreground"
            >
              <ArrowLeftRight className="h-4 w-4" aria-hidden />
            </Link>
          </div>
        ) : null}

        <nav
          aria-label={`${platformName} navigation`}
          className="sidebar-scroll flex-1 overflow-y-auto px-3 py-4"
          onScroll={() => setTooltip(null)}
        >
          {groups.map((group, groupIndex) => (
            <div
              key={group.key}
              className={cn(
                groupIndex > 0 && "mt-5",
                collapsed && groupIndex > 0 && "lg:mt-3 lg:border-t lg:border-border/50 lg:pt-3",
              )}
            >
              <p
                className={cn(
                  "mb-1.5 px-2.5 text-[11px] font-semibold tracking-[0.04em] text-muted-foreground/65",
                  collapsed && "lg:hidden",
                )}
              >
                {group.label}
              </p>

              <div className="space-y-0.5">
                {group.items.map((item) => {
                  const active = activeNavHref === item.href;
                  const Icon = item.icon;
                  const count = liveBadgeCounts[item.href] ?? item.count;
                  const isNested = Boolean(item.parentHref && visibleHrefs.has(item.parentHref));

                  return (
                    <div
                      key={item.href}
                      className={cn(
                        isNested && !collapsed && "ml-[19px] border-l border-border/70 pl-2.5",
                        isNested && collapsed && "ml-[19px] border-l border-border/70 pl-2.5 lg:ml-0 lg:border-l-0 lg:pl-0",
                      )}
                    >
                      <Link
                        href={item.href}
                        onClick={() => {
                          setMenuOpen(false);
                          setTooltip(null);
                        }}
                        onMouseEnter={(event) => showRailTooltip(event, item.label)}
                        onMouseLeave={() => setTooltip(null)}
                        aria-current={active ? "page" : undefined}
                        className={cn(
                          "group relative flex items-center gap-2.5 rounded-xl px-2.5 py-2 text-[13px] transition-all",
                          collapsed && "lg:mx-auto lg:h-10 lg:w-10 lg:justify-center lg:px-0",
                          active
                            ? "bg-card font-semibold text-foreground shadow-sm ring-1 ring-border/90"
                            : "font-medium text-muted-foreground hover:bg-card/60 hover:text-foreground",
                        )}
                      >
                        {active ? (
                          <span
                            aria-hidden
                            className={cn(
                              "absolute left-0 top-1/2 h-4 w-[3px] -translate-y-1/2 rounded-r-full bg-primary",
                              collapsed && "lg:-left-3 lg:h-5",
                            )}
                          />
                        ) : null}

                        <span className="relative inline-flex shrink-0 items-center justify-center">
                          <Icon
                            className={cn(
                              "h-[16px] w-[16px] shrink-0 transition-colors",
                              active
                                ? "text-primary"
                                : "text-muted-foreground/75 group-hover:text-foreground",
                            )}
                            aria-hidden
                          />
                          {collapsed && count ? (
                            <span className="absolute -right-1 -top-1 hidden h-2 w-2 rounded-full bg-primary ring-2 ring-surface lg:block" />
                          ) : null}
                        </span>

                        <span className={cn("flex-1 truncate", collapsed && "lg:hidden")}>
                          {item.label}
                        </span>

                        {count ? (
                          <span
                            className={cn(
                              "rounded-md bg-primary px-1.5 py-0.5 text-[10px] font-bold leading-none text-primary-foreground",
                              collapsed && "lg:hidden",
                            )}
                            title="Pending review"
                          >
                            {count > 99 ? "99+" : count}
                          </span>
                        ) : null}

                        {!mock && item.status === "unavailable" ? (
                          <span
                            className={cn(
                              "rounded-md bg-muted px-1.5 py-0.5 text-[10px] font-semibold text-muted-foreground",
                              collapsed && "lg:hidden",
                            )}
                            title="Needs backend support"
                          >
                            API
                          </span>
                        ) : null}
                      </Link>
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </nav>

        <div className="border-t border-border/80 px-3 py-3">
          {mock ? (
            <div
              className={cn(
                "mb-2 flex items-center gap-2 rounded-xl border border-warning/30 bg-warning-soft px-2.5 py-1.5 text-[11px] font-medium text-warning",
                collapsed && "lg:hidden",
              )}
            >
              <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-warning" aria-hidden />
              <span className="truncate">Sample mode</span>
            </div>
          ) : null}

          <form action={logoutAction}>
            <button
              type="submit"
              aria-label="Log out"
              onMouseEnter={(event) => showRailTooltip(event, "Log out")}
              onMouseLeave={() => setTooltip(null)}
              className={cn(
                "flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-[13px] font-medium text-muted-foreground transition-colors hover:bg-destructive-soft hover:text-destructive",
                collapsed && "lg:mx-auto lg:h-10 lg:w-10 lg:justify-center lg:px-0",
              )}
            >
              <LogOut className="h-[16px] w-[16px] shrink-0" aria-hidden />
              <span className={cn(collapsed && "lg:hidden")}>Log out</span>
            </button>
          </form>
        </div>
      </aside>

      {collapsed && tooltip ? (
        <div
          role="tooltip"
          style={{ top: tooltip.top, left: tooltip.left }}
          className="pointer-events-none fixed z-50 hidden -translate-y-1/2 whitespace-nowrap rounded-lg border border-border bg-card px-2.5 py-1.5 text-xs font-medium text-foreground shadow-xl lg:block"
        >
          {tooltip.label}
        </div>
      ) : null}

      <div
        className={cn(
          "flex min-h-screen min-w-0 flex-col transition-[margin] duration-200",
          collapsed ? "lg:ml-[72px]" : "lg:ml-[256px]",
        )}
      >
        <ConsoleTopbar
          platform={platform}
          current={current}
          pathname={pathname}
          user={user}
          pendingLiveHostRequests={pendingLiveHostRequests}
          commandItems={commandItems}
          onOpenMobileNav={() => setMenuOpen(true)}
        />

        <main className="flex-1 px-4 py-6 sm:px-6 lg:px-8">
          {!findLove && eventisSettings?.announcement ? (
            <p className="glass-panel mb-5 rounded-2xl border p-4 text-sm">
              {eventisSettings.announcement}
            </p>
          ) : null}
          {children}
        </main>
      </div>
    </div>
  );
}

function PlatformToggle({
  platform,
  onSelect,
}: {
  platform: Platform;
  onSelect: () => void;
}) {
  return (
    <div
      role="tablist"
      aria-label="Switch dashboard"
      className="grid grid-cols-2 gap-1 rounded-xl border border-border/80 bg-background/80 p-1"
    >
      {Object.values(platforms).map((item) => {
        const selected = item.id === platform.id;
        const dotColor = item.id === "find-love" ? "bg-[#ff1f6b]" : "bg-[#f5b82e]";
        return (
          <Link
            key={item.id}
            href={item.basePath}
            role="tab"
            aria-selected={selected}
            onClick={onSelect}
            className={cn(
              "flex items-center justify-center gap-1.5 rounded-lg px-2 py-1.5 text-xs font-semibold transition-all",
              selected
                ? "bg-card text-foreground shadow-sm ring-1 ring-border/80"
                : "text-muted-foreground hover:text-foreground",
            )}
          >
            <span className={cn("h-1.5 w-1.5 shrink-0 rounded-full", dotColor)} aria-hidden />
            <span className="truncate">{item.name}</span>
          </Link>
        );
      })}
    </div>
  );
}
