"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { GoogleAuthProvider, signInWithEmailAndPassword, signInWithPopup } from "firebase/auth";
import { getFirebaseClient } from "@/lib/firebase/client";
function authErrorMessage(error:unknown){
 const code=(error as {code?:string})?.code;
 const messages:Record<string,string>={
  "auth/invalid-credential":"Email or password is incorrect.",
  "auth/wrong-password":"Email or password is incorrect.",
  "auth/user-not-found":"No Firebase account exists for this email. Create an account first.",
  "auth/user-disabled":"This Firebase account has been disabled. Contact support.",
  "auth/too-many-requests":"Too many attempts. Wait a few minutes and try again.",
  "auth/network-request-failed":"Network connection failed. Check your connection and try again.",
  "auth/unauthorized-domain":"This website domain is not authorised in Firebase Authentication settings.",
  "auth/operation-not-allowed":"This sign-in method is not enabled in Firebase Authentication.",
  "auth/popup-closed-by-user":"Google sign-in was cancelled."
 };
 return (code&&messages[code])||(error instanceof Error?error.message:"Sign-in failed. Please try again.");
}
export function LoginForm({privateAccess=false}:{privateAccess?:boolean}){
 const [email,setEmail]=useState(""); const [password,setPassword]=useState(""); const [showPassword,setShowPassword]=useState(false); const [error,setError]=useState(""); const [busy,setBusy]=useState(false); const router=useRouter();
 async function completeLogin(user:{getIdToken:()=>Promise<string>}){
  const token=await user.getIdToken();
  if(privateAccess){
   const bootstrap=await fetch("/api/auth/bootstrap-founder",{method:"POST",credentials:"same-origin",headers:{"Content-Type":"application/json"},body:JSON.stringify({idToken:token})});
   if(!bootstrap.ok){const result=await bootstrap.json().catch(()=>({}));throw new Error(result.error??"Founder access could not be verified.");}
  }
  const csrfResponse=await fetch("/api/auth/session",{method:"GET",credentials:"same-origin"});
  if(!csrfResponse.ok)throw new Error("Could not initialise a secure sign-in.");
  const {csrfToken}=await csrfResponse.json() as {csrfToken:string};
  const sessionResponse=await fetch("/api/auth/session",{method:"POST",credentials:"same-origin",headers:{"Content-Type":"application/json","X-CSRF-Token":csrfToken},body:JSON.stringify({idToken:token})});
  if(!sessionResponse.ok){const result=await sessionResponse.json().catch(()=>({}));throw new Error(result.error??"Identity verification failed. Please try again.");}
  const destination=await fetch("/api/auth/destination?private="+(privateAccess?"1":"0"),{credentials:"same-origin"});
  const result=await destination.json() as {redirectTo?:string;error?:string};
  if(!destination.ok||!result.redirectTo)throw new Error(result.error??"This account does not have access to the selected portal.");
  router.replace(result.redirectTo); router.refresh();
 }
 async function handleEmail(event:React.FormEvent<HTMLFormElement>){event.preventDefault();setBusy(true);setError("");try{const {auth}=getFirebaseClient();const credential=await signInWithEmailAndPassword(auth,email.trim().toLowerCase(),password);await completeLogin(credential.user)}catch(e){setError(authErrorMessage(e))}finally{setBusy(false)}}
 async function handleGoogle(){setBusy(true);setError("");try{const {auth}=getFirebaseClient();const credential=await signInWithPopup(auth,new GoogleAuthProvider());await completeLogin(credential.user)}catch(e){setError(authErrorMessage(e))}finally{setBusy(false)}}
 return <div className="mt-8 space-y-5"><form onSubmit={handleEmail} className="space-y-4"><label className="block text-xs font-bold text-[#49463f]">Email address<input type="email" required autoComplete="email" value={email} onChange={e=>setEmail(e.target.value)} className="mt-2 h-12 w-full rounded-lg border border-[#e5e0d5] bg-white px-4 text-sm outline-none focus:border-[#b8914d]"/></label><label className="block text-xs font-bold text-[#49463f]">Password<div className="relative"><input type={showPassword?"text":"password"} required autoComplete="current-password" value={password} onChange={e=>setPassword(e.target.value)} className="mt-2 h-12 w-full rounded-lg border border-[#e5e0d5] bg-white px-4 pr-16 text-sm outline-none focus:border-[#b8914d]"/><button type="button" onClick={()=>setShowPassword(v=>!v)} className="absolute right-3 top-1/2 mt-1 -translate-y-1/2 text-xs font-bold text-[#987638]">{showPassword?"Hide":"Show"}</button></div></label><button disabled={busy} className="ssa-button w-full disabled:cursor-not-allowed disabled:opacity-60">{busy?"Verifying…":"Sign in securely"}</button></form><div className="flex items-center gap-3 text-[10px] font-bold uppercase tracking-widest text-[#aaa49a]"><span className="h-px flex-1 bg-[#eee8dc]"/>or<span className="h-px flex-1 bg-[#eee8dc]"/></div><button type="button" disabled={busy} onClick={handleGoogle} className="flex h-12 w-full items-center justify-center rounded-lg border border-[#e5e0d5] bg-white text-sm font-bold hover:bg-[#fbfaf7] disabled:opacity-60">Continue with Google</button>{error&&<p role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-xs leading-5 text-red-700">{error}</p>}</div>
}
