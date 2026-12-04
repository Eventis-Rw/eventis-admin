import { ConsoleShell } from "@/components/layout/shell";
import { USE_MOCK_DATA } from "@/lib/config";
import { loadConsoleAccess, loadPublicEventisSettings } from "@/lib/eventis/console-access";
import { fullName } from "@/lib/format";
import { loadPendingHostRequestsCount } from "@/lib/live/host-requests-data";
import { requireAdmin } from "@/lib/session";

export default async function ConsoleLayout({ children }: { children: React.ReactNode }) {
  const { user, token } = await requireAdmin();
  const [access, settings, pendingLiveHostRequests] = await Promise.all([
    loadConsoleAccess(token),
    loadPublicEventisSettings(),
    USE_MOCK_DATA ? Promise.resolve(0) : loadPendingHostRequestsCount(token),
  ]);
  const name = user.displayName ?? fullName({ firstName: null, lastName: null, displayName: null, phone: user.phone });
  return (
    <ConsoleShell
      mock={USE_MOCK_DATA}
      consoleAccess={access}
      eventisSettings={settings?.ok ? settings.data : null}
      pendingLiveHostRequests={pendingLiveHostRequests}
      user={{ name, phone: user.phone, roles: user.roles.map((role) => role.toLowerCase()) }}
    >
      {children}
    </ConsoleShell>
  );
}
