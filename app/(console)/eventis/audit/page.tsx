import { redirect } from "next/navigation";

export default function EventisAuditRedirectPage() {
  redirect("/eventis/settings?tab=audit");
}
