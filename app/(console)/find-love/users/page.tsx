import type { Metadata } from "next";
import { MembershipPage } from "@/components/find-love/membership/page";

export const metadata: Metadata = {
  title: "Members",
  description: "Manage Find Love members, tiers, verification status, and account access.",
};

export default function Page() {
  return <MembershipPage view="members" />;
}
