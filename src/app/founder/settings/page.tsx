import { AccountPreferences } from "@/components/settings/AccountPreferences";
import { FounderSettingsCentre } from "@/components/founder/FounderSettingsCentre";
export const dynamic="force-dynamic";
export default function FounderSettingsPage(){
 return <div className="space-y-8"><FounderSettingsCentre/><details className="group rounded-2xl border border-[#e9e5dc] bg-white p-5"><summary className="cursor-pointer list-none text-sm font-bold text-[#37342d]">Personal workspace preferences <span className="ml-2 text-xs font-normal text-[#898377]">Notifications, appearance and timezone</span></summary><div className="mt-5 border-t border-[#f0ede7] pt-5"><AccountPreferences portal="Founder portal"/></div></details></div>;
}
