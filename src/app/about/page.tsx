import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { ArrowLeft, ArrowRight, BookOpen, Building2, GraduationCap, Handshake, Lightbulb, ShieldCheck, Target, Users } from "lucide-react";

export const metadata: Metadata = {
  title: "About Us",
  description: "Discover Spark Stack Academy's vision, mission, values and the founder's story.",
  alternates: { canonical: "/about" },
};

const values = [
  { title: "Innovation", body: "We use technology thoughtfully to improve how people learn, teach and collaborate.", icon: Lightbulb },
  { title: "Accessibility", body: "We work toward making practical learning and development opportunities more accessible.", icon: Users },
  { title: "Practical impact", body: "We value learning that builds useful knowledge, capability and confidence.", icon: GraduationCap },
  { title: "Integrity", body: "We aim to operate with transparency, accountability and respect for our community.", icon: ShieldCheck },
  { title: "Collaboration", body: "We believe learners, educators, institutions and businesses achieve more together.", icon: Handshake },
  { title: "Continuous growth", body: "We keep learning, improving and adapting as needs and technology evolve.", icon: BookOpen },
];

export default function AboutPage() {
  return (
    <main className="min-h-screen bg-[#f7f6f2] text-[#191a16]">
      <header className="border-b border-[#e6e0d4] bg-[#fbfaf7]">
        <div className="mx-auto flex h-[76px] w-[min(1120px,calc(100%-40px))] items-center justify-between">
          <Link href="/" className="flex items-center gap-3" aria-label="Spark Stack Academy home">
            <Image src="/brand/academy-mark.svg" alt="" width={42} height={42}/>
            <span><b className="block text-[11px] tracking-[.18em]">SPARK STACK</b><span className="mt-1 block text-[8px] font-bold tracking-[.3em] text-[#9b7940]">ACADEMY</span></span>
          </Link>
          <Link href="/" className="inline-flex items-center gap-2 text-xs font-semibold text-[#706c60] hover:text-[#987638]"><ArrowLeft size={14}/> Back to home</Link>
        </div>
      </header>

      <section className="relative overflow-hidden border-b border-[#e5dfd2] bg-[#171a16] text-white">
        <div className="pointer-events-none absolute -right-24 -top-48 h-[520px] w-[520px] rounded-full border border-[#c7a666]/20"/>
        <div className="relative mx-auto grid w-[min(1120px,calc(100%-40px))] gap-10 py-20 sm:py-28 lg:grid-cols-[1.15fr_.85fr] lg:items-end">
          <div>
            <p className="text-[9px] font-extrabold tracking-[.24em] text-[#d6b978]">WHO WE ARE</p>
            <h1 className="mt-5 max-w-[720px] text-5xl font-semibold leading-[1.04] tracking-[-.055em] sm:text-7xl">Learning that opens <span className="font-serif font-normal italic text-[#dfc58f]">possibility.</span></h1>
            <p className="mt-7 max-w-[610px] text-sm leading-8 text-white/65">Spark Stack Academy is a digital learning and skills-development platform connecting learners, educators, institutions and businesses through online education and professional development.</p>
            <p className="mt-8 text-[10px] font-bold tracking-[.16em] text-[#d7bd85]">LEARN. CONNECT. BUILD. WORK. PAY. LAUNCH.</p>
          </div>
          <div className="border border-white/10 bg-white/[.04] p-7 sm:p-9">
            <p className="text-[9px] font-extrabold tracking-[.2em] text-[#d6b978]">OUR PURPOSE</p>
            <Target className="mt-7 text-[#d6b978]" size={27}/>
            <h2 className="mt-5 text-2xl font-semibold">Knowledge should create access to opportunity.</h2>
            <p className="mt-4 text-xs leading-7 text-white/55">We are building a connected environment where people can develop skills, share expertise and participate in a changing digital economy.</p>
          </div>
        </div>
      </section>

      <section className="mx-auto grid w-[min(1120px,calc(100%-40px))] gap-6 py-16 sm:py-20 md:grid-cols-2">
        <article className="border-t-2 border-[#b18c4c] bg-white p-7 sm:p-9">
          <p className="text-[9px] font-extrabold tracking-[.2em] text-[#987638]">OUR VISION</p>
          <h2 className="mt-4 text-2xl font-semibold tracking-[-.035em]">The future we are working toward.</h2>
          <p className="mt-5 text-sm leading-8 text-[#68675f]">To become a recognised digital learning and opportunity ecosystem that empowers individuals and organisations through accessible education, technology and collaboration.</p>
        </article>
        <article className="border-t-2 border-[#b18c4c] bg-white p-7 sm:p-9">
          <p className="text-[9px] font-extrabold tracking-[.2em] text-[#987638]">OUR MISSION</p>
          <h2 className="mt-4 text-2xl font-semibold tracking-[-.035em]">What we do every day.</h2>
          <p className="mt-5 text-sm leading-8 text-[#68675f]">To make practical learning and professional development more accessible by connecting learners, educators, institutions and businesses through reliable digital learning solutions.</p>
        </article>
      </section>

      <section className="border-y border-[#e6e0d4] bg-[#efede6] py-16 sm:py-20">
        <div className="mx-auto w-[min(1120px,calc(100%-40px))]">
          <p className="text-[9px] font-extrabold tracking-[.2em] text-[#987638]">WHAT GUIDES US</p>
          <h2 className="mt-3 text-3xl font-semibold tracking-[-.04em] sm:text-4xl">Our values</h2>
          <div className="mt-9 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {values.map(({title,body,icon:Icon},i)=><article key={title} className="border border-[#e0d9cb] bg-[#fbfaf7] p-6"><div className="flex items-center justify-between"><Icon size={21} className="text-[#987638]"/><span className="text-[9px] font-bold tracking-[.15em] text-[#b2a68f]">0{i+1}</span></div><h3 className="mt-6 text-base font-semibold">{title}</h3><p className="mt-2 text-xs leading-6 text-[#737168]">{body}</p></article>)}
          </div>
        </div>
      </section>

      <section className="mx-auto grid w-[min(1120px,calc(100%-40px))] gap-10 py-16 sm:py-24 lg:grid-cols-[.85fr_1.15fr] lg:items-center">
        <div className="relative mx-auto w-full max-w-[420px]">
          <div className="absolute -inset-3 border border-[#d9cdb7]"/>
          <Image src="/founder/phinehas-eregae.jpg" alt="Phinehas Eregae, Founder and CEO of Spark Stack Academy" width={1000} height={1250} className="relative aspect-[4/5] w-full object-cover object-top" priority/>
        </div>
        <article>
          <p className="text-[9px] font-extrabold tracking-[.2em] text-[#987638]">A NOTE FROM THE FOUNDER</p>
          <h2 className="mt-4 text-3xl font-semibold tracking-[-.045em] sm:text-4xl">Built with a belief in what learning can make possible.</h2>
          <div className="mt-7 space-y-5 text-sm leading-8 text-[#68675f]">
            <p>“Spark Stack Academy was built around a simple belief: access to knowledge should create access to opportunity.</p>
            <p>I wanted to build more than a place where people simply take courses. I envisioned a connected platform where learners can develop practical skills, educators can share their expertise, institutions can expand their reach, and businesses can participate in developing talent.</p>
            <p>The journey of building this platform has involved persistence, learning and overcoming many technical and operational challenges. Its launch is an important first milestone, but the larger vision is still ahead.</p>
            <p>We are committed to building an ecosystem that creates meaningful opportunities through education, technology and collaboration. Thank you to everyone who becomes part of this journey.”</p>
          </div>
          <div className="mt-8 border-t border-[#ddd5c6] pt-5">
            <p className="text-lg font-semibold">Phinehas Eregae</p>
            <p className="mt-1 text-[9px] font-extrabold tracking-[.17em] text-[#987638]">FOUNDER &amp; CEO · SPARK STACK ACADEMY</p>
            <p className="mt-3 text-[10px] text-[#8a887e]">A platform of Spark Stack International Tech Firm</p>
          </div>
        </article>
      </section>

      <section className="bg-[#191c17] py-14 text-white sm:py-16">
        <div className="mx-auto flex w-[min(1120px,calc(100%-40px))] flex-col justify-between gap-7 sm:flex-row sm:items-center">
          <div><p className="text-[9px] font-extrabold tracking-[.2em] text-[#d6b978]">LET'S BUILD OPPORTUNITY TOGETHER</p><h2 className="mt-3 text-2xl font-semibold sm:text-3xl">Be part of the learning community.</h2><p className="mt-3 max-w-xl text-xs leading-6 text-white/55">Explore learning opportunities or talk to us about institutional, training and sponsorship partnerships.</p></div>
          <div className="flex flex-wrap gap-3"><Link href="/courses" className="inline-flex h-11 items-center gap-2 bg-[#dfc58f] px-5 text-xs font-bold text-[#24251f]">Explore courses <ArrowRight size={14}/></Link><Link href="/help-center" className="inline-flex h-11 items-center border border-white/20 px-5 text-xs font-semibold text-white">Help centre</Link></div>
        </div>
      </section>

      <footer className="border-t border-[#e6e0d4] bg-[#fbfaf7]">
        <div className="mx-auto flex w-[min(1120px,calc(100%-40px))] flex-wrap items-center justify-between gap-4 py-7 text-[10px] text-[#77766d]">
          <span>© {new Date().getFullYear()} Spark Stack Academy. All rights reserved.</span>
          <div className="flex flex-wrap gap-5"><Link href="/privacy">Privacy</Link><Link href="/terms">Terms</Link><Link href="/help-center">Help centre</Link><Link href="/">Home</Link></div>
        </div>
      </footer>
    </main>
  );
}
