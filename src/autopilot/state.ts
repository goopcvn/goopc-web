// What the jobs remember, all in state/*.json.
import type { Change } from "@/lib/site";
import { type Ctx, readJson, writeJson } from "./ctx";

export type { Change };
export interface SourceState { hash?: string; /** Short hashes of every block ever seen. */ blocks?: string[]; fails?: number; error?: string }
export interface Blocked { key: string; url: string; date: string; tries: number; reason: string }
export interface SeoMetrics { clicks: number; impressions: number; ctr: number; position: number }
export interface SeoEntry {
  date: string; page: string; type: "title" | "description" | "first_paragraph" | "section" | "new" | "fact";
  note?: string; queries?: string[]; before?: string; after?: string; mixed: boolean;
  result: null | { before: SeoMetrics; after: SeoMetrics };
}
export interface Flags { noNewPages: boolean; reviewed: string | null }

interface Shapes {
  hashes: Record<string, SourceState>;
  links: Record<string, string[]>;
  blocked: Blocked[];
  /** Read by /thay-doi. Newest last. */
  changes: Change[];
  seo: SeoEntry[];
  flags: Flags;
  published: string[];
}
const F: { [N in keyof Shapes]: [string, Shapes[N]] } = {
  hashes: ["state/hashes.json", {}],
  links: ["state/links.json", {}],
  blocked: ["state/blocked.json", []],
  changes: ["state/changes.json", []],
  seo: ["state/seo-log.json", []],
  flags: ["state/flags.json", { noNewPages: false, reviewed: null }],
  published: ["state/published.json", []],
};

export const load = <N extends keyof Shapes>(ctx: Ctx, n: N): Shapes[N] => readJson(ctx, F[n][0], structuredClone(F[n][1]));
export const save = <N extends keyof Shapes>(ctx: Ctx, n: N, v: Shapes[N]) => writeJson(ctx, F[n][0], v);

/** Records a blocked change. Returns the number of tries: after 2 it is left to the weekly report. */
export function block(ctx: Ctx, key: string, url: string, reason: string): number {
  const all = load(ctx, "blocked");
  const old = all.find((b) => b.key === key);
  const tries = (old?.tries ?? 0) + 1;
  save(ctx, "blocked", [...all.filter((b) => b.key !== key), { key, url, date: ctx.today, tries, reason: reason.slice(0, 2000) }]);
  ctx.log(`blocked ${key} (try ${tries}): ${reason}`);
  return tries;
}
export const unblock = (ctx: Ctx, key: string) => save(ctx, "blocked", load(ctx, "blocked").filter((b) => b.key !== key));

/** What a run leaves for `job:ship`, outside the repo's history. */
export interface RunPlan {
  deploy: boolean;
  message: string;
  /** Addresses to check after the deploy and to send to IndexNow. */
  pages: string[];
  /** Sources behind the changes, with what was remembered before, so a revert retries them. */
  items: { id: string; url: string; before: SourceState | null }[];
}
export const RUN_PLAN = ".cache/run.json";
