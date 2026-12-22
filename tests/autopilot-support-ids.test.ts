import { expect, it } from "vitest";
import { docSentences } from "@/autopilot/support";
import type { Post } from "@/content/schema";

it("quotes of two posts never share an id in one batch", () => {
  const post = (slug: string, quote: string) => ({ slug, title: "t", h1: "h", description: "d", body: "Câu có nguồn. [[s1]]", sources: [{ id: "s1", url: "https://a.vn", title: "A", kind: "news", quotes: [quote] }] }) as unknown as Post;
  const ids = ["a", "b"].map((x) => docSentences(post(x, `quote ${x}`), new Map()).at(-1)!.quotes[0].id);
  expect(new Set(ids).size).toBe(2);
});
