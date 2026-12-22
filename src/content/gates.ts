// Text gates: plain code, no AI. Used by the build, the tests and the daily job.
import type { Fact, Post, Page, Status } from "./schema";

export interface Problem { gate: string; where: string; detail: string }

/** NFC, one kind of space, quote and dash, so only the words are compared. */
export const normalise = (s: string) =>
  s.normalize("NFC").replace(/[\u200b-\u200d\ufeff\u00ad]/g, "").replace(/[“”„«»]/g, '"').replace(/[‘’]/g, "'")
    .replace(/[‐‑‒–—]/g, "-").replace(/\s+/g, " ").trim();

/** Gate 2. */
export const quoteInPage = (quote: string, pageText: string) =>
  normalise(pageText).toLowerCase().includes(normalise(quote).toLowerCase());

const WORDS: Record<string, string> = {
  một: "1", hai: "2", ba: "3", bốn: "4", năm: "5", sáu: "6", bảy: "7", tám: "8", chín: "9", mười: "10",
  one: "1", two: "2", three: "3", four: "4", five: "5", six: "6", seven: "7", eight: "8", nine: "9", ten: "10",
  eleven: "11", twelve: "12",
  january: "1", february: "2", march: "3", april: "4", may: "5", june: "6", july: "7", august: "8",
  september: "9", october: "10", november: "11", december: "12",
};
const NUM = /\d+(?:[.,]\d+)*/g;

/** The ways one written number can be read: 1.000 is 1000 in Vietnamese and 1 in English. */
function readings(raw: string): string[] {
  const parts = raw.split(/[.,]/);
  const strip = (s: string) => s.replace(/^0+(?=\d)/, "");
  if (parts.length === 1) return [strip(raw)];
  const out: string[] = [];
  if (parts.slice(1).every((p) => p.length === 3)) out.push(strip(parts.join("")));
  const dec = parts.at(-1)!.replace(/0+$/, "");
  const whole = strip(parts.slice(0, -1).join(""));
  if (parts.length === 2 || parts.slice(1, -1).every((p) => p.length === 3)) out.push(dec ? `${whole}.${dec}` : whole);
  return out.length ? out : [raw];
}
export const numbersIn = (s: string) => (s.match(NUM) ?? []).map((raw) => ({ raw, readings: readings(raw) }));

/** 86/NQ-CP, 168/2025/NĐ-CP, 59/2020/QH14 */
const DOC = /\d+(?:\/\d{4})?\/[A-ZĐ]{2,}[A-ZĐ0-9-]*/g;
export const docNumbersIn = (s: string) => s.normalize("NFC").match(DOC) ?? [];

/** Gate 3: numbers in `text` that no cited quote has. A document number may also come from a cited source's title. */
export function unsupportedNumbers(text: string, quotes: string[], titles: string[] = []): string[] {
  const src = normalise(quotes.join(" \n "));
  const docs = new Set(docNumbersIn(src + " " + normalise(titles.join(" "))));
  const have = new Set(numbersIn(src).flatMap((n) => n.readings));
  for (const w of src.toLowerCase().match(/\p{L}+/gu) ?? []) if (WORDS[w]) have.add(WORDS[w]);
  const t = normalise(text);
  const badDocs = docNumbersIn(t).filter((d) => !docs.has(d));
  const rest = t.replace(DOC, " ");
  return [...new Set([...badDocs, ...numbersIn(rest).filter((n) => !n.readings.some((r) => have.has(r))).map((n) => n.raw)])];
}

const HEDGE: Partial<Record<Status, RegExp>> = {
  passed: /chưa có hiệu lực|mới (?:có hiệu lực|áp dụng)|chưa đến ngày|hiệu lực từ|từ (?:ngày )?\d|từ kỳ tính thuế|sẽ /i,
  draft: /dự thảo|đề xuất|chưa|lấy ý kiến|góp ý|dự kiến/i,
  proposed: /đề xuất|chưa|kiến nghị|nghiên cứu|dự kiến|dự thảo/i,
  ordered: /giao|chưa|nhiệm vụ|thời hạn|hạn /i,
};
/** Gate 4: a block that cites something not in force has to say so, and may not claim it applies. */
export function wordedAsLaw(text: string, facts: Fact[]): string[] {
  const out: string[] = [];
  const settled = facts.some((f) => f.status === "in_force");
  for (const f of facts) {
    const need = HEDGE[f.status];
    if (need && !need.test(text)) out.push(`${f.id} is ${f.status}, but the text doesn't say so`);
    if (need && !settled && /(?<!chưa )(?<!chưa có )(?:đã|đang) có hiệu lực|hiện (?:đã )?được (?:miễn|phép)/i.test(text))
      out.push(`${f.id} is ${f.status}, but the text says it applies`);
  }
  return out;
}

const CITE = /\[\[([a-z0-9-]+)\]\]/g;
export const citesIn = (s: string) => [...s.matchAll(CITE)].map((m) => m[1]);
export const stripCites = (s: string) => s.replace(CITE, "");
/** Link targets and list numbers are not claims. */
const visible = (s: string) => stripCites(s).replace(/\]\([^)]*\)/g, "]").replace(/^\s*\d+\.\s/gm, "");

/** Paragraphs, headings, single list items and single table rows. */
export function blocks(body: string): string[] {
  return body.split(/\n\s*\n/).flatMap((b) =>
    /^\s*(?:[-*]|\d+\.)\s/.test(b) ? b.split(/\n(?=\s*(?:[-*]|\d+\.)\s)/) : /^\s*\|/.test(b) ? b.split("\n") : [b],
  ).map((b) => b.trim()).filter(Boolean);
}

const STYLE: [RegExp, string][] = [
  [/—|–(?=\s)/, "em dash"],
  [/(?<![\d.,$])\d+\.\d{1,2}(?=%| triệu| tỷ| nghìn| lần| điểm)|\d,\d{3}(?!\d)/, "number written the English way"],
  [/tốt nhất|số một|hàng đầu|đột phá|bùng nổ|kỷ nguyên/i, "hype word"],
];

/** Gates 3 and 4, unknown citations and style, over one page or post. */
export function checkText(doc: Page | Post, facts: Map<string, Fact>): Problem[] {
  const out: Problem[] = [];
  const add = (gate: string, detail: string) => out.push({ gate, where: doc.slug, detail });
  const sources = new Map((doc.sources ?? []).map((s) => [s.id, s]));
  const evidence = (ids: string[]) => {
    const fs = ids.flatMap((id) => facts.get(id) ?? []);
    const ss = ids.flatMap((id) => sources.get(id) ?? []);
    return { fs, quotes: [...fs.map((f) => f.quote), ...ss.flatMap((s) => s.quotes)], titles: [...fs.map((f) => f.source_title), ...ss.map((s) => s.title)] };
  };
  const all = citesIn(doc.body);
  for (const id of new Set(all)) if (!facts.has(id) && !sources.has(id)) add("citation", `unknown id ${id}`);
  for (const id of sources.keys()) if (!all.includes(id)) add("citation", `source ${id} is never cited`);
  if (!all.length) add("citation", "nothing is cited");

  const whole = evidence(all);
  for (const [k, v] of Object.entries({ title: doc.title, h1: doc.h1, description: doc.description })) {
    for (const n of unsupportedNumbers(v, whole.quotes, whole.titles)) add("numbers", `${k}: ${n}`);
  }
  for (const b of blocks(doc.body)) {
    const heading = /^#{1,6}\s/.test(b);
    const ev = heading ? whole : evidence(citesIn(b));
    for (const n of unsupportedNumbers(visible(b), ev.quotes, ev.titles)) add("numbers", `${n} in "${b.slice(0, 80)}"`);
    if (!heading) for (const p of wordedAsLaw(b, ev.fs)) add("status", `${p}: "${b.slice(0, 80)}"`);
    if (/^#\s/.test(b)) add("style", "the h1 comes from the front matter, start at ##");
  }
  for (const [re, name] of STYLE) {
    const m = `${doc.title}\n${doc.h1}\n${doc.description}\n${stripCites(doc.body)}`.match(re);
    if (m) add("style", `${name}: "${m[0]}"`);
  }
  return out;
}
