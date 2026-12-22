// The daily run: read, compare in plain code, sort (Haiku), propose (Sonnet), the gates, then one due post.
import { z } from "zod";
import { checkText, quoteInPage, unsupportedNumbers, wordedAsLaw } from "@/content/gates";
import { loadAllPosts, loadFacts } from "@/content/load";
import { pageText } from "@/content/page-text";
import { Fact, STATUSES } from "@/content/schema";
import type { Source } from "@/content/sources";
import { ask, NoAnswer } from "./ai";
import { BudgetError } from "./budget";
import { allowedSource, changedToday, checkDocs, checkFact, LIMITS, testsAndBuild, unsafeText, vnDay } from "./check";
import { type Ctx, isOn, writeJson } from "./ctx";
import { loadDocs, writer, type Writer } from "./docs";
import { edit, Edits, saveDocs } from "./edit";
import { comeIntoEffect } from "./effective";
import { fingerprint, mainBlocks, newBlocks } from "./extract";
import { makeReader, type Reader, sourceList, watchFile } from "./read";
import { block, load, type RunPlan, RUN_PLAN, save, type SourceState, unblock } from "./state";
import { docSentences, type Sentence, support } from "./support";

const ITEMS_A_DAY = 8;

export const Sorted = z.strictObject({ relevant: z.boolean(), facts: z.array(z.string()), reason: z.string() });
const ProposedFact = z.strictObject({
  id: z.string(), claim: z.string(), value: z.string(), status: z.enum(STATUSES), source_title: z.string(), quote: z.string(), published: z.string(), effective: z.string(),
  timeline: z.union([z.strictObject({ title: z.string(), date: z.string(), date_label: z.string(), home: z.boolean() }), z.null()]),
});
export const Proposal = z.strictObject({
  facts: z.array(ProposedFact),
  edits: Edits,
  heading: z.string(),
  summary: z.string(),
});
export type Proposal = z.infer<typeof Proposal>;

const SORT = `You sort news and legal pages for a Vietnamese site about one-person businesses (doanh nghiệp một người), household businesses run by one person and freelancers: their legal forms, registration, tax and insurance.
relevant: true only if the new text may add or change a fact such a site states. Health, medicines, big companies and general economy news are not relevant. facts: ids of the known facts it may change.`;

const PROPOSE = `You keep the facts of a Vietnamese site about one-person businesses true to its sources. You get one source page, the facts that may be affected and the pages that show them.
Return only what this page changes. Nothing changed: empty lists.
Facts:
- quote: copied word for word from the page text, one sentence or clause of 15 to 300 characters that carries every number and date in claim, value and timeline.
- To change a fact keep its id; a new fact gets a new id of lower-case words with hyphens. published and timeline.date are YYYY-MM-DD. timeline is null unless it belongs on the timeline.
- status: in_force only for an adopted text that applies now; passed for an adopted law that applies from a later day, with effective set to that day (YYYY-MM-DD, carried by the quote), otherwise effective is an empty string; ordered for a task given with a deadline; draft for a draft text; proposed for a proposal; info for a figure or statement that is not a rule. Press pages only support info.
- source_title names the document, with its number when the page gives it.
Edits: only pages listed. find is copied exactly from that page's body and occurs once; with is its replacement. Keep the [[fact-id]] citation in the same paragraph, list item or table row as each claim; a new fact is cited the same way. title, h1, description: empty string to keep. Title at most 60 characters, description 70 to 160.
Every sentence is then checked against the quotes it cites: who the rule covers, its conditions, limits and dates must be the quote's, never wider. A sentence you touch that is already wider than its quote, or says something no quote says, is narrowed or cut. The same goes for claim and summary. last_refusal, when present, says why your previous try was refused: fix that.
Never republish or summarise an article: state only the rule or event it reports, in our own words, with its source.
Text: natural Vietnamese, short, no em dash, no hype, no advice about saving tax, no links to other websites, no HTML. A draft or proposal is always called one.
heading and summary: for the public change log, a short Vietnamese title and one sentence stating the rule or event as the quotes give it. Never mention an edit to the site, or something a page or source no longer says: no quote can carry that.`;

export interface Options { dryRun?: boolean; replace?: Record<string, string> }
export interface Report { changed: string[]; blocked: string[]; published: string | null; notes: string[] }

interface Item { source: Source; html: string; added: string[]; before: SourceState | null; after: SourceState }

/** The sources whose text is compared: those facts cite, and pages found by discovery. */
function compared(ctx: Ctx): Source[] {
  const articles = new Set(watchFile(ctx).watch.filter((x) => x.article).map((x) => x.url));
  const cited = new Set([...loadFacts(ctx.root).values()].map((f) => f.source_url));
  return sourceList(ctx).filter((s) => cited.has(s.url) || articles.has(s.url));
}

async function changedSources(ctx: Ctx, read: Reader, o: Options, report: Report): Promise<Item[]> {
  const hashes = load(ctx, "hashes");
  const articles = new Set(watchFile(ctx).watch.filter((x) => x.article).map((x) => x.url));
  const facts = [...loadFacts(ctx.root).values()];
  const items: Item[] = [];
  const list = o.dryRun ? sourceList(ctx).filter((s) => s.id in (o.replace ?? {})) : compared(ctx);
  await Promise.all(list.map(async (source) => {
    const state = hashes[source.id];
    let html: string, blocks: string[];
    try {
      const got = await read(source);
      if (got.sha256) {
        // A scan has no text to compare: a new file is reported, never edited from.
        hashes[source.id] = { hash: got.sha256, fails: 0 };
        for (const f of facts) if (f.source_url === source.url && f.pdf_sha256 !== got.sha256) report.notes.push(`${f.id}: the PDF at ${source.url} is not the file that was checked`);
        return;
      }
      html = got.html;
      blocks = mainBlocks(html);
      if (blocks.join("").length < 200) throw new Error("too little text on the page");
    } catch (e) {
      hashes[source.id] = { ...state, fails: (state?.fails ?? 0) + 1, error: (e as Error).message };
      report.notes.push(`${source.url}: ${(e as Error).message}`);
      return;
    }
    const { hash, each } = fingerprint(blocks);
    const after: SourceState = { hash, blocks: [...new Set([...(state?.blocks ?? []), ...each])].slice(-2000), fails: 0 };
    const added = newBlocks(blocks, state?.blocks ?? []);
    const text = pageText(html);
    const lost = facts.some((f) => f.source_url === source.url && !quoteInPage(f.quote, text));
    const isNew = !state?.hash && articles.has(source.url);
    const changed = o.dryRun || isNew || Boolean(state?.hash && state.hash !== hash && (added.length || lost));
    if (changed) {
      items.push({ source, html, added, before: state ?? null, after });
      hashes[source.id] = { ...state, fails: 0, error: undefined }; // the new text is remembered once handled
    } else hashes[source.id] = after;
  }));
  if (!o.dryRun) save(ctx, "hashes", hashes);
  return items.sort((a, b) => a.source.id.localeCompare(b.source.id));
}

const clip = (s: string, n: number) => (s.length > n ? s.slice(0, n) : s);
const brief = (f: Fact) => ({ id: f.id, claim: f.claim, value: f.value, status: f.status });

/** Sort then propose. null: nothing on this page concerns the site. */
async function propose(ctx: Ctx, item: Item): Promise<Proposal | null> {
  const facts = loadFacts(ctx.root);
  const own = [...facts.values()].filter((f) => f.source_url === item.source.url);
  const sorted = await ask(ctx, {
    model: "claude-haiku-5-5", purpose: `sort ${item.source.id}`, system: SORT, schema: Sorted, effort: "low", maxTokens: 2000,
    input: { url: item.source.url, new_text: clip(item.added.join("\n"), 8000), facts: [...facts.values()].map(brief) },
  });
  if (!sorted.relevant && !own.some((f) => !quoteInPage(f.quote, pageText(item.html)))) return null;
  const ids = new Set([...sorted.facts.filter((id) => facts.has(id)), ...own.map((f) => f.id)]);
  const refused = load(ctx, "blocked").find((b) => b.key === item.source.id);
  const citing = loadDocs(ctx).filter((d) => [...ids].some((id) => d.body.includes(`[[${id}]]`)));
  return ask(ctx, {
    model: "claude-sonnet-5-6", purpose: `propose ${item.source.id}`, system: PROPOSE, schema: Proposal, effort: "medium", maxTokens: 16_000,
    input: {
      today: ctx.today,
      ...(refused ? { last_refusal: refused.reason } : {}),
      source: { url: item.source.url, kind: item.source.type, new_text: clip(item.added.join("\n"), 8000), text: clip(mainBlocks(item.html).join("\n"), 30_000) },
      facts: [...ids].map((id) => facts.get(id)),
      fact_ids_taken: [...facts.keys()],
      pages: citing.map((d) => ({ slug: d.slug, title: d.title, h1: d.h1, description: d.description, body: d.body })),
    },
  });
}

type Outcome = { done: true; pages: string[] } | { done: false; problems: string[] } | { done: false; defer: true } | null;

/** One proposal through gates 1 to 6. Writes the files only when all pass. */
export async function applyProposal(ctx: Ctx, source: Source, text: string, p: Proposal, files: Writer, dryRun = false): Promise<Outcome> {
  const facts = loadFacts(ctx.root);
  const docs = loadDocs(ctx);
  const problems: string[] = [];
  const changed: { fact: Fact; old?: Fact }[] = [];
  for (const f of p.facts) {
    const old = facts.get(f.id);
    const { timeline, effective: stated, ...rest } = f;
    const effective = stated || old?.effective;
    const parsed = Fact.safeParse({ ...rest, source_url: source.url, checked: ctx.today, ...(effective ? { effective } : {}), ...(timeline ? { timeline } : {}) });
    if (!parsed.success) { problems.push(`${f.id}: ${parsed.error.message.slice(0, 200)}`); continue; }
    const fact = parsed.data;
    const key = (x: Fact) => JSON.stringify([x.claim, x.value, x.status, x.quote, x.source_url, x.published, x.effective ?? null, x.timeline ?? null]);
    if (old && key(old) === key(fact)) continue;
    changed.push({ fact, old });
    problems.push(...allowedSource(fact, old, source, sourceList(ctx)), ...checkFact(fact, old, text));
    if (fact.effective && fact.effective !== old?.effective)
      for (const n of unsupportedNumbers(vnDay(fact.effective), [fact.quote], [fact.source_title])) problems.push(`${fact.id}: effective date, ${n} is not in the quote`);
  }
  const edits = edit(docs, p.edits, ctx.today);
  problems.push(...edits.problems);
  if (!problems.length && !changed.length && !edits.out.length) return null;

  const nextFacts = new Map(facts);
  for (const { fact } of changed) nextFacts.set(fact.id, fact);
  const nextDocs = docs.map((d) => edits.out.find((e) => e.old.path === d.path)?.next ?? d);
  const affected = nextDocs.filter((d) => changed.some((c) => d.body.includes(`[[${c.fact.id}]]`)) || edits.out.some((e) => e.next === d));
  problems.push(...checkDocs(affected, nextFacts));
  // The change log is public text too: it rests on the facts this change touches.
  const behind = [...nextFacts.values()].filter((f) => changed.some((c) => c.fact.id === f.id) || edits.out.some((e) => e.next.body.includes(`[[${f.id}]]`)));
  const log = `${p.heading}\n${p.summary}`;
  for (const n of unsupportedNumbers(log, behind.map((f) => f.quote), behind.map((f) => f.source_title))) problems.push(`change log: ${n} is not in a quote`);
  problems.push(...wordedAsLaw(log, changed.map((c) => c.fact)).map((x) => `change log: ${x}`), ...unsafeText(log));
  if (!p.summary.trim() || !p.heading.trim()) problems.push("change log: empty");
  if (problems.length) return { done: false, problems };

  // Gate 6. One rule may update every page that cites it in one go, so they never contradict each other.
  // Anything else keeps the daily limit; what can never fit is said, not left waiting for good.
  const touched = new Set(affected.map((d) => d.address));
  const oneRule = changed.some((c) => affected.every((d) => d.body.includes(`[[${c.fact.id}]]`)));
  if (touched.size > LIMITS.pagesADay && !oneRule) return { done: false, problems: [`one change touches ${touched.size} pages, the limit is ${LIMITS.pagesADay} a day: ${[...touched].join(", ")}`] };
  if (touched.size <= LIMITS.pagesADay && new Set([...(dryRun ? [] : changedToday(ctx)), ...touched]).size > LIMITS.pagesADay) return { done: false, defer: true };

  // Gate 5.
  const asQuote = (f: Fact) => ({ id: f.id, source: f.source_title, quote: f.quote, effective: f.effective });
  const items: Sentence[] = [
    ...changed.flatMap(({ fact, old }) => (fact.claim === old?.claim && fact.value === old.value && fact.status === old.status ? [] : [
      { where: fact.id, text: `${fact.claim} (${fact.value}; tình trạng: ${fact.status})`, quotes: [asQuote(fact)] },
    ])),
    ...edits.out.flatMap((e) => docSentences(e.next, nextFacts, e.old)),
    { where: "change log", text: p.summary, quotes: behind.map(asQuote) },
  ];
  const bad = (await support(ctx, items, `support ${source.id}`)).filter((v) => !v.supported);
  if (bad.length) return { done: false, problems: bad.map((v) => `unsupported (${v.where}): "${v.text.slice(0, 90)}" ${v.reason}`) };

  for (const { fact } of changed) files.write(`content/facts/${fact.id}.json`, JSON.stringify(fact, null, 2) + "\n");
  saveDocs(ctx, files, edits.out, affected);
  return { done: true, pages: affected.map((d) => d.address) };
}

/** The oldest due, approved, unpublished post whose sources still carry its quotes. No AI. */
async function publishDue(ctx: Ctx, read: Reader, files: Writer, report: Report): Promise<{ slug: string; h1: string } | null> {
  const published = load(ctx, "published");
  if (published.length >= LIMITS.posts) return null;
  const due = loadAllPosts(ctx.root).filter((p) => p.approved && p.publish <= ctx.today && !published.includes(p.slug))
    .sort((a, b) => a.publish.localeCompare(b.publish) || a.slug.localeCompare(b.slug));
  const facts = loadFacts(ctx.root);
  const list = sourceList(ctx);
  for (const post of due) {
    const problems = checkText(post, facts).map((p) => `${p.gate}: ${p.detail}`);
    for (const s of post.sources) {
      const source = list.find((x) => x.url === s.url);
      if (!source) { problems.push(`${s.url} is not in config/sources.json`); continue; }
      try {
        const text = pageText((await read(source)).html);
        for (const q of s.quotes) if (!quoteInPage(q, text)) problems.push(`quote no longer on ${s.url}: "${q.slice(0, 60)}"`);
      } catch (e) { problems.push(`${s.url}: ${(e as Error).message}`); }
    }
    if (problems.length) {
      block(ctx, `post:${post.slug}`, `/bai-viet/${post.slug}`, problems.join("; "));
      report.blocked.push(`post ${post.slug}: ${problems.join("; ")}`);
      continue;
    }
    unblock(ctx, `post:${post.slug}`);
    files.write("state/published.json", JSON.stringify([...published, post.slug], null, 2) + "\n");
    return post;
  }
  return null;
}

export async function daily(ctx: Ctx, o: Options = {}): Promise<Report> {
  if (o.dryRun && !isOn(ctx)) throw new Error("a dry run calls the AI: AUTOPILOT must be on");
  const report: Report = { changed: [], blocked: [], published: null, notes: [] };
  const plan: RunPlan = { deploy: false, message: "", pages: [], items: [] };
  const read = makeReader(ctx, o.replace);
  if (!o.dryRun) writeJson(ctx, RUN_PLAN, plan);
  const items = await changedSources(ctx, read, o, report);
  if (!isOn(ctx)) {
    report.notes.push(`AUTOPILOT is off: ${items.length} changed sources wait`);
    return report;
  }

  const files = writer(ctx);
  const done: { item?: Item; pages: string[]; heading: string; summary: string; facts: boolean }[] = [];
  const settle = (item: Item) => {
    if (o.dryRun) return;
    const h = load(ctx, "hashes");
    h[item.source.id] = item.after;
    save(ctx, "hashes", h);
  };
  const reject = (item: Item, reason: string) => {
    report.blocked.push(`${item.source.url}: ${reason}`);
    // The first time the old text stays remembered, so tomorrow's run tries once more.
    if (!o.dryRun && block(ctx, item.source.id, item.source.url, reason) >= 2) settle(item);
  };
  const addChange = (c: ReturnType<typeof load<"changes">>[number]) =>
    files.write("state/changes.json", JSON.stringify([...load(ctx, "changes"), c], null, 2) + "\n");

  const flip = o.dryRun ? null : await comeIntoEffect(ctx, files, report.notes);
  if (flip) {
    addChange({ date: ctx.today, title: flip.heading, detail: flip.summary, paths: flip.pages.length ? flip.pages : ["/lo-trinh"] });
    done.push({ ...flip, facts: true });
  }

  for (const item of items.slice(0, ITEMS_A_DAY)) {
    try {
      const p = await propose(ctx, item);
      const out = p && (await applyProposal(ctx, item.source, pageText(item.html), p, files, o.dryRun));
      if (!p || !out) { settle(item); if (!o.dryRun) unblock(ctx, item.source.id); continue; }
      if ("defer" in out) { report.notes.push(`${item.source.url}: waits, ${LIMITS.pagesADay} pages a day`); continue; }
      if (!out.done) { reject(item, out.problems.join("; ")); continue; }
      addChange({ date: ctx.today, title: p.heading, detail: p.summary, paths: out.pages, source_url: item.source.url });
      done.push({ item, pages: out.pages, heading: p.heading, summary: p.summary, facts: p.facts.length > 0 });
    } catch (e) {
      if (e instanceof BudgetError) { report.notes.push(e.message); break; }
      if (e instanceof NoAnswer) { reject(item, e.message); continue; }
      report.notes.push(`${item.source.url}: ${(e as Error).message}`);
    }
  }
  // The reader's list follows the sources the facts cite.
  const newFacts = !o.dryRun && files.changed().some((p) => p.startsWith("content/facts/"));
  if (newFacts) await ctx.run("pnpm", ["sources"]);

  const post = o.dryRun ? null : await publishDue(ctx, read, files, report);
  if (post) addChange({ date: ctx.today, title: "Bài mới trên blog", detail: post.h1, paths: [`/bai-viet/${post.slug}`] });

  if (!files.changed().length) return report;
  const failure = await testsAndBuild(ctx); // gate 7
  if (failure || o.dryRun) files.restore();
  if (failure && newFacts) await ctx.run("pnpm", ["sources"]);
  if (failure) {
    for (const d of done) if (d.item) reject(d.item, `tests or build: ${failure.slice(-400)}`);
    if (flip) block(ctx, flip.key, "content/facts", `tests or build: ${failure.slice(-400)}`);
    if (post) block(ctx, `post:${post.slug}`, `/bai-viet/${post.slug}`, `tests or build: ${failure.slice(-400)}`);
    return report;
  }
  report.changed = [...new Set(done.flatMap((d) => d.pages))];
  report.published = post?.slug ?? null;
  if (o.dryRun) {
    report.notes.push("dry run: every gate passed, nothing was published");
    return report;
  }
  const seo = load(ctx, "seo");
  for (const d of done) {
    if (d.item) { settle(d.item); unblock(ctx, d.item.source.id); }
    for (const page of d.pages) {
      for (const e of seo) if (e.page === page && !e.result) e.mixed = true;
      seo.push({ date: ctx.today, page, type: "fact", note: d.summary, mixed: false, result: null });
    }
  }
  save(ctx, "seo", seo);
  if (flip) unblock(ctx, flip.key);
  const live = load(ctx, "published");
  plan.deploy = true;
  plan.message = [...done.map((d) => d.heading), ...(post ? [`Đăng bài ${post.slug}`] : [])].join("; ").slice(0, 200);
  plan.pages = [...new Set(["/", "/thay-doi", ...(done.some((d) => d.facts) ? ["/lo-trinh"] : []), ...report.changed, ...(post ? ["/bai-viet", `/bai-viet/${post.slug}`] : [])])]
    // A post that isn't published has no page to check.
    .filter((a) => !/^\/bai-viet\/(?!chu-de)/.test(a) || live.includes(a.slice("/bai-viet/".length)));
  plan.items = done.flatMap((d) => (d.item ? [{ id: d.item.source.id, url: d.item.source.url, before: d.item.before }] : []));
  writeJson(ctx, RUN_PLAN, plan);
  return report;
}
