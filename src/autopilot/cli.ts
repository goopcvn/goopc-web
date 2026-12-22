// pnpm job:<name>. `job:daily --dry-run --replace <source id>=<file>` runs every gate and publishes nothing.
// `job:support <slug…>` runs gate 5 over pages or posts (needs AUTOPILOT=on and ANTHROPIC_API_KEY).
import { appendFileSync, readFileSync } from "node:fs";
import { loadFacts } from "@/content/load";
import { monthSpend } from "./budget";
import { realCtx, readText } from "./ctx";
import { daily } from "./daily";
import { discover } from "./discover";
import { loadDocs } from "./docs";
import { alert, openIssue } from "./issues";
import { review } from "./review";
import { ship } from "./ship";
import { docSentences, support } from "./support";
import { REPORT, weekly } from "./weekly";

const ctx = realCtx();
const [job, ...args] = process.argv.slice(2);
const env = process.env;
const dryRun = args.includes("--dry-run") || env.DRY_RUN === "true";

async function main(): Promise<number> {
  if (job === "discover") {
    // A dry run changes no list.
    const changed = dryRun ? false : await discover(ctx);
    if (env.GITHUB_OUTPUT) appendFileSync(env.GITHUB_OUTPUT, `reader=${changed}\n`);
  } else if (job === "daily") {
    const replace: Record<string, string> = {};
    const pairs = args.flatMap((a, i) => (args[i - 1] === "--replace" ? [a] : [])).concat(env.DRY_REPLACE ? [env.DRY_REPLACE] : []);
    for (const pair of pairs) {
      const at = pair.indexOf("=");
      if (at < 1) throw new Error("--replace takes <source id>=<file>");
      replace[pair.slice(0, at)] = readFileSync(pair.slice(at + 1), "utf8");
    }
    if (dryRun !== pairs.length > 0) throw new Error("--dry-run and --replace <source id>=<file> go together");
    console.log(JSON.stringify(await daily(ctx, { dryRun, replace }), null, 2));
  } else if (job === "ship") {
    if (!dryRun) await ship(ctx);
  } else if (job === "weekly") console.log(await weekly(ctx));
  else if (job === "review") {
    const issue = await review(ctx);
    if (issue) await openIssue(ctx, issue.title, issue.body);
    else console.log("nothing to review today");
  } else if (job === "issue") {
    if (args[0] === "report") {
      const report = readText(ctx, REPORT);
      if (report) await openIssue(ctx, `Báo cáo tuần ${ctx.today}`, report);
    } else await alert(ctx, `Lần chạy ${env.GITHUB_WORKFLOW ?? "?"} ngày ${ctx.today} bị lỗi: ${env.GITHUB_SERVER_URL}/${env.GITHUB_REPOSITORY}/actions/runs/${env.GITHUB_RUN_ID}`);
  } else if (job === "support") {
    const slugs = args.filter((a) => !a.startsWith("-"));
    const docs = loadDocs(ctx);
    const unknown = slugs.filter((s) => !docs.some((d) => d.slug === s));
    if (!slugs.length || unknown.length) throw new Error(`usage: job:support <slug…>${unknown.length ? `; unknown: ${unknown.join(", ")}` : ""}`);
    const facts = loadFacts(ctx.root);
    const spent = monthSpend(ctx);
    let total = 0, bad = 0;
    // One document a call keeps its quotes together and the request small.
    for (const d of docs.filter((d) => slugs.includes(d.slug))) {
      for (const v of await support(ctx, docSentences(d, facts), `support ${d.slug}`)) {
        total++;
        if (!v.supported) bad++;
        console.log(`${v.supported ? "supported" : "NOT"}\t${v.where}\t${v.text}${v.supported ? "" : `\n\t\t${v.reason}`}`);
      }
    }
    console.log(`${total} sentences, ${bad} not supported, $${(monthSpend(ctx) - spent).toFixed(4)}`);
    return bad ? 1 : 0;
  } else throw new Error(`unknown job ${job}`);
  return 0;
}
// Exit by hand: a socket a slow site holds open would keep the job running.
main().then((code) => process.exit(code), (e: Error) => { console.error(e.message); process.exit(1); });
