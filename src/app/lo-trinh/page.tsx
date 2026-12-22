import type { Metadata } from "next";
import { Timeline } from "@/components/blocks";
import { Shell } from "@/components/chrome";
import { DocView } from "@/components/doc-view";
import { StatusTag } from "@/components/marks";
import { newest } from "@/lib/format";
import { absolute, organization, pageMetadata } from "@/lib/seo";
import { getSite, pageBySlug } from "@/lib/site";

function meta() {
  const page = pageBySlug(getSite(), "lo-trinh");
  return {
    page,
    title: page?.title ?? "Lộ trình doanh nghiệp một người ở Việt Nam",
    h1: page?.h1 ?? "Lộ trình doanh nghiệp một người ở Việt Nam",
    description: page?.description ?? "Từng luật, nghị quyết và dự thảo liên quan đến doanh nghiệp một người, có trạng thái, ngày và đường dẫn tới nguồn chính thức.",
  };
}

export function generateMetadata(): Metadata {
  const m = meta();
  return pageMetadata(getSite(), { path: "/lo-trinh", title: m.title, description: m.description, feed: "/lo-trinh.xml", type: "article" });
}

export default function RoadmapPage() {
  const site = getSite();
  const { page, h1, description } = meta();
  const dataset = {
    "@type": "Dataset",
    name: h1,
    description,
    url: absolute(site.config, "/lo-trinh"),
    inLanguage: "vi",
    isAccessibleForFree: true,
    license: absolute(site.config, "/lo-trinh"),
    creator: organization(site.config),
    dateModified: newest([page?.updated, ...site.timeline.map((e) => e.published)]),
    distribution: [{ "@type": "DataDownload", encodingFormat: "application/json", contentUrl: absolute(site.config, "/lo-trinh.json") }],
  };
  return (
    <Shell site={site} current="/lo-trinh">
      <DocView
        site={site} path="/lo-trinh" crumb="Lộ trình" h1={h1} description={description} page={page}
        extraFacts={site.timeline.map((e) => e.id)} schema={[dataset]}
        related={page?.related ?? ["/thay-doi", "/cach-lam-viec"]}
        middle={(byId) => (
          <>
            <ul className="legend" aria-label="Chú thích">
              <li><StatusTag status="in_force" /></li>
              <li><StatusTag status="passed" /></li>
              <li><StatusTag status="ordered" /></li>
              <li><StatusTag status="draft" /></li>
              <li><StatusTag status="proposed" /></li>
            </ul>
            <Timeline entries={site.timeline} byId={byId} />
            <p className="reuse">Dùng lại tự do kèm liên kết: <a href="/lo-trinh.json">lo-trinh.json</a>, <a href="/lo-trinh.xml">RSS</a>.</p>
          </>
        )}
      />
    </Shell>
  );
}
