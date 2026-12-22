// Everything the site shows, read from one root folder. Posts come only from livePosts().
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { livePosts, loadFacts, loadPages, vnToday } from "@/content/load";
import type { Fact, Page, Post, Status } from "@/content/schema";
import { staticPages } from "./static-pages";

/** Decree 147/2024/NĐ-CP, article 24.9.a: who runs the site, who answers for the content, how to reach them. */
export interface Operator { name: string; responsible: string; address: string; phone: string }
export const operatorLine = (o: Operator) =>
  `Đơn vị quản lý trang: ${o.name}. Người chịu trách nhiệm quản lý nội dung: ${o.responsible}. Địa chỉ: ${o.address}. Điện thoại: ${o.phone}.`;
export interface SiteConfig { url: string; name: string; indexable: boolean; email: string | null; repo: string; analytics?: string | null; /** GA4 measurement ID. It sets cookies: the privacy page follows this value. */ ga4?: string | null; operator?: Operator | null }
export interface Change { date: string; title: string; detail: string; paths: string[]; source_url?: string | null }
export type Entry = Fact & { timeline: NonNullable<Fact["timeline"]> };

export interface Site {
  config: SiteConfig;
  facts: Map<string, Fact>;
  pages: Page[];
  posts: Post[];
  changes: Change[];
  timeline: Entry[];
  /** Every address that exists: links to anything else are shown as plain text. */
  paths: Set<string>;
}

/** Pages that exist with or without a file in content/pages. */
export const FIXED = ["/", "/lo-trinh", "/the-gioi", "/bai-viet", "/bai-viet/chu-de/lam-mot-minh", "/thay-doi"] as const;
export const FEEDS = ["/lo-trinh.json", "/lo-trinh.xml", "/thay-doi.xml", "/bai-viet/rss.xml"] as const;
export const postPath = (slug: string) => `/bai-viet/${slug}`;

/** A fixture folder can stand in for the repo: CONTENT_ROOT=tests/fixtures/site pnpm build */
export const contentRoot = () => path.resolve(/* turbopackIgnore: true */ process.cwd(), process.env.CONTENT_ROOT ?? ".");
export const readConfig = (): SiteConfig => {
  const c = JSON.parse(readFileSync(path.join(/* turbopackIgnore: true */ process.cwd(), "config/site.json"), "utf8")) as SiteConfig;
  return { ...c, url: c.url.replace(/\/+$/, "") };
};

export function loadSite(root = contentRoot(), today = vnToday()): Site {
  const config = readConfig();
  const facts = loadFacts(root);
  const written = loadPages(root);
  const pages = [...written, ...staticPages(config).filter((s) => !written.some((p) => p.slug === s.slug))];
  const posts = livePosts(root, today);
  const changesFile = path.join(root, "state/changes.json");
  const changes: Change[] = existsSync(changesFile) ? JSON.parse(readFileSync(changesFile, "utf8")) : [];
  const timeline = [...facts.values()]
    .filter((f): f is Entry => Boolean(f.timeline))
    .sort((a, b) => a.timeline.date.localeCompare(b.timeline.date) || a.id.localeCompare(b.id));
  const paths = new Set<string>([...FIXED, ...FEEDS, ...pages.map((p) => `/${p.slug}`), ...posts.map((p) => postPath(p.slug))]);
  return { config, facts, pages, posts, changes: [...changes].sort((a, b) => b.date.localeCompare(a.date)), timeline, paths };
}

let cached: Site | undefined;
export const getSite = () => (cached ??= loadSite());

export const pageBySlug = (site: Site, slug: string) => site.pages.find((p) => p.slug === slug);

/** The two circles: what is in force, and what is not (yet). */
export function counts(timeline: Entry[]) {
  const n = (s: Status[]) => timeline.filter((e) => s.includes(e.status)).length;
  return { inForce: n(["in_force"]), notYet: n(["passed", "ordered", "draft", "proposed"]) };
}

/** Same topic first, then the newest. */
export const relatedPosts = (post: Post, posts: Post[], n = 3) =>
  posts.filter((p) => p.slug !== post.slug)
    .sort((a, b) => Number(b.topic === post.topic) - Number(a.topic === post.topic) || b.publish.localeCompare(a.publish) || a.slug.localeCompare(b.slug))
    .slice(0, n);

const SHORT: Record<string, string> = {
  "/": "Trang chủ",
  "/lo-trinh": "Lộ trình",
  "/the-gioi": "Thế giới",
  "/bai-viet": "Blog",
  "/bai-viet/chu-de/lam-mot-minh": "Làm một mình",
  "/thay-doi": "Thay đổi",
  "/gioi-thieu": "Giới thiệu",
  "/cach-lam-viec": "Cách làm việc",
  "/quyen-rieng-tu": "Quyền riêng tư",
  "/doanh-nghiep-mot-nguoi-la-gi": "Doanh nghiệp một người là gì?",
  "/dang-ky-doanh-nghiep-mot-nguoi": "Đăng ký khi chỉ có một mình",
  "/ho-kinh-doanh-hay-cong-ty": "Hộ kinh doanh hay công ty?",
  "/thue-doanh-nghiep-mot-nguoi": "Thuế cho người làm một mình",
  "/1-trieu-doanh-nghiep-mot-nguoi": "Con số 1 triệu từ đâu ra?",
  "/freelancer-co-phai-dang-ky-kinh-doanh": "Freelancer có phải đăng ký?",
  "/thue-freelancer": "Thuế của freelancer",
  "/ho-kinh-doanh-len-doanh-nghiep": "Hộ kinh doanh lên doanh nghiệp",
};
export function label(site: Site, address: string): string {
  if (SHORT[address]) return SHORT[address];
  const post = site.posts.find((p) => postPath(p.slug) === address);
  return post?.h1 ?? pageBySlug(site, address.slice(1))?.h1 ?? address;
}

const OWN_COLUMN = new Set<string>([...FIXED, "/gioi-thieu", "/cach-lam-viec", "/quyen-rieng-tu"]);
/** The question pages that exist, in the order of the names above, then any new one. */
export function questionPages(site: Site): string[] {
  const all = site.pages.map((p) => `/${p.slug}`).filter((a) => !OWN_COLUMN.has(a));
  const order = Object.keys(SHORT);
  const rank = (a: string) => (order.indexOf(a) + 1) || order.length + 1;
  return all.sort((a, b) => rank(a) - rank(b) || a.localeCompare(b));
}

const NAV: [string, string][] = [
  ["/lo-trinh", "Lộ trình"],
  ["/dang-ky-doanh-nghiep-mot-nguoi", "Đăng ký"],
  ["/thue-doanh-nghiep-mot-nguoi", "Thuế"],
  ["/the-gioi", "Thế giới"],
  ["/bai-viet", "Blog"],
  ["/thay-doi", "Thay đổi"],
];
export const navLinks = (site: Site) => NAV.filter(([href]) => site.paths.has(href));
