// pnpm review: every post, published or not, on this machine only. Nothing here is part of the built site.
import { createServer } from "node:http";
import { existsSync, readFileSync, statSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { createElement as h } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import tailwind from "@tailwindcss/postcss";
import { Shell } from "@/components/chrome";
import { PostView } from "@/components/post-view";
import { TOPIC_LABEL } from "@/content/schema";
import { loadAllPosts } from "@/content/load";
import { vnDate } from "@/lib/format";
import { wordCount } from "@/lib/markdown";
import { contentRoot, loadSite, postPath, type Site } from "@/lib/site";

const require = createRequire(import.meta.url);
const postcss = createRequire(require.resolve("@tailwindcss/postcss"))("postcss");
const FONTS = path.join(path.dirname(require.resolve("@fontsource/be-vietnam-pro/400.css")), "files");
const cssFile = path.resolve("src/app/globals.css");

const compiled = await postcss([tailwind()]).process(readFileSync(cssFile, "utf8"), { from: cssFile });
const css = (compiled.css as string).replace(/url\((['"]?)[^)'"]*\/files\/([^)'"]+)\1\)/g, "url(/__font/$2)")
  .replace(/url\((['"]?)\.\/files\/([^)'"]+)\1\)/g, "url(/__font/$2)") +
  ".review{padding-block:32px 96px}.review table{width:100%;border-collapse:collapse;margin-top:24px;font-size:.9375rem}.review th,.review td{text-align:left;vertical-align:top;padding:10px 12px 10px 0;border-bottom:1px solid var(--color-line)}.review a{color:var(--color-blue)}.review li a{display:inline-block;padding-block:3px}";

/** The site as it will be once every post is out. */
function preview(): Site {
  const site = loadSite();
  const posts = loadAllPosts(contentRoot()).sort((a, b) => a.publish.localeCompare(b.publish) || a.slug.localeCompare(b.slug));
  return { ...site, posts, paths: new Set([...site.paths, ...posts.map((p) => postPath(p.slug))]) };
}

const page = (title: string, body: ReturnType<typeof h>) =>
  `<!doctype html><html lang="vi"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>${title}</title><link rel="stylesheet" href="/__review.css"></head><body>${renderToStaticMarkup(body)}</body></html>`;

function list(site: Site) {
  const head = ["#", "Ngày đăng", "Chủ đề", "Tiêu đề", "Nguồn", "Số chữ", "Duyệt"];
  return page("Duyệt bài", h("main", { className: "wrap review" },
    h("h1", null, `Duyệt ${site.posts.length} bài`),
    h("p", null, "Chỉ chạy trên máy này. Bấm tiêu đề để đọc bài đúng như khi đăng."),
    h("div", { style: { overflowX: "auto" } }, h("table", null,
      h("thead", null, h("tr", null, head.map((t) => h("th", { key: t }, t)))),
      h("tbody", null, site.posts.map((p, i) => h("tr", { key: p.slug },
        h("td", null, i + 1),
        h("td", null, vnDate(p.publish)),
        h("td", null, TOPIC_LABEL[p.topic]),
        h("td", null, h("a", { href: postPath(p.slug) }, p.title), h("br"), p.slug),
        h("td", null, h("ol", null, p.sources.map((s) => h("li", { key: s.id }, h("a", { href: s.url }, s.title))))),
        h("td", null, wordCount(p.body)),
        h("td", null, p.approved ? vnDate(p.approved) : "Chưa"),
      )))))));
}

const TYPES: Record<string, string> = { ".html": "text/html", ".png": "image/png", ".svg": "image/svg+xml", ".json": "application/json", ".xml": "application/xml", ".txt": "text/plain", ".js": "text/javascript", ".css": "text/css", ".woff2": "font/woff2", ".woff": "font/woff" };

export const server = createServer((req, res) => {
  const send = (status: number, type: string, body: string | Buffer) => {
    res.writeHead(status, { "content-type": `${type}; charset=utf-8`, "cache-control": "no-store", "x-robots-tag": "noindex" });
    res.end(body);
  };
  try {
    const url = new URL(req.url ?? "/", "http://localhost").pathname;
    if (url === "/__review.css") return send(200, "text/css", css);
    if (url.startsWith("/__font/")) return send(200, "font/woff2", readFileSync(path.join(FONTS, path.basename(url))));
    const site = preview();
    if (url === "/") return send(200, "text/html", list(site));
    const post = site.posts.find((p) => postPath(p.slug) === url);
    if (post) return send(200, "text/html", page(post.title, h(Shell, { site, current: "/bai-viet", children: h(PostView, { site, post }) })));
    // Other addresses come from the last build, when there is one.
    const out = path.resolve("out");
    const file = [url, `${url}.html`].map((u) => path.join(out, path.normalize(u))).find((f) => f.startsWith(out) && existsSync(f) && statSync(f).isFile());
    if (file) return send(200, TYPES[path.extname(file)] ?? "application/octet-stream", readFileSync(file));
    send(404, "text/plain", "Không có trang này. Chạy pnpm build để xem cả các trang khác.");
  } catch (e) {
    send(500, "text/plain", (e as Error).message);
  }
});

const port = Number(process.env.PORT ?? 4310);
server.listen(port, "127.0.0.1", () => console.log(`Review: http://127.0.0.1:${port}`));
