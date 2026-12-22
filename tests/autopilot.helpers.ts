// A small stand-in repo, reader, model and shell, so the jobs run whole without the network or a paid call.
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import type { Ctx } from "@/autopilot/ctx";

export const fixture = (name: string) => readFileSync(new URL(`./autopilot-fixtures/${name}`, import.meta.url), "utf8");
export const LAW = "https://vanban.chinhphu.vn/nghi-dinh";
export const NEWS = "https://tuoitre.vn/bai";
export const QUOTE = "Hộ kinh doanh có doanh thu năm từ 1 tỷ đồng trở xuống không phải nộp thuế.";

export const FACT = {
  id: "nguong-thue", claim: "Hộ kinh doanh doanh thu từ 1 tỷ đồng trở xuống không phải nộp thuế.", value: "1 tỷ đồng", status: "in_force",
  source_url: LAW, source_title: "Nghị định về thuế hộ kinh doanh", quote: QUOTE, published: "2026-03-05", checked: "2026-12-01",
};
export const page = (slug: string, body: string) => `---
title: "Thuế hộ kinh doanh một người (${slug})"
h1: "Thuế hộ kinh doanh một người"
description: "Hộ kinh doanh làm một mình nộp thuế thế nào, theo văn bản chính thức, có nguồn và ngày kiểm tra. ${slug}"
updated: 2026-12-01
related: ["/a", "/b"]
---

${body}
`;
export const post = (slug: string, publish: string) => `---
title: "Bài viết thử nghiệm ${slug}"
h1: "Bài viết thử nghiệm ${slug}"
description: "Một bài viết thử nghiệm đủ dài để qua được kiểm tra độ dài của phần mô tả trang web này."
topic: lam-mot-minh
written: 2026-12-22
publish: ${publish}
approved: 2026-12-22
sources:
  - { id: s1, url: "https://tuoitre.vn/${slug}-1", title: "Nguồn thứ nhất", kind: news, quotes: ["người làm một mình cần biết"] }
  - { id: s2, url: "https://tuoitre.vn/${slug}-2", title: "Nguồn thứ hai", kind: news, quotes: ["người làm một mình cần biết"] }
  - { id: s3, url: "https://tuoitre.vn/${slug}-3", title: "Nguồn thứ ba", kind: news, quotes: ["người làm một mình cần biết"] }
---

Đây là điều nên đọc. [[s1]] [[s2]] [[s3]]
`;

export interface World {
  ctx: Ctx;
  root: string;
  /** Source id to the HTML the reader returns. */
  pages: Record<string, string>;
  replies: { sort?: unknown; propose?: unknown; support?: (sentences: { n: number; text: string }[]) => unknown; improve?: unknown; newPage?: unknown; flip?: unknown };
  calls: string[];
  commands: string[];
  fail: (cmd: string) => boolean;
  status: (path: string) => number;
  read: (p: string) => string;
  json: <T = any>(p: string) => T;
  write: (p: string, s: unknown) => void;
}

export function world(today = "2026-12-23"): World {
  const root = mkdtempSync(path.join(tmpdir(), "goopc-"));
  const write = (p: string, s: unknown) => {
    mkdirSync(path.dirname(path.join(root, p)), { recursive: true });
    writeFileSync(path.join(root, p), typeof s === "string" ? s : JSON.stringify(s, null, 2));
  };
  const read = (p: string) => readFileSync(path.join(root, p), "utf8");
  const w = { root, write, read, json: (p: string) => JSON.parse(read(p)), pages: {}, replies: {}, calls: [] as string[], commands: [] as string[], fail: () => false, status: () => 200 } as unknown as World;
  write("config/watch.json", { official: ["chinhphu.vn", "baochinhphu.vn"], news: ["tuoitre.vn"], watch: [{ id: "list", url: "https://baochinhphu.vn/tin" }], keywords: ["hộ kinh doanh"] });
  write("config/sources.json", [
    { id: "law", url: LAW, type: "official", role: "fact" },
    { id: "list", url: "https://baochinhphu.vn/tin", type: "official", role: "watch" },
  ]);
  write("config/site.json", { url: "https://goopc.vn", indexable: true });
  write("content/facts/nguong-thue.json", FACT);
  write("content/pages/thue.md", page("thue", "Doanh thu từ 1 tỷ đồng trở xuống thì không phải nộp thuế. [[nguong-thue]]"));
  mkdirSync(path.join(root, "content/posts"), { recursive: true });
  write("public/0123456789abcdef0123456789abcdef.txt", "0123456789abcdef0123456789abcdef");
  w.pages.law = fixture("law.html");
  const reply = (body: unknown) => ({ content: [{ type: "text", text: JSON.stringify(body) }], stop_reason: "end_turn", usage: { input_tokens: 1000, output_tokens: 200 } });
  w.replies.support = (s) => ({ verdicts: s.map((x) => ({ n: x.n, supported: true, reason: "ok" })) });
  w.ctx = {
    root, today, log: () => {}, sleep: async () => {},
    env: { AUTOPILOT: "on", READER_URL: "https://reader.test", READER_KEY: "k", DEPLOY: "on", CLOUDFLARE_API_TOKEN: "t" },
    fetch: (async (input: string | URL) => {
      const url = new URL(input);
      if (url.host === "reader.test") {
        const html = w.pages[url.searchParams.get("source")!];
        if (html === undefined) return Response.json({ status: 0, body: "", error: "down" });
        return Response.json(html.startsWith("sha256:") ? { status: 200, body: "", sha256: html.slice(7), location: "SIN" } : { status: 200, body: html, location: "SIN" });
      }
      w.commands.push(`fetch ${url.href}`);
      return new Response("", { status: w.status(url.pathname) });
    }) as typeof fetch,
    run: async (cmd, args) => {
      const line = `${cmd} ${args.join(" ")}`;
      w.commands.push(line);
      if (w.fail(line)) throw new Error(`${line} failed`);
      if (line.includes("diff --cached")) return "content/x\n";
      return line.includes("rev-parse") ? "abc123\n" : "";
    },
    ai: {
      messages: {
        create: async (p) => {
          const system = p.system as string;
          const input = JSON.parse(p.messages[0].content as string);
          const kind = system.startsWith("You sort") ? "sort" : system.startsWith("You keep") ? "propose" : system.startsWith("You check") ? "support" : system.startsWith("A page") ? "improve" : system.startsWith("Laws") ? "flip" : "newPage";
          w.calls.push(kind);
          return reply(kind === "support" ? w.replies.support!(input.sentences) : w.replies[kind]) as never;
        },
      },
    },
  };
  return w;
}

