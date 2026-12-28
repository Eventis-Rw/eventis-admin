import { redirect } from "next/navigation";

export default function FindLoveAuditRedirectPage() {
  redirect("/find-love/settings?tab=audit");
}
