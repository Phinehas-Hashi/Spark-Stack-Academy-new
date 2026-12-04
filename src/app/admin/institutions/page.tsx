import { getAdminData } from "@/lib/admin/data";
import { AdminPageHeader } from "@/components/admin/AdminPageHeader";

export const dynamic = "force-dynamic";
type ApplicationDocument = { label?: string; path?: string; fileName?: string; size?: number };
export default async function Page({ searchParams }: { searchParams: Promise<{ updated?: string; error?: string }> }) {
  const { updated, error } = await searchParams;
  const { db } = await getAdminData();
  const { data, error: queryError } = await db.from("institutions")
    .select("id,name,legal_name,registration_number,application_status,billing_status,trial_ends_at,created_at,application_reference,institution_type,country,region,physical_address,official_email,official_phone,website,representative_name,representative_title,application_documents,application_submitted_at,requested_information,review_notes")
    .order("created_at", { ascending: false }).limit(100);
  const applications = await Promise.all((data ?? []).map(async item => {
    const docs = Array.isArray(item.application_documents) ? item.application_documents as ApplicationDocument[] : [];
    const signed = await Promise.all(docs.map(async doc => {
      if (!doc.path) return { ...doc, url: null };
      const { data: link } = await db.storage.from("institution-applications").createSignedUrl(doc.path, 300);
      return { ...doc, url: link?.signedUrl ?? null };
    }));
    return { ...item, docs: signed };
  }));
  return <div className="space-y-5">
    <AdminPageHeader eyebrow="Institution partnerships" title="Institution applications" description="Review submitted legal details and private verification documents. Approval creates the owner membership and starts the 14-day onboarding trial. Founder retains control of all commercial terms." />
    {updated && <p className="rounded-lg bg-emerald-50 p-3 text-xs text-emerald-800">Institution application updated.</p>}
    {error && <p className="rounded-lg bg-amber-50 p-3 text-xs text-amber-800">The institution decision could not be completed. Refresh and verify its current status.</p>}
    {queryError && <p className="rounded-lg bg-red-50 p-3 text-xs text-red-800">Applications could not be loaded. Check the database connection.</p>}
    {applications.length ? <div className="space-y-4">{applications.map(x => <article key={x.id} className="rounded-2xl border border-[#e9e5dc] bg-white p-5 shadow-sm">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div><p className="text-[10px] font-bold uppercase tracking-[.16em] text-[#987638]">{x.application_reference || "Legacy application"}</p><h2 className="mt-1 text-lg font-bold text-[#262720]">{x.name}</h2><p className="mt-1 text-xs text-[#898377]">{x.legal_name || "Legal name pending"} · Reg. {x.registration_number || "Not supplied"}</p></div>
        <span className="rounded-full bg-[#f4f0e6] px-3 py-1.5 text-[10px] font-bold capitalize text-[#8b6a31]">{String(x.application_status).replaceAll("_"," ")}</span>
      </div>
      <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {[
          ["Institution type",x.institution_type],["Location",[x.region,x.country].filter(Boolean).join(", ")],["Physical address",x.physical_address],
          ["Official email",x.official_email],["Official phone",x.official_phone],["Website",x.website],
          ["Representative",x.representative_name],["Position",x.representative_title],["Applied",x.application_submitted_at?new Date(x.application_submitted_at).toLocaleString("en-KE"):"—"]
        ].map(([label,value])=><div key={label} className="rounded-xl bg-[#faf9f6] p-3"><p className="text-[9px] font-bold uppercase tracking-wider text-[#8c877d]">{label}</p><p className="mt-1 break-words text-xs font-medium text-[#35362f]">{value || "—"}</p></div>)}
      </div>
      <div className="mt-4"><p className="text-[10px] font-bold uppercase tracking-[.14em] text-[#8c877d]">Verification documents</p><div className="mt-2 flex flex-wrap gap-2">{x.docs.length ? x.docs.map((doc,index)=>doc.url?<a key={index} href={doc.url} target="_blank" rel="noreferrer" className="rounded-lg border border-[#e6dfd1] px-3 py-2 text-xs font-semibold text-[#80622e] hover:bg-[#fbf8f0]">{doc.label || doc.fileName || "Open document"} ↗</a>:<span key={index} className="rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800">Document unavailable</span>) : <span className="text-xs text-[#898377]">No documents attached.</span>}</div></div>
      {x.requested_information && <p className="mt-4 rounded-xl bg-amber-50 p-3 text-xs leading-5 text-amber-900"><strong>Previous request:</strong> {x.requested_information}</p>}
      {x.application_status === "pending" && <form action="/api/admin/institutions/review" method="post" className="mt-4"><input type="hidden" name="institutionId" value={x.id}/><input type="hidden" name="action" value="review"/><button className="rounded-lg border border-[#e5dfd1] px-4 py-2.5 text-xs font-bold">Start review</button></form>}
      {x.application_status === "under_review" && <div className="mt-5 grid gap-3 border-t border-[#eeeae2] pt-4">
        <form action="/api/admin/institutions/review" method="post" className="flex flex-wrap items-end gap-2"><input type="hidden" name="institutionId" value={x.id}/><input type="hidden" name="action" value="request_info"/><label className="min-w-[240px] flex-1 text-[10px] font-bold text-[#625d53]">Request additional information<textarea name="reason" required minLength={5} maxLength={1200} rows={2} placeholder="Specify the missing evidence or correction required." className="mt-2 w-full rounded-lg border border-[#e8e3d9] p-3 text-xs font-normal"/></label><button className="rounded-lg border border-[#e5dfd1] px-4 py-2.5 text-xs font-bold">Request information</button></form>
        <div className="flex flex-wrap items-end gap-2"><form action="/api/admin/institutions/review" method="post"><input type="hidden" name="institutionId" value={x.id}/><input type="hidden" name="action" value="approve"/><button className="rounded-lg bg-[#d7b66f] px-4 py-2.5 text-xs font-extrabold text-[#211b10]">Approve institution</button></form><form action="/api/admin/institutions/review" method="post" className="flex flex-wrap gap-2"><input type="hidden" name="institutionId" value={x.id}/><input type="hidden" name="action" value="reject"/><input name="reason" required minLength={5} maxLength={1200} placeholder="Reason required to reject" className="w-56 rounded-lg border border-[#e8e3d9] px-3 py-2.5 text-xs"/><button className="rounded-lg border border-[#ead6d2] px-4 py-2.5 text-xs font-bold text-[#a34e42]">Reject</button></form></div>
      </div>}
      {x.application_status === "approved" && <p className="mt-4 text-xs text-[#63714b]">Trial ends {x.trial_ends_at ? new Date(x.trial_ends_at).toLocaleDateString("en-KE") : "not recorded"} · Billing: {x.billing_status}</p>}
    </article>)}</div> : <div className="rounded-xl border border-dashed border-[#ded8cb] bg-white p-8 text-center text-xs text-[#8b857a]">No institution applications have been received.</div>}
  </div>;
}
