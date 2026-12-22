// Pieces shared by the pages: breadcrumbs, source list, related links, timeline, post cards.
import { TOPIC_LABEL, type Post } from "@/content/schema";
import { coverSvg } from "@/lib/cover";
import { vnDate } from "@/lib/format";
import { saysStatus, type Ref } from "@/lib/markdown";
import { label, postPath, type Entry, type Site } from "@/lib/site";
import { Mark, StatusTag } from "./marks";

export const AI_LINE = "Trang này do AI viết và cập nhật. Đây là thông tin tham khảo, không phải tư vấn pháp lý hay thuế.";

/** At the top, so it comes before the text it is about. */
export const AiNote = () => <p className="px-ai-note dated">Do AI viết và cập nhật. <a href="/cach-lam-viec">Cách kiểm tra</a></p>;

export const JsonLd = ({ json }: { json: string }) => <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: json }} />;

export const Prose = ({ html }: { html: string }) => (html ? <div className="px-prose prose" dangerouslySetInnerHTML={{ __html: html }} /> : null);

export const Crumbs = ({ trail }: { trail: [name: string, href: string][] }) => (
  <nav className="px-crumbs crumbs" aria-label="Đường dẫn">
    <ol>{[["Trang chủ", "/"], ...trail].map(([name, href]) => <li key={href}><a href={href}>{name}</a></li>)}</ol>
  </nav>
);

export function Sources({ refs }: { refs: Ref[] }) {
  if (!refs.length) return null;
  return (
    <section className="px-sources sources" aria-labelledby="nguon">
      <h2 id="nguon">Nguồn</h2>
      <ol>
        {refs.map((r) => (
          <li key={r.n} id={`nguon-${r.n}`}>
            <span className="source-n" aria-hidden="true">{r.n}</span>
            <div>
              <a href={r.url} rel="noopener">{r.title}</a>{r.scan && " (bản quét)"}
              <span className="source-meta">
                {r.status ? <StatusTag status={r.status} /> : r.kind}
                <span>{new URL(r.url).host.replace(/^www\./, "")}</span>
              </span>
            </div>
          </li>
        ))}
      </ol>
    </section>
  );
}

export function Related({ site, hrefs }: { site: Site; hrefs: string[] }) {
  const list = hrefs.filter((h) => site.paths.has(h.split("#")[0]));
  if (!list.length) return null;
  return (
    <nav className="px-related related" aria-labelledby="lien-quan">
      <h2 id="lien-quan">Xem tiếp</h2>
      <ul>{list.map((h) => <li key={h}><a href={h}>{label(site, h.split("#")[0])}</a></li>)}</ul>
    </nav>
  );
}

/** The full timeline. The line is solid up to what is in force and dashed for what is not yet. */
export function Timeline({ entries, byId }: { entries: Entry[]; byId: Map<string, number> }) {
  if (!entries.length) return <p className="empty">Chưa có mốc nào được xác nhận từ nguồn chính thức.</p>;
  return (
    <ol className="px-timeline timeline">
      {entries.map((f) => (
        <li key={f.id} id={f.id} className={f.status === "in_force" ? "is-decided" : "is-open"}>
          <Mark status={f.status} />
          <div>
            <p className="timeline-when">
              {!saysStatus(f.timeline.date_label, f.status) && <StatusTag status={f.status} />}
              <span>{f.timeline.date_label}</span>
            </p>
            <h2>{f.timeline.title}</h2>
            <p>{f.claim}<sup className="cite"><a href={`#nguon-${byId.get(f.id)}`} aria-label={`Nguồn ${byId.get(f.id)}`}>{byId.get(f.id)}</a></sup></p>
            <p className="timeline-source">
              <span><a href={f.source_url} rel="noopener">{f.source_title}</a>{f.pdf_sha256 && " (bản quét)"}</span>
              <span>Kiểm tra {vnDate(f.checked)}</span>
            </p>
          </div>
        </li>
      ))}
    </ol>
  );
}

export const Cover = ({ slug }: { slug: string }) => <div className="px-cover cover" aria-hidden="true" dangerouslySetInnerHTML={{ __html: coverSvg(slug) }} />;

export function PostCards({ posts, level = 2, lead }: { posts: Post[]; level?: 2 | 3; lead?: boolean }) {
  const H = `h${level}` as "h2" | "h3";
  return (
    <ul className={`px-post-cards cards${lead && posts.length % 3 !== 0 ? " cards-lead" : ""}`}>
      {posts.map((p) => (
        <li key={p.slug}>
          <a href={postPath(p.slug)}>
            <Cover slug={p.slug} />
            <span className="card-meta">{TOPIC_LABEL[p.topic]}, {vnDate(p.publish)}</span>
            <H>{p.h1}</H>
            <span className="card-text">{p.description}</span>
          </a>
        </li>
      ))}
    </ul>
  );
}
