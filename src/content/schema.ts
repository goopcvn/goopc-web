import { z } from "zod";

const day = z.iso.date();

/** Solid = in_force, half = passed (adopted, not yet in force) or ordered, hollow = draft or proposed. "info" is a non-legal fact (a figure, a quote). */
export const STATUSES = ["in_force", "passed", "ordered", "draft", "proposed", "info"] as const;
export const Status = z.enum(STATUSES);
export type Status = z.infer<typeof Status>;
export const STATUS_LABEL: Record<Status, string> = {
  in_force: "Đang có hiệu lực",
  passed: "Đã ban hành, chưa có hiệu lực",
  ordered: "Đã giao việc",
  draft: "Dự thảo",
  proposed: "Đề xuất",
  info: "Thông tin",
};

/** One file per fact: content/facts/<id>.json */
export const Fact = z.strictObject({
  id: z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/),
  claim: z.string().min(10),
  value: z.string().min(1),
  status: Status,
  source_url: z.url(),
  source_title: z.string().min(5),
  /** Word for word from the page at source_url. */
  quote: z.string().min(15),
  published: day,
  checked: day,
  /** The day a passed law starts to apply. The daily job turns it into in_force on that day. */
  effective: day.optional(),
  /** For an official scan with no text a script can read: the quote was checked by eye in this exact file. */
  pdf_sha256: z.string().regex(/^[0-9a-f]{64}$/).optional(),
  /** Present when the fact is an entry of the timeline on / and /lo-trinh. */
  timeline: z.strictObject({
    title: z.string().min(5).max(90),
    /** Sort key. */
    date: day,
    /** What the reader sees, e.g. "Có hiệu lực từ 01/01/2026". */
    date_label: z.string().min(3),
    home: z.boolean(),
  }).optional(),
}).refine((f) => f.status !== "passed" || f.effective, "a passed law needs its effective date")
  .refine((f) => !f.timeline || f.status !== "info", "a timeline entry needs a legal status");
export type Fact = z.infer<typeof Fact>;

const seo = {
  title: z.string().min(15).max(60),
  h1: z.string().min(10).max(110),
  description: z.string().min(70).max(160),
};
const slug = z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/);

export const PostSource = z.strictObject({
  id: z.string().regex(/^s\d+$/),
  url: z.url(),
  title: z.string().min(5),
  /** "official" is needed for a foreign legal or tax rule. */
  kind: z.enum(["official", "news", "company", "study", "book", "essay"]),
  /** Short passages, word for word from the page. */
  quotes: z.array(z.string().min(10)).min(1),
});
export type PostSource = z.infer<typeof PostSource>;

/** content/pages/<slug>.md. The slug is the file name. */
export const PageMeta = z.strictObject({
  ...seo,
  /** Changes only when the content changes. */
  updated: day,
  /** 2 to 4 addresses of the closest pages, e.g. "/lo-trinh". */
  related: z.array(z.string().startsWith("/")).min(2).max(4),
  /** For what no fact covers, e.g. the country table. Not watched for changes. */
  sources: z.array(PostSource).optional(),
});
export type PageMeta = z.infer<typeof PageMeta>;

export const TOPICS = ["the-gioi", "lam-mot-minh"] as const;
export const TOPIC_LABEL = { "the-gioi": "Thế giới", "lam-mot-minh": "Làm một mình" } as const;
export const TOPIC_PATH = { "the-gioi": "/the-gioi", "lam-mot-minh": "/bai-viet/chu-de/lam-mot-minh" } as const;

/** content/posts/<slug>.md */
export const PostMeta = z.strictObject({
  ...seo,
  topic: z.enum(TOPICS),
  written: day,
  publish: day,
  /** Only the owner's own answer fills this in. */
  approved: day.nullable().optional(),
  sources: z.array(PostSource).min(3),
});
export type PostMeta = z.infer<typeof PostMeta>;

export type Page = PageMeta & { slug: string; body: string };
export type Post = PostMeta & { slug: string; body: string };
export { slug as Slug };
