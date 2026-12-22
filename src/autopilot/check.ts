// Gates 1 to 4 over a proposed change, the limits of gate 6 and the tests and build of gate 7. No AI here.
import { checkText, quoteInPage, unsupportedNumbers, wordedAsLaw } from "@/content/gates";
import type { Fact } from "@/content/schema";
import type { Source } from "@/content/sources";
import { type Ctx, withoutSecrets } from "./ctx";
import type { Doc } from "./docs";
import { load } from "./state";

export const LIMITS = { pagesADay: 3, pages: 25, posts: 20, newPageDays: 7 };

export const vnDay = (day: string) => day.split("-").reverse().join("/");

/** Gate 1: the source is listed, and a legal fact rests on official text. */
export function allowedSource(fact: Fact, old: Fact | undefined, source: Source, list: Source[]): string[] {
  if (!list.some((s) => s.id === source.id && s.url === source.url)) return [`${source.url} is not in config/sources.json`];
  if (fact.source_url !== source.url) return [`${fact.id}: ${fact.source_url} is not the page that was read`];
  if (source.type !== "official" && fact.status !== "info") return [`${fact.id}: a legal fact needs an official source`];
  if (source.type !== "official" && old && old.status !== "info") return [`${fact.id}: press can't change a legal fact`];
  return [];
}

/** Text written by a model is shown on the site: no HTML, no links that leave it. */
export function unsafeText(text: string): string[] {
  const out: string[] = [];
  if (/<[a-z!/]/i.test(text)) out.push("HTML in the text");
  if (/\]\(\s*(?!\/(?!\/))/.test(text)) out.push("a link that leaves the site");
  if (/https?:\/\/|www\.|\]:\s/i.test(text)) out.push("a web address in the text");
  return out;
}

/** Gates 2, 3 and 4 for one new or changed fact, against the page read in this run. */
export function checkFact(fact: Fact, old: Fact | undefined, pageText: string): string[] {
  const out: string[] = [];
  if (!quoteInPage(fact.quote, pageText)) out.push(`${fact.id}: quote not on the page: "${fact.quote.slice(0, 70)}"`);
  const fresh = [
    fact.claim !== old?.claim && fact.claim,
    fact.value !== old?.value && fact.value,
    fact.timeline?.title !== old?.timeline?.title && fact.timeline?.title,
    fact.timeline?.date_label !== old?.timeline?.date_label && fact.timeline?.date_label,
  ].filter(Boolean) as string[];
  for (const n of fresh.flatMap((t) => unsupportedNumbers(t, [fact.quote], [fact.source_title]))) out.push(`${fact.id}: ${n} is not in the quote`);
  if (fact.claim !== old?.claim) out.push(...wordedAsLaw(fact.claim, [fact]));
  if (["in_force", "passed", "ordered"].includes(fact.status) && /dự thảo/i.test(fact.source_title))
    out.push(`${fact.id}: a draft can't be ${fact.status}`);
  out.push(...unsafeText(`${fact.claim}\n${fact.value}\n${fact.timeline?.title ?? ""}\n${fact.timeline?.date_label ?? ""}`));
  return out;
}

/** Gates 3 and 4 over every text that shows one of the facts. */
export const checkDocs = (docs: Doc[], facts: Map<string, Fact>) => docs.flatMap((d) => checkText(d, facts).map((p) => `${p.where} ${p.gate}: ${p.detail}`));

/** Pages already changed today by any run, for the day's limit. */
export const changedToday = (ctx: Ctx) =>
  load(ctx, "changes").filter((c) => c.date === ctx.today).flatMap((c) => c.paths).filter((p) => !p.startsWith("/bai-viet"));

/** Gate 7. Returns the failure, or "". */
export async function testsAndBuild(ctx: Ctx): Promise<string> {
  try {
    for (const script of ["typecheck", "test", "build"]) await ctx.run("pnpm", [script], withoutSecrets(ctx.env));
    return "";
  } catch (e) { return (e as Error).message; }
}
