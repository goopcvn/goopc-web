import { robotsTxt } from "@/lib/feeds";
import { getSite } from "@/lib/site";

export const dynamic = "force-static";
export const GET = () => new Response(robotsTxt(getSite()), { headers: { "content-type": "text/plain; charset=utf-8" } });
