import { sitemapXml } from "@/lib/feeds";
import { getSite } from "@/lib/site";

export const dynamic = "force-static";
export const GET = () => new Response(sitemapXml(getSite()), { headers: { "content-type": "application/xml; charset=utf-8" } });
