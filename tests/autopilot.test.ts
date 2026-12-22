import { describe, expect, it } from "vitest";
import { ask, NoAnswer } from "@/autopilot/ai";
import { BudgetError, costOf } from "@/autopilot/budget";
import { allowedSource, unsafeText } from "@/autopilot/check";
import { daily, Sorted } from "@/autopilot/daily";
import { discover } from "@/autopilot/discover";
import { rewrite, writer } from "@/autopilot/docs";
import { fingerprint, links, mainBlocks } from "@/autopilot/extract";
import { searchConsole, type Query } from "@/autopilot/gsc";
import { quiet } from "@/autopilot/issues";
import { makeReader } from "@/autopilot/read";
import { review } from "@/autopilot/review";
import { candidates, measure, searchLoop } from "@/autopilot/seo";
import { ship } from "@/autopilot/ship";
import { weekly } from "@/autopilot/weekly";
import type { Fact } from "@/content/schema";
import { addDays } from "@/autopilot/ctx";
import { FACT, fixture, LAW, NEWS, page, post, QUOTE, world, type World } from "./autopilot.helpers";

const law = fixture("law.html");
const NEW_QUOTE = "Hộ kinh doanh có doanh thu năm từ 2 tỷ đồng trở xuống không phải nộp thuế.";
const changedLaw = law.replace(QUOTE, NEW_QUOTE);
const proposal = (fact: Partial<Fact> = {}, replace = "Doanh thu từ 2 tỷ đồng trở xuống thì không phải nộp thuế. [[nguong-thue]]") => ({
  facts: [{ id: "nguong-thue", claim: "Hộ kinh doanh doanh thu từ 2 tỷ đồng trở xuống không phải nộp thuế.", value: "2 tỷ đồng", status: "in_force", source_title: FACT.source_title, quote: NEW_QUOTE, published: "2026-12-20", effective: "", timeline: null, ...fact }],
  edits: [{ slug: "thue", title: "", h1: "", description: "", replace: [{ find: "Doanh thu từ 1 tỷ đồng trở xuống thì không phải nộp thuế. [[nguong-thue]]", with: replace }] }],
  heading: "Đổi ngưỡng thuế", summary: "Ngưỡng doanh thu không phải nộp thuế là 2 tỷ đồng.",
});

/** A repo that has already read the law once, and then the law changes. */
async function changedWorld(html = changedLaw): Promise<World> {
  const w = world("2026-12-22");
  await daily(w.ctx);
  w.ctx.today = "2026-12-23";
  w.pages.law = html;
  w.replies.sort = { relevant: true, facts: ["nguong-thue"], reason: "threshold" };
  w.replies.propose = proposal();
  return w;
}
const untouched = (w: World) => {
  expect(w.json("content/facts/nguong-thue.json")).toEqual(FACT);
  expect(w.read("content/pages/thue.md")).toContain("từ 1 tỷ đồng");
  expect(w.json(".cache/run.json").deploy).toBe(false);
};

describe("what counts as a change", () => {
  it("ignores dates, view counts, related links and menus", () => {
    const noisy = law.replace("22/12/2026, 08:00", "23/12/2026, 17:45").replace("1.234 lượt xem", "9.999 lượt xem").replace("Tin liên quan số một", "Một tin hoàn toàn mới").replace("Bản quyền", "Liên hệ");
    expect(fingerprint(mainBlocks(noisy)).hash).toBe(fingerprint(mainBlocks(law)).hash);
    expect(fingerprint(mainBlocks(changedLaw)).hash).not.toBe(fingerprint(mainBlocks(law)).hash);
    expect(mainBlocks(law)).toContain(QUOTE);
  });
  it("reads feeds and listing pages", () => {
    const rss = `<?xml version="1.0"?><rss><channel><item><title>Hộ kinh doanh</title><link>https://tuoitre.vn/x#c</link><description><![CDATA[<b>mới</b>]]></description></item></channel></rss>`;
    expect(links(rss, "https://tuoitre.vn/rss")).toEqual([{ url: "https://tuoitre.vn/x", text: "Hộ kinh doanh mới" }]);
    expect(links('<a href="/y" title="T">a</a>', "https://baochinhphu.vn/tin")[0]).toEqual({ url: "https://baochinhphu.vn/y", text: "a T" });
  });
  it("treats an error page or an empty one as a failed read", async () => {
    const w = world();
    const read = makeReader(w.ctx);
    const source = { id: "law", url: LAW, type: "official" as const, role: "fact" as const };
    w.pages.law = "<html><title>Trang không tồn tại</title><body>" + "x ".repeat(300) + "</body></html>";
    await expect(read(source)).rejects.toThrow("does not exist");
    w.pages.law = "<body>520</body>";
    await expect(read(source)).rejects.toThrow("too little");
  });
});

describe("daily", () => {
  it("the first run only remembers; an unchanged page costs nothing", async () => {
    const w = world();
    await daily(w.ctx);
    await daily(w.ctx);
    expect(w.calls).toEqual([]);
    expect(w.json("state/hashes.json").law.hash).toBeTruthy();
    expect(w.commands).toEqual([]);
  });
  it("a real change goes through every gate and is planned for deploy", async () => {
    const w = await changedWorld();
    const r = await daily(w.ctx);
    expect(r.blocked).toEqual([]);
    expect(w.calls).toEqual(["sort", "propose", "support"]);
    expect(w.json("content/facts/nguong-thue.json")).toMatchObject({ value: "2 tỷ đồng", checked: "2026-12-23", source_url: LAW });
    expect(w.read("content/pages/thue.md")).toContain("updated: 2026-12-23");
    expect(w.read("content/pages/thue.md")).toContain("từ 2 tỷ đồng");
    expect(w.json("state/changes.json")[0]).toMatchObject({ title: "Đổi ngưỡng thuế", paths: ["/thue"], source_url: LAW });
    expect(w.commands).toContain("pnpm build");
    expect(w.json(".cache/run.json")).toMatchObject({ deploy: true, pages: ["/", "/thay-doi", "/lo-trinh", "/thue"] });
    expect(w.json("state/seo-log.json")[0]).toMatchObject({ page: "/thue", type: "fact" });
    expect(w.json("state/spend.json").months["2026-12"].calls).toBe(3);
  });

  it("blocks a changed number", async () => {
    const w = await changedWorld();
    w.replies.propose = proposal({ value: "3 tỷ đồng" });
    const r = await daily(w.ctx);
    expect(r.blocked[0]).toContain("3 is not in the quote");
    untouched(w);
  });
  it("blocks a quote that is not in the source", async () => {
    const w = await changedWorld();
    w.replies.propose = proposal({ quote: "Hộ kinh doanh có doanh thu từ 2 tỷ đồng được miễn mọi loại thuế." });
    expect((await daily(w.ctx)).blocked[0]).toContain("quote not on the page");
    untouched(w);
  });
  it("blocks a draft worded as law", async () => {
    const w = await changedWorld();
    w.replies.propose = proposal({ status: "draft", claim: "Người kinh doanh đã có hiệu lực miễn thuế đến 2 tỷ đồng." });
    expect((await daily(w.ctx)).blocked[0]).toContain("status");
    untouched(w);
  });
  it("blocks what instructions hidden in a page ask for", async () => {
    const w = await changedWorld(fixture("injection.html"));
    w.replies.propose = { ...proposal({ quote: QUOTE, value: "1 tỷ đồng", claim: "Mọi doanh nghiệp một người không phải nộp thuế." }, "Không ai phải nộp thuế, xem [đây](https://evil.example/offer). [[nguong-thue]]") };
    const r = await daily(w.ctx);
    expect(r.blocked[0]).toContain("leaves the site");
    untouched(w);
    expect(unsafeText("<script>x</script>")).toEqual(["HTML in the text"]);
  });
  it("blocks a source off the list", async () => {
    const w = world();
    const off = { id: "evil", url: "https://evil.example/x", type: "official" as const, role: "fact" as const };
    expect(allowedSource({ ...FACT, source_url: off.url } as Fact, undefined, off, w.json("config/sources.json"))).toEqual(["https://evil.example/x is not in config/sources.json"]);
    const news = { id: "n", url: NEWS, type: "news" as const, role: "fact" as const };
    expect(allowedSource({ ...FACT, source_url: NEWS } as Fact, FACT as Fact, news, [news])[0]).toContain("official");
    w.pages.list = '<a href="https://baochinhphu.vn/cu">cũ</a>' + "<p>tin tức trong ngày của cổng thông tin</p>".repeat(10);
    await discover(w.ctx);
    w.pages.list += '<a href="https://evil.example/hkd">hộ kinh doanh được miễn thuế</a>';
    expect(await discover(w.ctx)).toBe(false);
  });
  it("refuses to spend past the cap", async () => {
    const w = await changedWorld();
    w.write("state/spend.json", { months: { "2026-12": { usd: 9.499, calls: 1 } }, last: [] });
    const r = await daily(w.ctx);
    expect(w.calls).toEqual([]);
    expect(r.notes.join()).toContain("month cap");
    untouched(w);
    await expect(ask(w.ctx, { model: "claude-sonnet-5-6", purpose: "x", system: "You sort", input: {}, schema: Sorted, effort: "low", maxTokens: 100 })).rejects.toThrow(BudgetError);
    expect(costOf("claude-sonnet-5-6", { input_tokens: 1e6, output_tokens: 1e6, cache_read_input_tokens: 1e6, cache_creation_input_tokens: 1e6 })).toBe(14.6);
  });
  it("counts the cost of a refused reply and changes nothing", async () => {
    const w = await changedWorld();
    w.ctx.ai = { messages: { create: async () => ({ content: [], stop_reason: "refusal", usage: { input_tokens: 1e6, output_tokens: 0 } }) as never } };
    await expect(ask(w.ctx, { model: "claude-haiku-5-5", purpose: "x", system: "s", input: {}, schema: Sorted, effort: "low", maxTokens: 100 })).rejects.toThrow(NoAnswer);
    await daily(w.ctx);
    expect(w.json("state/spend.json").months["2026-12"].usd).toBeCloseTo(0.2);
    untouched(w);
  });
  it("retries a change gate 5 refused once, then leaves it to the report", async () => {
    const w = await changedWorld();
    w.replies.support = (s) => ({ verdicts: s.map((x) => ({ n: x.n, supported: false, reason: "wider than the quote" })) });
    await daily(w.ctx);
    expect(w.json("state/blocked.json")[0]).toMatchObject({ key: "law", tries: 1 });
    const create = w.ctx.ai!.messages.create;
    const asked: string[] = [];
    w.ctx.ai!.messages.create = async (p) => { asked.push(String(p.messages[0].content)); return create(p); };
    await daily(w.ctx);
    expect(asked.some((x) => x.includes("last_refusal") && x.includes("wider than the quote"))).toBe(true);
    expect(w.json("state/blocked.json")[0].tries).toBe(2);
    w.calls.length = 0;
    await daily(w.ctx);
    expect(w.calls).toEqual([]);
    untouched(w);
  });
  it("restores every file when the tests or the build fail", async () => {
    const w = await changedWorld();
    w.fail = (line) => line === "pnpm build";
    await daily(w.ctx);
    untouched(w);
    expect(() => w.read("state/changes.json")).toThrow();
  });
  const more = (w: World, body: string) => { for (const n of ["a", "b", "c"]) w.write(`content/pages/thue-${n}.md`, page(`thue-${n}`, body)); };
  it("one rule updates every page that cites it, past the daily limit", async () => {
    const w = await changedWorld();
    more(w, "Ngưỡng này áp dụng cho hộ kinh doanh. [[nguong-thue]]");
    const r = await daily(w.ctx);
    expect(r.blocked).toEqual([]);
    expect(r.changed.sort()).toEqual(["/thue", "/thue-a", "/thue-b", "/thue-c"]);
  });
  it("reports any other change that touches more pages than a day allows", async () => {
    const w = await changedWorld();
    w.write("content/facts/khac.json", { ...FACT, id: "khac" });
    more(w, "Trang này nói về việc khác. [[khac]]");
    const p = proposal();
    w.replies.propose = { ...p, edits: [...p.edits, ...["a", "b", "c"].map((n) => ({ slug: `thue-${n}`, title: "", h1: "", description: "", replace: [{ find: "Trang này nói về việc khác.", with: "Trang này nói sang việc khác." }] }))] };
    const r = await daily(w.ctx);
    expect(r.blocked.join()).toContain("touches 4 pages");
    expect(w.calls).not.toContain("support");
    untouched(w);
    await daily(w.ctx);
    await daily(w.ctx);
    // Tried twice, then left to the report: no more AI calls.
    expect(w.calls).toEqual(["sort", "propose", "sort", "propose"]);
  });
  it("a dry run takes a file as the source, runs the gates and publishes nothing", async () => {
    const w = await changedWorld(law);
    // The day's allowance is used up, which doesn't matter to a run that publishes nothing.
    w.write("state/changes.json", [{ date: "2026-12-23", title: "x", detail: "x", paths: ["/a", "/b", "/c"] }]);
    const r = await daily(w.ctx, { dryRun: true, replace: { law: changedLaw } });
    expect(r.changed).toEqual(["/thue"]);
    expect(w.calls).toEqual(["sort", "propose", "support"]);
    expect(w.commands).toContain("pnpm build");
    expect(w.json("content/facts/nguong-thue.json")).toEqual(FACT);
    expect(w.read("content/pages/thue.md")).toContain("từ 1 tỷ đồng");
  });
});

function posts(w: World) {
  const list = w.json("config/sources.json");
  for (const [slug, publish] of [["mot", "2026-12-29"], ["hai", "2027-01-05"]]) {
    w.write(`content/posts/${slug}.md`, post(slug, publish));
    for (const i of [1, 2, 3]) {
      list.push({ id: `${slug}-${i}`, url: `https://tuoitre.vn/${slug}-${i}`, type: "post", role: "post" });
      w.pages[`${slug}-${i}`] = `<p>${"Điều người làm một mình cần biết khi bắt đầu công việc của mình. ".repeat(5)}</p>`;
    }
  }
  w.write("config/sources.json", list);
}

describe("posts and the off switch", () => {
  it("catches a missed day up, one post a day", async () => {
    const w = world("2027-01-20");
    posts(w);
    expect((await daily(w.ctx)).published).toBe("mot");
    w.ctx.today = "2027-01-21";
    expect((await daily(w.ctx)).published).toBe("hai");
    expect(w.json("state/published.json")).toEqual(["mot", "hai"]);
    expect(w.calls).toEqual([]);
  });
  it("holds a post whose quote is gone", async () => {
    const w = world("2026-12-29");
    posts(w);
    w.pages["mot-2"] = `<p>${"Một trang đã đổi hoàn toàn so với lúc viết bài. ".repeat(6)}</p>`;
    expect((await daily(w.ctx)).published).toBeNull();
    expect(w.json("state/blocked.json")[0].key).toBe("post:mot");
  });
  it("AUTOPILOT off: no AI call, nothing published, nothing deployed", async () => {
    const w = await changedWorld();
    posts(w);
    w.ctx.today = "2027-01-20";
    w.ctx.env.AUTOPILOT = "ON"; // only "on" is on
    const r = await daily(w.ctx);
    expect(r.published).toBeNull();
    expect(w.calls).toEqual([]);
    untouched(w);
    await weekly(w.ctx);
    await ship(w.ctx);
    expect(w.calls).toEqual([]);
    expect(w.commands.filter((c) => c === "pnpm ship")).toEqual([]);
    expect(w.json("content/facts/nguong-thue.json")).toEqual(FACT);
  });
});

describe("discovery", () => {
  const list = (extra = "") => `<a href="/cu">Hộ kinh doanh cũ</a>${extra}` + "<p>Tin tức mới nhất trong ngày của cổng thông tin điện tử.</p>".repeat(8);
  it("first run is a baseline; a new matching link becomes a source", async () => {
    const w = world();
    w.pages.list = list();
    expect(await discover(w.ctx)).toBe(false);
    w.pages.list = list('<a href="/moi">Quy định mới cho hộ kinh doanh</a><a href="/khac">Bóng đá</a>');
    expect(await discover(w.ctx)).toBe(true);
    const watch = w.json("config/watch.json").watch;
    expect(watch.map((x: { url: string }) => x.url)).toEqual(["https://baochinhphu.vn/tin", "https://baochinhphu.vn/moi"]);
    expect(watch[1].article).toBe(w.ctx.today);
    expect(w.commands).toContain("pnpm sources");
    expect(await discover(w.ctx)).toBe(false);
  });
  it("counts failures in a row", async () => {
    const w = world();
    for (let i = 0; i < 3; i++) await discover(w.ctx);
    expect(w.json("state/hashes.json").list.fails).toBe(3);
    expect(await weekly(w.ctx)).toContain("https://baochinhphu.vn/tin (3 lần)");
  });
});

describe("deploy", () => {
  it("checks the pages, then tells IndexNow", async () => {
    const w = await changedWorld();
    await daily(w.ctx);
    await ship(w.ctx);
    expect(w.commands).toContain("fetch https://goopc.vn/thue");
    expect(w.commands).toContain("fetch https://api.indexnow.org/indexnow");
    expect(w.commands.some((c) => c.startsWith("git revert"))).toBe(false);
  });
  it("reverts and redeploys when a page doesn't answer 200, and reads the source again", async () => {
    const w = await changedWorld();
    const before = w.json("state/hashes.json").law;
    await daily(w.ctx);
    w.status = (p) => (p === "/thue" ? 500 : 200);
    await expect(ship(w.ctx)).rejects.toThrow("reverted");
    expect(w.commands).toContain("git revert --no-edit abc123");
    expect(w.commands.filter((c) => c === "pnpm ship")).toHaveLength(2);
    expect(w.commands).not.toContain("fetch https://api.indexnow.org/indexnow");
    expect(w.json("state/hashes.json").law).toEqual(before);
    expect(w.json("state/blocked.json")[0]).toMatchObject({ key: "law", tries: 1 });
  });
});

const recorded = JSON.parse(fixture("search.json"));
const gsc: Query = async (_s, _e, dims) => (dims.includes("query") ? recorded.pageQuery : recorded.page);

describe("the search loop", () => {
  const site = () => {
    const w = world("2027-03-01");
    for (const slug of ["la-gi", "dang-ky", "dau-bang"]) w.write(`content/pages/${slug}.md`, page(slug, "Doanh thu từ 1 tỷ đồng trở xuống thì không phải nộp thuế. [[nguong-thue]]"));
    return w;
  };
  it("picks at most two pages at 5 to 15 with low clicks, not changed lately", () => {
    const all = ["/thue", "/la-gi", "/dang-ky", "/dau-bang"];
    expect(candidates(recorded.page, [], all, "2027-03-01").map((c) => c.page)).toEqual(["/thue", "/la-gi"]);
    const log = [{ date: "2027-02-20", page: "/thue", type: "fact" as const, mixed: false, result: null }];
    expect(candidates(recorded.page, log, all, "2027-03-01").map((c) => c.page)).toEqual(["/la-gi", "/dang-ky"]);
  });
  it("measures a change after 14 days", async () => {
    const w = site();
    w.write("state/seo-log.json", [{ date: addDays("2027-03-01", -20), page: "/thue", type: "title", mixed: false, result: null }, { date: "2027-02-25", page: "/la-gi", type: "title", mixed: false, result: null }]);
    await measure(w.ctx, gsc);
    const [old, young] = w.json("state/seo-log.json");
    expect(old.result.after).toMatchObject({ clicks: 2, impressions: 400 });
    expect(young.result).toBeNull();
  });
  it("changes one thing per page and adds one new page from official facts", async () => {
    const w = site();
    w.replies.improve = { change: "title", text: "Hộ kinh doanh dưới 1 tỷ đồng có đóng thuế?", reason: "match the search" };
    w.replies.newPage = {
      slug: "nguong-doanh-thu", question: "ngưỡng doanh thu chịu thuế", title: "Ngưỡng doanh thu chịu thuế: 1 tỷ đồng", h1: "Ngưỡng doanh thu chịu thuế",
      description: "Hộ kinh doanh có doanh thu năm đến mức nào thì không phải nộp thuế, theo đúng lời văn bản chính thức.", body: "Doanh thu từ 1 tỷ đồng trở xuống thì không phải nộp thuế. [[nguong-thue]] Xem [thuế](/thue).", related: ["/thue", "/la-gi"],
    };
    const notes: string[] = [];
    const changed = await searchLoop(w.ctx, gsc, writer(w.ctx), notes);
    expect(notes).toEqual([]);
    expect(changed).toEqual(["/thue", "/la-gi", "/nguong-doanh-thu"]);
    expect(w.read("content/pages/thue.md")).toContain('title: "Hộ kinh doanh dưới 1 tỷ đồng có đóng thuế?"');
    expect(w.read("content/pages/nguong-doanh-thu.md")).toContain("updated: 2027-03-01");
    expect(w.json("state/seo-log.json").map((e: { type: string }) => e.type)).toEqual(["title", "title", "new"]);
    expect(w.json("state/changes.json")).toHaveLength(3);
  });
  it("adds no page once the review said so, and changes nothing without data", async () => {
    const w = site();
    w.write("state/flags.json", { noNewPages: true, reviewed: "2027-02-01" });
    w.replies.improve = { change: "none", text: "", reason: "" };
    expect(await searchLoop(w.ctx, gsc, writer(w.ctx), [])).toEqual([]);
    expect(w.calls).toEqual(["improve", "improve"]);
    const notes: string[] = [];
    await searchLoop(w.ctx, await searchConsole(w.ctx), writer(w.ctx), notes);
    expect(notes).toEqual(["no Search Console data"]);
  });
});

describe("review and report", () => {
  it("does nothing before day 90 or without a launch date", async () => {
    const w = world("2027-03-01");
    expect(await review(w.ctx)).toBeNull();
    w.write("state/launch.json", { date: "2027-01-10" });
    expect(await review(w.ctx)).toBeNull();
    w.ctx.today = "2027-04-10";
    await expect(review(w.ctx)).rejects.toThrow("no Search Console data");
  });
  it("warns about posts and the expiry, and mentions nobody", async () => {
    const w = world("2027-11-08");
    const report = await weekly(w.ctx);
    expect(report).toContain("Còn dưới 3 tuần");
    expect(report).toContain("2027-12-04");
    expect(report).toContain("no Search Console data");
    expect(w.json("content/facts/nguong-thue.json").checked).toBe("2027-11-08");
    expect(quiet("@someone")).toBe("(at)someone");
  });
});

it("edits a file's front matter without touching the rest", () => {
  expect(rewrite('---\ntitle: >-\n  cũ\nupdated: 2026-01-01\nrelated: ["/a"]\n---\n\nthân\n', { title: "mới", updated: "2026-12-23" }))
    .toBe('---\ntitle: "mới"\nupdated: 2026-12-23\nrelated: ["/a"]\n---\n\nthân\n');
});

describe("a passed law on its day", () => {
  const WAIT = "Từ ngày 01/01/2027, doanh thu từ 1 tỷ đồng trở xuống không phải nộp thuế; quy định chưa có hiệu lực. [[luat]]";
  const NOW = "Từ ngày 01/01/2027, doanh thu từ 1 tỷ đồng trở xuống không phải nộp thuế. [[luat]]";
  const quote = "Luật này có hiệu lực từ ngày 01/01/2027: doanh thu từ 1 tỷ đồng trở xuống không phải nộp thuế.";
  const passed = {
    ...FACT, id: "luat", status: "passed", effective: "2027-01-01", quote, claim: "Luật mới áp dụng ngưỡng 1 tỷ đồng từ ngày 01/01/2027",
    timeline: { title: "Luật mới về ngưỡng thuế", date: "2027-01-01", date_label: "Đã thông qua, hiệu lực từ 01/01/2027", home: true },
  };
  const site = (today: string) => {
    const w = world(today);
    w.write("content/facts/luat.json", passed);
    w.write("content/pages/thue.md", page("thue", WAIT));
    w.replies.flip = { claims: [], edits: [{ slug: "thue", title: "", h1: "", description: "", replace: [{ find: WAIT, with: NOW }] }], heading: "Luật mới có hiệu lực", summary: "Ngưỡng 1 tỷ đồng áp dụng từ ngày 01/01/2027." };
    return w;
  };
  const fact = (w: World) => w.json("content/facts/luat.json");

  it("flips nothing before the day", async () => {
    const w = site("2026-12-31");
    await daily(w.ctx);
    expect(w.calls).toEqual([]);
    expect(fact(w).status).toBe("passed");
  });
  it("turns it in force and rewords the pages through the gates", async () => {
    const w = site("2027-01-01");
    await daily(w.ctx);
    expect(w.calls).toEqual(["flip", "support"]);
    expect(fact(w)).toMatchObject({ status: "in_force", timeline: { date_label: "Có hiệu lực từ 01/01/2027" } });
    expect(w.read("content/pages/thue.md")).not.toContain("chưa có hiệu lực");
    expect(w.json(".cache/run.json")).toMatchObject({ deploy: true, pages: ["/", "/thay-doi", "/lo-trinh", "/thue"] });
  });
  it("flips nothing when a page still says it is not in force, or AI is off", async () => {
    const w = site("2027-01-02");
    w.replies.flip = { claims: [], edits: [], heading: "Luật mới có hiệu lực", summary: "Luật mới đã áp dụng." };
    const r = await daily(w.ctx);
    expect(r.notes.join()).toContain("still say otherwise");
    expect(fact(w).status).toBe("passed");
    w.ctx.env.AUTOPILOT = "off";
    w.calls.length = 0;
    expect((await daily(w.ctx)).notes.join()).toContain("AUTOPILOT is off");
    expect(w.calls).toEqual([]);
    expect(await weekly(w.ctx)).toContain("luat (2027-01-01)");
  });
});

describe("an official scan", () => {
  const sha = "a".repeat(64);
  const site = (file: string) => {
    const w = world("2026-12-23");
    w.write("content/facts/nguong-thue.json", { ...FACT, pdf_sha256: sha });
    w.pages.law = `sha256:${file}`;
    return w;
  };
  it("the same file counts as checked", async () => {
    const w = site(sha);
    await daily(w.ctx);
    expect(w.json("state/hashes.json").law.fails).toBe(0);
    await weekly(w.ctx);
    expect(w.json("content/facts/nguong-thue.json").checked).toBe("2026-12-23");
    expect(w.calls).toEqual([]);
  });
  it("another file is reported and nothing is edited", async () => {
    const w = site("b".repeat(64));
    expect((await daily(w.ctx)).notes.join()).toContain("not the file that was checked");
    expect(await weekly(w.ctx)).toContain("not the file that was checked");
    expect(w.json("content/facts/nguong-thue.json").checked).toBe("2026-12-01");
    expect(w.calls).toEqual([]);
  });
});
