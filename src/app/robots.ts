import type { MetadataRoute } from "next";
const base=(process.env.NEXT_PUBLIC_SITE_URL||"https://spark-stack-academy-new-emv9.vercel.app").replace(/\/$/,"");
export default function robots():MetadataRoute.Robots{
 return {rules:[{userAgent:"*",allow:"/",disallow:["/api/","/admin/","/founder/","/student/","/instructor/","/institution/","/notifications","/admin-invite","/login","/signup","/admin-login"]}],sitemap:base+"/sitemap.xml",host:base};
}
