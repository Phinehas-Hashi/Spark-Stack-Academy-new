import { AccountPreferences } from "@/components/settings/AccountPreferences";
import { FounderSettingsCentre } from "@/components/founder/FounderSettingsCentre";
import { FounderProfileSettings } from "@/components/founder/FounderProfileSettings";
import { requireAcademyRole } from "@/lib/auth/require-user";
export const dynamic="force-dynamic";
export default async function FounderSettingsPage(){
 const {profile}=await requireAcademyRole(["founder"],"/admin-login");
 return <div className="space-y-8"><FounderProfileSettings fullName={profile.full_name??"Founder"} email={profile.email??""}/><FounderSettingsCentre/><details className="group rounded-2xl border border-[#e9e5dc] bg-white p-5"><summary className="cursor-pointer list-none text-sm font-bold text-[#37342d]">Personal workspace preferences <span className="ml-2 text-xs font-normal text-[#898377]">Notifications, appearance and timezone</span></summary><div className="mt-5 border-t border-[#f0ede7] pt-5"><AccountPreferences portal="Founder portal"/></div></details></div>;
}
