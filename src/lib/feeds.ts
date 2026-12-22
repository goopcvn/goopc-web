// sitemap.xml, robots.txt, the RSS feeds and lo-trinh.json, as text.
import { STATUS_LABEL, type Post } from "@/content/schema";
import { escapeXml, newest } from "./format";
import { HOME } from "./home";
import { pageBySlug, postPath, type Site } from "./site";
import { absolute } from "./seo";

export interface SitemapEntry { path: string; lastmod: string }

/** lastmod follows the content: `updated`, `written` or the newest timeline fact. A recheck moves nothing. */
export function sitemapEntries(site: Site): SitemapEntry[] {
  const events = newest(site.timeline.map((e) => e.published));
  const listed = (posts: Post[]) => newest(posts.map((p) => p.publish));
  const updated = (slug: string) => pageBySlug(site, slug)?.updated;
  const at = (path: string, ...dates: (string | undefined)[]) => ({ path, lastmod: newest(dates) ?? HOME.updated });
  const out = [
    at("/", HOME.updated, events, listed(site.posts)),
    at("/lo-trinh", updated("lo-trinh"), events),
    at("/the-gioi", updated("the-gioi"), listed(site.posts.filter((p) => p.topic === "the-gioi"))),
    at("/bai-viet", listed(site.posts)),
    at("/bai-viet/chu-de/lam-mot-minh", listed(site.posts.filter((p) => p.topic === "lam-mot-minh"))),
    at("/thay-doi", newest(site.changes.map((c) => c.date))),
    ...site.pages.filter((p) => p.slug !== "lo-trinh" && p.slug !== "the-gioi").map((p) => at(`/${p.slug}`, p.updated)),
    ...site.posts.map((p) => at(postPath(p.slug), p.written)),
  ];
  return out;
}

export const sitemapXml = (site: Site) =>
  `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${sitemapEntries(site)
    .map((e) => `<url><loc>${escapeXml(absolute(site.config, e.path))}</loc><lastmod>${e.lastmod}</lastmod></url>`)
    .join("\n")}\n</urlset>\n`;

/** Always open, also while the site is noindex: a crawler has to read the page to see that. */
export const robotsTxt = (site: Site) => `User-agent: *\nAllow: /\n\nSitemap: ${absolute(site.config, "/sitemap.xml")}\n`;

interface Item { title: string; link: string; guid: string; date: string; description: string }

function rss(site: Site, channel: { title: string; page: string; self: string; description: string }, items: Item[]) {
  const e = escapeXml;
  const date = (d: string) => new Date(`${d}T00:00:00+07:00`).toUTCString();
  return `<?xml version="1.0" encoding="UTF-8"?>\n<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom"><channel>
<title>${e(channel.title)}</title><link>${e(absolute(site.config, channel.page))}</link><description>${e(channel.description)}</description><language>vi</language>
<atom:link href="${e(absolute(site.config, channel.self))}" rel="self" type="application/rss+xml"/>
${items.map((i) => `<item><title>${e(i.title)}</title><link>${e(i.link)}</link><guid isPermaLink="false">${e(i.guid)}</guid><pubDate>${date(i.date)}</pubDate><description>${e(i.description)}</description></item>`).join("\n")}
</channel></rss>\n`;
}

export const timelineRss = (site: Site) =>
  rss(site, { title: "GoOPC: lộ trình doanh nghiệp một người", page: "/lo-trinh", self: "/lo-trinh.xml", description: "Các mốc luật, nghị quyết và dự thảo, kèm trạng thái và nguồn. Nội dung do AI viết." },
    [...site.timeline].reverse().map((f) => ({
      title: `${STATUS_LABEL[f.status]}: ${f.timeline.title}`, link: absolute(site.config, `/lo-trinh#${f.id}`), guid: `${f.id}:${f.status}`,
      date: f.published, description: `${f.timeline.date_label}. ${f.claim} Nguồn: ${f.source_url}`,
    })));

export const changesRss = (site: Site) =>
  rss(site, { title: "GoOPC: thay đổi", page: "/thay-doi", self: "/thay-doi.xml", description: "Mỗi thay đổi AI đã làm trên trang, có ngày và nguồn. Nội dung do AI viết." },
    site.changes.map((c) => ({
      title: c.title, link: absolute(site.config, "/thay-doi"), guid: `${c.date}:${c.title}`, date: c.date,
      description: c.source_url ? `${c.detail} Nguồn: ${c.source_url}` : c.detail,
    })));

export const blogRss = (site: Site) =>
  rss(site, { title: "GoOPC: blog", page: "/bai-viet", self: "/bai-viet/rss.xml", description: "Bài về doanh nghiệp một người ở các nước và cách làm việc một mình. Nội dung do AI viết." },
    site.posts.map((p) => ({
      title: p.h1, link: absolute(site.config, postPath(p.slug)), guid: p.slug, date: p.publish, description: p.description,
    })));

export const timelineJson = (site: Site) => JSON.stringify({
  name: "Lộ trình doanh nghiệp một người ở Việt Nam",
  url: absolute(site.config, "/lo-trinh"),
  license: `Dùng lại tự do, kèm liên kết tới ${absolute(site.config, "/lo-trinh")}`,
  entries: site.timeline.map((f) => ({
    id: f.id, title: f.timeline.title, status: f.status, status_label: STATUS_LABEL[f.status], date: f.timeline.date,
    date_label: f.timeline.date_label, claim: f.claim, source_url: f.source_url, source_title: f.source_title,
    published: f.published, checked: f.checked,
  })),
}, null, 1) + "\n";
