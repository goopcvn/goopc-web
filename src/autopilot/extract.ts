// Plain code that decides what is new on a page. It decides the AI bill: dates, view counts,
// related links and menus must not look like a change.
import { createHash } from "node:crypto";
import * as cheerio from "cheerio";
import { normalise } from "@/content/gates";

const short = (s: string) => createHash("sha256").update(s).digest("hex").slice(0, 10);
const NOISE = /(^|[-_\s])(related|relate|comments?|share|social|sidebar|breadcrumbs?|menu|footer|header|banner|advert\w*|ads|popup|tags?|recommend\w*|newest|latest|most-?read|hot|tin-?lien-?quan|tin-?khac|other-?news|box-?tin|cungchuyenmuc|tinlienquan)($|[-_\s])/i;
const MAIN = "[itemprop=articleBody],article,.detail-content,.article-content,.entry-content,.content-detail,.fck_detail,main";

/** The sentences and rows of the page's own text. */
export function mainBlocks(html: string): string[] {
  const $ = cheerio.load(html);
  $("script,style,noscript,svg,iframe,nav,header,footer,aside,template,select,button").remove();
  const all = $("body").text().length;
  // Only the smaller part of a page can be noise: some sites wrap everything in such a class.
  $("body [class], body [id]").each((_, el) => {
    const e = $(el);
    if (NOISE.test(`${e.attr("class") ?? ""} ${e.attr("id") ?? ""}`) && e.text().length < all / 2) e.remove();
  });
  // Lists of links are navigation, however long their titles are.
  $("li,p,div,h2,h3,h4,td").each((_, el) => {
    const e = $(el);
    if (e.find("p,div,li,table").length) return;
    const text = e.text().trim().length;
    if (text && e.find("a").text().trim().length > text * 0.6) e.remove();
  });
  $("p,div,li,tr,h1,h2,h3,h4,h5,h6,br,section,article,table").after("\n");
  $("td,th").after(" ");
  let main = $("body");
  let size = 0;
  $(MAIN).each((_, el) => {
    const n = $(el).text().trim().length;
    if (n >= 500 && n > size) { size = n; main = $(el) as typeof main; }
  });
  return [...new Set(main.text().split("\n").map((l) => normalise(l))
    .filter((l) => l.length >= 40 || (l.length >= 8 && /%|tỷ|triệu|đồng/.test(l))))];
}

/** Without what changes by itself. */
const steady = (b: string) =>
  b.replace(/\d{1,2}[/-]\d{1,2}[/-]\d{4}\s*,?\s*(\d{1,2}[:h]\d{2}(\s*(GMT\s*\+\s*7|AM|PM|SA|CH))?)?/gi, "")
    .replace(/\d[\d.,]*\s*(lượt xem|lượt đọc|bình luận|lượt thích|views)/gi, "").replace(/\s+/g, " ").trim().toLowerCase();

export function fingerprint(blocks: string[]) {
  const each = blocks.map((b) => short(steady(b)));
  return { hash: short([...each].sort().join()), each };
}
/** Blocks never seen on this page before. */
export function newBlocks(blocks: string[], seen: string[]): string[] {
  const old = new Set(seen);
  const { each } = fingerprint(blocks);
  return blocks.filter((_, i) => !old.has(each[i]));
}

export interface Link { url: string; text: string }
/** Links of a listing page or an RSS feed, resolved against its address. */
export function links(body: string, base: string): Link[] {
  const xml = /^\s*(<\?xml|<rss|<feed)/i.test(body);
  const $ = cheerio.load(body, { xml });
  const out = new Map<string, string>();
  const add = (href: string | undefined, text: string) => {
    if (!href?.trim()) return;
    try {
      const u = new URL(href.trim(), base);
      u.hash = "";
      if (!/^https?:$/.test(u.protocol) || u.href === base) return;
      out.set(u.href, normalise(`${out.get(u.href) ?? ""} ${text}`));
    } catch { /* not an address */ }
  };
  if (xml) $("item,entry").each((_, el) => {
    const e = $(el);
    add(e.children("link").text() || e.children("link").attr("href"), `${e.children("title").text()} ${e.children("description,summary").text().replace(/<[^>]*>/g, " ")}`);
  });
  else $("a[href]").each((_, el) => add($(el).attr("href"), `${$(el).text()} ${$(el).attr("title") ?? ""}`));
  return [...out].map(([url, text]) => ({ url, text }));
}
export const matches = (text: string, keywords: string[]) => {
  const t = normalise(text).toLowerCase();
  return keywords.some((k) => t.includes(normalise(k).toLowerCase()));
};
