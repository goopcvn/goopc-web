// New links on watch pages and feeds. Plain code: a matching one is added to the sources, to be read and sorted.
import { loadFacts } from "@/content/load";
import { hostType, sourceId } from "@/content/sources";
import { addDays, type Ctx, isOn, writeJson } from "./ctx";
import { links, matches } from "./extract";
import { makeReader, sourceList, type WatchFile, watchFile } from "./read";
import { load, save } from "./state";

const NEW_A_DAY = 10;
const KEEP_DAYS = 30;

/** True when the list of sources changed, so the reader Worker must be deployed again. */
export async function discover(ctx: Ctx): Promise<boolean> {
  const w = watchFile(ctx);
  const read = makeReader(ctx);
  const seen = load(ctx, "links");
  const hashes = load(ctx, "hashes");
  const sources = sourceList(ctx);
  const known = new Set([...sources.map((s) => s.url), ...w.watch.map((x) => x.url)]);
  const articles = new Set(w.watch.filter((x) => x.article).map((x) => x.url));
  const found: WatchFile["watch"] = [];

  await Promise.all(sources.filter((s) => s.role === "watch" && !articles.has(s.url)).map(async (s) => {
    let all;
    try {
      all = links((await read(s)).html, s.url);
      if (!all.length) throw new Error("no links on the page");
    } catch (e) {
      hashes[s.id] = { ...hashes[s.id], fails: (hashes[s.id]?.fails ?? 0) + 1, error: (e as Error).message };
      return;
    }
    hashes[s.id] = { ...hashes[s.id], fails: 0, error: undefined };
    const old = seen[s.id];
    if (!old) { seen[s.id] = all.map((l) => l.url); return; } // the first run only remembers
    const before = new Set(old);
    const keep: string[] = [];
    for (const l of all.filter((x) => !before.has(x.url))) {
      if (!hostType(l.url, w) || known.has(l.url) || !matches(l.text, w.keywords)) { keep.push(l.url); continue; }
      // Left unremembered while off or over the day's limit, so it is found again.
      if (!isOn(ctx) || found.length >= NEW_A_DAY) continue;
      known.add(l.url);
      found.push({ id: sourceId(l.url), url: l.url, article: ctx.today });
      keep.push(l.url);
    }
    seen[s.id] = [...old, ...keep].slice(-1500);
  }));

  save(ctx, "links", seen);
  save(ctx, "hashes", hashes);
  if (!isOn(ctx)) return false;
  const cited = new Set([...loadFacts(ctx.root).values()].map((f) => f.source_url));
  const old = w.watch.filter((x) => x.article && x.article < addDays(ctx.today, -KEEP_DAYS) && !cited.has(x.url));
  if (!found.length && !old.length) return false;
  writeJson(ctx, "config/watch.json", { ...w, watch: [...w.watch.filter((x) => !old.includes(x)), ...found] });
  await ctx.run("pnpm", ["sources"]);
  ctx.log(`sources: ${found.length} added, ${old.length} dropped`);
  return true;
}
