// Every page is read through the reader Worker; a direct fetch only for hosts listed in config/watch.json `via`.
import { createHash } from "node:crypto";
import { pageText } from "@/content/page-text";
import type { Source, Watch } from "@/content/sources";
import { type Ctx, readJson } from "./ctx";

export interface WatchFile extends Watch {
  watch: { id: string; url: string; /** Set on pages added by code: the day. */ article?: string }[];
  keywords: string[];
  via?: Record<string, "direct">;
}
export const watchFile = (ctx: Ctx) => readJson<WatchFile>(ctx, "config/watch.json", { official: [], news: [], watch: [], keywords: [] });
export const sourceList = (ctx: Ctx) => readJson<Source[]>(ctx, "config/sources.json", []);

export interface Read { html: string; location: string; /** Set instead of html for a PDF. */ sha256?: string }
const UA = "GoOPCbot/1.0 (+https://goopc.vn/cach-lam-viec)";
const NOT_FOUND = /trang (này )?(không|không còn) tồn tại|không tìm thấy (trang|nội dung)|page not found|404 not found/i;

/** An error page that answers 200 is a failed read, not a changed page. */
function real(r: Read): Read {
  const text = pageText(r.html).replace(/\s+/g, " ").trim();
  const title = r.html.match(/<title[^>]*>([^<]*)/i)?.[1] ?? "";
  if (text.length < 200) throw new Error("too little text on the page");
  if (NOT_FOUND.test(title) || (text.length < 2000 && NOT_FOUND.test(text))) throw new Error("the page says it does not exist");
  return r;
}

export function makeReader(ctx: Ctx, replace: Record<string, string> = {}) {
  const via = watchFile(ctx).via ?? {};
  const last = new Map<string, Promise<unknown>>();

  async function viaReader(s: Source): Promise<Read> {
    const { READER_URL, READER_KEY } = ctx.env;
    if (!READER_URL || !READER_KEY) throw new Error("READER_URL or READER_KEY is missing");
    const url = `${READER_URL.replace(/\/$/, "")}/read?source=${encodeURIComponent(s.id)}`;
    for (let i = 0; ; i++) {
      const r = await ctx.fetch(url, { headers: { "x-reader-key": READER_KEY }, signal: AbortSignal.timeout(60_000) });
      // A source added a moment ago may not be in the deployed Worker yet.
      if (r.status === 404 && i < 3) { await ctx.sleep(10_000); continue; }
      if (!r.ok) throw new Error(`reader: HTTP ${r.status}`);
      const j = (await r.json()) as { status: number; location: string; body: string; sha256?: string; error?: string };
      if (j.error || j.status !== 200) throw new Error(j.error ?? `HTTP ${j.status}`);
      if (j.sha256) return { html: "", location: j.location, sha256: j.sha256 };
      return real({ html: j.body, location: j.location });
    }
  }

  async function direct(s: Source): Promise<Read> {
    const r = await ctx.fetch(s.url, { headers: { "user-agent": UA }, signal: AbortSignal.timeout(20_000) });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    if (/application\/pdf/i.test(r.headers.get("content-type") ?? ""))
      return { html: "", location: "direct", sha256: createHash("sha256").update(new Uint8Array(await r.arrayBuffer())).digest("hex") };
    return real({ html: await r.text(), location: "direct" });
  }

  return async function read(s: Source): Promise<Read> {
    if (s.id in replace) return { html: replace[s.id], location: "file" };
    // At most one request a second to a site.
    const host = new URL(s.url).host;
    const turn = (last.get(host) ?? Promise.resolve()).then(() => ctx.sleep(1000));
    last.set(host, turn);
    await turn;
    try {
      const r = await viaReader(s);
      ctx.log(`read ${s.id} at ${r.location}`);
      return r;
    } catch (e) {
      if (via[host] !== "direct" && via[host.replace(/^www\./, "")] !== "direct") throw e;
      return direct(s);
    }
  };
}
export type Reader = ReturnType<typeof makeReader>;
