import { notFound } from "next/navigation";
import { apiFetch } from "@/lib/api";
import { USE_MOCK_DATA } from "@/lib/config";
import { fullName } from "@/lib/format";
import { requireAdmin } from "@/lib/session";
import { seedMembershipDemo } from "@/lib/find-love/membership-demo";
import type { LiveMembershipSnapshot } from "@/lib/find-love/membership-actions";
import { MembershipWorkspace, type MembershipView } from "./workspace";

export async function MembershipPage(props: {
  view?: MembershipView;
  memberId?: string;
}) {
  const { user, token } = await requireAdmin();
  const adminName =
    user.displayName ??
    fullName({ firstName: null, lastName: null, displayName: null, phone: user.phone });

  if (USE_MOCK_DATA) {
    if (
      props.memberId &&
      !seedMembershipDemo().members.some((m) => m.id === props.memberId)
    )
      notFound();
    return <MembershipWorkspace {...props} adminName={adminName} />;
  }
  const snapshot = await apiFetch<LiveMembershipSnapshot>(
    "/admin/findlove-workspace",
    { token },
  );
  if (
    props.memberId &&
    !snapshot.state.members.some((m) => m.id === props.memberId)
  )
    notFound();
  return (
    <MembershipWorkspace
      {...props}
      adminName={adminName}
      initialSnapshot={snapshot}
    />
  );
}
