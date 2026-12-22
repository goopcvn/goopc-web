// The weekly search loop, the plan's five steps.
import { z } from "zod";
import { checkText, citesIn } from "@/content/gates";
import { loadFacts } from "@/content/load";
import { PageMeta, type Page } from "@/content/schema";
import { ask, NoAnswer } from "./ai";
import { BudgetError } from "./budget";
import { changedToday, LIMITS, unsafeText } from "./check";
import { addDays, type Ctx, readText } from "./ctx";
import { type Doc, isPage, loadDocs, rewrite, type Writer } from "./docs";
import { path, type Query, type Row, total } from "./gsc";
import { sourceList } from "./read";
import { load, save, type SeoEntry } from "./state";
import { docSentences, support } from "./support";

/** Google's figures arrive about 3 days late. */
const LAG = 3;
const LOW_CTR = 0.05;
const RESERVED = ["lo-trinh", "the-gioi", "bai-viet", "thay-doi", "gioi-thieu", "cach-lam-viec", "quyen-rieng-tu"];

export const Improve = z.strictObject({ change: z.enum(["title", "description", "first_paragraph", "section", "none"]), text: z.string(), reason: z.string() });
export const NewPage = z.strictObject({
  slug: z.string(), question: z.string(), title: z.string(), h1: z.string(), description: z.string(), body: z.string(), related: z.array(z.string()),
});

const IMPROVE = `A page of a Vietnamese site ranks near the first results but few people click it. Change one thing so it answers the listed searches better: the title (at most 60 characters), the description (70 to 160), the first paragraph (answers the title in 2 to 3 sentences) or add one missing section (a ## heading and its paragraphs). change "none" if nothing honest would help. text is the whole new title, description, first paragraph or section.
Use only what the given facts say, each claim cited as [[fact-id]] in the same paragraph. Natural Vietnamese, no em dash, no hype, no links to other websites, no HTML. A draft or proposal is always called one.`;
const NEW = `From real searches, find one question that no listed page answers and that the given facts from official sources answer well. Write that page in Vietnamese. None: empty slug and empty strings.
slug: lower-case words without accents, with hyphens. Title: the question and the key fact, at most 60 characters. Description 70 to 160. body: Markdown starting with a 2 to 3 sentence answer, headings from ##, every claim cited as [[fact-id]] in the same paragraph, list item or table row, every number in a cited quote, links only to the listed pages, with links to the closest ones. related: 2 to 4 addresses of listed pages. No em dash, no hype, no HTML.`;

/** Step 1: a change 14 days old gets its result. */
export async function measure(ctx: Ctx, gsc: Query) {
  const log = load(ctx, "seo");
  for (const e of log) {
    if (e.result || addDays(e.date, 14 + LAG) > ctx.today) continue;
    const of = async (from: string, to: string) => total((await gsc(from, to, ["page"])).filter((r) => path(r.keys[0]) === e.page));
    e.result = { before: await of(addDays(e.date, -14), addDays(e.date, -1)), after: await of(addDays(e.date, 1), addDays(e.date, 14)) };
  }
  save(ctx, "seo", log);
}

const recent = (log: SeoEntry[], page: string, today: string) => log.some((e) => e.page === page && e.date > addDays(today, -14));

/** Steps 2 and 3: at most 2 pages at positions 5 to 15, most seen and least clicked, none changed in 14 days. */
export function candidates(rows: Row[], log: SeoEntry[], addresses: string[], today: string) {
  return rows.map((r) => ({ ...r, page: path(r.keys[0]) }))
    .filter((r) => addresses.includes(r.page) && r.position >= 5 && r.position <= 15 && r.ctr < LOW_CTR && !recent(log, r.page, today))
    .sort((a, b) => b.impressions - a.impressions).slice(0, 2);
}

const textOf = (d: Page) => `${d.title}\n${d.h1}\n${d.description}\n${d.body}`;

/** The gates a written text passes before it is saved: text, safety and the second reading. */
async function passes(ctx: Ctx, next: Page, old: Page | undefined): Promise<string[]> {
  const facts = loadFacts(ctx.root);
  const problems = [...checkText(next, facts).map((p) => `${p.gate}: ${p.detail}`), ...unsafeText(textOf(next)).filter((p) => !old || !unsafeText(textOf(old)).includes(p))];
  if (problems.length) return problems;
  return (await support(ctx, docSentences(next, facts, old), `support ${next.slug}`)).filter((v) => !v.supported).map((v) => `unsupported: "${v.text.slice(0, 90)}" ${v.reason}`);
}

const meta = ({ slug: _s, body: _b, path: _p, address: _a, ...m }: Doc) => m;

const logChange = (ctx: Ctx, files: Writer, title: string, detail: string, page: string) =>
  files.write("state/changes.json", JSON.stringify([...load(ctx, "changes"), { date: ctx.today, title, detail, paths: [page] }], null, 2) + "\n");

async function improve(ctx: Ctx, doc: Doc, queries: { query: string; impressions: number; clicks: number }[], files: Writer): Promise<string | null> {
  const cited = new Set(citesIn(doc.body));
  const r = await ask(ctx, {
    model: "claude-sonnet-5-6", purpose: `seo ${doc.slug}`, system: IMPROVE, schema: Improve, effort: "medium", maxTokens: 12_000,
    input: { page: { title: doc.title, h1: doc.h1, description: doc.description, body: doc.body }, searches: queries, facts: [...loadFacts(ctx.root).values()].filter((f) => cited.has(f.id)) },
  });
  if (r.change === "none" || !r.text.trim()) return null;
  const paragraphs = doc.body.split(/\n\s*\n/);
  const next = { ...doc };
  const before = r.change === "title" || r.change === "description" ? doc[r.change] : r.change === "first_paragraph" ? paragraphs[0] : "";
  if (r.change === "title") next.title = r.text;
  else if (r.change === "description") next.description = r.text;
  else if (r.change === "first_paragraph") next.body = [r.text.trim(), ...paragraphs.slice(1)].join("\n\n");
  else next.body = `${doc.body}\n\n${r.text.trim()}`;
  (next as Doc & { updated: string }).updated = ctx.today;
  const parsed = PageMeta.safeParse(meta(next));
  const problems = parsed.success ? await passes(ctx, next as Page, doc as Page) : [parsed.error.message.slice(0, 200)];
  if (problems.length) throw new NoAnswer(`${doc.slug}: ${problems.join("; ")}`);
  files.write(doc.path, rewrite(readText(ctx, doc.path)!, { title: next.title, description: next.description, updated: ctx.today, body: next.body }));
  logChange(ctx, files, `Sửa trang: ${next.h1}`, "Chỉnh để trả lời rõ hơn câu người đọc tìm.", doc.address);
  save(ctx, "seo", [...load(ctx, "seo"), { date: ctx.today, page: doc.address, type: r.change, note: r.reason, queries: queries.map((q) => q.query), before, after: r.text, mixed: false, result: null }]);
  return doc.address;
}

/** Step 4. */
async function newPage(ctx: Ctx, searches: { query: string; impressions: number }[], files: Writer): Promise<string | null> {
  const docs = loadDocs(ctx);
  const pages = docs.filter(isPage);
  const log = load(ctx, "seo");
  if (load(ctx, "flags").noNewPages || pages.length >= LIMITS.pages || !searches.length) return null;
  if (log.some((e) => e.type === "new" && e.date > addDays(ctx.today, -LIMITS.newPageDays))) return null;
  const official = new Set(sourceList(ctx).filter((s) => s.type === "official").map((s) => s.url));
  const facts = [...loadFacts(ctx.root).values()].filter((f) => official.has(f.source_url));
  if (!facts.length) return null;
  const r = await ask(ctx, {
    model: "claude-sonnet-5-6", purpose: "new page", system: NEW, schema: NewPage, effort: "medium", maxTokens: 16_000,
    input: { searches, pages: pages.map((p) => ({ address: p.address, title: p.title, h1: p.h1 })), facts },
  });
  if (!r.slug) return null;
  const { slug, question, body, ...rest } = r;
  const parsed = PageMeta.safeParse({ ...rest, updated: ctx.today });
  const addresses = new Set(docs.map((d) => d.address).concat(RESERVED.map((s) => `/${s}`)));
  if (!parsed.success || !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug) || addresses.has(`/${slug}`)) throw new NoAnswer(`new page ${slug}: not a valid page`);
  if (parsed.data.related.some((a) => !addresses.has(a))) throw new NoAnswer(`new page ${slug}: unknown related address`);
  const next: Page = { ...parsed.data, slug, body: body.trim() };
  const problems = await passes(ctx, next, undefined);
  if (citesIn(next.body).some((id) => !facts.some((f) => f.id === id))) problems.push("cites a fact without an official source");
  if (problems.length) throw new NoAnswer(`new page ${slug}: ${problems.join("; ")}`);
  const yaml = Object.entries(parsed.data).map(([k, v]) => `${k}: ${k === "updated" ? v : JSON.stringify(v)}`).join("\n");
  // The home page and footer list every page in content/pages, so it is linked.
  files.write(`content/pages/${slug}.md`, `---\n${yaml}\n---\n\n${next.body}\n`);
  save(ctx, "seo", [...load(ctx, "seo"), { date: ctx.today, page: `/${slug}`, type: "new", note: question, queries: searches.map((s) => s.query).slice(0, 10), mixed: false, result: null }]);
  logChange(ctx, files, `Trang mới: ${next.h1}`, parsed.data.description, `/${slug}`);
  return `/${slug}`;
}

export async function searchLoop(ctx: Ctx, gsc: Query | null, files: Writer, notes: string[]): Promise<string[]> {
  if (!gsc) { notes.push("no Search Console data"); return []; } // step 5
  await measure(ctx, gsc);
  const from = addDays(ctx.today, -28 - LAG), to = addDays(ctx.today, -LAG);
  const rows = await gsc(from, to, ["page"]);
  if (!rows.length) { notes.push("no Search Console data"); return []; }
  const both = await gsc(from, to, ["page", "query"]);
  const pages = loadDocs(ctx).filter(isPage);
  const changed: string[] = [];
  const attempt = async (f: () => Promise<string | null>) => {
    try { const a = await f(); if (a) changed.push(a); }
    catch (e) {
      if (!(e instanceof NoAnswer || e instanceof BudgetError)) throw e;
      notes.push(e.message.slice(0, 500));
    }
  };
  const room = () => new Set(changedToday(ctx)).size < LIMITS.pagesADay;
  for (const c of candidates(rows, load(ctx, "seo"), pages.map((p) => p.address), ctx.today)) {
    if (!room()) break;
    const queries = both.filter((r) => path(r.keys[0]) === c.page).sort((a, b) => b.impressions - a.impressions).slice(0, 15)
      .map((r) => ({ query: r.keys[1], impressions: r.impressions, clicks: r.clicks }));
    await attempt(() => improve(ctx, pages.find((p) => p.address === c.page)!, queries, files));
  }
  const searches = new Map<string, number>();
  for (const r of both) searches.set(r.keys[1], (searches.get(r.keys[1]) ?? 0) + r.impressions);
  if (room()) await attempt(() => newPage(ctx, [...searches].filter(([, n]) => n >= 10).sort((a, b) => b[1] - a[1]).slice(0, 80).map(([query, impressions]) => ({ query, impressions })), files));
  return changed;
}
