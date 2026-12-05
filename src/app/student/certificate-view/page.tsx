import Link from "next/link";
import { notFound } from "next/navigation";
import { getStudentData } from "@/lib/student/data";
import { ReceiptPrintButton } from "@/components/student/ReceiptPrintButton";

export default async function CertificateViewPage({
  searchParams,
}: {
  searchParams: Promise<{ certificateId?: string }>;
}) {
  const { certificateId } = await searchParams;
  if (!certificateId || !/^[0-9a-f-]{36}$/i.test(certificateId)) notFound();

  const { db, profile } = await getStudentData();
  const { data: certificate } = await db
    .from("certificates")
    .select("id,course_id,course_version_id,certificate_number,verification_code,issued_at,status")
    .eq("id", certificateId)
    .eq("student_id", profile.id)
    .maybeSingle();

  if (!certificate || certificate.status !== "active") notFound();

  const [{ data: course }, { data: release }] = await Promise.all([
    db.from("courses").select("title").eq("id", certificate.course_id).maybeSingle(),
    certificate.course_version_id
      ? db.from("course_versions").select("title,version_number").eq("id", certificate.course_version_id).maybeSingle()
      : Promise.resolve({ data: null }),
  ]);

  const courseTitle = release?.title || course?.title || "Academy course";
  const issuedDate = new Date(certificate.issued_at).toLocaleDateString("en-KE", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "Africa/Nairobi",
  });
  const verificationUrl = `/verify-certificate?code=${encodeURIComponent(certificate.verification_code)}`;

  return (
    <div className="mx-auto max-w-5xl px-4 py-6 sm:px-6">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3 print:hidden">
        <Link href="/student/certificates" className="text-xs font-semibold text-[#927039]">← My certificates</Link>
        <ReceiptPrintButton />
      </div>

      <section className="ssa-print-page ssa-print-certificate">
        <article className="ssa-certificate-document relative isolate overflow-hidden border-[7px] border-double border-[#b99553] bg-[#fffdf7] p-5 text-center shadow-[0_18px_55px_rgba(35,31,22,.10)] sm:p-10">
          <div className="pointer-events-none absolute inset-3 border border-[#e5d6b5]" />
          <img
            src="/brand/academy-seal.svg"
            alt=""
            aria-hidden="true"
            className="pointer-events-none absolute left-1/2 top-1/2 z-0 w-[390px] max-w-[72%] -translate-x-1/2 -translate-y-1/2 opacity-[.055]"
          />
          <div className="relative z-10">
            <div className="flex items-center justify-center gap-3">
              <img src="/brand/academy-mark.svg" alt="" className="h-12 w-12" />
              <div className="text-left">
                <p className="text-[11px] font-extrabold tracking-[.19em] text-[#27251f]">SPARK STACK</p>
                <p className="mt-1 text-[9px] font-bold tracking-[.32em] text-[#98763f]">ACADEMY</p>
                <p className="mt-1 text-[8px] text-[#77736b]">Spark Stack International Tech Firm</p>
              </div>
            </div>

            <p className="mt-7 text-[9px] font-bold uppercase tracking-[.32em] text-[#98763f]">Official academic credential</p>
            <h1 className="mt-2 font-serif text-3xl font-semibold tracking-wide text-[#24231f] sm:text-4xl">Certificate of Achievement</h1>
            <div className="mx-auto mt-4 h-px w-32 bg-[#c5a568]" />

            <p className="mt-6 text-xs text-[#77736b]">This certificate is proudly presented to</p>
            <p className="mt-2 font-serif text-3xl font-semibold text-[#24231f] sm:text-4xl">{profile.full_name}</p>
            <p className="mt-4 text-xs text-[#77736b]">for successfully completing the course</p>
            <p className="mx-auto mt-2 max-w-3xl font-serif text-2xl font-semibold text-[#927039] sm:text-3xl">{courseTitle}</p>
            <p className="mt-4 text-[10px] text-[#77736b]">Issued on {issuedDate}{release?.version_number ? ` · Course release v${release.version_number}` : ""}</p>

            <div className="mx-auto mt-8 grid max-w-3xl gap-6 sm:grid-cols-3 sm:items-end">
              <div className="text-center">
                <div className="mx-auto mb-2 h-px w-40 bg-[#9d8a66]" />
                <p className="text-[9px] font-semibold text-[#35332d]">Academic Registrar</p>
                <p className="mt-1 text-[8px] text-[#8b877d]">Spark Stack Academy</p>
              </div>
              <div className="flex flex-col items-center">
                <img src="/brand/academy-seal.svg" alt="Spark Stack Academy seal" className="h-16 w-16 opacity-90" />
                <p className="mt-1 text-[8px] font-bold tracking-[.16em] text-[#98763f]">ACADEMY SEAL</p>
              </div>
              <div className="text-center">
                <div className="mx-auto mb-2 h-px w-40 bg-[#9d8a66]" />
                <p className="text-[9px] font-semibold text-[#35332d]">Authorised Signatory</p>
                <p className="mt-1 text-[8px] text-[#8b877d]">Spark Stack International Tech Firm</p>
              </div>
            </div>

            <div className="mt-7 border-t border-[#e8dfce] pt-4">
              <p className="text-[9px] font-bold tracking-[.12em] text-[#6f6758]">CERTIFICATE NO. {certificate.certificate_number}</p>
              <p className="mt-1 font-mono text-[8px] tracking-[.12em] text-[#8b877d]">VERIFICATION CODE: {certificate.verification_code}</p>
              <Link href={verificationUrl} className="mt-2 inline-block text-[9px] font-semibold text-[#927039]">
                Verify this credential: {typeof window === "undefined" ? "Spark Stack Academy verification portal" : ""}
              </Link>
              <p className="mt-3 text-[8px] tracking-[.12em] text-[#aaa397]">LEARN · CONNECT · BUILD · WORK · PAY · LAUNCH</p>
            </div>
          </div>
        </article>
      </section>
    </div>
  );
}
