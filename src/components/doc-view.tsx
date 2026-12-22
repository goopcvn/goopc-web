// A tracked page: the answer, then the timeline or the list the address calls for, then sources.
import { vnDate, oldest } from "@/lib/format";
import { refList, renderMarkdown, splitLead, wordCount } from "@/lib/markdown";
import { article, breadcrumbs, graph, organization } from "@/lib/seo";
import type { Site } from "@/lib/site";
import type { Page } from "@/content/schema";
import { AI_LINE, AiNote, Crumbs, JsonLd, Prose, Related, Sources } from "./blocks";

export interface DocProps {
  site: Site;
  path: string;
  crumb: string;
  h1: string;
  description: string;
  page?: Page;
  /** Facts shown outside the text, such as the timeline. */
  extraFacts?: string[];
  related?: string[];
  schema?: object[];
  /** Drawn between the lead and the first h2. */
  middle?: (byId: Map<string, number>) => React.ReactNode;
  after?: React.ReactNode;
  wide?: boolean;
}

export function DocView({ site, path, crumb, h1, description, page, extraFacts = [], related, schema = [], middle, after }: DocProps) {
  const { refs, byId } = refList(site, page, extraFacts);
  const body = page?.body ?? "";
  const [lead, rest] = middle ? splitLead(body) : [body, ""];
  const first = renderMarkdown(site, lead, byId);
  const second = renderMarkdown(site, rest, byId);
  const toc = [...first.toc, ...second.toc];
  const checked = oldest([...byId.keys()].flatMap((id) => site.facts.get(id)?.checked ?? []));
  const modified = page?.updated;
  return (
    <div className="px-doc-view wrap doc">
      <JsonLd json={graph(
        organization(site.config),
        ...(modified ? [article(site.config, { path, headline: h1, description, modified })] : []),
        breadcrumbs(site.config, [[crumb, path]]),
        ...schema,
      )} />
      <div className="doc-head">
        <Crumbs trail={[[crumb, path]]} />
        <h1>{h1}</h1>
        <AiNote />
        {checked ? <p className="dated">Kiểm tra lần cuối: <time dateTime={checked}>{vnDate(checked)}</time></p>
          : modified ? <p className="dated">Viết ngày <time dateTime={modified}>{vnDate(modified)}</time></p> : null}
      </div>
      {toc.length >= 3 && wordCount(body) >= 450 && (
        <aside className="doc-aside">
          <nav className="toc" aria-labelledby="muc-luc">
            <h2 id="muc-luc">Trong trang này</h2>
            <ol>{toc.map((t) => <li key={t.id}><a href={`#${t.id}`}>{t.text}</a></li>)}</ol>
          </nav>
        </aside>
      )}
      <div className="doc-body">
        <Prose html={first.html} />
        {middle?.(byId)}
        <Prose html={second.html} />
        {after}
        <Sources refs={refs} />
        <Related site={site} hrefs={related ?? page?.related ?? []} />
        <p className="ai-line">{AI_LINE}</p>
      </div>
    </div>
  );
}
