import type { Metadata } from "next";
import { Shell } from "@/components/chrome";
import { getSite, label, navLinks } from "@/lib/site";

export const metadata: Metadata = { title: "Không tìm thấy trang | GoOPC" };

export default function NotFound() {
  const site = getSite();
  return (
    <Shell site={site}>
      <div className="wrap index lost">
        <span className="lost-ring" aria-hidden="true" />
        <h1>Không có trang này.</h1>
        <p className="lead">Địa chỉ có thể gõ sai, hoặc bài chưa tới ngày đăng.</p>
        <ul className="topics">
          <li><a href="/">{label(site, "/")}</a></li>
          {navLinks(site).map(([href, name]) => <li key={href}><a href={href}>{name}</a></li>)}
        </ul>
      </div>
    </Shell>
  );
}
