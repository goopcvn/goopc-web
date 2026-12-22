// Search Console through a service-account key: a signed JWT, no library.
import { createSign } from "node:crypto";
import { addDays, type Ctx } from "./ctx";
import type { SeoMetrics } from "./state";

export interface Row extends SeoMetrics { keys: string[] }
export type Query = (start: string, end: string, dimensions: ("page" | "query")[]) => Promise<Row[]>;

const SITE = "sc-domain:goopc.vn";
const b64 = (v: unknown) => Buffer.from(JSON.stringify(v)).toString("base64url");

/** null: no key, or Google refused. The jobs then report "no Search Console data". */
export async function searchConsole(ctx: Ctx): Promise<Query | null> {
  if (!ctx.env.GSC_SERVICE_ACCOUNT) { ctx.log("no Search Console data: no key"); return null; }
  try {
    const key = JSON.parse(ctx.env.GSC_SERVICE_ACCOUNT) as { client_email: string; private_key: string };
    const now = Math.floor(Date.now() / 1000);
    const head = `${b64({ alg: "RS256", typ: "JWT" })}.${b64({ iss: key.client_email, scope: "https://www.googleapis.com/auth/webmasters.readonly", aud: "https://oauth2.googleapis.com/token", iat: now, exp: now + 3600 })}`;
    const jwt = `${head}.${createSign("RSA-SHA256").update(head).sign(key.private_key, "base64url")}`;
    const r = await ctx.fetch("https://oauth2.googleapis.com/token", {
      method: "POST", signal: AbortSignal.timeout(20_000),
      body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion: jwt }),
    });
    const { access_token } = (await r.json()) as { access_token?: string };
    if (!access_token) throw new Error(`token: HTTP ${r.status}`);
    const query: Query = async (startDate, endDate, dimensions) => {
      const q = await ctx.fetch(`https://www.googleapis.com/webmasters/v3/sites/${encodeURIComponent(SITE)}/searchAnalytics/query`, {
        method: "POST", signal: AbortSignal.timeout(30_000),
        headers: { authorization: `Bearer ${access_token}`, "content-type": "application/json" },
        body: JSON.stringify({ startDate, endDate, dimensions, rowLimit: 1000 }),
      });
      if (!q.ok) throw new Error(`Search Console: HTTP ${q.status}`);
      return ((await q.json()) as { rows?: Row[] }).rows ?? [];
    };
    await query(addDays(ctx.today, -3), ctx.today, ["page"]);
    return query;
  } catch {
    // The error may repeat parts of the key: nothing of it is logged.
    ctx.log("no Search Console data: Google did not accept the key or the request");
    return null;
  }
}

export function total(rows: Row[]): SeoMetrics {
  const clicks = rows.reduce((n, r) => n + r.clicks, 0);
  const impressions = rows.reduce((n, r) => n + r.impressions, 0);
  return {
    clicks, impressions, ctr: impressions ? clicks / impressions : 0,
    position: impressions ? rows.reduce((n, r) => n + r.position * r.impressions, 0) / impressions : 0,
  };
}
export const path = (url: string) => new URL(url).pathname.replace(/(?!^)\/$/, "");
