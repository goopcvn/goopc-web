import { TOPIC_LABEL, TOPIC_PATH, TOPICS, type Post } from "@/content/schema";
import { breadcrumbs, graph, organization } from "@/lib/seo";
import type { Site } from "@/lib/site";
import { Crumbs, JsonLd, PostCards } from "./blocks";

export function BlogIndex({ site, path, h1, intro, trail, posts }: { site: Site; path: string; h1: string; intro: string; trail: [string, string][]; posts: Post[] }) {
  return (
    <div className="px-blog-index wrap index">
      <JsonLd json={graph(organization(site.config), breadcrumbs(site.config, trail))} />
      <Crumbs trail={trail} />
      <h1>{h1}</h1>
      <p className="lead">{intro}</p>
      <nav aria-label="Chủ đề">
        <ul className="topics">
          {[["Tất cả", "/bai-viet"], ...TOPICS.map((t) => [TOPIC_LABEL[t], TOPIC_PATH[t]])].map(([name, href]) => (
            <li key={href}><a href={href} aria-current={href === path ? "page" : undefined}>{name}</a></li>
          ))}
        </ul>
      </nav>
      {posts.length ? <PostCards posts={posts} lead /> : <p className="empty">Bài đầu tiên đang được chuẩn bị.</p>}
    </div>
  );
}
