import { AdminPageHeader } from "@/components/admin/AdminPageHeader";
import { AdminSparkAIWorkspace } from "@/components/admin/AdminSparkAIWorkspace";
import { getSparkAIGatewayToken } from "@/lib/spark-ai/server";

export const dynamic = "force-dynamic";

export default function AdminSparkAIPage() {
  const enabled = process.env.SPARK_AI_ENABLED === "true" && Boolean(getSparkAIGatewayToken());
  return <div className="space-y-5">
    <AdminPageHeader eyebrow="Academy operations intelligence" title="Spark AI" description="A private operational assistant for moderation, learner support workflows and Academy reporting. It uses aggregate operational counts and cannot perform privileged actions." />
    <AdminSparkAIWorkspace enabled={enabled} />
  </div>;
}
