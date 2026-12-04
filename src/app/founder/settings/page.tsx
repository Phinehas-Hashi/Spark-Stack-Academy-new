import { AccountPreferences } from "@/components/settings/AccountPreferences";

export default function FounderSettingsPage() {
  return <div className="space-y-5"><header className="rounded-2xl border border-[#3b3527] bg-[#171815] p-6 text-white"><p className="text-[10px] font-extrabold uppercase tracking-[.2em] text-[#d9bd7e]">Founder control room</p><h1 className="mt-2 text-2xl font-semibold">Personal preferences</h1><p className="mt-2 max-w-2xl text-sm leading-6 text-white/60">Configure your personal notifications, display preferences and account time zone. These settings do not alter platform-wide governance controls.</p></header><AccountPreferences portal="Founder portal"/></div>;
}
