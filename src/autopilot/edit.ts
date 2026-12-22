// Page edits a model proposes: applied to copies, checked, then written.
import { z } from "zod";
import { PageMeta, PostMeta } from "@/content/schema";
import { unsafeText } from "./check";
import { type Ctx, readText } from "./ctx";
import { type Doc, isPage, rewrite, type Writer } from "./docs";

export const Edits = z.array(z.strictObject({
  slug: z.string(), title: z.string(), h1: z.string(), description: z.string(),
  replace: z.array(z.strictObject({ find: z.string(), with: z.string() })),
}));

const textOf = (d: Doc) => `${d.title}\n${d.h1}\n${d.description}\n${d.body}`;

export interface Edited { old: Doc; next: Doc }

export function edit(docs: Doc[], edits: z.infer<typeof Edits>, today: string) {
  const problems: string[] = [];
  const out: Edited[] = edits.flatMap((e) => {
    const old = docs.find((d) => d.slug === e.slug);
    if (!old) { problems.push(`no page ${e.slug}`); return []; }
    let body = old.body;
    for (const r of e.replace) {
      if (!r.find || body.split(r.find).length !== 2) problems.push(`${e.slug}: text to replace not found once: "${r.find.slice(0, 60)}"`);
      else body = body.replace(r.find, () => r.with);
    }
    const next: Doc = { ...old, body, title: e.title || old.title, h1: e.h1 || old.h1, description: e.description || old.description };
    if (textOf(next) === textOf(old)) return [];
    if (isPage(old)) (next as Doc & { updated: string }).updated = today;
    const { slug: _s, body: _b, path: _p, address: _a, ...meta } = next;
    const parsed = (isPage(old) ? PageMeta : PostMeta).safeParse(meta);
    if (!parsed.success) problems.push(`${e.slug}: ${parsed.error.message.slice(0, 200)}`);
    for (const p of unsafeText(textOf(next))) if (!unsafeText(textOf(old)).includes(p)) problems.push(`${e.slug}: ${p}`);
    return [{ old, next }];
  });
  return { out, problems };
}

/** A page whose cited fact changed counts as changed even when its words stay. */
export function saveDocs(ctx: Ctx, files: Writer, edits: Edited[], affected: Doc[]) {
  for (const d of affected) {
    const e = edits.find((x) => x.next === d);
    if (!e && !isPage(d)) continue;
    const fresh = <K extends "title" | "h1" | "description" | "body">(k: K) => (e && e.next[k] !== e.old[k] ? e.next[k] : undefined);
    files.write(d.path, rewrite(readText(ctx, d.path)!, {
      title: fresh("title"), h1: fresh("h1"), description: fresh("description"), body: fresh("body"),
      updated: isPage(d) ? ctx.today : undefined,
    }));
  }
}
