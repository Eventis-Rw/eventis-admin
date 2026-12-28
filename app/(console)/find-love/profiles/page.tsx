import { redirect } from "next/navigation";

export default function FindLoveProfilesRedirect() {
  redirect("/find-love/verification?tab=photos");
}
