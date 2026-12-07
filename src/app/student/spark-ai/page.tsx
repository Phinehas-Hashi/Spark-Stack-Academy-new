import { StudentPageHeader } from "@/components/student/student-shell";
import { StudentSparkAIWorkspace } from "@/components/student/StudentSparkAIWorkspace";
import { getSparkAIGatewayToken } from "@/lib/spark-ai/server";

export default function StudentSparkAIPage() {
  const enabled = process.env.SPARK_AI_ENABLED === "true" && Boolean(getSparkAIGatewayToken());
  return <div className="space-y-5">
    <StudentPageHeader eyebrow="Study intelligence" title="Spark AI" description="A private learning companion for explanations, revision, study planning and course guidance." />
    <StudentSparkAIWorkspace enabled={enabled} />
  </div>;
}
