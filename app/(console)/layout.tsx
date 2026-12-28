import { ConsoleShell } from "@/components/layout/shell";
import { USE_MOCK_DATA } from "@/lib/config";
import { loadConsoleAccess, loadPublicEventisSettings } from "@/lib/eventis/console-access";
import { loadOrganiserQueueCounts } from "@/lib/eventis/organiser-counts";
import { fullName } from "@/lib/format";
import { loadPendingHostRequestsCount } from "@/lib/live/host-requests-data";
import { requireAdmin } from "@/lib/session";

export default async function ConsoleLayout({ children }: { children: React.ReactNode }) {
  const { user, token } = await requireAdmin();
  const [access, settings, pendingLiveHostRequests, organiserCounts] = await Promise.all([
    loadConsoleAccess(token),
    loadPublicEventisSettings(),
    USE_MOCK_DATA ? Promise.resolve(0) : loadPendingHostRequestsCount(token),
    USE_MOCK_DATA
      ? Promise.resolve({ pendingApplications: 0, pendingRenewals: 0 })
      : loadOrganiserQueueCounts(token),
  ]);
  const name = user.displayName ?? fullName({ firstName: null, lastName: null, displayName: null, phone: user.phone });
  return (
    <ConsoleShell
      mock={USE_MOCK_DATA}
      consoleAccess={access}
      eventisSettings={settings?.ok ? settings.data : null}
      pendingLiveHostRequests={pendingLiveHostRequests}
      pendingOrganiserApplications={organiserCounts.pendingApplications}
      pendingOrganiserRenewals={organiserCounts.pendingRenewals}
      user={{
        name,
        phone: user.phone,
        email: user.email ?? null,
        avatarUrl: user.avatarUrl,
        roles: user.roles.map((role) => role.toLowerCase()),
      }}
    >
      {children}
    </ConsoleShell>
  );
}
