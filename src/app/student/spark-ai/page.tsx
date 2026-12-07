import { StudentPageHeader } from "@/components/student/student-shell";
import { StudentSparkAIWorkspace } from "@/components/student/StudentSparkAIWorkspace";

export default function StudentSparkAIPage() {
  return <div className="space-y-5">
    <StudentPageHeader eyebrow="Study intelligence" title="Spark AI" description="A private learning companion for explanations, revision, study planning and course guidance." />
    <StudentSparkAIWorkspace />
  </div>;
}
