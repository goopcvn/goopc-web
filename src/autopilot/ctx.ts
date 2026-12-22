// What every job is given: the repo, the environment, and the doors to the outside, so tests can swap them.
import { execFile } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { vnToday } from "@/content/load";
import type { AiClient } from "./ai";

export type Env = Record<string, string | undefined>;
export type Run = (cmd: string, args: string[], env?: Env) => Promise<string>;

export interface Ctx {
  root: string;
  env: Env;
  today: string;
  fetch: typeof fetch;
  run: Run;
  ai?: AiClient;
  log: (line: string) => void;
  sleep: (ms: number) => Promise<unknown>;
}

const SECRETS = ["ANTHROPIC_API_KEY", "CLOUDFLARE_API_TOKEN", "READER_KEY", "READER_URL", "GSC_SERVICE_ACCOUNT", "GH_TOKEN", "GITHUB_TOKEN"];
export const withoutSecrets = (env: Env): Env => Object.fromEntries(Object.entries(env).filter(([k]) => !SECRETS.includes(k)));

export const realCtx = (root = process.cwd()): Ctx => ({
  root,
  env: process.env,
  today: vnToday(),
  fetch,
  run: (cmd, args, env = withoutSecrets(process.env)) =>
    new Promise((ok, fail) => {
      execFile(cmd, args, { cwd: root, env: env as NodeJS.ProcessEnv, maxBuffer: 1 << 26, timeout: 20 * 60_000 }, (e, out, err) =>
        e ? fail(new Error(`${cmd} ${args.join(" ")}: ${`${err}\n${out}`.trim().slice(-1500)}`)) : ok(out));
    }),
  log: (l) => console.log(l),
  sleep: (ms) => new Promise((r) => setTimeout(r, ms)),
});

/** The off switch: anything but exactly "on" means free checks only. */
export const isOn = (ctx: Ctx) => ctx.env.AUTOPILOT === "on";

export const file = (ctx: Ctx, p: string) => path.join(ctx.root, p);
export const readText = (ctx: Ctx, p: string) => (existsSync(file(ctx, p)) ? readFileSync(file(ctx, p), "utf8") : null);
export function writeText(ctx: Ctx, p: string, s: string) {
  mkdirSync(path.dirname(file(ctx, p)), { recursive: true });
  writeFileSync(file(ctx, p), s);
}
export function readJson<T>(ctx: Ctx, p: string, or: T): T {
  const s = readText(ctx, p);
  return s === null ? or : (JSON.parse(s) as T);
}
export const writeJson = (ctx: Ctx, p: string, v: unknown) => writeText(ctx, p, JSON.stringify(v, null, 2) + "\n");

export const addDays = (day: string, n: number) => new Date(Date.parse(day) + n * 86_400_000).toISOString().slice(0, 10);
