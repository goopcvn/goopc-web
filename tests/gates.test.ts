import { describe, expect, it } from "vitest";
import { blocks, checkText, quoteInPage, unsupportedNumbers, wordedAsLaw } from "@/content/gates";
import { loadAllPosts, loadFacts, loadPages, isLive } from "@/content/load";
import type { Fact, Page, Post } from "@/content/schema";

const fact = (o: Partial<Fact>): Fact => ({
  id: "f", claim: "claim claim", value: "v", status: "in_force", source_url: "https://chinhphu.vn/x",
  source_title: "Nghị định 68/2026/NĐ-CP", quote: "doanh thu từ 1 tỷ đồng, thời hạn 03 năm", published: "2026-01-01", checked: "2026-12-22", ...o,
});
const page = (body: string): Page => ({ slug: "p", title: "Tiêu đề đủ dài", h1: "Tiêu đề đủ dài", description: "x".repeat(80), updated: "2026-12-22", related: ["/a", "/b"], body });

describe("numbers", () => {
  it("reads numbers the way each language writes them", () => {
    expect(unsupportedNumbers("55,3 tỷ và 1.000 người", ["55.3 billion, 1,000 people"])).toEqual([]);
    expect(unsupportedNumbers("miễn 3 năm", ["trong ba năm đầu"])).toEqual([]);
    expect(unsupportedNumbers("ngày 05/04/2026", ["5 April 2026"])).toEqual([]);
  });
  it("blocks a changed number", () => {
    expect(unsupportedNumbers("dưới 2 tỷ đồng", ["từ 1 tỷ đồng"])).toEqual(["2"]);
    expect(unsupportedNumbers("thuế 5%", ["thuế 0,5%"])).toEqual(["5"]);
  });
  it("takes a document number only from the quote or the source title", () => {
    expect(unsupportedNumbers("Nghị định 68/2026/NĐ-CP", ["x"], ["Nghị định 68/2026/NĐ-CP"])).toEqual([]);
    expect(unsupportedNumbers("Nghị định 69/2026/NĐ-CP", ["x"], ["Nghị định 68/2026/NĐ-CP"])).toEqual(["69/2026/NĐ-CP"]);
  });
});
describe("quotes", () => {
  it("ignores spacing and Unicode form, not words", () => {
    expect(quoteInPage("doanh nghiệp một người", "các  Doanh\u00a0nghiệp một\nngười".normalize("NFD"))).toBe(true);
    expect(quoteInPage("doanh nghiệp hai người", "doanh nghiệp một người")).toBe(false);
  });
});
describe("status", () => {
  it("blocks a draft worded as law", () => {
    const d = fact({ status: "draft" });
    expect(wordedAsLaw("Người làm một mình không cần trụ sở.", [d])).toHaveLength(1);
    expect(wordedAsLaw("Dự thảo đã có hiệu lực.", [d])).toHaveLength(1);
    expect(wordedAsLaw("Dự thảo cho phép, nhưng chưa có hiệu lực.", [d])).toEqual([]);
  });
});
describe("text", () => {
  const facts = new Map([["f", fact({})]]);
  it("checks each block against its own citations", () => {
    expect(checkText(page("Từ 1 tỷ đồng. [[f]]"), facts)).toEqual([]);
    expect(checkText(page("Từ 1 tỷ đồng. [[f]]\n\nCòn 3 năm."), facts)).toHaveLength(1);
    expect(checkText(page("Sai. [[g]]"), facts).map((p) => p.gate)).toContain("citation");
  });
  it("splits lists and tables into rows", () => expect(blocks("- a\n- b\n\n| x |\n| y |")).toHaveLength(4));
});
it("a post is live only when approved, due and published", () => {
  const p = { slug: "a", approved: "2026-12-22", publish: "2026-12-29" } as Post;
  expect(isLive(p, ["a"], "2026-12-29")).toBe(true);
  expect(isLive(p, ["a"], "2026-12-28")).toBe(false);
  expect(isLive(p, [], "2026-12-29")).toBe(false);
  expect(isLive({ ...p, approved: null }, ["a"], "2026-12-29")).toBe(false);
});
it("every text in the repo passes the gates", () => {
  const facts = loadFacts();
  expect([...loadPages(), ...loadAllPosts()].flatMap((d) => checkText(d, facts))).toEqual([]);
});
