import { redirect } from "next/navigation";

export default function FindLovePaymentsRedirect() {
  redirect("/find-love/verification?tab=payments");
}
