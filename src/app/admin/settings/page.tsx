import { AdminPageHeader } from "@/components/admin/AdminPageHeader";
import { AccountPreferences } from "@/components/settings/AccountPreferences";

export default function AdminSettingsPage() {
  return <div className="space-y-5"><AdminPageHeader eyebrow="Administrator workspace" title="Settings & preferences" description="Manage your personal notification and workspace preferences. Platform-wide security and commercial controls remain Founder-governed."/><AccountPreferences portal="Administrator portal"/></div>;
}
