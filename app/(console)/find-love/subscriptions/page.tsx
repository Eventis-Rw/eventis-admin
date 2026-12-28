import type { Metadata } from "next";
import { MembershipPage } from "@/components/find-love/membership/page";

export const metadata: Metadata = {
  title: "Plans & pricing — Find Love",
  description: "Manage Public and Private VIP membership plans and RWF pricing.",
};

export default function FindLoveSubscriptionsPage() {
  return <MembershipPage view="plans" />;
}
