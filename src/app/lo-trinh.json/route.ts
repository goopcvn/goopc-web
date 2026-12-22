import { timelineJson } from "@/lib/feeds";
import { getSite } from "@/lib/site";

export const dynamic = "force-static";
export const GET = () => new Response(timelineJson(getSite()), { headers: { "content-type": "application/json; charset=utf-8" } });
