import type { Metadata } from "next";
import { Crumbs, JsonLd } from "@/components/blocks";
import { Shell } from "@/components/chrome";
import { vnDate } from "@/lib/format";
import { breadcrumbs, graph, organization, pageMetadata } from "@/lib/seo";
import { getSite, label } from "@/lib/site";

const H1 = "Thay đổi trên GoOPC";
const DESCRIPTION = "Mỗi thay đổi AI đã làm trên GoOPC: ngày, nội dung đổi, trang bị ảnh hưởng và nguồn. Bạn cũng có thể theo dõi bằng RSS.";

export const generateMetadata = (): Metadata =>
  pageMetadata(getSite(), { path: "/thay-doi", title: "Thay đổi mới nhất trên GoOPC", description: DESCRIPTION, feed: "/thay-doi.xml" });

export default function Changes() {
  const site = getSite();
  return (
    <Shell site={site} current="/thay-doi">
      <div className="wrap index">
        <JsonLd json={graph(organization(site.config), breadcrumbs(site.config, [["Thay đổi", "/thay-doi"]]))} />
        <Crumbs trail={[["Thay đổi", "/thay-doi"]]} />
        <h1>{H1}</h1>
        <p className="lead">Mỗi thay đổi AI đã làm, có ngày và nguồn. Theo dõi bằng <a href="/thay-doi.xml">RSS</a>.</p>
        <ol className="changes">
          {site.changes.map((c) => (
            <li key={`${c.date} ${c.title}`}>
              <time dateTime={c.date}>{vnDate(c.date)}</time>
              <div>
                <h2>{c.title}</h2>
                <p>{c.detail}</p>
                <p className="changes-links">
                  {c.paths.filter((p) => site.paths.has(p.split("#")[0])).map((p) => <a key={p} href={p}>{label(site, p.split("#")[0])}</a>)}
                  {c.source_url && /^https?:/.test(c.source_url) && <a href={c.source_url} rel="noopener">Nguồn</a>}
                </p>
              </div>
            </li>
          ))}
        </ol>
      </div>
    </Shell>
  );
}
