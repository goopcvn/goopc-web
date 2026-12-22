// Pages and posts as the jobs change them: the file's own text is edited, so nothing else moves.
import { rmSync } from "node:fs";
import { loadAllPosts, loadPages } from "@/content/load";
import type { Page, Post } from "@/content/schema";
import { type Ctx, file, readText, writeText } from "./ctx";

export type Doc = (Page | Post) & { path: string; address: string };
export const loadDocs = (ctx: Ctx): Doc[] => [
  ...loadPages(ctx.root).map((d) => ({ ...d, path: `content/pages/${d.slug}.md`, address: `/${d.slug}` })),
  ...loadAllPosts(ctx.root).map((d) => ({ ...d, path: `content/posts/${d.slug}.md`, address: `/bai-viet/${d.slug}` })),
];
export const isPage = (d: Doc) => d.path.startsWith("content/pages/");

export interface Fields { title?: string; h1?: string; description?: string; updated?: string; body?: string }

/** Rewrites the named front-matter lines and the body of a Markdown file. */
export function rewrite(source: string, f: Fields): string {
  const m = source.match(/^---\n([\s\S]*?)\n---\n?([\s\S]*)$/);
  if (!m) throw new Error("no front matter");
  let head = m[1];
  const body = m[2];
  for (const key of ["title", "h1", "description", "updated"] as const) {
    if (f[key] === undefined) continue;
    const line = `${key}: ${key === "updated" ? f[key] : JSON.stringify(f[key])}`;
    // The key's line and any indented lines that continue it.
    const re = new RegExp(`^${key}:.*(\\n[ \\t]+.*)*`, "m");
    head = re.test(head) ? head.replace(re, () => line) : `${head}\n${line}`;
  }
  return `---\n${head}\n---\n${f.body === undefined ? body : `\n${f.body.trim()}\n`}`;
}

/** Keeps what a file held before the first write, to put it all back. */
export function writer(ctx: Ctx) {
  const before = new Map<string, string | null>();
  return {
    write(p: string, s: string) {
      if (!before.has(p)) before.set(p, readText(ctx, p));
      writeText(ctx, p, s);
    },
    changed: () => [...before.keys()],
    restore() {
      for (const [p, s] of before) s === null ? rmSync(file(ctx, p), { force: true }) : writeText(ctx, p, s);
      before.clear();
    },
  };
}
export type Writer = ReturnType<typeof writer>;
