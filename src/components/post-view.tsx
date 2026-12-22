// One post. The review page draws it with the same code.
import { TOPIC_LABEL, TOPIC_PATH, type Post } from "@/content/schema";
import { vnDate } from "@/lib/format";
import { refList, renderMarkdown, wordCount } from "@/lib/markdown";
import { blogPosting, breadcrumbs, graph, organization } from "@/lib/seo";
import { postPath, relatedPosts, type Site } from "@/lib/site";
import { AI_LINE, AiNote, Cover, Crumbs, JsonLd, PostCards, Prose, Sources } from "./blocks";

export function PostView({ site, post }: { site: Site; post: Post }) {
  const { refs, byId } = refList(site, post);
  const { html, toc } = renderMarkdown(site, post.body, byId);
  const related = relatedPosts(post, site.posts);
  const long = toc.length >= 3 && wordCount(post.body) >= 450;
  const topic: [string, string] = [TOPIC_LABEL[post.topic], TOPIC_PATH[post.topic]];
  return (
    <article className="px-post-view">
      <JsonLd json={graph(organization(site.config), blogPosting(site.config, post), breadcrumbs(site.config, [["Blog", "/bai-viet"], topic, [post.h1, postPath(post.slug)]]))} />
      <div className="wrap doc">
        <div className="doc-head">
          <Crumbs trail={[["Blog", "/bai-viet"], topic]} />
          <h1>{post.h1}</h1>
          <AiNote />
          <p className="dated">Viết ngày {vnDate(post.written)}. Quy định và số liệu có thể đã đổi sau ngày này.</p>
          <Cover slug={post.slug} />
        </div>
        {long && (
          <aside className="doc-aside">
            <nav className="toc" aria-labelledby="muc-luc">
              <h2 id="muc-luc">Trong bài này</h2>
              <ol>{toc.map((t) => <li key={t.id}><a href={`#${t.id}`}>{t.text}</a></li>)}</ol>
            </nav>
          </aside>
        )}
        <div className="doc-body">
          <Prose html={html} />
          <Sources refs={refs} />
          <p className="ai-line">{AI_LINE}</p>
        </div>
      </div>
      {related.length > 0 && (
        <section className="band" aria-labelledby="bai-lien-quan">
          <div className="wrap">
            <h2 id="bai-lien-quan" className="section-title">Bài liên quan</h2>
            <PostCards posts={related} level={3} />
          </div>
        </section>
      )}
    </article>
  );
}
