"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import type { User } from "firebase/auth";
import {
  createUserWithEmailAndPassword,
  sendEmailVerification,
  signInWithEmailAndPassword,
  updateProfile,
  reload,
} from "firebase/auth";
import type { User } from "firebase/auth";
import { getFirebaseClient } from "@/lib/firebase/client";

const countries = ["Kenya","Uganda","Tanzania","Rwanda","Burundi","South Sudan","Ethiopia","Somalia","Nigeria","Ghana","South Africa","United States","United Kingdom","Canada","India","Other"];
type Draft = { fullName: string; email: string; country: string; region: string; acceptedTerms: boolean; acceptedPrivacy: boolean };

export function AdminInvitationAcceptance({ token, emailVerifiedReturn }: { token: string; emailVerifiedReturn: boolean }) {
  const router = useRouter();
  const [fullName,setFullName]=useState("");
  const [email,setEmail]=useState("");
  const [password,setPassword]=useState("");
  const [country,setCountry]=useState("Kenya");
  const [region,setRegion]=useState("");
  const [acceptedTerms,setAcceptedTerms]=useState(false);
  const [acceptedPrivacy,setAcceptedPrivacy]=useState(false);
  const [showPassword,setShowPassword]=useState(false);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  const [notice,setNotice]=useState(emailVerifiedReturn ? "Email verification link opened. Enter your password and select Verify email & activate access to complete setup." : "");
  const [verificationSent,setVerificationSent]=useState(false);

  useEffect(()=>{
    try {
      const saved=sessionStorage.getItem("ssa-admin-invite-draft");
      if(saved){const draft=JSON.parse(saved) as Draft;setFullName(draft.fullName||"");setEmail(draft.email||"");setCountry(draft.country||"Kenya");setRegion(draft.region||"");setAcceptedTerms(draft.acceptedTerms===true);setAcceptedPrivacy(draft.acceptedPrivacy===true);}
    } catch { /* Ignore stale or malformed local draft. */ }
  },[]);

  const checks=useMemo(()=>[
    password.length>=10,
    /[A-Z]/.test(password)&&/[a-z]/.test(password),
    /\d/.test(password),
    /[^A-Za-z0-9]/.test(password),
  ],[password]);
  const field="mt-2 h-12 w-full rounded-xl border border-[#ded8cb] bg-white px-4 text-sm text-[#24211b] outline-none focus:border-[#b8914d] focus:ring-2 focus:ring-[#c9a45c]/15";

  async function completeSetup(idToken:string){
    const response=await fetch("/api/auth/accept-admin-invitation",{
      method:"POST",credentials:"same-origin",headers:{"Content-Type":"application/json"},
      body:JSON.stringify({idToken,token,fullName,email,country,region,acceptedTerms,acceptedPrivacy}),
    });
    const result=await response.json() as {error?:string;message?:string};
    if(!response.ok)throw new Error(result.error||"Administrator account setup failed.");
    const csrfResponse=await fetch("/api/auth/session",{method:"GET",credentials:"same-origin"});
    if(!csrfResponse.ok)throw new Error("Account activated, but a secure staff session could not be started. Please sign in.");
    const {csrfToken}=await csrfResponse.json() as {csrfToken:string};
    const sessionResponse=await fetch("/api/auth/session",{
      method:"POST",credentials:"same-origin",headers:{"Content-Type":"application/json","X-CSRF-Token":csrfToken},
      body:JSON.stringify({idToken}),
    });
    if(!sessionResponse.ok)throw new Error("Account activated. Sign in through private staff access.");
    sessionStorage.removeItem("ssa-admin-invite-draft");
    router.replace("/admin");router.refresh();
  }

  async function handleSetup(event:React.FormEvent<HTMLFormElement>){
    event.preventDefault();setBusy(true);setError("");setNotice("");
    try{
      const cleanName=fullName.trim().replace(/\s+/g," "),cleanEmail=email.trim().toLowerCase(),cleanRegion=region.trim().replace(/\s+/g," ");
      if(cleanName.length<2||cleanName.length>100)throw new Error("Enter your full name.");
      if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail))throw new Error("Enter a valid invited email address.");
      if(password.length<10||checks.some(ok=>!ok))throw new Error("Use at least 10 characters with uppercase, lowercase, a number and a symbol.");
      if(cleanRegion.length<2)throw new Error("Enter your region, county or state.");
      if(!acceptedTerms||!acceptedPrivacy)throw new Error("Accept the Terms and Conditions and Privacy Policy to continue.");
      const draft:Draft={fullName:cleanName,email:cleanEmail,country,region:cleanRegion,acceptedTerms,acceptedPrivacy};
      sessionStorage.setItem("ssa-admin-invite-draft",JSON.stringify(draft));
      const {auth}=getFirebaseClient();
      let user: User;
      try{
        user=(await signInWithEmailAndPassword(auth,cleanEmail,password)).user;
      }catch(signInError){
        const code=(signInError as {code?:string}).code;
        if(!["auth/user-not-found","auth/invalid-credential"].includes(code??""))throw signInError;
        try{
          user=(await createUserWithEmailAndPassword(auth,cleanEmail,password)).user;
          await updateProfile(user,{displayName:cleanName});
        }catch(createError){
          if((createError as {code?:string}).code==="auth/email-already-in-use")throw new Error("A Firebase account already exists for this email. Enter the password for that account or contact the Founder if you cannot access it.");
          throw createError;
        }
      }
      if(!user.displayName)await updateProfile(user,{displayName:cleanName});
      await reload(user);
      if(!user.emailVerified){
        const actionUrl=new URL("/admin-invite",window.location.origin);
        actionUrl.searchParams.set("token",token);actionUrl.searchParams.set("verified","1");
        await sendEmailVerification(user,{url:actionUrl.toString(),handleCodeInApp:false});
        setVerificationSent(true);
        setNotice("Verification email sent. Open the link in your email, return to this page, enter your password again, then select Verify email & activate access.");
        return;
      }
      const idToken=await user.getIdToken(true);
      await completeSetup(idToken);
    }catch(cause){
      const code=(cause as {code?:string})?.code;
      const friendly:Record<string,string>={
        "auth/invalid-credential":"The password does not match this existing Firebase account.",
        "auth/wrong-password":"The password is incorrect.",
        "auth/invalid-email":"Enter a valid email address.",
        "auth/weak-password":"Choose a stronger password.",
        "auth/too-many-requests":"Too many attempts. Wait before trying again.",
        "auth/unauthorized-domain":"This Academy domain is not authorised for Firebase email verification.",
        "auth/network-request-failed":"Network connection failed. Check your connection and try again.",
      };
      setError((code&&friendly[code])||(cause instanceof Error?cause.message:"Administrator setup failed."));
    }finally{setBusy(false)}
  }

  return <main className="grid min-h-screen place-items-center bg-[#f4f1eb] px-4 py-10">
    <section className="w-full max-w-2xl overflow-hidden rounded-3xl border border-[#e6e0d5] bg-white shadow-[0_24px_80px_rgba(31,27,20,.08)]">
      <div className="bg-[#191a1b] px-7 py-8 text-white sm:px-10"><p className="text-[10px] font-extrabold uppercase tracking-[.22em] text-[#d6b779]">Spark Stack · Private staff access</p><h1 className="mt-4 text-3xl font-semibold tracking-tight">Create your administrator account</h1><p className="mt-3 max-w-xl text-sm leading-6 text-white/60">This private invitation is reserved for the email address entered by the Academy Founder. You do not need a student or instructor account.</p><div className="mt-5 inline-flex rounded-full border border-[#d6b779]/30 bg-[#d6b779]/10 px-3 py-1.5 text-[9px] font-bold uppercase tracking-wider text-[#e4c98f]">Founder-issued invitation · 48-hour expiry</div></div>
      <div className="p-7 sm:p-10"><div className="mb-6 rounded-xl border border-[#eee7d8] bg-[#fbf9f4] p-4 text-xs leading-5 text-[#766c5a]">Administrator access is created only after your invitation token and verified email are validated. Public registration cannot create an administrator account.</div>
        <form onSubmit={handleSetup} className="space-y-5">
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block text-xs font-bold text-[#49463f]">Full legal name<input required minLength={2} maxLength={100} autoComplete="name" value={fullName} onChange={e=>setFullName(e.target.value)} className={field}/></label>
            <label className="block text-xs font-bold text-[#49463f]">Invited email address<input required type="email" autoComplete="email" value={email} onChange={e=>setEmail(e.target.value)} className={field}/></label>
          </div>
          <label className="block text-xs font-bold text-[#49463f]">Country<select required value={country} onChange={e=>setCountry(e.target.value)} className={field}>{countries.map(item=><option key={item}>{item}</option>)}</select></label>
          <label className="block text-xs font-bold text-[#49463f]">Region / County / State<input required minLength={2} maxLength={100} value={region} onChange={e=>setRegion(e.target.value)} placeholder="e.g. Turkana County" className={field}/></label>
          <label className="block text-xs font-bold text-[#49463f]">Create or confirm password<div className="relative"><input required type={showPassword?"text":"password"} autoComplete="new-password" value={password} onChange={e=>setPassword(e.target.value)} className={field+" pr-16"}/><button type="button" onClick={()=>setShowPassword(v=>!v)} className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-bold text-[#987638]">{showPassword?"Hide":"Show"}</button></div><span className="mt-2 block text-[10px] text-[#898377]">At least 10 characters, uppercase and lowercase letters, a number and a symbol. {checks.filter(Boolean).length}/4 requirements met.</span></label>
          <div className="space-y-3 rounded-xl border border-[#eee7d8] p-4"><label className="flex items-start gap-3 text-xs leading-5 text-[#5d584e]"><input type="checkbox" checked={acceptedTerms} onChange={e=>setAcceptedTerms(e.target.checked)} className="mt-0.5 accent-[#a77d35]"/>I accept the Academy Terms and Conditions.</label><label className="flex items-start gap-3 text-xs leading-5 text-[#5d584e]"><input type="checkbox" checked={acceptedPrivacy} onChange={e=>setAcceptedPrivacy(e.target.checked)} className="mt-0.5 accent-[#a77d35]"/>I acknowledge the Academy Privacy Policy.</label></div>
          {error&&<p role="alert" className="rounded-xl border border-red-200 bg-red-50 p-3 text-xs leading-5 text-red-700">{error}</p>}
          {notice&&<p role="status" className="rounded-xl border border-[#e8dfce] bg-[#fbf8f0] p-3 text-xs leading-5 text-[#765b2d]">{notice}</p>}
          <button disabled={busy||!token} className="w-full rounded-xl bg-[#191a1b] px-5 py-4 text-xs font-bold uppercase tracking-wider text-white disabled:opacity-50">{busy?"Securing administrator account…":verificationSent||emailVerifiedReturn?"Verify email & activate administrator access":"Create account & send verification email"}</button>
        </form>
        <p className="mt-6 text-center text-[10px] leading-5 text-[#898377]">If you already have a Firebase login using this invited email, use its password. If you cannot access it, ask the Founder to revoke and reissue the invitation to a different email.</p>
      </div>
    </section>
  </main>;
}
