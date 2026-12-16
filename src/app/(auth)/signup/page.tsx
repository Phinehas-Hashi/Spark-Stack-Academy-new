"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { createUserWithEmailAndPassword, sendEmailVerification, signInWithCustomToken, signInWithEmailAndPassword, updateProfile } from "firebase/auth";
import { getFirebaseClient } from "@/lib/firebase/client";
import { SparkAuthShell } from "@/components/auth/SparkAuthShell";

type AccountRole = "student" | "instructor";
const countries = ["Kenya","Uganda","Tanzania","Rwanda","Burundi","South Sudan","Ethiopia","Somalia","Nigeria","Ghana","South Africa","United States","United Kingdom","Canada","India","Other"];

export default function SignupPage() {
  const router = useRouter();
  const [fullName,setFullName]=useState(""); const [email,setEmail]=useState("");
  const [password,setPassword]=useState(""); const [confirmPassword,setConfirmPassword]=useState("");
  const [role,setRole]=useState<AccountRole>("student"); const [expertise,setExpertise]=useState("");
  const [country,setCountry]=useState("Kenya"); const [region,setRegion]=useState("");
  const [showPassword,setShowPassword]=useState(false); const [showConfirm,setShowConfirm]=useState(false);
  const [acceptedTerms,setAcceptedTerms]=useState(false); const [acceptedPrivacy,setAcceptedPrivacy]=useState(false);
  const [busy,setBusy]=useState(false); const [error,setError]=useState("");
  const [verificationNotice,setVerificationNotice]=useState<"sent"|"retry"|"">("");

  const checks=useMemo(()=>[
    {label:"At least 8 characters",ok:password.length>=8},
    {label:"Uppercase and lowercase letters",ok:/[A-Z]/.test(password)&&/[a-z]/.test(password)},
    {label:"At least one number",ok:/\d/.test(password)},
    {label:"At least one symbol",ok:/[^A-Za-z0-9]/.test(password)}
  ],[password]);
  const strength=checks.filter(c=>c.ok).length;
  const strengthLabel=["Very weak","Weak","Fair","Good","Strong"][strength];

  async function handleSignup(event:React.FormEvent<HTMLFormElement>){
    event.preventDefault(); setBusy(true); setError("");
    try{
      let verificationEmailSent = false;
      let emailAlreadyVerified = false;
      const cleanName=fullName.trim().replace(/\s+/g," ");
      const cleanExpertise=expertise.trim().replace(/\s+/g," ");
      const cleanRegion=region.trim().replace(/\s+/g," ");
      if(cleanName.length<2||cleanName.length>100)throw new Error("Enter your full name (2–100 characters).");
      if(password!==confirmPassword)throw new Error("Your passwords do not match.");
      if(role==="instructor"&&(cleanExpertise.length<2||cleanExpertise.length>120))throw new Error("Enter your area of expertise.");
      if(!country||cleanRegion.length<2)throw new Error("Select your country and enter your region, county or state.");
      if(!acceptedTerms||!acceptedPrivacy)throw new Error("You must accept the Terms and Conditions and Privacy Policy.");
      const {auth}=getFirebaseClient();
      let idToken:string;
      const passwordLogin=await fetch("/api/auth/password",{method:"POST",credentials:"same-origin",headers:{"Content-Type":"application/json"},body:JSON.stringify({email:email.trim().toLowerCase(),password})});
      const passwordResult=await passwordLogin.json() as {customToken?:string;emailVerificationRequired?:boolean;error?:string};
      if(passwordLogin.ok){
        if(passwordResult.emailVerificationRequired){
          const credential=await signInWithEmailAndPassword(auth,email.trim().toLowerCase(),password);
          emailAlreadyVerified=credential.user.emailVerified;
          verificationEmailSent=true;
          idToken=await credential.user.getIdToken(true);
        }else{
          if(!passwordResult.customToken) throw new Error("The sign-in service returned an incomplete response.");
          const credential=await signInWithCustomToken(auth,passwordResult.customToken);
          emailAlreadyVerified=credential.user.emailVerified;
          await updateProfile(credential.user,{displayName:cleanName});
          idToken=await credential.user.getIdToken(true);
        }
      }else if(passwordLogin.status===401){
        const availabilityResponse=await fetch("/api/public/portal-availability",{cache:"no-store"});
        if(!availabilityResponse.ok) throw new Error("Registration is temporarily unavailable. Please try again.");
        const availability=await availabilityResponse.json() as {studentRegistration?:boolean;instructorApplications?:boolean};
        const registrationOpen=role==="student"?availability.studentRegistration:availability.instructorApplications;
        if(registrationOpen!==true) throw new Error(role==="student"?"Student registration is temporarily closed.":"Instructor applications are temporarily closed.");
        if(strength<4) throw new Error("Choose a stronger password using all four requirements.");
        try {
          const credential=await createUserWithEmailAndPassword(auth,email.trim().toLowerCase(),password);
          await updateProfile(credential.user,{displayName:cleanName});
          emailAlreadyVerified=credential.user.emailVerified;
          try {
            await sendEmailVerification(credential.user, { url: `${window.location.origin}/verify-email${role === "instructor" ? "?pending=instructor" : ""}`, handleCodeInApp: false });
            verificationEmailSent = true;
          } catch (verificationError) {
            console.error("Firebase verification email request failed:", (verificationError as { code?: string })?.code ?? "unknown");
          }
          idToken=await credential.user.getIdToken(true);
        } catch(createError) {
          if((createError as {code?:string})?.code==="auth/email-already-in-use") throw new Error("This email already has an account. The password entered was not accepted.");
          throw createError;
        }
      }else{
        throw new Error(passwordResult.error??"Sign-in or registration is temporarily unavailable. Please try again.");
      }
      const registration=await fetch("/api/auth/register",{method:"POST",credentials:"same-origin",headers:{"Content-Type":"application/json"},body:JSON.stringify({idToken,fullName:cleanName,role,expertise:role==="instructor"?cleanExpertise:null,country,region:cleanRegion,acceptedTerms,acceptedPrivacy})});
      const result=await registration.json() as {error?:string;role?:AccountRole;accountStatus?:string};
      if(!registration.ok)throw new Error(result.error??"We could not create your Academy profile.");
      if(emailAlreadyVerified){
        const csrfResponse=await fetch("/api/auth/session",{method:"GET",credentials:"same-origin"});
        if(!csrfResponse.ok)throw new Error("Could not initialise a secure sign-in.");
        const {csrfToken}=await csrfResponse.json() as {csrfToken:string};
        const sessionResponse=await fetch("/api/auth/session",{method:"POST",credentials:"same-origin",headers:{"Content-Type":"application/json","X-CSRF-Token":csrfToken},body:JSON.stringify({idToken})});
        if(!sessionResponse.ok)throw new Error("Your account is verified, but secure sign-in could not be established. Please sign in.");
        const destination=result.role==="instructor"&&result.accountStatus==="pending"?"/instructor-pending":result.role==="instructor"?"/instructor":"/student";
        router.replace(destination); router.refresh();
        return;
      }
      const csrfForSignOut=await fetch("/api/auth/session",{method:"GET",credentials:"same-origin",cache:"no-store"});
      if(!csrfForSignOut.ok)throw new Error("Your account was created, but we could not secure the verification step. Please sign out and sign in again.");
      const {csrfToken:signOutCsrf}=await csrfForSignOut.json() as {csrfToken:string};
      const clearPreviousSession=await fetch("/api/auth/session",{method:"DELETE",credentials:"same-origin",headers:{"X-CSRF-Token":signOutCsrf}});
      if(!clearPreviousSession.ok)throw new Error("Your account was created, but an existing Academy session could not be cleared. Sign out before continuing.");
      setVerificationNotice(verificationEmailSent ? "sent" : "retry");
    }catch(cause){
      const code=(cause as {code?:string})?.code;
      const friendly:Record<string,string>={
        "auth/email-already-in-use":"An account with this email already exists. Sign in instead.",
        "auth/invalid-credential":"The email or password is incorrect. If you already registered, use your existing password to complete account setup.",
        "auth/wrong-password":"The password is incorrect for this existing account.",
        "auth/invalid-email":"Enter a valid email address.",
        "auth/weak-password":"Choose a stronger password.",
        "auth/operation-not-allowed":"Email and password registration is not enabled in Firebase Authentication.",
        "auth/unauthorized-domain":"This website domain is not authorised in Firebase Authentication settings.",
        "auth/network-request-failed":"Network connection failed. Check your connection and try again."
      };
      setError((code&&friendly[code])||(cause instanceof Error?cause.message:"Registration failed. Please try again."));
    }finally{setBusy(false)}
  }

  const field="mt-2 h-12 w-full rounded-xl border border-[#e5e0d5] bg-white px-4 text-sm text-[#222] outline-none transition focus:border-[#b8914d] focus:ring-2 focus:ring-[#c9a45c]/15";
  return <SparkAuthShell mode="signup"><div className="ssa-auth-signup">
    {verificationNotice && <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/65 p-4" role="dialog" aria-modal="true" aria-labelledby="verification-dialog-title"><div className="w-full max-w-md rounded-2xl border border-[#e8dfcc] bg-white p-6 shadow-2xl"><div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-[#f7f1e4] text-2xl text-[#987638]">✉</div><h2 id="verification-dialog-title" className="mt-4 text-center text-xl font-semibold text-[#191919]">{verificationNotice === "sent" ? "Verification email requested" : "One more step: verify your email"}</h2><p className="mt-2 text-center text-sm leading-6 text-[#77736b]">{verificationNotice === "sent" ? `Firebase accepted the verification email request for ${email.trim().toLowerCase()}. Check your inbox and spam folder.` : `Your account was created, but we could not confirm that the verification email was sent. You can retry from the verification screen.`}</p><button type="button" onClick={()=>router.replace(role === "instructor" ? "/verify-email?pending=instructor" : "/verify-email")} className="ssa-button mt-6 w-full">Continue to email verification</button><p className="mt-3 text-center text-xs text-[#8b867d]">Dashboard access remains locked until your email is verified.</p></div></div> }
    <div className="mx-auto max-w-6xl">
      <header className="mb-8 flex items-center justify-between">
        <Link href="/" className="ssa-auth-signup-brand"><img src="/brand/academy-mark.svg" alt="" aria-hidden="true"/> <span>SPARK STACK <b>ACADEMY</b></span></Link>
        <Link href="/login" className="text-sm font-semibold text-[#76613d] hover:text-black">Already registered? Sign in →</Link>
      </header>
      <div className="grid overflow-hidden rounded-3xl border border-[#e6e0d5] bg-white shadow-[0_24px_80px_rgba(31,27,20,.08)] lg:grid-cols-[.82fr_1.18fr]">
        <aside className="relative flex min-h-[260px] flex-col justify-between overflow-hidden bg-[#171717] p-8 text-white sm:p-10 lg:min-h-full lg:p-12">
          <div className="absolute -right-24 -top-20 h-72 w-72 rounded-full border border-[#d6b779]/20"/><div className="absolute -right-12 -top-8 h-48 w-48 rounded-full border border-[#d6b779]/20"/>
          <div className="relative"><p className="text-[10px] font-bold tracking-[.22em] text-[#d6b779]">YOUR NEXT CHAPTER</p><h1 className="mt-6 max-w-sm text-4xl font-semibold leading-tight sm:text-5xl">Create room for what you can become.</h1><p className="mt-5 max-w-sm text-sm leading-7 text-white/55">One Academy account. A place to learn, teach and build practical skills.</p></div>
          <div className="relative mt-10 border-t border-white/10 pt-5"><p className="text-xs text-white/45">Learn. Connect. Build. Work. Pay. Launch.</p></div>
        </aside>
        <section className="p-6 sm:p-10 lg:p-12">
          <p className="text-[10px] font-extrabold uppercase tracking-[.2em] text-[#987638]">Academy registration</p>
          <h2 className="mt-3 text-3xl font-semibold tracking-tight text-[#191919]">Your Academy starts here</h2>
          <p className="mt-2 text-sm leading-6 text-[#77736b]">Choose whether you are here to learn or to teach. You can create the right account in a few steps.</p>
          <form onSubmit={handleSignup} className="ssa-auth-form mt-7 space-y-5">
            <fieldset className="rounded-2xl border border-[#e9e2d5] bg-[#fbfaf7] p-4 sm:p-5"><legend className="px-1 text-xs font-extrabold uppercase tracking-[.16em] text-[#6c6251]">First, choose your path</legend><div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <button type="button" onClick={()=>setRole("student")} aria-pressed={role==="student"} className={`group rounded-2xl border-2 p-4 text-left transition-all duration-200 ${role==="student"?"border-[#b8914d] bg-[#fff9ec] shadow-[0_8px_24px_rgba(174,137,70,.12)]":"border-[#e8e3da] bg-white hover:border-[#c9a45c]"}`}><span className={`mb-3 flex h-10 w-10 items-center justify-center rounded-xl text-lg ${role==="student"?"bg-[#ead8ad] text-[#59431d]":"bg-[#f1eee8] text-[#777064]"}`} aria-hidden="true">◎</span><span className="flex items-center justify-between gap-2"><span className="text-base font-extrabold text-[#24211b]">I want to learn</span><span className={`text-xs font-bold ${role==="student"?"text-[#987638]":"text-transparent"}`}>SELECTED</span></span><span className="mt-1 block text-xs leading-5 text-[#817b70]">Join as a student, discover courses and build career-ready skills.</span></button>
              <button type="button" onClick={()=>setRole("instructor")} aria-pressed={role==="instructor"} className={`group rounded-2xl border-2 p-4 text-left transition-all duration-200 ${role==="instructor"?"border-[#b8914d] bg-[#fff9ec] shadow-[0_8px_24px_rgba(174,137,70,.12)]":"border-[#e8e3da] bg-white hover:border-[#c9a45c]"}`}><span className={`mb-3 flex h-10 w-10 items-center justify-center rounded-xl text-lg ${role==="instructor"?"bg-[#ead8ad] text-[#59431d]":"bg-[#f1eee8] text-[#777064]"}`} aria-hidden="true">✦</span><span className="flex items-center justify-between gap-2"><span className="text-base font-extrabold text-[#24211b]">I want to teach</span><span className={`text-xs font-bold ${role==="instructor"?"text-[#987638]":"text-transparent"}`}>SELECTED</span></span><span className="mt-1 block text-xs leading-5 text-[#817b70]">Register as an instructor, publish courses and teach learners.</span></button>
            </div><p className="mt-3 text-[11px] leading-5 text-[#82796b]">{role==="instructor"?"Instructor registration includes an expertise field. Your instructor workspace is unlocked after Academy approval.":"Student registration gives you access to the learning catalogue and your student workspace."}</p></fieldset>
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="block text-xs font-bold text-[#49463f]">Full name<input required minLength={2} maxLength={100} autoComplete="name" value={fullName} onChange={e=>setFullName(e.target.value)} className={field}/></label>
              <label className="block text-xs font-bold text-[#49463f]">Email address<input required type="email" autoComplete="email" value={email} onChange={e=>setEmail(e.target.value)} className={field}/></label>
            </div>
            {role==="instructor"&&<label className="block text-xs font-bold text-[#49463f]">Area of expertise<input required maxLength={120} value={expertise} onChange={e=>setExpertise(e.target.value)} placeholder="e.g. Software engineering, design, business" className={field}/><span className="mt-1 block text-[11px] font-normal text-[#8b867d]">This will be added to your instructor profile.</span></label>}
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="block text-xs font-bold text-[#49463f]">Country<select required value={country} onChange={e=>setCountry(e.target.value)} className={field}>{countries.map(c=><option key={c}>{c}</option>)}</select></label>
              <label className="block text-xs font-bold text-[#49463f]">Region / County / State<input required minLength={2} maxLength={100} value={region} onChange={e=>setRegion(e.target.value)} placeholder="e.g. Turkana County" className={field}/></label>
            </div>
            <p className="rounded-xl border border-[#eee7d8] bg-[#fbf9f4] px-4 py-3 text-xs leading-5 text-[#766c5a]">Your country and region are recorded at registration and locked to protect account integrity. A location-change request becomes available after three months and is subject to review.</p>
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="block text-xs font-bold text-[#49463f]">Password<div className="relative"><input required type={showPassword?"text":"password"} autoComplete="new-password" value={password} onChange={e=>setPassword(e.target.value)} className={field+" pr-16"}/><button type="button" onClick={()=>setShowPassword(v=>!v)} className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-bold text-[#987638]">{showPassword?"Hide":"Show"}</button></div></label>
              <label className="block text-xs font-bold text-[#49463f]">Confirm password<div className="relative"><input required type={showConfirm?"text":"password"} autoComplete="new-password" value={confirmPassword} onChange={e=>setConfirmPassword(e.target.value)} className={field+" pr-16"}/><button type="button" onClick={()=>setShowConfirm(v=>!v)} className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-bold text-[#987638]">{showConfirm?"Hide":"Show"}</button></div></label>
            </div>
            <div className="rounded-xl bg-[#f8f7f4] p-4"><div className="flex items-center justify-between"><span className="text-xs font-bold text-[#49463f]">Password strength</span><span className="text-xs font-bold text-[#76613d]">{password?strengthLabel:"Not set"}</span></div><div className="mt-2 grid grid-cols-4 gap-1.5">{checks.map((c,i)=><span key={c.label} className={`h-1.5 rounded-full ${c.ok?"bg-[#9b7a40]":"bg-[#e3dfd6]"}`}/>)}</div><ul className="mt-3 grid gap-1 sm:grid-cols-2">{checks.map(c=><li key={c.label} className={`text-[11px] ${c.ok?"text-[#6e713d]":"text-[#8b867d]"}`}>{c.ok?"✓":"○"} {c.label}</li>)}</ul></div>
            <div className="space-y-3">
              <label className="flex items-start gap-3 text-xs leading-5 text-[#69645c]"><input type="checkbox" checked={acceptedTerms} onChange={e=>setAcceptedTerms(e.target.checked)} className="mt-1 accent-[#a77d35]"/><span>I agree to the <Link href="/terms" target="_blank" className="font-bold text-[#987638] underline">Terms and Conditions</Link>.</span></label>
              <label className="flex items-start gap-3 text-xs leading-5 text-[#69645c]"><input type="checkbox" checked={acceptedPrivacy} onChange={e=>setAcceptedPrivacy(e.target.checked)} className="mt-1 accent-[#a77d35]"/><span>I have read the <Link href="/privacy" target="_blank" className="font-bold text-[#987638] underline">Privacy Policy</Link>.</span></label>
            </div>
            <button disabled={busy} className="ssa-button w-full disabled:cursor-not-allowed disabled:opacity-60">{busy?"Creating account…":`Create ${role} account`}</button>
          </form>
          {error&&<p role="alert" className="mt-4 rounded-xl border border-red-200 bg-red-50 p-3 text-xs leading-5 text-red-700">{error}</p>}
          <p className="mt-6 text-center text-sm text-[#77736b]">Already have an account? <Link href="/login" className="font-bold text-[#987638]">Sign in</Link></p><p className="mt-3 text-center text-xs text-[#8b867d]">Representing a school, college or organisation? <Link href="/institution/register" className="font-bold text-[#987638] underline">Apply as an institution →</Link></p>
        </section>
      </div>
    </div>
  </div></SparkAuthShell>;
}
