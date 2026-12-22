import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Shell } from "@/components/chrome";
import { DocView } from "@/components/doc-view";
import { pageMetadata } from "@/lib/seo";
import { getSite, label, pageBySlug } from "@/lib/site";

// /lo-trinh and /the-gioi have their own routes.
const OWN = ["lo-trinh", "the-gioi"];
export const dynamicParams = false;
export const generateStaticParams = () => getSite().pages.filter((p) => !OWN.includes(p.slug)).map((p) => ({ slug: p.slug }));

export async function generateMetadata({ params }: PageProps<"/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const site = getSite();
  const page = pageBySlug(site, slug);
  return page ? pageMetadata(site, { path: `/${slug}`, title: page.title, description: page.description, type: "article" }) : {};
}

export default async function ContentPage({ params }: PageProps<"/[slug]">) {
  const { slug } = await params;
  const site = getSite();
  const page = pageBySlug(site, slug);
  if (!page) notFound();
  return (
    <Shell site={site} current={`/${slug}`}>
      <DocView site={site} path={`/${slug}`} crumb={label(site, `/${slug}`)} h1={page.h1} description={page.description} page={page} />
    </Shell>
  );
}
