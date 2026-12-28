import { redirect } from "next/navigation";

export default function FindLoveManualPaymentsRedirect() {
  redirect("/find-love/verification?tab=payments");
}
