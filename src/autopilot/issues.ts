// The only messages the jobs send: GitHub issues, with no assignee and no mention (the repo is public).
import type { Ctx } from "./ctx";

export const ALERT_TITLE = "Lỗi tự động";
/** Nothing in an issue may notify a person, whatever a fetched page or an error said. */
export const quiet = (s: string) => s.replace(/@/g, "(at)").slice(0, 60_000);

const gh = (ctx: Ctx, args: string[]) => ctx.run("gh", args, ctx.env);

export const openIssue = (ctx: Ctx, title: string, body: string) => gh(ctx, ["issue", "create", "--title", quiet(title), "--body", quiet(body)]);

/** One alert issue: opened once, then commented on. */
export async function alert(ctx: Ctx, body: string) {
  const open = JSON.parse((await gh(ctx, ["issue", "list", "--state", "open", "--limit", "50", "--json", "number,title"])) || "[]") as { number: number; title: string }[];
  const found = open.find((i) => i.title === ALERT_TITLE);
  if (found) await gh(ctx, ["issue", "comment", String(found.number), "--body", quiet(body)]);
  else await openIssue(ctx, ALERT_TITLE, body);
}
