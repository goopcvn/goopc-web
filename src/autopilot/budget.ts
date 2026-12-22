// The spend ledger. A call is priced from its `usage` and refused when this month's spend plus its estimate
// would pass the cap. The workspace's own $10 limit stays the hard backstop.
import { type Ctx, readJson, writeJson } from "./ctx";

/** $ per million tokens. Haiku's price holds for prompts up to 100K tokens. */
export const PRICES = {
  "claude-haiku-5-5": { in: 0.1, out: 0.5, cacheRead: 0.01, cacheWrite: 0.125 },
  "claude-sonnet-5-6": { in: 2, out: 10, cacheRead: 0.1, cacheWrite: 2.5 },
} as const;
export type Model = keyof typeof PRICES;
export const CAP_USD = 9.5;

export interface Usage { input_tokens: number; output_tokens: number; cache_read_input_tokens?: number | null; cache_creation_input_tokens?: number | null }
export interface Ledger { months: Record<string, { usd: number; calls: number }>; last: { date: string; model: Model; purpose: string; usd: number }[] }

export const costOf = (model: Model, u: Usage) => {
  const p = PRICES[model];
  return +((u.input_tokens * p.in + u.output_tokens * p.out + (u.cache_read_input_tokens ?? 0) * p.cacheRead + (u.cache_creation_input_tokens ?? 0) * p.cacheWrite) / 1e6).toFixed(6);
};
export const loadLedger = (ctx: Ctx) => readJson<Ledger>(ctx, "state/spend.json", { months: {}, last: [] });
export const monthSpend = (ctx: Ctx) => loadLedger(ctx).months[ctx.today.slice(0, 7)]?.usd ?? 0;

export class BudgetError extends Error {}
export function assertAffordable(ctx: Ctx, estimate: number) {
  const spent = monthSpend(ctx);
  if (spent + estimate > CAP_USD) throw new BudgetError(`month cap: $${spent.toFixed(2)} spent, next call up to $${estimate.toFixed(2)}, cap $${CAP_USD}`);
}
export function record(ctx: Ctx, model: Model, purpose: string, usd: number) {
  const l = loadLedger(ctx);
  const k = ctx.today.slice(0, 7);
  const m = l.months[k] ?? { usd: 0, calls: 0 };
  l.months[k] = { usd: +(m.usd + usd).toFixed(6), calls: m.calls + 1 };
  l.last = [...l.last, { date: ctx.today, model, purpose, usd }].slice(-50);
  writeJson(ctx, "state/spend.json", l);
}
