import type { Metadata } from "next";
import { PostCards } from "@/components/blocks";
import { Shell } from "@/components/chrome";
import { DocView } from "@/components/doc-view";
import { pageMetadata } from "@/lib/seo";
import { getSite, pageBySlug } from "@/lib/site";

function meta() {
  const page = pageBySlug(getSite(), "the-gioi");
  return {
    page,
    title: page?.title ?? "Doanh nghiệp một người trên thế giới",
    h1: page?.h1 ?? "Doanh nghiệp một người trên thế giới",
    description: page?.description ?? "Doanh nghiệp một người ở các nước được gọi là gì, có phải loại hình pháp lý riêng không và chủ chịu trách nhiệm thế nào, kèm nguồn.",
  };
}

export function generateMetadata(): Metadata {
  const m = meta();
  return pageMetadata(getSite(), { path: "/the-gioi", title: m.title, description: m.description, type: "article" });
}

export default function WorldPage() {
  const site = getSite();
  const { page, h1, description } = meta();
  const posts = site.posts.filter((p) => p.topic === "the-gioi");
  return (
    <Shell site={site} current="/the-gioi">
      <DocView
        site={site} path="/the-gioi" crumb="Thế giới" h1={h1} description={description} page={page}
        related={page?.related ?? ["/bai-viet", "/lo-trinh"]}
        after={
          <section className="topic-posts" aria-labelledby="bai-ve-the-gioi">
            <h2 id="bai-ve-the-gioi">Bài về các nước</h2>
            {posts.length ? <PostCards posts={posts} level={3} /> : <p className="empty">Bài đầu tiên đang được chuẩn bị.</p>}
          </section>
        }
      />
    </Shell>
  );
}
