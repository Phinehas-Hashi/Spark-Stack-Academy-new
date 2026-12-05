import { redirect } from "next/navigation";

export default function InstitutionSettingsPage() {
  redirect("/institution?view=settings");
}
