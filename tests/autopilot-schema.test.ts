import { expect, it } from "vitest";
import { z } from "zod";
import { ask } from "@/autopilot/ai";
import { Proposal, Sorted } from "@/autopilot/daily";
import { world } from "./autopilot.helpers";

// The API answers 400 to these; found on the first live call.
const REFUSED = /"(minimum|maximum|exclusiveMinimum|exclusiveMaximum|multipleOf|minLength|maxLength|maxItems|uniqueItems)":/;

it.each([["int", z.strictObject({ n: z.int() })], ["sorted", Sorted], ["proposal", Proposal]] as [string, z.ZodType][])("sends no schema keyword the API refuses: %s", async (_, schema) => {
  const { ctx } = world();
  ctx.env.AUTOPILOT = "on";
  let sent = "";
  ctx.ai = { messages: { create: async (p) => { sent = JSON.stringify(p.output_config); throw new Error("stop"); } } };
  await expect(ask(ctx, { model: "claude-sonnet-5-6", purpose: "t", system: "s", input: {}, schema, effort: "low", maxTokens: 100 })).rejects.toThrow("stop");
  expect(sent).toContain("json_schema");
  expect(sent).not.toMatch(REFUSED);
});
