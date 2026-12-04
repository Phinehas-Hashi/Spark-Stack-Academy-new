import { StudentPageHeader } from "@/components/student/student-shell";
import { AccountPreferences } from "@/components/settings/AccountPreferences";

export default function SettingsPage() {
  return <><StudentPageHeader eyebrow="Personal workspace" title="Settings & preferences" description="Control your learning notifications, display preferences and account time zone."/><AccountPreferences portal="Student portal"/></>;
}
