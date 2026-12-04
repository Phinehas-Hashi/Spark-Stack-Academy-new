"use client";

import { useCallback, useEffect, useState } from "react";
import { Bell, Check, LoaderCircle, Monitor, Moon, Sun } from "lucide-react";

type Preferences = {
  notification_preferences: {
    in_app: boolean; email: boolean; course_updates: boolean; assignment_updates: boolean;
    payment_updates: boolean; announcements: boolean; security_alerts: boolean;
    maintenance_alerts: boolean; weekly_digest: boolean;
  };
  appearance: { theme: "system" | "light" | "dark"; compact_mode: boolean };
  timezone: string;
};

const defaults: Preferences = {
  notification_preferences: { in_app: true, email: false, course_updates: true, assignment_updates: true, payment_updates: true, announcements: true, security_alerts: true, maintenance_alerts: true, weekly_digest: false },
  appearance: { theme: "system", compact_mode: false },
  timezone: "Africa/Nairobi",
};

const groups = [
  { title: "Learning & workspace", items: [["course_updates", "Course updates", "New course content, instructor updates and learning activity."], ["assignment_updates", "Assignments & deadlines", "Assignment releases, due dates and submission updates."], ["announcements", "Academy announcements", "Important notices and relevant Academy news."]] },
  { title: "Account & transactions", items: [["payment_updates", "Payments & receipts", "Payment confirmations, receipts and transaction changes."], ["security_alerts", "Security alerts", "Sign-in and important account-security notices."]] },
  { title: "Platform operations", items: [["maintenance_alerts", "Maintenance & service notices", "Scheduled maintenance, service interruptions and recovery notices."]] },
] as const;

export function AccountPreferences({ portal }: { portal: string }) {
  const [data, setData] = useState<Preferences>(defaults);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setLoading(true); setError("");
    try {
      const response = await fetch("/api/account/preferences", { cache: "no-store" });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error || "Could not load preferences.");
      setData({ ...defaults, ...payload.preferences, notification_preferences: { ...defaults.notification_preferences, ...payload.preferences?.notification_preferences }, appearance: { ...defaults.appearance, ...payload.preferences?.appearance } });
    } catch (err) { setError(err instanceof Error ? err.message : "Could not load preferences."); }
    finally { setLoading(false); }
  }, []);

  useEffect(() => { void load(); }, [load]);

  function setNotification(key: keyof Preferences["notification_preferences"], value: boolean) {
    setData(current => ({ ...current, notification_preferences: { ...current.notification_preferences, [key]: value } }));
  }

  async function save() {
    setSaving(true); setMessage(""); setError("");
    try {
      const response = await fetch("/api/account/preferences", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(data) });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error || "Could not save preferences.");
      setData({ ...defaults, ...payload.preferences, notification_preferences: { ...defaults.notification_preferences, ...payload.preferences?.notification_preferences }, appearance: { ...defaults.appearance, ...payload.preferences?.appearance } });
      setMessage("Your preferences have been saved.");
    } catch (err) { setError(err instanceof Error ? err.message : "Could not save preferences."); }
    finally { setSaving(false); }
  }

  return <div className="space-y-5">
    <section className="rounded-2xl border border-[#e7e1d5] bg-white p-5 shadow-sm sm:p-6">
      <div className="flex items-start gap-3"><span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#f5f0e5] text-[#98763b]"><Bell size={18}/></span><div><p className="text-[10px] font-extrabold uppercase tracking-[.18em] text-[#9b7a3e]">Communication controls</p><h2 className="mt-1 text-base font-bold text-[#25241f]">Notification preferences</h2><p className="mt-1 text-xs leading-5 text-[#77736b]">Choose which Academy events should appear in your notification centre.</p></div></div>
      {loading ? <div className="flex items-center gap-2 py-10 text-sm text-[#77736b]"><LoaderCircle className="animate-spin" size={16}/>Loading saved preferences…</div> : <>
        <div className="mt-5 grid gap-3 sm:grid-cols-2">
          {([["in_app","In-app notifications","Show alerts in your Academy portal."],["email","Email notifications","Save your email-alert preference. Email delivery will activate when the Academy email provider is connected."],["weekly_digest","Weekly digest","Opt in to a weekly learning and account summary."]] as const).map(([key,label,desc])=><label key={key} className="flex cursor-pointer items-start gap-3 rounded-xl border border-[#eee9df] p-4"><input type="checkbox" className="mt-1 h-4 w-4 accent-[#9b783d]" checked={data.notification_preferences[key]} onChange={e=>setNotification(key,e.target.checked)}/><span><span className="block text-xs font-bold text-[#292821]">{label}</span><span className="mt-1 block text-[11px] leading-5 text-[#817b70]">{desc}</span></span></label>)}
        </div>
        {groups.map(group=><div key={group.title} className="mt-6"><h3 className="mb-2 text-[10px] font-extrabold uppercase tracking-[.16em] text-[#9b7a3e]">{group.title}</h3><div className="divide-y divide-[#f0ece4] rounded-xl border border-[#eee9df] px-4">{group.items.map(([key,label,desc])=><label key={key} className="flex cursor-pointer items-center justify-between gap-4 py-3"><span><span className="block text-xs font-semibold text-[#292821]">{label}</span><span className="mt-1 block text-[11px] text-[#817b70]">{desc}</span></span><input type="checkbox" className="h-4 w-4 shrink-0 accent-[#9b783d]" checked={data.notification_preferences[key]} onChange={e=>setNotification(key,e.target.checked)}/></label>)}</div></div>)}
      </>}
    </section>
    <section className="rounded-2xl border border-[#e7e1d5] bg-white p-5 shadow-sm sm:p-6">
      <p className="text-[10px] font-extrabold uppercase tracking-[.18em] text-[#9b7a3e]">Workspace appearance</p><h2 className="mt-1 text-base font-bold text-[#25241f]">Display preferences</h2><p className="mt-1 text-xs text-[#77736b]">Your selection is stored with your Academy account.</p>
      <div className="mt-4 grid gap-3 sm:grid-cols-3">{([["system","System default",Monitor],["light","Light mode",Sun],["dark","Dark mode",Moon]] as const).map(([value,label,Icon])=><button key={value} type="button" onClick={()=>setData(current=>({...current,appearance:{...current.appearance,theme:value}}))} className={`flex items-center gap-3 rounded-xl border p-4 text-left text-xs font-bold transition ${data.appearance.theme===value?"border-[#b89a5c] bg-[#faf6eb] text-[#765a2c]":"border-[#eee9df] text-[#625e55] hover:border-[#d9c99f]"}`}><Icon size={17}/>{label}{data.appearance.theme===value&&<Check className="ml-auto" size={15}/>}</button>)}</div>
      <label className="mt-4 flex items-center justify-between rounded-xl border border-[#eee9df] p-4"><span><span className="block text-xs font-bold text-[#292821]">Compact workspace</span><span className="mt-1 block text-[11px] text-[#817b70]">Prefer tighter spacing in supported settings and lists.</span></span><input type="checkbox" className="h-4 w-4 accent-[#9b783d]" checked={data.appearance.compact_mode} onChange={e=>setData(current=>({...current,appearance:{...current.appearance,compact_mode:e.target.checked}}))}/></label>
      <div className="mt-5"><label htmlFor="account-timezone" className="mb-2 block text-xs font-bold text-[#292821]">Time zone</label><select id="account-timezone" value={data.timezone} onChange={e=>setData(current=>({...current,timezone:e.target.value}))} className="w-full rounded-xl border border-[#e5dfd2] bg-white px-3 py-3 text-sm text-[#292821] sm:max-w-sm"><option value="Africa/Nairobi">East Africa Time — Nairobi (UTC+3)</option><option value="UTC">Coordinated Universal Time (UTC)</option><option value="Africa/Kampala">East Africa Time — Kampala</option><option value="Africa/Dar_es_Salaam">East Africa Time — Dar es Salaam</option><option value="Europe/London">United Kingdom — London</option><option value="America/New_York">United States — New York</option></select></div>
    </section>
    <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between"><div aria-live="polite" className="text-xs">{message&&<span className="font-semibold text-emerald-700">{message}</span>}{error&&<span className="font-semibold text-red-700">{error}</span>}</div><button type="button" disabled={loading||saving} onClick={()=>void save()} className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#24231f] px-5 py-3 text-xs font-bold text-white transition hover:bg-[#3a382f] disabled:cursor-not-allowed disabled:opacity-50">{saving&&<LoaderCircle className="animate-spin" size={15}/>}Save preferences</button></div>
    <p className="text-[10px] leading-5 text-[#938c7f]">Workspace: {portal}. Changes are saved to your signed-in Academy account. Password and sign-in security remain managed by Firebase Authentication.</p>
  </div>;
}
