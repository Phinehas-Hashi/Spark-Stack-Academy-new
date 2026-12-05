import { notFound } from "next/navigation";
import { StudentPageHeader } from "@/components/student/student-shell";
import { DigitalProductDetail } from "@/components/student/DigitalProductDetail";

export const dynamic = "force-dynamic";

export default async function StudentDigitalProductDetailPage({params}:{params:Promise<{slug:string}>}) {
  const {slug}=await params;
  if(!slug||slug.length>180)notFound();
  return <>
    <StudentPageHeader eyebrow="Digital resource" title="Resource details" description="Review the learning resource and its secure delivery terms before adding it to your library."/>
    <DigitalProductDetail slug={slug}/>
  </>;
}
