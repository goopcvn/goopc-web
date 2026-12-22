import type { Metadata } from "next";
import { BlogIndex } from "@/components/blog-index";
import { Shell } from "@/components/chrome";
import { pageMetadata } from "@/lib/seo";
import { getSite } from "@/lib/site";

const PATH = "/bai-viet/chu-de/lam-mot-minh";
const DESCRIPTION = "Làm việc một mình: giao gì cho AI, dùng công cụ nào, đọc sách gì và làm sao giữ mọi thứ gọn. Các bài đều dẫn nguồn để bạn tự kiểm tra.";

export const generateMetadata = (): Metadata =>
  pageMetadata(getSite(), { path: PATH, title: "Làm một mình: AI, công cụ và sách", description: DESCRIPTION, feed: "/bai-viet/rss.xml" });

export default function AloneTopic() {
  const site = getSite();
  return (
    <Shell site={site} current="/bai-viet">
      <BlogIndex site={site} path={PATH} h1="Làm một mình" intro="Chạy một việc kinh doanh khi chỉ có bạn: AI, công cụ và sách." trail={[["Blog", "/bai-viet"], ["Làm một mình", PATH]]} posts={site.posts.filter((p) => p.topic === "lam-mot-minh")} />
    </Shell>
  );
}
