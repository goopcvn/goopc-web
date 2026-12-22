import { timelineRss } from "@/lib/feeds";
import { getSite } from "@/lib/site";

export const dynamic = "force-static";
export const GET = () => new Response(timelineRss(getSite()), { headers: { "content-type": "application/rss+xml; charset=utf-8" } });
