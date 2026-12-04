import { InstructorPageHeader } from "@/components/instructor/instructor-shell";
import { AccountPreferences } from "@/components/settings/AccountPreferences";

export default function InstructorSettings() {
  return <><InstructorPageHeader eyebrow="Professional workspace" title="Settings & preferences" description="Manage teaching notifications, display preferences and your account time zone."/><AccountPreferences portal="Instructor portal"/></>;
}
