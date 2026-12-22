import type { Metadata } from "next";
import { JsonLd, PostCards } from "@/components/blocks";
import { Shell } from "@/components/chrome";
import { Mark } from "@/components/marks";
import { STATUS_LABEL } from "@/content/schema";
import { oldest, vnDate } from "@/lib/format";
import { HOME } from "@/lib/home";
import { graph, organization, pageMetadata } from "@/lib/seo";
import { saysStatus } from "@/lib/markdown";
import { counts, getSite, label, questionPages } from "@/lib/site";

export const generateMetadata = (): Metadata =>
  pageMetadata(getSite(), { path: "/", title: HOME.title, description: HOME.description, feed: "/thay-doi.xml" });

export default function Home() {
  const site = getSite();
  const { inForce, notYet } = counts(site.timeline);
  const entries = site.timeline.filter((e) => e.timeline.home);
  const checked = oldest(site.timeline.map((e) => e.checked));
  const last = site.changes[0];
  const questions = questionPages(site);
  const posts = site.posts.slice(0, 3);
  return (
    <Shell site={site} current="/" blue>
      <JsonLd json={graph(organization(site.config), { "@type": "WebSite", name: site.config.name, url: site.config.url, inLanguage: "vi" })} />
      <div className="hero">
        <div className="wrap">
          <h1>{HOME.headline}</h1>
          <div className="hero-row">
            <div className="hero-text">
              <p>{HOME.intro} Trang do <a href="/cach-lam-viec">AI viết và cập nhật</a>.</p>
              {last && (
                <p className="hero-last">
                  <span>Thay đổi gần nhất, {vnDate(last.date)}</span>
                  <a href="/thay-doi">{last.title}</a>
                </p>
              )}
            </div>
            {inForce + notYet > 0 && (
              <a className="duo" href="/lo-trinh" aria-label={`Lộ trình: ${inForce} mốc đã có hiệu lực, ${notYet} mốc chưa có hiệu lực`}>
                <span className="duo-solid"><b>{inForce}</b>đã có<br />hiệu lực</span>
                <span className="duo-ring"><b>{notYet}</b>chưa có<br />hiệu lực</span>
              </a>
            )}
          </div>
        </div>
      </div>

      <section className="section" aria-labelledby="den-hom-nay">
        <div className="wrap">
          <h2 id="den-hom-nay" className="section-title">Đến hôm nay</h2>
          {entries.length ? (
            <ul className="status-list">
              {entries.map((f) => (
                <li key={f.id}>
                  <a href={`/lo-trinh#${f.id}`}>
                    <Mark status={f.status} />
                    <b>{f.timeline.title}</b>
                    <span>
                      {!saysStatus(f.timeline.date_label, f.status) && <i>{STATUS_LABEL[f.status]}</i>}
                      {f.timeline.date_label}
                    </span>
                  </a>
                </li>
              ))}
            </ul>
          ) : <p className="empty">Chưa có mốc nào được xác nhận từ nguồn chính thức.</p>}
          <div className="section-foot">
            <a className="more" href="/lo-trinh">Xem toàn bộ lộ trình và nguồn</a>
            {checked && <p className="dated">Kiểm tra lần cuối: <time dateTime={checked}>{vnDate(checked)}</time></p>}
          </div>
        </div>
      </section>

      {questions.length > 0 && (
        <section className="section questions" aria-labelledby="cau-hoi">
          <div className="wrap">
            <h2 id="cau-hoi" className="sr-only">Câu hỏi thường gặp</h2>
            <ul>{questions.map((q) => <li key={q}><a href={q}>{label(site, q)}</a></li>)}</ul>
          </div>
        </section>
      )}

      {posts.length > 0 && (
        <section className="section" aria-labelledby="bai-moi">
          <div className="wrap">
            <h2 id="bai-moi" className="section-title">Bài mới</h2>
            <PostCards posts={posts} level={3} />
            <div className="section-foot"><a className="more" href="/bai-viet">Tất cả bài viết</a></div>
          </div>
        </section>
      )}
    </Shell>
  );
}
