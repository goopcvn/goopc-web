import type { Metadata } from "next";
import { BlogIndex } from "@/components/blog-index";
import { Shell } from "@/components/chrome";
import { pageMetadata } from "@/lib/seo";
import { getSite } from "@/lib/site";

const H1 = "Blog về doanh nghiệp một người";
const DESCRIPTION = "Bài viết về doanh nghiệp một người ở các nước và cách làm việc một mình: AI, công cụ, sách. Mỗi bài dẫn nguồn để bạn đọc thêm và tự kiểm tra.";

export const generateMetadata = (): Metadata =>
  pageMetadata(getSite(), { path: "/bai-viet", title: H1, description: DESCRIPTION, feed: "/bai-viet/rss.xml" });

export default function Blog() {
  const site = getSite();
  return (
    <Shell site={site} current="/bai-viet">
      <BlogIndex site={site} path="/bai-viet" h1={H1} intro="Mô hình này ở các nước khác và cách một người tự làm việc của mình." trail={[["Blog", "/bai-viet"]]} posts={site.posts} />
    </Shell>
  );
}
