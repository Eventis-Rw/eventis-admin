import { redirect } from "next/navigation";

export default function FindLoveAutomaticPaymentsRedirect() {
  redirect("/find-love/verification?tab=payments");
}
