import { readdirSync, readFileSync, existsSync } from "node:fs";
import path from "node:path";
import matter from "gray-matter";
import { Fact, PageMeta, PostMeta, Slug, type Page, type Post } from "./schema";

const ROOT = process.cwd();
const list = (dir: string, ext: string) =>
  existsSync(dir) ? readdirSync(dir).filter((f) => f.endsWith(ext)).sort() : [];

// YAML turns 2026-12-22 into a Date; the schema wants the text.
const plain = (v: unknown): unknown =>
  v instanceof Date ? v.toISOString().slice(0, 10)
  : Array.isArray(v) ? v.map(plain)
  : v && typeof v === "object" ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, plain(x)]))
  : v;

function parse<T>(file: string, schema: { parse(v: unknown): T }, v: unknown): T {
  try { return schema.parse(v); } catch (e) { throw new Error(`${file}: ${(e as Error).message}`); }
}

export function loadFacts(root = ROOT): Map<string, Fact> {
  const dir = path.join(root, "content/facts");
  return new Map(list(dir, ".json").map((f) => {
    const fact = parse(f, Fact, JSON.parse(readFileSync(path.join(dir, f), "utf8")));
    if (`${fact.id}.json` !== f) throw new Error(`${f}: id is ${fact.id}`);
    return [fact.id, fact];
  }));
}

function loadMd<T>(root: string, sub: string, schema: { parse(v: unknown): T }) {
  const dir = path.join(root, "content", sub);
  return list(dir, ".md").map((f) => {
    // An options object keeps gray-matter from returning its cached (shared) result.
    const { data, content } = matter(readFileSync(path.join(dir, f), "utf8"), {});
    return { ...parse(f, schema, plain(data)), slug: Slug.parse(f.slice(0, -3)), body: content.trim() };
  });
}
export const loadPages = (root = ROOT): Page[] => loadMd(root, "pages", PageMeta);
/** Every post, published or not. The site must use livePosts(). */
export const loadAllPosts = (root = ROOT): Post[] => loadMd(root, "posts", PostMeta);

export const vnToday = (now = new Date()) =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Ho_Chi_Minh" }).format(now);

/** Slugs the daily job has published. A post is live only when it is listed there AND approved AND due. */
export function publishedSlugs(root = ROOT): string[] {
  const f = path.join(root, "state/published.json");
  return existsSync(f) ? JSON.parse(readFileSync(f, "utf8")) : [];
}
export const isLive = (p: Post, published: string[], today = vnToday()) =>
  Boolean(p.approved) && p.publish <= today && published.includes(p.slug);

export const livePosts = (root = ROOT, today = vnToday()): Post[] => {
  const pub = publishedSlugs(root);
  return loadAllPosts(root).filter((p) => isLive(p, pub, today))
    .sort((a, b) => b.publish.localeCompare(a.publish) || a.slug.localeCompare(b.slug));
};
