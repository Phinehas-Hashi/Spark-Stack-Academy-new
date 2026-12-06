import { notFound } from "next/navigation";
import { isSparkVerifiedEnabled } from "@/lib/verification/feature-flag";
import {FounderVerificationCentre} from "@/components/founder/FounderVerificationCentre";
export const dynamic="force-dynamic";
export default function FounderVerificationPage(){if(!isSparkVerifiedEnabled())notFound();return <FounderVerificationCentre/>;}
