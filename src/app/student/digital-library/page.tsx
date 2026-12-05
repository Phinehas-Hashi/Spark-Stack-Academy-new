import { StudentPageHeader } from "@/components/student/student-shell";
import { DigitalLibrary } from "@/components/student/DigitalLibrary";

export const dynamic = "force-dynamic";

export default function StudentDigitalLibraryPage() {
  return <>
    <StudentPageHeader eyebrow="Your resources" title="My digital library" description="Access the educational resources you have claimed or purchased. Download links are generated securely when requested."/>
    <DigitalLibrary/>
  </>;
}
