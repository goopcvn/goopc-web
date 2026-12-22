// config/sources.json is made from config/watch.json, the facts and the posts: run `pnpm sources` after changing any of them.
// It is the whole list of pages the jobs and the reader Worker may read.
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { loadAllPosts, loadFacts, loadPages } from "./load";

export interface Source { id: string; url: string; type: "official" | "news" | "post"; role: "watch" | "fact" | "post" }
export interface Watch { /** Hosts whose text can support a legal fact. */ official: string[]; news: string[]; watch: { id: string; url: string }[] }

export const loadWatch = (): Watch => JSON.parse(readFileSync("config/watch.json", "utf8"));
export const sourceId = (url: string) =>
  `${new URL(url).host.replace(/^www\./, "").replace(/[^a-z0-9]+/gi, "-")}-${createHash("sha256").update(url).digest("hex").slice(0, 8)}`;
const onHost = (url: string, hosts: string[]) => { const h = new URL(url).host; return hosts.some((x) => h === x || h.endsWith(`.${x}`)); };
export const hostType = (url: string, w: Watch): "official" | "news" | null =>
  onHost(url, w.official) ? "official" : onHost(url, w.news) ? "news" : null;

export function buildSources(w = loadWatch()): Source[] {
  const out = new Map<string, Source>();
  for (const s of w.watch) {
    const type = hostType(s.url, w);
    if (!type) throw new Error(`${s.url}: host is not in config/watch.json`);
    out.set(s.url, { id: s.id, url: s.url, type, role: "watch" });
  }
  for (const f of loadFacts().values()) {
    const type = hostType(f.source_url, w);
    if (!type) throw new Error(`fact ${f.id}: ${f.source_url} is not on an allowed host`);
    if (type === "news" && f.status !== "info") throw new Error(`fact ${f.id}: a legal fact needs an official source`);
    if (!out.has(f.source_url)) out.set(f.source_url, { id: sourceId(f.source_url), url: f.source_url, type, role: "fact" });
  }
  for (const d of [...loadPages(), ...loadAllPosts()]) for (const s of d.sources ?? [])
    if (!out.has(s.url)) out.set(s.url, { id: sourceId(s.url), url: s.url, type: "post", role: "post" });
  return [...out.values()].sort((a, b) => a.id.localeCompare(b.id));
}
export const loadSources = (): Source[] => JSON.parse(readFileSync("config/sources.json", "utf8"));

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  const s = buildSources();
  writeFileSync("config/sources.json", JSON.stringify(s, null, 1) + "\n");
  console.log(`${s.length} sources`);
}
