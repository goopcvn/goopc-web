// Markdown to HTML for pages and posts. Raw HTML is escaped: the text is written by AI from pages it read.
import { Marked, type Tokens } from "marked";
import { STATUS_LABEL, type Status } from "@/content/schema";
import { citesIn } from "@/content/gates";
import { escapeXml, slugify } from "./format";
import type { Site } from "./site";
import type { Page, Post } from "@/content/schema";

export interface Ref { n: number; url: string; title: string; status?: Status; kind?: string; scan?: boolean }

export const KIND_LABEL = { official: "Nguồn chính thức", news: "Báo chí", company: "Doanh nghiệp công bố", study: "Nghiên cứu", book: "Sách", essay: "Bài luận" } as const;

/** Numbers sources in the order they are first cited. One address with one status gets one number. */
export function refList(site: Site, doc: Page | Post | undefined, extraFacts: string[] = []) {
  const refs: Ref[] = [];
  const byId = new Map<string, number>();
  const sources = new Map((doc?.sources ?? []).map((s) => [s.id, s]));
  for (const id of [...citesIn(doc?.body ?? ""), ...extraFacts]) {
    if (byId.has(id)) continue;
    const fact = site.facts.get(id);
    const src = sources.get(id);
    if (!fact && !src) throw new Error(`${doc?.slug ?? "timeline"}: unknown citation [[${id}]]`);
    const next: Omit<Ref, "n"> = fact
      ? { url: fact.source_url, title: fact.source_title, status: fact.status }
      : { url: src!.url, title: src!.title, kind: KIND_LABEL[src!.kind] };
    let ref = refs.find((r) => r.url === next.url && r.status === next.status);
    if (!ref) refs.push((ref = { n: refs.length + 1, ...next }));
    if (fact?.pdf_sha256) ref.scan = true;
    byId.set(id, ref.n);
  }
  return { refs, byId };
}

/** The address a link leads to on this site, without #, ? or a trailing slash. Null for another site. */
export function localPath(href: string, siteUrl: string): string | null {
  const rest = href.startsWith(siteUrl) ? href.slice(siteUrl.length) || "/" : href;
  if (!rest.startsWith("/") || rest.startsWith("//")) return null;
  return rest.split(/[?#]/)[0].replace(/(.)\/+$/, "$1");
}

export interface Rendered { html: string; toc: { id: string; text: string }[] }

export function renderMarkdown(site: Site, body: string, byId: Map<string, number>): Rendered {
  const toc: Rendered["toc"] = [];
  const used = new Set<string>(["nguon", "lien-quan"]);
  const marked = new Marked({ gfm: true, async: false });
  marked.use({
    extensions: [{
      name: "cite",
      level: "inline",
      start: (src: string) => src.indexOf("[["),
      tokenizer(src: string) {
        const m = /^(?:\s*\[\[([a-z0-9-]+)\]\])+/.exec(src);
        if (m) return { type: "cite", raw: m[0], ids: [...m[0].matchAll(/\[\[([a-z0-9-]+)\]\]/g)].map((x) => x[1]) };
      },
      renderer(token) {
        const ns = [...new Set((token.ids as string[]).map((id) => {
          const n = byId.get(id);
          if (!n) throw new Error(`unknown citation [[${id}]]`);
          return n;
        }))].sort((a, b) => a - b);
        return `<sup class="cite">${ns.map((n) => `<a href="#nguon-${n}" aria-label="Nguồn ${n}">${n}</a>`).join("")}</sup>`;
      },
    }],
    renderer: {
      html({ text }: Tokens.HTML | Tokens.Tag) { return escapeXml(text); },
      image({ text }: Tokens.Image) { return escapeXml(text); },
      link({ href, tokens }: Tokens.Link) {
        const text = this.parser.parseInline(tokens);
        const local = localPath(href, site.config.url);
        if (local !== null) {
          if (!site.paths.has(local)) return text;
          const hash = href.includes("#") ? href.slice(href.indexOf("#")) : "";
          return `<a href="${escapeXml(local + hash)}">${text}</a>`;
        }
        if (!/^(https?:|mailto:|#)/.test(href)) return text;
        return `<a href="${escapeXml(href)}"${href.startsWith("#") ? "" : ' rel="noopener"'}>${text}</a>`;
      },
      heading({ tokens, depth, text }: Tokens.Heading) {
        const plain = text.replace(/\[\[[a-z0-9-]+\]\]/g, "").replace(/\[([^\]]*)\]\([^)]*\)|[*_`]/g, "$1").trim();
        let id = slugify(plain) || "muc";
        while (used.has(id)) id += "-2";
        used.add(id);
        const level = Math.max(2, depth);
        if (level === 2) toc.push({ id, text: plain });
        return `<h${level} id="${id}">${this.parser.parseInline(tokens)}</h${level}>\n`;
      },
      // Each cell carries its column name, so a phone can stack a row into a card.
      table({ header, rows }: Tokens.Table) {
        const names = header.map((c) => escapeXml(c.text.replace(/\[\[[a-z0-9-]+\]\]/g, "").replace(/\[([^\]]*)\]\([^)]*\)|[*_`]/g, "$1").trim()));
        const head = header.map((c) => `<th scope="col">${this.parser.parseInline(c.tokens)}</th>`).join("");
        const lines = rows.map((r) => `<tr>${r.map((c, i) => `<td data-label="${names[i]}"><span>${this.parser.parseInline(c.tokens)}</span></td>`).join("")}</tr>`).join("");
        return `<div class="table-wrap"><table><thead><tr>${head}</tr></thead><tbody>${lines}</tbody></table></div>\n`;
      },
    },
  });
  // A number sits against the word it supports.
  return { html: marked.parse(body.replace(/(?<=\S)[ \t]+(?=\[\[[a-z0-9-]+\]\])/g, "")) as string, toc };
}

/** What stands before the first h2, and the rest: the timeline and the post list go between. */
export function splitLead(body: string): [string, string] {
  const i = body.search(/^##\s/m);
  return i < 0 ? [body, ""] : [body.slice(0, i), body.slice(i)];
}

export const wordCount = (s: string) => s.split(/\s+/).filter((w) => /\p{L}|\d/u.test(w)).length;
/** "Có hiệu lực từ 01/01/2026" already says the status; "Hạn 2027" doesn't. */
export const saysStatus = (dateLabel: string, status: Status) =>
  dateLabel.toLowerCase().includes(STATUS_LABEL[status].toLowerCase().replace(/^đang /, ""));
