import type { MetadataRoute } from "next";
const base="https://spark-stack-academy-new-emv9.vercel.app";
export default function sitemap():MetadataRoute.Sitemap{
 const routes=["","/courses","/faq","/help-center","/privacy","/terms"];
 return routes.map(route=>({url:base+route,lastModified:new Date(),changeFrequency:route===""?"weekly":"monthly",priority:route===""?1:0.6}));
}
