import { notFound } from "next/navigation";
import { isSparkVerifiedEnabled } from "@/lib/verification/feature-flag";
import {SparkVerificationApplication} from "@/components/verification/SparkVerificationApplication";
export const dynamic="force-dynamic";
export default function StudentVerificationPage(){if(!isSparkVerifiedEnabled())notFound();return <SparkVerificationApplication role="student"/>;}
