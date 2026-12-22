// Reads one listed page and returns it. It takes an id from config/sources.json, never an address,
// so it can't be used as an open proxy. It holds no other key and writes nothing.
import sources from "../config/sources.json";

interface Env { READER_KEY: string }
const URLS = new Map(sources.map((s) => [s.id, s.url]));
const UA = "GoOPCbot/1.0 (+https://goopc.vn/cach-lam-viec)";
const LIMIT = 4_000_000;
const TIMEOUT = 20_000;

const sameKey = async (a: string, b: string) => {
  const h = (s: string) => crypto.subtle.digest("SHA-256", new TextEncoder().encode(s));
  const [x, y] = (await Promise.all([h(a), h(b)])).map((d) => new Uint8Array(d));
  return x.reduce((diff, v, i) => diff | (v ^ y[i]), 0) === 0;
};

/** The data centre the outgoing request leaves from (request.cf.colo is where the caller came in). */
let place: string | undefined;
async function location(): Promise<string> {
  try {
    place ??= (await (await fetch("https://www.cloudflare.com/cdn-cgi/trace", { signal: AbortSignal.timeout(5000) })).text()).match(/^colo=(\w+)/m)?.[1];
  } catch { /* the page matters more than knowing where it was read */ }
  return place ?? "unknown";
}

async function read(url: string) {
  const r = await fetch(url, { headers: { "user-agent": UA, accept: "text/html,application/xhtml+xml,application/xml;q=0.9", "accept-language": "vi,en;q=0.8" }, signal: AbortSignal.timeout(TIMEOUT) });
  if (/application\/pdf/i.test(r.headers.get("content-type") ?? "")) {
    const file = await r.arrayBuffer();
    const hash = [...new Uint8Array(await crypto.subtle.digest("SHA-256", file))].map((b) => b.toString(16).padStart(2, "0")).join("");
    return { status: r.status, finalUrl: r.url, bytes: file.byteLength, sha256: hash, body: "" };
  }
  const body = await r.text();
  return { status: r.status, finalUrl: r.url, bytes: body.length, body: body.slice(0, LIMIT) };
}

export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    const u = new URL(req.url);
    if (req.method !== "GET" || u.pathname !== "/read") return new Response("Not found", { status: 404 });
    if (!env.READER_KEY || !(await sameKey(req.headers.get("x-reader-key") ?? "", env.READER_KEY))) return new Response("Forbidden", { status: 403 });
    const id = u.searchParams.get("source") ?? "";
    const url = URLS.get(id);
    if (!url) return Response.json({ id, error: "unknown source" }, { status: 404 });
    const where = await location();
    let error = "";
    for (let i = 0; i < 2; i++) {
      if (i) await new Promise((r) => setTimeout(r, 1500));
      try {
        const page = await read(url);
        if (page.status < 500 || i) return Response.json({ id, url, location: where, ...page });
        error = `HTTP ${page.status}`;
      } catch (e) { error = (e as Error).message; }
    }
    return Response.json({ id, url, location: where, status: 0, bytes: 0, body: "", error });
  },
};
