"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { createUserWithEmailAndPassword, signInWithEmailAndPassword, sendEmailVerification, reload, updateProfile } from "firebase/auth";
import { getFirebaseClient } from "@/lib/firebase/client";

const inputClass = "mt-2 h-12 w-full rounded-xl border border-[#e5e0d5] bg-white px-4 text-sm text-[#222] outline-none transition focus:border-[#b8914d] focus:ring-2 focus:ring-[#c9a45c]/15";
const labelClass = "block text-xs font-bold text-[#49463f]";
type FormState = { name:string; legalName:string; registrationNumber:string; institutionType:string; country:string; region:string; address:string; officialEmail:string; phone:string; website:string; representativeName:string; representativeTitle:string };
const initial:FormState = { name:"",legalName:"",registrationNumber:"",institutionType:"school",country:"Kenya",region:"",address:"",officialEmail:"",phone:"",website:"",representativeName:"",representativeTitle:"" };

export default function InstitutionApplicationForm() {
  const router = useRouter();
  const [values,setValues] = useState(initial);
  const [email,setEmail] = useState("");
  const [password,setPassword] = useState("");
  const [step,setStep] = useState<"account"|"verify"|"application"|"submitted"|"status">("account");\n  const [applicationStatus,setApplicationStatus] = useState("");\n  const [requestedInformation,setRequestedInformation] = useState("");\n  const [trialEndsAt,setTrialEndsAt] = useState("");
  const [registrationFile,setRegistrationFile] = useState<File|null>(null);
  const [accreditationFile,setAccreditationFile] = useState<File|null>(null);
  const [terms,setTerms] = useState(false);
  const [privacy,setPrivacy] = useState(false);
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState("");
  const [notice,setNotice] = useState("");
  const [reference,setReference] = useState("");

  function change(key:keyof FormState,value:string){setValues(current=>({...current,[key]:value}));}
  async function establishOwnerAccount(){
    setBusy(true);setError("");setNotice("");
    try {
      if(!terms||!privacy)throw new Error("Accept the Terms and Conditions and Privacy Policy to continue.");
      if(values.representativeName.trim().length<2||!email.trim())throw new Error("Enter the authorised representative's name and email address.");
      const {auth}=getFirebaseClient();
      let user;
      try { user=(await createUserWithEmailAndPassword(auth,email.trim().toLowerCase(),password)).user; }
      catch(cause) {
        if((cause as {code?:string})?.code!=="auth/email-already-in-use")throw cause;
        user=(await signInWithEmailAndPassword(auth,email.trim().toLowerCase(),password)).user;
      }
      if(!user.emailVerified){
        await updateProfile(user,{displayName:values.representativeName.trim()});
        await sendEmailVerification(user);
        setStep("verify");
        setNotice("A verification link has been sent to "+user.email+". Open it, verify the address, then return here.");
        return;
      }
      await registerOwner(user);
    } catch(cause) {
      const code=(cause as {code?:string})?.code;
      const messages:Record<string,string>={"auth/weak-password":"Choose a stronger password.","auth/invalid-credential":"The email or password is incorrect.","auth/invalid-email":"Enter a valid email address.","auth/network-request-failed":"Network connection failed. Try again."};
      setError((code&&messages[code])||(cause instanceof Error?cause.message:"Could not create the institution owner account."));
    } finally {setBusy(false);}
  }
  async function registerOwner(user:import("firebase/auth").User){
    const cleanName=values.representativeName.trim().replace(/\s+/g," ");
    const idToken=await user.getIdToken(true);
    const response=await fetch("/api/auth/register",{method:"POST",credentials:"same-origin",headers:{"Content-Type":"application/json"},body:JSON.stringify({idToken,fullName:cleanName,role:"institution_owner",country:values.country,region:values.region||"Not provided",acceptedTerms:true,acceptedPrivacy:true})});
    const result=await response.json() as {error?:string;role?:string};
    if(!response.ok)throw new Error(result.error||"Institution owner account setup failed.");
    const csrf=await fetch("/api/auth/session",{method:"GET",credentials:"same-origin"});
    if(!csrf.ok)throw new Error("Could not initialise a secure session.");
    const {csrfToken}=await csrf.json() as {csrfToken:string};
    const session=await fetch("/api/auth/session",{method:"POST",credentials:"same-origin",headers:{"Content-Type":"application/json","X-CSRF-Token":csrfToken},body:JSON.stringify({idToken})});
    if(!session.ok)throw new Error("Your account exists, but secure sign-in could not be established. Sign in and return to this page.");
    setStep("application");
  }
  async function confirmEmail(){
    setBusy(true);setError("");setNotice("");
    try {
      const {auth}=getFirebaseClient();const user=auth.currentUser;
      if(!user)throw new Error("Sign in with the institution owner email and password first.");
      await reload(user);
      if(!user.emailVerified){setNotice("The email is not verified yet. Open the verification link, then try again.");return;}
      await registerOwner(user);
    } catch(cause){setError(cause instanceof Error?cause.message:"Could not verify the account.");}
    finally{setBusy(false);}
  }
  async function submitApplication(event:React.FormEvent<HTMLFormElement>){
    event.preventDefault();setBusy(true);setError("");setNotice("");
    try {
      if(!registrationFile)throw new Error("The institution registration certificate is required.");
      const form=new FormData();
      Object.entries(values).forEach(([key,value])=>form.append(key,value));
      form.append("registrationCertificate",registrationFile);
      if(accreditationFile)form.append("accreditationDocument",accreditationFile);
      const response=await fetch("/api/institution/applications",{method:"POST",credentials:"same-origin",body:form});
      const result=await response.json() as {error?:string;applicationReference?:string};
      if(!response.ok)throw new Error(result.error||"Application submission failed.");
      setReference(result.applicationReference||"");setStep("submitted");
    } catch(cause){setError(cause instanceof Error?cause.message:"Application submission failed.");}
    finally{setBusy(false);}
  }
  const field=(key:keyof FormState,label:string,placeholder:string,required=true)=><label className={labelClass}>{label}<input required={required} value={values[key]} onChange={e=>change(key,e.target.value)} placeholder={placeholder} className={inputClass}/></label>;

  return <div className="grid overflow-hidden rounded-3xl border border-[#e6e0d5] bg-white shadow-[0_24px_80px_rgba(31,27,20,.08)] lg:grid-cols-[.72fr_1.28fr]">
    <aside className="relative flex min-h-[300px] flex-col justify-between overflow-hidden bg-[#171717] p-8 text-white sm:p-10 lg:min-h-full lg:p-12">
      <div className="absolute -right-24 -top-20 h-72 w-72 rounded-full border border-[#d6b779]/20"/><div className="absolute -right-12 -top-8 h-48 w-48 rounded-full border border-[#d6b779]/20"/>
      <div className="relative"><p className="text-[10px] font-bold tracking-[.22em] text-[#d6b779]">INSTITUTION PARTNERSHIPS</p><h1 className="mt-6 max-w-sm text-4xl font-semibold leading-tight sm:text-5xl">Bring your institution into the Academy.</h1><p className="mt-5 max-w-sm text-sm leading-7 text-white/55">A dedicated workspace for your learners, teaching team and institution-owned courses, connected to the shared Academy marketplace.</p></div>
      <div className="relative mt-10 border-t border-white/10 pt-5"><p className="text-xs text-white/45">Independent institution operations. Academy-wide quality assurance.</p></div>
    </aside>
    <section className="p-6 sm:p-9 lg:p-11">
      <p className="text-[10px] font-extrabold uppercase tracking-[.2em] text-[#987638]">Institution application</p>
      {step==="account"&&<><h2 className="mt-3 text-3xl font-semibold tracking-tight text-[#191919]">Create an owner account</h2><p className="mt-2 text-sm leading-6 text-[#77736b]">This account belongs to the authorised representative and is separate from student and instructor accounts.</p>
        <div className="mt-7 space-y-5">
          {field("representativeName","Authorised representative's full name","Full legal name")}
          <label className={labelClass}>Owner email address<input required type="email" value={email} onChange={e=>setEmail(e.target.value)} autoComplete="email" className={inputClass}/></label>
          <label className={labelClass}>Password<input required minLength={8} type="password" value={password} onChange={e=>setPassword(e.target.value)} autoComplete="new-password" className={inputClass}/></label>
          <div className="space-y-3 rounded-xl bg-[#f8f7f4] p-4"><label className="flex items-start gap-3 text-xs leading-5 text-[#69645c]"><input type="checkbox" checked={terms} onChange={e=>setTerms(e.target.checked)} className="mt-1 accent-[#a77d35]"/><span>I agree to the <Link href="/terms" target="_blank" className="font-bold text-[#987638] underline">Terms and Conditions</Link>.</span></label><label className="flex items-start gap-3 text-xs leading-5 text-[#69645c]"><input type="checkbox" checked={privacy} onChange={e=>setPrivacy(e.target.checked)} className="mt-1 accent-[#a77d35]"/><span>I have read the <Link href="/privacy" target="_blank" className="font-bold text-[#987638] underline">Privacy Policy</Link>.</span></label></div>
          <button disabled={busy} onClick={establishOwnerAccount} className="ssa-button w-full disabled:opacity-60">{busy?"Setting up account…":"Create owner account and continue"}</button>
        </div>
      </>}
      {step==="verify"&&<><h2 className="mt-3 text-3xl font-semibold">Verify your email</h2><p className="mt-3 text-sm leading-7 text-[#77736b]">{notice||"Open the verification link sent to your email address."}</p><button disabled={busy} onClick={confirmEmail} className="ssa-button mt-6 w-full">{busy?"Checking verification…":"I've verified my email"}</button><p className="mt-4 text-xs text-[#8a867c]">If the link has expired, sign in again and request a new verification email.</p></>}
      {step==="status"&&<div className="mt-8 rounded-2xl border border-[#e5ddcc] bg-[#fbf8f0] p-6"><p className="text-[10px] font-bold uppercase tracking-[.18em] text-[#987638]">Application status</p><h2 className="mt-3 text-2xl font-semibold text-[#222]">{applicationStatus==="approved"?"Institution approved":applicationStatus==="rejected"?"Application not approved":applicationStatus==="under_review"?"Application under review":"Application received"}</h2><p className="mt-3 text-sm leading-6 text-[#716c62]">{applicationStatus==="approved"?"Your institution workspace has been approved. Your 14-day trial details are available in the institution portal.":applicationStatus==="rejected"?"The Academy has not approved this application. Contact support if you need clarification.":"The Academy review team will notify your owner account when the status changes."}</p><p className="mt-5 rounded-xl bg-white p-4 font-mono text-lg font-bold tracking-wide text-[#292a25]">{reference || "Application reference pending"}</p>{trialEndsAt&&<p className="mt-3 text-xs text-[#716c62]">Trial ends {new Date(trialEndsAt).toLocaleDateString("en-KE")}</p>}<Link href="/institution" className="mt-6 inline-flex rounded-xl bg-[#292a25] px-5 py-3 text-sm font-semibold text-white">Open institution portal</Link></div>}\n      {step==="application"&&<><h2 className="mt-3 text-3xl font-semibold">Institution details</h2><p className="mt-2 text-sm leading-6 text-[#77736b]">Provide accurate legal and contact information. Your application remains private while under review.</p>
        <form onSubmit={submitApplication} className="mt-7 space-y-5">
          <div className="grid gap-4 sm:grid-cols-2">{field("name","Institution / trading name","Name used publicly")}{field("legalName","Registered legal name","Name on registration certificate")}</div>
          <div className="grid gap-4 sm:grid-cols-2">{field("registrationNumber","Registration / licence number","Official registration number")}<label className={labelClass}>Institution type<select value={values.institutionType} onChange={e=>change("institutionType",e.target.value)} className={inputClass}><option value="school">School</option><option value="college">College</option><option value="university">University</option><option value="training_centre">Training centre</option><option value="corporate">Corporate training provider</option><option value="nonprofit">Non-profit / NGO</option><option value="other">Other</option></select></label></div>
          <div className="grid gap-4 sm:grid-cols-2">{field("country","Country","Country")}{field("region","County / Region / State","e.g. Nairobi County")}</div>
          {field("address","Physical address","Building, street, town and postal details")}
          <div className="grid gap-4 sm:grid-cols-2">{field("officialEmail","Official institution email","admin@institution.org")}{field("phone","Official phone number","+254…")}</div>
          {field("website","Institution website (optional)","https://institution.org",false)}
          <div className="grid gap-4 sm:grid-cols-2">{field("representativeName","Authorised representative","Full name")}{field("representativeTitle","Representative's position","e.g. Principal, Director, Registrar")}</div>
          <div className="rounded-2xl border border-[#e9e2d5] bg-[#fbfaf7] p-4"><p className="text-xs font-extrabold uppercase tracking-[.14em] text-[#6c6251]">Verification documents</p><label className={labelClass+" mt-4"}>Institution registration certificate (required)<input required type="file" accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png" onChange={e=>setRegistrationFile(e.target.files?.[0]||null)} className="mt-2 block w-full text-xs text-[#6b665d] file:mr-3 file:rounded-lg file:border-0 file:bg-[#292a25] file:px-4 file:py-2.5 file:text-xs file:font-bold file:text-white"/></label><label className={labelClass+" mt-4"}>Accreditation / operating approval (optional)<input type="file" accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png" onChange={e=>setAccreditationFile(e.target.files?.[0]||null)} className="mt-2 block w-full text-xs text-[#6b665d] file:mr-3 file:rounded-lg file:border-0 file:bg-[#292a25] file:px-4 file:py-2.5 file:text-xs file:font-bold file:text-white"/></label><p className="mt-3 text-[11px] leading-5 text-[#8b867d]">PDF, JPG or PNG · Maximum 10 MB per file · Stored in private Academy storage.</p></div>
          <div className="rounded-xl border border-[#eee7d8] bg-[#fbf9f4] px-4 py-3 text-xs leading-5 text-[#766c5a]">Submitting an application does not activate paid services or approve any subscription or transaction fees. The Academy reviews the application before workspace activation.</div>
          <button disabled={busy} className="ssa-button w-full disabled:opacity-60">{busy?"Submitting application…":"Submit institution application"}</button>
        </form>
      </>}
      {step==="submitted"&&<div className="mt-8 rounded-2xl border border-[#e5ddcc] bg-[#fbf8f0] p-6"><p className="text-[10px] font-bold uppercase tracking-[.18em] text-[#987638]">Application received</p><h2 className="mt-3 text-2xl font-semibold text-[#222]">Your application is in the review queue.</h2><p className="mt-3 text-sm leading-6 text-[#716c62]">Keep this reference for your records. The Academy will notify the owner account when the status changes.</p><p className="mt-5 rounded-xl bg-white p-4 font-mono text-lg font-bold tracking-wide text-[#292a25]">{reference}</p><Link href="/institution" className="mt-6 inline-flex rounded-xl bg-[#292a25] px-5 py-3 text-sm font-semibold text-white">Open institution portal</Link></div>}
      {notice&&step!=="verify"&&<p className="mt-4 rounded-xl border border-[#e7dfce] bg-[#fbf8f0] p-3 text-xs leading-5 text-[#79653e]">{notice}</p>}
      {error&&<p role="alert" className="mt-4 rounded-xl border border-red-200 bg-red-50 p-3 text-xs leading-5 text-red-700">{error}</p>}
      <p className="mt-7 text-center text-sm text-[#77736b]">Already have an owner account? <Link href="/login" className="font-bold text-[#987638]">Sign in</Link></p>
    </section>
  </div>;
}
