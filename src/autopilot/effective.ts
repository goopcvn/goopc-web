// A passed law comes into effect on its day: plain code turns the fact to in_force, and the pages that
// show it are reworded through the same gates. Nothing flips unless all of it passes.
import { z } from "zod";
import { citesIn, unsupportedNumbers } from "@/content/gates";
import { loadFacts } from "@/content/load";
import { Fact } from "@/content/schema";
import { ask, NoAnswer } from "./ai";
import { BudgetError } from "./budget";
import { checkDocs, checkFact, unsafeText, vnDay } from "./check";
import { type Ctx, isOn } from "./ctx";
import { edit, Edits, saveDocs } from "./edit";
import { loadDocs, type Writer } from "./docs";
import { block, load } from "./state";
import { docSentences, type Sentence, support } from "./support";

export const Flip = z.strictObject({
  claims: z.array(z.strictObject({ id: z.string(), claim: z.string(), value: z.string(), timeline_title: z.string() })),
  edits: Edits,
  heading: z.string(),
  summary: z.string(),
});

const SYSTEM = `Laws a Vietnamese site calls "not yet in force" came into effect today or earlier. You get those facts, already marked in force, and the pages that cite them.
Reword only what says or implies they are not in force yet: in the pages (find is copied exactly from the body and occurs once), and in a fact's claim, value or timeline title (claims: only those that change; empty string keeps a field). Keep every [[fact-id]] citation. Add no number or date that the cited quote does not have. Natural Vietnamese, no em dash, no links to other websites, no HTML.
heading and summary: for the public change log, a short Vietnamese title and one sentence.`;

/** Words that are wrong once a law applies. */
const STALE = /chưa có hiệu lực|chưa đến ngày|chưa áp dụng|chưa được áp dụng/i;

export const dueFacts = (ctx: Ctx) => [...loadFacts(ctx.root).values()].filter((f) => f.status === "passed" && f.effective! <= ctx.today);

export interface Flipped { key: string; pages: string[]; heading: string; summary: string }

export async function comeIntoEffect(ctx: Ctx, files: Writer, notes: string[]): Promise<Flipped | null> {
  const due = dueFacts(ctx);
  if (!due.length) return null;
  const ids = due.map((f) => f.id);
  const key = `effective:${ids.join(",")}`;
  const waits = (why: string) => { notes.push(`${ids.join(", ")} came into effect and still say otherwise: ${why}`); return null; };
  if (!isOn(ctx)) return waits("AUTOPILOT is off");
  if ((load(ctx, "blocked").find((b) => b.key === key)?.tries ?? 0) >= 2) return waits("blocked twice, see state/blocked.json");
  const fail = (why: string) => { block(ctx, key, "content/facts", why); return waits(why); };

  const facts = loadFacts(ctx.root);
  const next = new Map(facts);
  for (const f of due)
    next.set(f.id, { ...f, status: "in_force", ...(f.timeline ? { timeline: { ...f.timeline, date_label: `Có hiệu lực từ ${vnDay(f.effective!)}` } } : {}) });
  const docs = loadDocs(ctx);
  const cite = (body: string) => ids.some((id) => body.includes(`[[${id}]]`));
  const citing = docs.filter((d) => cite(d.body));
  try {
    const needsWords = citing.length > 0 || due.some((f) => STALE.test(`${f.claim} ${f.value} ${f.timeline?.title ?? ""}`));
    const p = needsWords
      ? await ask(ctx, {
        model: "claude-sonnet-5-6", purpose: "effective date", system: SYSTEM, schema: Flip, effort: "medium", maxTokens: 16_000,
        input: { today: ctx.today, facts: ids.map((id) => next.get(id)), pages: citing.map((d) => ({ slug: d.slug, title: d.title, h1: d.h1, description: d.description, body: d.body })) },
      })
      : { claims: [], edits: [], heading: "Quy định bắt đầu có hiệu lực", summary: due.map((f) => f.claim).join(". ") };

    const problems: string[] = [];
    for (const c of p.claims) {
      const old = facts.get(c.id);
      const now = next.get(c.id);
      if (!old || !now || !ids.includes(c.id)) { problems.push(`${c.id}: not one of the facts in effect`); continue; }
      const parsed = Fact.safeParse({ ...now, claim: c.claim || now.claim, value: c.value || now.value, ...(now.timeline ? { timeline: { ...now.timeline, title: c.timeline_title || now.timeline.title } } : {}) });
      if (!parsed.success) { problems.push(`${c.id}: ${parsed.error.message.slice(0, 200)}`); continue; }
      next.set(c.id, parsed.data);
      // The date label was written by code; the source was read before, so gate 2 is the weekly recheck's.
      problems.push(...checkFact(parsed.data, { ...old, timeline: parsed.data.timeline && { ...parsed.data.timeline, title: old.timeline?.title ?? "" } }, parsed.data.quote));
    }
    const edits = edit(docs, p.edits, ctx.today);
    problems.push(...edits.problems);
    const nextDocs = docs.map((d) => edits.out.find((e) => e.old.path === d.path)?.next ?? d);
    const affected = nextDocs.filter((d) => cite(d.body) || edits.out.some((e) => e.next === d));
    problems.push(...checkDocs(affected, next));
    for (const d of affected)
      for (const b of d.body.split(/\n\s*\n|\n(?=\s*(?:[-*|]|\d+\.)\s)/))
        if (STALE.test(b) && citesIn(b).some((id) => ids.includes(id)) && !citesIn(b).some((id) => ["passed", "proposed", "draft"].includes(next.get(id)?.status ?? "")))
          problems.push(`${d.slug}: still says it is not in force: "${b.slice(0, 80)}"`);
    for (const f of ids.map((id) => next.get(id)!))
      if (STALE.test(`${f.claim} ${f.value} ${f.timeline?.title ?? ""}`)) problems.push(`${f.id}: the fact still says it is not in force`);
    const log = `${p.heading}\n${p.summary}`;
    const behind = ids.map((id) => next.get(id)!);
    for (const n of unsupportedNumbers(log, [...behind.map((f) => f.quote), ...behind.map((f) => vnDay(f.effective!))], behind.map((f) => f.source_title))) problems.push(`change log: ${n} is not in a quote`);
    problems.push(...unsafeText(log));
    if (problems.length) return fail(problems.join("; "));

    if (needsWords) {
      const items: Sentence[] = [
        ...behind.map((f) => ({ where: f.id, text: `${f.claim} (${f.value}; đang có hiệu lực)`, quotes: [{ id: f.id, source: f.source_title, quote: f.quote, effective: f.effective }] })),
        ...edits.out.flatMap((e) => docSentences(e.next, next, e.old)),
      ];
      const bad = (await support(ctx, items, "support effective date")).filter((v) => !v.supported);
      if (bad.length) return fail(bad.map((v) => `unsupported (${v.where}): "${v.text.slice(0, 90)}" ${v.reason}`).join("; "));
    }
    for (const f of behind) files.write(`content/facts/${f.id}.json`, JSON.stringify(f, null, 2) + "\n");
    saveDocs(ctx, files, edits.out, affected);
    return { key, pages: affected.map((d) => d.address), heading: p.heading, summary: p.summary };
  } catch (e) {
    if (e instanceof BudgetError) return waits(e.message);
    if (e instanceof NoAnswer) return fail(e.message);
    throw e;
  }
}
