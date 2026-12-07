import { InstructorPageHeader } from "@/components/instructor/instructor-shell";
import { InstructorSparkAIWorkspace } from "@/components/instructor/InstructorSparkAIWorkspace";
import { getSparkAIGatewayToken } from "@/lib/spark-ai/server";

export default function InstructorSparkAIPage() {
  const enabled = process.env.SPARK_AI_ENABLED === "true" && Boolean(getSparkAIGatewayToken());
  return <div className="space-y-5">
    <InstructorPageHeader eyebrow="Teaching intelligence" title="Spark AI" description="A private teaching companion for lesson planning, learning materials, assessment design and teaching workflows." />
    <InstructorSparkAIWorkspace enabled={enabled} />
  </div>;
}
