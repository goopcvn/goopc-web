// Commit, deploy, check, revert when the live site is wrong, tell IndexNow, remember the state.
// Who commits comes from the environment (GIT_AUTHOR_*, GIT_COMMITTER_*), set by the workflow.
import { existsSync, readdirSync } from "node:fs";
import { type Ctx, file, readJson, withoutSecrets } from "./ctx";
import { block, load, type RunPlan, RUN_PLAN, save } from "./state";

const CONTENT = ["content", "state/published.json", "state/changes.json"];
const STATE = ["state", "config/watch.json", "config/sources.json"];

const git = (ctx: Ctx, ...args: string[]) => ctx.run("git", args);

async function commit(ctx: Ctx, paths: string[], message: string): Promise<boolean> {
  await git(ctx, "add", "--", ...paths.filter((p) => existsSync(file(ctx, p))));
  if (!(await git(ctx, "diff", "--cached", "--name-only")).trim()) return false;
  await git(ctx, "commit", "-m", message);
  return true;
}
async function push(ctx: Ctx) {
  const branch = ctx.env.GITHUB_REF_NAME || "main";
  await git(ctx, "pull", "--rebase", "--autostash", "origin", branch);
  await git(ctx, "push", "origin", `HEAD:${branch}`);
}

const canDeploy = (ctx: Ctx) => ctx.env.DEPLOY === "on" && Boolean(ctx.env.CLOUDFLARE_API_TOKEN);
async function deploy(ctx: Ctx) {
  await ctx.run("pnpm", ["build"], withoutSecrets(ctx.env));
  const { CLOUDFLARE_API_TOKEN, CLOUDFLARE_ACCOUNT_ID } = ctx.env;
  await ctx.run("pnpm", ["ship"], { ...withoutSecrets(ctx.env), CLOUDFLARE_API_TOKEN, CLOUDFLARE_ACCOUNT_ID });
}

const site = (ctx: Ctx) => readJson(ctx, "config/site.json", { url: "https://goopc.vn", indexable: false });

/** The pages that don't answer 200, after a few tries while the deploy spreads. */
async function failing(ctx: Ctx, pages: string[]): Promise<string[]> {
  let bad = [...new Set(["/", ...pages])];
  for (let i = 0; i < 4 && bad.length; i++) {
    await ctx.sleep(10_000);
    const next: string[] = [];
    for (const p of bad) {
      try {
        const r = await ctx.fetch(new URL(p, site(ctx).url), { signal: AbortSignal.timeout(20_000), headers: { "cache-control": "no-cache" } });
        if (r.status !== 200) next.push(p);
      } catch { next.push(p); }
    }
    bad = next;
  }
  return bad;
}

export async function indexNow(ctx: Ctx, pages: string[]) {
  const { url, indexable } = site(ctx);
  if (!indexable || !pages.length || !existsSync(file(ctx, "public"))) return;
  const key = readdirSync(file(ctx, "public")).find((f) => /^[a-f0-9]{32}\.txt$/.test(f))?.slice(0, -4);
  if (!key) return ctx.log("IndexNow: no key file in public/");
  try {
    const r = await ctx.fetch("https://api.indexnow.org/indexnow", {
      method: "POST", headers: { "content-type": "application/json" }, signal: AbortSignal.timeout(20_000),
      body: JSON.stringify({ host: new URL(url).host, key, keyLocation: new URL(`/${key}.txt`, url).href, urlList: pages.map((p) => new URL(p, url).href) }),
    });
    ctx.log(`IndexNow: ${r.status}`);
  } catch (e) { ctx.log(`IndexNow: ${(e as Error).message}`); }
}

export async function ship(ctx: Ctx): Promise<void> {
  const plan = readJson<RunPlan>(ctx, RUN_PLAN, { deploy: false, message: "", pages: [], items: [] });
  let failed = "";
  try {
    if (plan.deploy && ctx.env.AUTOPILOT === "on" && (await commit(ctx, CONTENT, plan.message))) {
      await push(ctx);
      const sha = (await git(ctx, "rev-parse", "HEAD")).trim();
      if (!canDeploy(ctx)) ctx.log("no deploy: DEPLOY is not on or there is no token");
      else {
        try {
          await deploy(ctx);
          const bad = await failing(ctx, plan.pages);
          if (bad.length) failed = `no 200 from ${bad.join(", ")}`;
        } catch (e) { failed = (e as Error).message; }
        if (!failed) await indexNow(ctx, plan.pages);
        else {
          await git(ctx, "revert", "--no-edit", sha);
          await push(ctx);
          const hashes = load(ctx, "hashes");
          // A first failure is read again tomorrow; a second one is left to the weekly report.
          for (const i of plan.items)
            if (block(ctx, i.id, i.url, `deploy reverted: ${failed}`) < 2) i.before ? (hashes[i.id] = i.before) : delete hashes[i.id];
          if (!plan.items.length) block(ctx, "deploy", site(ctx).url, `deploy reverted: ${failed}`);
          save(ctx, "hashes", hashes);
          await deploy(ctx);
        }
      }
    }
  } finally {
    if (await commit(ctx, STATE, `State ${ctx.today}`)) await push(ctx);
  }
  if (failed) throw new Error(`The change was reverted: ${failed}`);
}
