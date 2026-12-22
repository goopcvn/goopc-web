// The site's own rules, first on the fixture content, then on the built out/ folder.
import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { loadAllPosts, vnToday } from "@/content/load";
import { coverSvg } from "@/lib/cover";
import { blogRss, sitemapEntries } from "@/lib/feeds";
import { localPath, refList, renderMarkdown, saysStatus } from "@/lib/markdown";
import type { Status } from "@/content/schema";
import { counts, loadSite, postPath, relatedPosts, type Entry } from "@/lib/site";

const FIXTURE = path.resolve("tests/fixtures/site");
const site = loadSite(FIXTURE, "2026-12-22");
const HIDDEN = ["bai-chua-duyet", "bai-chua-toi-ngay", "bai-chua-dang"];

describe("what is live", () => {
  it("leaves out unapproved, not yet due and unpublished posts", () => {
    expect(site.posts.map((p) => p.slug).sort()).toEqual(["bai-mau-my", "bai-mau-solopreneur", "bai-mau-trung-quoc", "bai-mau-voi-ai"]);
    const everywhere = [blogRss(site), JSON.stringify(sitemapEntries(site)), [...site.paths].join(" "),
      JSON.stringify(site.posts.map((p) => relatedPosts(p, site.posts).map((r) => r.slug)))].join(" ");
    for (const slug of HIDDEN) expect(everywhere).not.toContain(slug);
  });
  it("puts the same topic first among 3 related posts", () => {
    const post = site.posts.find((p) => p.slug === "bai-mau-solopreneur")!;
    const related = relatedPosts(post, site.posts);
    expect(related).toHaveLength(3);
    expect(related[0].slug).toBe("bai-mau-voi-ai");
  });
  it("counts the circles from the facts: passed is not in force yet", () => {
    const of = (...s: Status[]) => s.map((status) => ({ status }) as Entry);
    expect(counts(of("in_force", "in_force", "passed", "ordered", "draft", "proposed"))).toEqual({ inForce: 2, notYet: 4 });
  });
});

describe("text", () => {
  const render = (body: string) => renderMarkdown(site, body, new Map([["a-fact", 1]])).html;
  it("shows a link to what isn't live as plain text", () => {
    expect(render("[bài](/bai-viet/bai-chua-duyet) [trang](/khong-co)")).toBe("<p>bài trang</p>\n");
    expect(render("[lộ trình](https://goopc.vn/lo-trinh#a-fact)")).toContain('href="/lo-trinh#a-fact"');
  });
  it("lets no markup or script address through", () => {
    expect(render("<script>x()</script>\n\n<img src=x onerror=x()>")).not.toMatch(/<(script|img)/);
    expect(render("[a](javascript:x)")).toBe("<p>a</p>\n");
    expect(localPath("//other.example/x", site.config.url)).toBeNull();
  });
  it("numbers sources and refuses an unknown id", () => {
    expect(render("Câu.[[a-fact]]")).toContain('href="#nguon-1"');
    const scanned = [...site.facts.values()].find((f) => f.pdf_sha256);
    if (scanned) expect(refList(site, undefined, [scanned.id]).refs[0].scan).toBe(true);
    expect(() => refList(site, undefined, ["khong-co"])).toThrow(/unknown citation/);
  });
  it("doesn't repeat a status the date already says", () => {
    expect(saysStatus("Có hiệu lực từ 01/01/2026", "in_force")).toBe(true);
    expect(saysStatus("Hạn 2027", "ordered")).toBe(false);
  });
});

it("draws the same cover for the same post and another for another", () => {
  expect(coverSvg("a-post")).toBe(coverSvg("a-post"));
  const all = loadAllPosts(FIXTURE).map((p) => coverSvg(p.slug));
  expect(new Set(all).size).toBe(all.length);
});

const built = existsSync("out/index.html") && existsSync(".next/content-root");
describe.skipIf(!built)(built ? "the built out/" : "the built out/ (skipped: run pnpm build first)", () => {
  const root = built ? readFileSync(".next/content-root", "utf8") : ".";
  const files = built ? (readdirSync("out", { recursive: true }) as string[]) : [];
  const texts = files.filter((f) => /\.(html|xml|json|txt)$/.test(f)).map((f) => [f, readFileSync(path.join("out", f), "utf8")]);
  it("has no trace of a post that isn't live", () => {
    const live = new Set(loadSite(root, vnToday()).posts.map((p) => p.slug));
    for (const p of loadAllPosts(root).filter((p) => !live.has(p.slug))) {
      expect(files).not.toContain(`bai-viet/${p.slug}.html`);
      expect(files).not.toContain(`share/${p.slug}.png`);
      for (const [file, text] of texts) {
        expect(text.includes(postPath(p.slug)), `${p.slug} in out/${file}`).toBe(false);
        expect(text.includes(p.h1), `title of ${p.slug} in out/${file}`).toBe(false);
      }
    }
  });
  it("carries no review page and no stand-in", () => {
    expect(files.filter((f) => /(^|\/)(review|__none__)/.test(f))).toEqual([]);
    for (const [file, text] of texts) expect(text.includes("__review"), file).toBe(false);
  });
});
