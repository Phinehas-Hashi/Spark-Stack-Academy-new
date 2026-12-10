import Link from "next/link";
import "./landing-premium.css";
import { createSupabaseAdminClient } from "@/lib/supabase/server";
import { ArrowRight, BookOpen, Building2, GraduationCap, ShieldCheck, Users2, Award, Globe2, MoveUpRight } from "lucide-react";

const pathways = [
  { title: "For learners", label: "STUDENT PORTAL", body: "Structured learning, practical assessments and a clear record of your progress.", href: "/signup", icon: GraduationCap },
  { title: "For educators", label: "INSTRUCTOR PORTAL", body: "Build courses, guide learners and manage your teaching practice.", href: "/login?portal=instructor", icon: BookOpen },
  { title: "For organisations", label: "INSTITUTION PORTAL", body: "Coordinate teams, learning programmes and institutional participation.", href: "/institution/register", icon: Building2 },
];
const principles = [
  ["Designed for progress", "Learning journeys connect course content, assessment and achievement."],
  ["Built around people", "Dedicated experiences for learners, educators and institutions."],
  ["Accountable by design", "Clear account controls, payment records and learner support pathways."],
];
export const dynamic = "force-dynamic";

type PublicAcademyProfile = {
  academyName: string; legalName: string; tagline: string; shortDescription: string;
  about: string; mission: string; vision: string; history: string;
  supportEmail: string; phone: string; website: string; physicalAddress: string; country: string;
  socialLinks: { label: string; url: string }[];
  visibility: Record<string, boolean>;
};
const defaultProfile: PublicAcademyProfile = {
  academyName: "Spark Stack Academy", legalName: "Spark Stack International Tech Firm",
  tagline: "Learn. Connect. Build. Work. Pay. Launch.",
  shortDescription: "A connected learning ecosystem for learners, educators and institutions.",
  about: "",
  mission: "", vision: "", history: "", supportEmail: "", phone: "", website: "", physicalAddress: "", country: "Kenya",
  socialLinks: [], visibility: { about: false, mission: false, vision: false, history: false, supportEmail: false, phone: false, website: false, physicalAddress: false, socialLinks: false }
};
async function getPublicAcademyProfile(): Promise<PublicAcademyProfile> {
  try {
    const db = createSupabaseAdminClient();
    const { data, error } = await db.from("academy_public_profile").select("published_profile").eq("singleton", true).maybeSingle();
    if (error || !data?.published_profile) return defaultProfile;
    const published = data.published_profile as Partial<PublicAcademyProfile>;
    return { ...defaultProfile, ...published, visibility: { ...defaultProfile.visibility, ...(published.visibility || {}) } };
  } catch { return defaultProfile; }
}
export default async function HomePage() {
  const profile = await getPublicAcademyProfile();
  const publicDescription = profile.shortDescription || defaultProfile.shortDescription;
  return <main className="ssa-landing-page min-h-screen overflow-hidden bg-[#f7f6f2] text-[#171915]"><script type="application/ld+json" dangerouslySetInnerHTML={{__html:JSON.stringify({"@context":"https://schema.org","@type":"EducationalOrganization","name":profile.academyName,"parentOrganization":{"@type":"Organization","name":profile.legalName},"description":publicDescription,"url":(profile.website||process.env.NEXT_PUBLIC_SITE_URL||"https://spark-stack-academy-new-emv9.vercel.app"),"sameAs":profile.socialLinks.map(link=>link.url),"areaServed":[profile.country||"Kenya","Worldwide"],"availableLanguage":["English"]}).replace(/</g,"\\u003c")}}/>
    <header className="relative z-20 border-b border-[#e7e3d9] bg-[#fbfaf7]">
      <div className="ssa-container flex h-[78px] items-center justify-between gap-5">
        <Link href="/" aria-label="Spark Stack Academy home" className="flex shrink-0 items-center gap-3">
          <img src="/brand/academy-mark.svg" alt="" className="h-11 w-11" />
          <span className="leading-none"><b className="block text-[12px] tracking-[.19em]">SPARK STACK</b><span className="mt-1.5 block text-[9px] font-semibold tracking-[.31em] text-[#9b7940]">ACADEMY</span></span>
        </Link>
        <nav className="hidden items-center gap-7 text-[12px] font-semibold text-[#5d5c55] lg:flex">
          <a href="#approach" className="transition hover:text-[#9a783e]">Our approach</a><a href="#pathways" className="transition hover:text-[#9a783e]">Who we serve</a><Link href="/faq" className="transition hover:text-[#9a783e]">FAQs</Link><Link href="/verify-certificate" className="transition hover:text-[#9a783e]">Verify certificate</Link><Link href="/privacy" className="transition hover:text-[#9a783e]">Trust & privacy</Link>
        </nav>
        <div className="flex items-center gap-2 sm:gap-4"><Link href="/login" className="hidden text-[12px] font-bold text-[#42433d] sm:inline-flex">Sign in</Link><Link href="/signup" className="inline-flex h-10 items-center gap-2 rounded-md bg-[#191b17] px-4 text-[11px] font-bold text-[#f3e5c5] transition hover:bg-[#30342b] sm:px-5">Get started <ArrowRight size={14}/></Link></div>
      </div>
    </header>

    <section className="ssa-landing-hero relative isolate overflow-hidden border-b border-[#e5e0d4] bg-[#f1efe8]"><div className="ssa-landing-hero__image" aria-hidden="true"/>
      <div className="pointer-events-none absolute inset-0 opacity-[.22]" style={{backgroundImage:"linear-gradient(rgba(128,112,80,.12) 1px, transparent 1px),linear-gradient(90deg,rgba(128,112,80,.12) 1px, transparent 1px)",backgroundSize:"54px 54px"}}/>
      <div className="pointer-events-none absolute -right-40 top-[-240px] h-[650px] w-[650px] rounded-full border border-[#d7cbb2]"/>
      <div className="ssa-container relative z-10 grid min-h-[620px] items-center gap-14 py-20 lg:grid-cols-[1.12fr_.88fr] lg:py-24">
        <div className="max-w-[660px]">
          <div className="mb-7 inline-flex items-center gap-2 border border-[#d9cfba] bg-[#f8f6ef] px-3 py-2 text-[9px] font-extrabold tracking-[.19em] text-[#8a6c38]"><span className="h-1.5 w-1.5 rounded-full bg-[#b08a4c]"/> {profile.legalName}</div>
          <h1 className="text-[46px] font-semibold leading-[1.04] tracking-[-.055em] sm:text-6xl lg:text-[70px]">Education built for<br/><span className="font-serif font-normal italic text-[#9a7840]">what comes next.</span></h1>
          <p className="mt-7 max-w-[540px] text-[15px] leading-8 text-[#696960]">{publicDescription}</p>
          <div className="mt-9 flex flex-wrap gap-3"><Link href="/signup" className="inline-flex h-12 items-center gap-3 rounded-md bg-[#191b17] px-6 text-[12px] font-bold text-[#f4e6c6] transition hover:bg-[#30342b]">Create an account <ArrowRight size={15}/></Link><Link href="/courses" className="inline-flex h-12 items-center gap-3 border border-[#d4cbb8] bg-[#faf9f5] px-6 text-[12px] font-bold text-[#35362f] transition hover:border-[#aa8a53]">Explore learning <MoveUpRight size={14}/></Link></div>
          <div className="mt-12 flex flex-wrap items-center gap-x-7 gap-y-3 border-t border-[#dcd5c7] pt-6 text-[10px] font-semibold tracking-[.08em] text-[#77756b]"><span className="inline-flex items-center gap-2"><ShieldCheck size={15} className="text-[#9a7840]"/> Role-based learning spaces</span><span className="inline-flex items-center gap-2"><Globe2 size={15} className="text-[#9a7840]"/> Connected learning ecosystem</span></div>
        </div>
        <div className="relative mx-auto w-full max-w-[440px]">
          <div className="absolute -inset-5 rounded-[28px] border border-[#d7cbb4]"/>
          <div className="relative overflow-hidden rounded-[22px] bg-[#171a16] p-7 text-white shadow-[0_30px_80px_rgba(35,32,23,.2)] sm:p-9">
            <div className="flex items-center justify-between border-b border-white/10 pb-5"><div className="flex items-center gap-3"><img src="/brand/academy-seal.svg" alt="" className="h-10 w-10"/><div><p className="text-[9px] font-bold tracking-[.19em] text-[#e0c78f]">SPARK STACK</p><p className="mt-1 text-[8px] tracking-[.23em] text-white/45">ACADEMY</p></div></div><span className="text-[8px] font-bold tracking-[.18em] text-white/40">EST. • LEARN • BUILD</span></div>
            <div className="py-14"><p className="text-[9px] font-bold tracking-[.22em] text-[#c9aa6d]">A CONNECTED ACADEMIC EXPERIENCE</p><h2 className="mt-5 max-w-[300px] text-[40px] font-medium leading-[1.05] tracking-[-.04em]">Knowledge.<br/>Capability.<br/><span className="font-serif italic text-[#d9bd83]">Opportunity.</span></h2><p className="mt-5 max-w-[280px] text-[12px] leading-6 text-white/55">A purposeful place to learn, teach and turn knowledge into practical capability.</p></div>
            <div className="grid grid-cols-3 border-t border-white/10 pt-5"><div><GraduationCap size={17} className="text-[#d9bd83]"/><p className="mt-2 text-[8px] tracking-[.1em] text-white/55">LEARN</p></div><div><Users2 size={17} className="text-[#d9bd83]"/><p className="mt-2 text-[8px] tracking-[.1em] text-white/55">CONNECT</p></div><div><Award size={17} className="text-[#d9bd83]"/><p className="mt-2 text-[8px] tracking-[.1em] text-white/55">ACHIEVE</p></div></div>
          </div>
          <div className="absolute -bottom-7 -left-7 hidden border border-[#e1d9c9] bg-[#fbfaf7] px-5 py-4 shadow-[0_12px_35px_rgba(40,35,25,.1)] sm:block"><p className="text-[8px] font-extrabold tracking-[.2em] text-[#9a7840]">OUR COMMITMENT</p><p className="mt-1 text-[12px] font-semibold text-[#292a24]">{profile.tagline}</p></div>
        </div>
      </div>
    </section>

    <section id="pathways" className="ssa-container py-20 sm:py-24">
      <div className="flex flex-wrap items-end justify-between gap-5"><div><p className="ssa-eyebrow">A platform with purpose</p><h2 className="mt-3 text-3xl font-semibold tracking-[-.04em] sm:text-[40px]">One Academy. Distinct pathways.</h2></div><p className="max-w-[360px] text-[12px] leading-6 text-[#77766d]">Dedicated workspaces support the different people and organisations that make learning possible.</p></div>
      <div className="mt-10 grid gap-4 md:grid-cols-3">{pathways.map(({title,label,body,href,icon:Icon},i)=><Link key={title} href={href} className="group relative border border-[#e5e0d5] bg-[#fbfaf7] p-7 transition duration-200 hover:-translate-y-1 hover:border-[#c9ad78] hover:shadow-[0_18px_45px_rgba(39,34,24,.07)]"><span className="flex h-11 w-11 items-center justify-center border border-[#e5dac4] bg-[#f4f0e6] text-[#95743d]"><Icon size={20}/></span><p className="mt-7 text-[8px] font-extrabold tracking-[.2em] text-[#9a7840]">{label}</p><h3 className="mt-2 text-[19px] font-semibold">{title}</h3><p className="mt-3 min-h-[58px] text-[12px] leading-6 text-[#77766d]">{body}</p><span className="mt-6 inline-flex items-center gap-2 text-[10px] font-bold text-[#8b6a36]">Explore pathway <ArrowRight size={13} className="transition group-hover:translate-x-1"/></span><span className="absolute right-6 top-6 text-[10px] text-[#c1b69f]">0{i+1}</span></Link>)}</div>
    </section>

    <section id="approach" className="border-y border-[#e5e0d5] bg-[#efede6] py-20 sm:py-24"><div className="ssa-container grid gap-12 lg:grid-cols-[.8fr_1.2fr]"><div><p className="ssa-eyebrow">The Spark Stack approach</p><h2 className="mt-3 max-w-[390px] text-3xl font-semibold leading-tight tracking-[-.04em] sm:text-[40px]">A stronger foundation for lifelong learning.</h2><p className="mt-5 max-w-[390px] text-[12px] leading-7 text-[#737268]">We bring learning delivery, learner support and institutional coordination into a single digital environment.</p></div><div className="grid gap-0">{principles.map(([title,body],i)=><div key={title} className="grid grid-cols-[42px_1fr] gap-4 border-b border-[#d9d4c8] py-5 first:pt-0 last:border-0"><span className="pt-1 text-[10px] font-bold tracking-[.15em] text-[#a1834f]">0{i+1}</span><div><h3 className="text-[15px] font-semibold">{title}</h3><p className="mt-2 max-w-[500px] text-[12px] leading-6 text-[#737268]">{body}</p></div></div>)}</div></div></section>


    <section id="learning-experience" className="border-y border-[#e5e0d5] bg-[#101114] py-20 sm:py-24"><div className="ssa-container"><div className="max-w-2xl"><p className="ssa-eyebrow">Beyond the course</p><h2 className="mt-3 text-3xl font-semibold tracking-[-.04em] sm:text-[40px]">Learning should leave you with more than a completion tick.</h2><p className="mt-5 text-[12px] leading-7 text-[#77766d]">A meaningful learning journey connects structured content, evidence of progress and credentials that can be checked.</p></div><div className="mt-10 grid gap-4 md:grid-cols-3"><article className="border border-white/10 bg-white/[.035] p-6"><BookOpen size={21} className="text-[#d9bd83]"/><h3 className="mt-5 text-[15px] font-semibold">Learn with structure</h3><p className="mt-2 text-[12px] leading-6 text-white/55">Follow organised courses, lessons and assessments designed to turn concepts into practical understanding.</p><Link href="/courses" className="mt-5 inline-flex items-center gap-2 text-[10px] font-bold text-[#d9bd83]">Explore courses <ArrowRight size={13}/></Link></article><article className="border border-white/10 bg-white/[.035] p-6"><Award size={21} className="text-[#d9bd83]"/><h3 className="mt-5 text-[15px] font-semibold">See your progress</h3><p className="mt-2 text-[12px] leading-6 text-white/55">Build a record of verified learning activity, milestones and achievements as you move through your learning path.</p><Link href="/signup" className="mt-5 inline-flex items-center gap-2 text-[10px] font-bold text-[#d9bd83]">Start learning <ArrowRight size={13}/></Link></article><article className="border border-white/10 bg-white/[.035] p-6"><ShieldCheck size={21} className="text-[#d9bd83]"/><h3 className="mt-5 text-[15px] font-semibold">Verify credentials</h3><p className="mt-2 text-[12px] leading-6 text-white/55">Give employers, institutions and other reviewers a public way to check the status of an Academy certificate.</p><Link href="/verify-certificate" className="mt-5 inline-flex items-center gap-2 text-[10px] font-bold text-[#d9bd83]">Verify a certificate <ArrowRight size={13}/></Link></article></div></div></section>

    {(profile.visibility.about && profile.about) || (profile.visibility.mission && profile.mission) || (profile.visibility.vision && profile.vision) || (profile.visibility.history && profile.history) || (profile.visibility.supportEmail && profile.supportEmail) || (profile.visibility.phone && profile.phone) || (profile.visibility.website && profile.website) || (profile.visibility.physicalAddress && profile.physicalAddress) || (profile.visibility.socialLinks && profile.socialLinks.length>0) ? <section className="border-y border-[#e5e0d5] bg-[#fbfaf7] py-16"><div className="ssa-container"><div className="max-w-3xl"><p className="ssa-eyebrow">About the Academy</p><h2 className="mt-3 text-3xl font-semibold tracking-[-.04em]">{profile.academyName}</h2>{profile.visibility.about && profile.about && <p className="mt-5 text-[13px] leading-7 text-[#696960]">{profile.about}</p>}</div><div className="mt-8 grid gap-6 md:grid-cols-2">{profile.visibility.mission && profile.mission && <div className="border-t border-[#ded6c6] pt-4"><p className="text-[9px] font-extrabold tracking-[.2em] text-[#9a7840]">OUR MISSION</p><p className="mt-3 text-[13px] leading-7 text-[#5f6058]">{profile.mission}</p></div>}{profile.visibility.vision && profile.vision && <div className="border-t border-[#ded6c6] pt-4"><p className="text-[9px] font-extrabold tracking-[.2em] text-[#9a7840]">OUR VISION</p><p className="mt-3 text-[13px] leading-7 text-[#5f6058]">{profile.vision}</p></div>}{profile.visibility.history && profile.history && <div className="border-t border-[#ded6c6] pt-4 md:col-span-2"><p className="text-[9px] font-extrabold tracking-[.2em] text-[#9a7840]">OUR HISTORY</p><p className="mt-3 text-[13px] leading-7 text-[#5f6058]">{profile.history}</p></div>}</div><div className="mt-8 flex flex-wrap gap-x-7 gap-y-3 border-t border-[#e5e0d5] pt-5 text-[11px] text-[#66665d]">{profile.visibility.supportEmail && profile.supportEmail && <a href={`mailto:${profile.supportEmail}`} className="hover:text-[#9a7840]">{profile.supportEmail}</a>}{profile.visibility.phone && profile.phone && <a href={`tel:${profile.phone}`} className="hover:text-[#9a7840]">{profile.phone}</a>}{profile.visibility.website && profile.website && <a href={profile.website} target="_blank" rel="noreferrer" className="hover:text-[#9a7840]">{profile.website}</a>}{profile.visibility.physicalAddress && profile.physicalAddress && <span>{profile.physicalAddress}</span>}{profile.visibility.socialLinks && profile.socialLinks.map(link=><a key={link.url} href={link.url} target="_blank" rel="noreferrer" className="hover:text-[#9a7840]">{link.label}</a>)}</div></div></section> : null}

    <section className="ssa-container py-20 sm:py-24"><div className="flex flex-col justify-between gap-8 bg-[#191c17] p-8 text-white sm:p-12 lg:flex-row lg:items-center"><div><p className="text-[9px] font-bold tracking-[.2em] text-[#d5b879]">YOUR NEXT CHAPTER STARTS HERE</p><h2 className="mt-3 max-w-[520px] text-3xl font-semibold tracking-[-.04em] sm:text-[40px]">Make learning part of what you build next.</h2></div><Link href="/signup" className="inline-flex h-12 shrink-0 items-center justify-center gap-3 bg-[#dfc58f] px-6 text-[11px] font-extrabold text-[#24251f] transition hover:bg-[#ecd8aa]">Join the Academy <ArrowRight size={15}/></Link></div></section>

    <footer className="border-t border-[#e4dfd4] bg-[#fbfaf7]"><div className="ssa-container grid gap-10 py-12 sm:grid-cols-[1.3fr_1fr_1fr]"><div><div className="flex items-center gap-3"><img src="/brand/academy-mark.svg" alt="" className="h-10 w-10"/><div><p className="text-[11px] font-extrabold tracking-[.17em]">SPARK STACK</p><p className="mt-1 text-[8px] font-semibold tracking-[.28em] text-[#9b7940]">ACADEMY</p></div></div><p className="mt-4 max-w-[280px] text-[11px] leading-6 text-[#77766d]">{profile.legalName}.</p></div><div><p className="text-[9px] font-extrabold tracking-[.18em] text-[#9b7940]">EXPLORE</p><div className="mt-4 grid gap-3 text-[11px] font-medium text-[#5f6058]"><Link href="/courses">Courses</Link><Link href="/signup">Create account</Link><Link href="/login">Sign in</Link><Link href="/faq">Frequently asked questions</Link><Link href="/help-center">Help centre</Link><Link href="/verify-certificate">Verify certificate</Link></div></div><div><p className="text-[9px] font-extrabold tracking-[.18em] text-[#9b7940]">INFORMATION</p><div className="mt-4 grid gap-3 text-[11px] font-medium text-[#5f6058]"><Link href="/privacy">Privacy policy</Link><Link href="/terms">Terms & conditions</Link><Link href="/legal/cookies">Cookie policy</Link><Link href="/legal/ip">Intellectual property</Link><Link href="/legal/instructor">Instructor terms</Link><Link href="/legal/institution">Institution terms</Link><Link href="/refund-policy">Refunds & cancellations</Link><Link href="/legal">Policy centre</Link><Link href="/legal/acceptable">Acceptable use</Link><Link href="/report">Report an issue</Link></div></div></div><div className="border-t border-[#e9e5dc]"><div className="ssa-container flex flex-wrap justify-between gap-3 py-5 text-[9px] text-[#89877e]"><span>© {new Date().getFullYear()} Spark Stack Academy. All rights reserved.</span><span>Learn. Connect. Build. Work. Pay. Launch.</span></div></div></footer>
  </main>;
}
