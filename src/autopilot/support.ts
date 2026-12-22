// Gate 5: a second Sonnet call sees only the new text and the quotes, and must find every sentence supported.
import { z } from "zod";
import { blocks, citesIn, stripCites } from "@/content/gates";
import type { Fact, Page, Post } from "@/content/schema";
import { ask } from "./ai";
import type { Ctx } from "./ctx";

export interface Quote { id: string; source: string; quote: string; /** The day the adopted law applies. */ effective?: string }
export interface Sentence { where: string; text: string; quotes: Quote[] }
export interface Verdict extends Sentence { supported: boolean; reason: string }

const Reply = z.strictObject({ verdicts: z.array(z.strictObject({ n: z.int(), supported: z.boolean(), reason: z.string() })) });

const SYSTEM = `You check a Vietnamese website's sentences against quotes from its sources.
For every sentence, answer supported true or false, with a short reason in English.
- A sentence that states a fact, rule, number, date, name or status is supported only if the quotes listed for it (with their source titles) say so. Nothing from your own knowledge counts.
- A draft or proposal worded as a rule in force is not supported. A rule in force is supported when the quote is the text of an adopted law, resolution, decree or circular (see the source title) or says it applies.
- A sentence that states no fact (a question, a transition, a pointer to another page, plain advice to check with an office) is supported.
- A quote may carry "effective", the day that adopted law applies: not after "today", it is in force; after it, it is not yet.
- A fair plain-language restatement is supported; a wider, stronger or added claim is not.
Give one verdict for every sentence number.`;

/** Plain sentences of one block: no citations, link addresses or table rules. */
export function sentences(block: string): string[] {
  if (/^\s*\|?[\s:|-]+\|?\s*$/.test(block)) return [];
  if (/^#{1,6}\s/.test(block) && !/\d/.test(block)) return [];
  const text = stripCites(block).replace(/\]\([^)]*\)/g, "").replace(/\[/g, "").replace(/^\s*(#{1,6}|[-*]|\d+\.)\s+/, "").replace(/\*\*|__/g, "").trim();
  return text.split(/(?<=[.!?])\s+(?=[\p{Lu}"“])/u).map((s) => s.trim()).filter((s) => /\p{L}/u.test(s) && !/^Xem (thêm|bài)/.test(s));
}

function quoteBook(doc: Page | Post, facts: Map<string, Fact>) {
  return (ids: string[]): Quote[] => ids.flatMap((id) => {
    const f = facts.get(id);
    if (f) return [{ id, source: f.source_title, quote: f.quote, effective: f.effective }];
    const s = doc.sources?.find((x) => x.id === id);
    return s ? s.quotes.map((quote, i) => ({ id: `${doc.slug}.${id}.${i}`, // every post has its own s1
      source: s.title, quote })) : [];
  });
}

/** The sentence list of a page or post; `only` keeps the blocks and fields that are new. */
export function docSentences(doc: Page | Post, facts: Map<string, Fact>, only?: Page | Post): Sentence[] {
  const of = quoteBook(doc, facts);
  const all = [...new Set(citesIn(doc.body))];
  const out: Sentence[] = [];
  for (const k of ["title", "h1", "description"] as const)
    if (!only || only[k] !== doc[k]) out.push({ where: `${doc.slug} ${k}`, text: doc[k], quotes: of(all) });
  const old = new Set(only ? blocks(only.body) : []);
  for (const b of blocks(doc.body)) {
    if (old.has(b)) continue;
    const cites = citesIn(b);
    for (const text of sentences(b)) out.push({ where: doc.slug, text, quotes: of(cites.length ? cites : all) });
  }
  return out;
}

export async function support(ctx: Ctx, items: Sentence[], purpose = "support"): Promise<Verdict[]> {
  const out: Verdict[] = [];
  for (let i = 0; i < items.length; i += 30) {
    const part = items.slice(i, i + 30);
    const quotes = new Map(part.flatMap((s) => s.quotes).map((q) => [q.id, q]));
    const reply = await ask(ctx, {
      model: "claude-sonnet-5-6", purpose, system: SYSTEM, schema: Reply, effort: "low", maxTokens: 12_000,
      input: { today: ctx.today, quotes: [...quotes.values()], sentences: part.map((s, n) => ({ n, text: s.text, quotes: s.quotes.map((q) => q.id) })) },
    });
    part.forEach((s, n) => {
      const v = reply.verdicts.find((x) => x.n === n);
      out.push({ ...s, supported: v?.supported ?? false, reason: v?.reason ?? "no verdict" });
    });
  }
  return out;
}
