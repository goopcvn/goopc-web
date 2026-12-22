import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Shell } from "@/components/chrome";
import { PostView } from "@/components/post-view";
import { pageMetadata } from "@/lib/seo";
import { getSite, postPath } from "@/lib/site";

export const dynamicParams = false;
// A static export refuses an empty list, so with no live post it builds a stand-in that postbuild deletes.
export function generateStaticParams() {
  const { posts } = getSite();
  return posts.length ? posts.map((p) => ({ slug: p.slug })) : [{ slug: "__none__" }];
}

export async function generateMetadata({ params }: PageProps<"/bai-viet/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const site = getSite();
  const post = site.posts.find((p) => p.slug === slug);
  return post
    ? pageMetadata(site, { path: postPath(slug), title: post.title, description: post.description, type: "article", image: `/share/${slug}.png`, feed: "/bai-viet/rss.xml" })
    : {};
}

export default async function PostPage({ params }: PageProps<"/bai-viet/[slug]">) {
  const { slug } = await params;
  const site = getSite();
  const post = site.posts.find((p) => p.slug === slug);
  if (!post) notFound();
  return (
    <Shell site={site} current="/bai-viet">
      <PostView site={site} post={post} />
    </Shell>
  );
}
