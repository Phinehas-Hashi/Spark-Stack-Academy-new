import { AccountPreferences } from "@/components/settings/AccountPreferences";

export default function InstitutionSettingsPage() {
  return <div className="space-y-5"><header className="rounded-2xl border border-[#e7e1d5] bg-white p-6"><p className="text-[10px] font-extrabold uppercase tracking-[.18em] text-[#9b7a3e]">Institution workspace</p><h1 className="mt-2 text-2xl font-bold text-[#25241f]">Settings & preferences</h1><p className="mt-2 text-sm leading-6 text-[#77736b]">Manage your personal Academy notifications, workspace appearance and time zone.</p></header><AccountPreferences portal="Institution portal"/></div>;
}
