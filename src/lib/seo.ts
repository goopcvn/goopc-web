import type { Metadata } from "next";
import type { Post } from "@/content/schema";
import { postPath, type Site, type SiteConfig } from "./site";

export const absolute = (config: SiteConfig, address: string) => config.url + address;
export const robotsMeta = (config: SiteConfig): Metadata["robots"] => (config.indexable ? undefined : { index: false });

export function pageMetadata(site: Site, m: { path: string; title: string; description: string; image?: string; type?: "website" | "article"; feed?: string }): Metadata {
  const url = absolute(site.config, m.path);
  const image = { url: absolute(site.config, m.image ?? "/share/goopc.png"), width: 1200, height: 630 };
  return {
    title: { absolute: m.title },
    description: m.description,
    alternates: { canonical: url, ...(m.feed ? { types: { "application/rss+xml": absolute(site.config, m.feed) } } : {}) },
    openGraph: { title: m.title, description: m.description, url, siteName: site.config.name, locale: "vi_VN", type: m.type ?? "website", images: [image] },
    twitter: { card: "summary_large_image", title: m.title, description: m.description, images: [image.url] },
  };
}

export const organization = (config: SiteConfig) => ({
  "@type": "Organization",
  "@id": `${config.url}/#org`,
  name: config.name,
  url: config.url,
  logo: absolute(config, "/logo.svg"),
  ...(config.email ? { email: config.email } : {}),
});

export const breadcrumbs = (config: SiteConfig, trail: [name: string, address: string][]) => ({
  "@type": "BreadcrumbList",
  itemListElement: [["Trang chủ", "/"] as [string, string], ...trail].map(([name, address], i) => ({
    "@type": "ListItem", position: i + 1, name, item: absolute(config, address),
  })),
});

export const article = (config: SiteConfig, a: { path: string; headline: string; description: string; modified: string }) => ({
  "@type": "Article",
  headline: a.headline,
  description: a.description,
  dateModified: a.modified,
  inLanguage: "vi",
  mainEntityOfPage: absolute(config, a.path),
  image: absolute(config, "/share/goopc.png"),
  author: organization(config),
  publisher: organization(config),
});

export const blogPosting = (config: SiteConfig, p: Post) => ({
  "@type": "BlogPosting",
  headline: p.h1,
  description: p.description,
  datePublished: p.publish,
  dateModified: p.written > p.publish ? p.written : p.publish,
  inLanguage: "vi",
  mainEntityOfPage: absolute(config, postPath(p.slug)),
  image: absolute(config, `/share/${p.slug}.png`),
  author: organization(config),
  publisher: organization(config),
});

export const graph = (...items: object[]) => JSON.stringify({ "@context": "https://schema.org", "@graph": items }).replace(/</g, "\\u003c");
