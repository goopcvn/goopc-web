// pnpm check:content [slug…]   gates 3 and 4 and style, offline
// pnpm check:content --live …  also gate 2: every quote is on its page now (read straight from here)
import { createHash } from "node:crypto";
import { loadAllPosts, loadFacts, loadPages } from "./load";
import { checkText, quoteInPage, type Problem } from "./gates";
import { pageText } from "./page-text";

const UA = "GoOPCbot/1.0 (+https://goopc.vn/cach-lam-viec)";
async function read(url: string): Promise<string> {
  const r = await fetch(url, { headers: { "user-agent": UA }, signal: AbortSignal.timeout(20000) });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return pageText(await r.text());
}
async function sha256(url: string): Promise<string> {
  const r = await fetch(url, { headers: { "user-agent": UA }, signal: AbortSignal.timeout(30000) });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return createHash("sha256").update(Buffer.from(await r.arrayBuffer())).digest("hex");
}

const args = process.argv.slice(2);
const live = args.includes("--live");
const only = args.filter((a) => !a.startsWith("--"));
const want = (slug: string) => !only.length || only.includes(slug);
const facts = loadFacts();
const docs = [...loadPages(), ...loadAllPosts()].filter((d) => want(d.slug));
const problems: Problem[] = docs.flatMap((d) => checkText(d, facts));

if (live) {
  const jobs = new Map<string, { where: string; quote: string }[]>();
  const job = (url: string, where: string, quote: string) => jobs.set(url, [...(jobs.get(url) ?? []), { where, quote }]);
  const scans = new Map<string, string>();
  for (const f of facts.values()) if (want(f.id)) {
    if (f.pdf_sha256) scans.set(f.source_url, f.pdf_sha256);
    else job(f.source_url, f.id, f.quote);
  }
  for (const [url, sha] of scans) {
    try { if ((await sha256(url)) !== sha) problems.push({ gate: "quote", where: url, detail: "the scanned file has changed" }); }
    catch (e) { problems.push({ gate: "source", where: url, detail: (e as Error).message }); }
  }
  for (const d of docs) for (const s of d.sources ?? []) for (const q of s.quotes) job(s.url, `${d.slug} ${s.id}`, q);
  // One request at a time per site, sites in parallel.
  const hosts = Map.groupBy(jobs, ([url]) => new URL(url).host);
  await Promise.all([...hosts.values()].map(async (list) => {
    for (const [url, quotes] of list) {
      try {
        const text = await read(url);
        for (const q of quotes) if (!quoteInPage(q.quote, text)) problems.push({ gate: "quote", where: q.where, detail: `not on ${url}: "${q.quote.slice(0, 70)}"` });
      } catch (e) {
        problems.push({ gate: "source", where: quotes[0].where, detail: `${url}: ${(e as Error).message}` });
      }
      await new Promise((r) => setTimeout(r, 1000));
    }
  }));
}
for (const p of problems) console.log(`${p.gate}\t${p.where}\t${p.detail}`);
console.log(`${docs.length} texts, ${facts.size} facts, ${problems.length} problems${live ? " (quotes checked live)" : ""}`);
process.exit(problems.length ? 1 : 0);
