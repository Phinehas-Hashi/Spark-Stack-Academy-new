import { StudentPageHeader } from "@/components/student/student-shell";
import { DigitalProductMarketplace } from "@/components/student/DigitalProductMarketplace";

export const dynamic = "force-dynamic";

export default function StudentDigitalProductsPage() {
  return <>
    <StudentPageHeader eyebrow="Learning resources" title="Digital marketplace" description="Browse downloadable workbooks, study guides, revision materials and practical learning templates."/>
    <DigitalProductMarketplace/>
  </>;
}
