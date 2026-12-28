import type { Metadata } from "next";
import { MembershipPage } from "@/components/find-love/membership/page";

export const metadata: Metadata = {
  title: "Find Love",
  description: "Find Love membership overview, verification, and safety analytics.",
};

export default function Page() {
  return <MembershipPage view="overview" />;
}
