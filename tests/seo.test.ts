// The search rules of the plan.
import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { robotsTxt, sitemapEntries, sitemapXml } from "@/lib/feeds";
import { HOME } from "@/lib/home";
import { robotsMeta } from "@/lib/seo";
import { loadSite, readConfig } from "@/lib/site";

const site = loadSite(path.resolve("tests/fixtures/site"), "2026-12-22");

describe("rules", () => {
  it("sets noindex from the switch, and never blocks a crawler", () => {
    expect(robotsMeta({ ...site.config, indexable: false })).toEqual({ index: false });
    expect(robotsMeta({ ...site.config, indexable: true })).toBeUndefined();
    expect(robotsTxt(site)).toContain("Allow: /");
    expect(robotsTxt(site)).not.toContain("Disallow");
  });
  it("moves lastmod with the content, not with a recheck", () => {
    const rechecked = { ...site, timeline: site.timeline.map((f) => ({ ...f, checked: "2030-01-01" })) };
    expect(sitemapXml(rechecked)).toBe(sitemapXml(site));
    const at = Object.fromEntries(sitemapEntries(site).map((e) => [e.path, e.lastmod]));
    for (const p of site.pages.filter((p) => p.slug !== "lo-trinh" && p.slug !== "the-gioi")) expect(at[`/${p.slug}`]).toBe(p.updated);
    expect(at["/bai-viet/bai-mau-my"]).toBe("2026-12-18");
    const newestEvent = [site.pages.find((p) => p.slug === "lo-trinh")?.updated ?? "", ...site.timeline.map((f) => f.published)].sort().at(-1);
    expect(at["/lo-trinh"]).toBe(newestEvent);
  });
  it("keeps the home title and description within the limits", () => {
    expect(HOME.title.length).toBeLessThanOrEqual(60);
    expect(HOME.description.length).toBeGreaterThanOrEqual(70);
    expect(HOME.description.length).toBeLessThanOrEqual(160);
  });
});

const built = existsSync("out/sitemap.xml");
describe.skipIf(!built)(built ? "the built pages" : "the built pages (skipped: run pnpm build first)", () => {
  const files = built ? (readdirSync("out", { recursive: true }) as string[]) : [];
  const pages = files
    .filter((f) => f.endsWith(".html") && !/(^|\/)(404|_not-found)\.html$/.test(f))
    .map((f) => ({ address: f === "index.html" ? "/" : `/${f.slice(0, -5)}`, html: readFileSync(path.join("out", f), "utf8") }));
  const one = (html: string, re: RegExp) => html.match(re)?.[1] ?? "";
  const links = (html: string) => [...html.matchAll(/<(?:a|link|img|script)\b[^>]*?\s(?:href|src)="(\/[^"]*)"/g)].map((m) => m[1].split(/[?#]/)[0]);

  it("has titles of at most 60 characters, all different", () => {
    const titles = pages.map((p) => one(p.html, /<title>([^<]*)<\/title>/));
    for (const t of titles) expect([...t.replace(/&[^;]+;/g, "x")].length, t).toBeLessThanOrEqual(60);
    expect(new Set(titles).size).toBe(titles.length);
  });
  it("has a description on every page, all different", () => {
    const all = pages.map((p) => one(p.html, /<meta name="description" content="([^"]*)"/));
    expect(all.filter((d) => !d)).toEqual([]);
    expect(new Set(all).size).toBe(all.length);
  });
  it("has one h1 per page", () => {
    for (const p of pages) expect(p.html.match(/<h1[\s>]/g)?.length, p.address).toBe(1);
  });
  it("links every page from another page", () => {
    for (const p of pages)
      expect(pages.some((q) => q !== p && links(q.html).includes(p.address)), `nothing links to ${p.address}`).toBe(true);
  });
  it("has no dead internal link", () => {
    const exists = (a: string) => a === "/" || files.includes(a.slice(1)) || files.includes(`${a.slice(1)}.html`);
    for (const p of pages) for (const a of links(p.html)) expect(exists(a), `${p.address} links to ${a}`).toBe(true);
  });
  it("lists in the sitemap exactly the pages that exist", () => {
    const url = readConfig().url;
    const listed = [...readFileSync("out/sitemap.xml", "utf8").matchAll(/<loc>([^<]*)<\/loc>/g)].map((m) => m[1].slice(url.length));
    expect(listed.sort()).toEqual(pages.map((p) => p.address).sort());
  });
  it("points each canonical at its own address, with noindex as the switch says", () => {
    const { url, indexable } = readConfig();
    for (const p of pages) {
      expect(one(p.html, /<link rel="canonical" href="([^"]*)"/).replace(/\/$/, ""), p.address).toBe((url + p.address).replace(/\/$/, ""));
      expect(/<meta name="robots" content="noindex/.test(p.html), p.address).toBe(!indexable);
    }
  });
});
