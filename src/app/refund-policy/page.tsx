import Link from "next/link";

export const metadata = {
  title: "Refund and Cancellation Policy | Spark Stack Academy",
  description: "Spark Stack Academy's no-return, limited-refund policy and exceptional review process.",
};

const exceptions = [
  ["Duplicate payment", "A customer is charged more than once for the same purchase and the duplicate charge is verified."],
  ["Non-delivery", "Payment is confirmed but the purchased product, access or service was not delivered due to an Academy-side failure."],
  ["Academy billing or technical error", "A verified Academy-side error materially affected the payment or the customer's purchased access."],
  ["Academy cancellation", "The Academy cancels a paid service and does not provide a suitable alternative."],
  ["Legal requirement", "A refund or other remedy is required by applicable consumer-protection law or a binding lawful determination."],
];

export default function RefundPolicyPage() {
  return <main className="min-h-screen bg-[#f8f8f6] px-5 py-10 sm:px-8">
    <article className="mx-auto max-w-4xl rounded-2xl border border-[#e9e5dc] bg-white p-7 shadow-sm sm:p-12">
      <Link href="/" className="text-xs font-bold text-[#987638]">← Spark Stack Academy</Link>
      <p className="ssa-eyebrow mt-10">Legal · Payments</p>
      <h1 className="mt-3 text-4xl font-semibold">Refund and Cancellation Policy</h1>
      <p className="mt-3 text-sm text-[#77736b]">Policy version: 2026-12-10-v2 · Effective date: 10 December 2026 · Last reviewed: 10 December 2026</p>
      <section className="mt-8 space-y-3">
        <h2 className="text-lg font-bold">1. No-return default</h2>
        <p className="text-sm leading-7 text-[#68635b]">All purchases made through Spark Stack Academy are final and non-returnable once successfully completed and correctly delivered. We do not provide refunds for change of mind, non-use, a decision not to continue, dissatisfaction with correctly described content or services, incomplete courses, missed sessions, unused membership time, or a customer&apos;s failure to use an active benefit.</p>
      </section>
      <section className="mt-7 space-y-3">
        <h2 className="text-lg font-bold">2. Limited exceptional review</h2>
        <p className="text-sm leading-7 text-[#68635b]">We may review a refund or other appropriate remedy only where the facts support one of the following circumstances, or where applicable law requires it:</p>
        <ul className="list-disc space-y-2 pl-5 text-sm leading-7 text-[#68635b]">{exceptions.map(([title,body])=><li key={title}><strong>{title}:</strong> {body}</li>)}</ul>
        <p className="text-sm leading-7 text-[#68635b]">Selecting an exception when submitting a request does not establish that it occurred and does not guarantee approval. Each case is checked against payment records, delivery/access records and supporting evidence.</p>
      </section>
      <section className="mt-7 space-y-3">
        <h2 className="text-lg font-bold">3. Examples that are not refundable</h2>
        <p className="text-sm leading-7 text-[#68635b]">Except where an exception above or mandatory law applies, the following are final after delivery, activation or issuance: accessed or completed courses; delivered digital products and downloads; activated memberships and subscriptions; issued certificates and certificate services; accessed assessments; institution subscriptions after the relevant service period begins; and other correctly delivered digital services.</p>
      </section>
      <section className="mt-7 space-y-3">
        <h2 className="text-lg font-bold">4. How to request exceptional review</h2>
        <p className="text-sm leading-7 text-[#68635b]">Submit a request from your Student Payments page, identify the exception you believe applies, explain the circumstances and attach proof of the original payment. Evidence may include a provider receipt or transaction confirmation. Requests without sufficient evidence may be declined or held for further information.</p>
        <p className="text-sm leading-7 text-[#68635b]">The Founder is the sole refund approval authority at launch. Requests are manually reviewed. Submission is not approval, and no refund is initiated automatically.</p>
      </section>
      <section className="mt-7 space-y-3">
        <h2 className="text-lg font-bold">5. Processing charges and payment execution</h2>
        <p className="text-sm leading-7 text-[#68635b]">Where a refund is legally and operationally appropriate, any deduction for a non-refundable payment-processing charge will be considered only if the actual charge is verified, disclosed before approval and permitted by applicable law. No estimated fee or unverified percentage will be deducted. Approved refunds are executed manually through a verified payment channel and recorded against the actual provider reference.</p>
      </section>
      <section className="mt-7 space-y-3">
        <h2 className="text-lg font-bold">6. Statutory rights and disputes</h2>
        <p className="text-sm leading-7 text-[#68635b]">Nothing in this policy limits a consumer right, remedy or protection that cannot lawfully be excluded or restricted. This policy is intended to operate consistently with the laws of Kenya and any mandatory law applicable to the transaction. You may raise a complaint through the Academy Help Center without giving up any lawful dispute-resolution or regulatory options.</p>
      </section>
      <p className="mt-10 border-t border-[#eee8dc] pt-6 text-xs leading-6 text-[#8a8479]">This policy is a platform policy draft and should be reviewed by qualified Kenyan legal counsel before public launch. Where a mandatory legal right conflicts with this policy, the mandatory legal right prevails.</p>
      <div className="mt-5 flex flex-wrap gap-5 text-sm font-bold text-[#987638]"><Link href="/terms">Terms and Conditions →</Link><Link href="/privacy">Privacy Policy →</Link><Link href="/legal">Policy Centre →</Link><Link href="/help-center">Help Center →</Link></div>
    </article>
  </main>;
}
