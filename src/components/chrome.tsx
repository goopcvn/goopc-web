// Header and footer. Plain links: every page is a static file.
import { logoShapes } from "@/lib/cover";
import { label, navLinks, operatorLine, questionPages, type Site } from "@/lib/site";

export const Logo = () => (
  <svg className="px-logo logo" viewBox="-2 -2 666 144" role="img" aria-label="GoOPC" dangerouslySetInnerHTML={{ __html: logoShapes("currentColor") }} />
);

export function Header({ site, current, blue }: { site: Site; current?: string; blue?: boolean }) {
  const links = navLinks(site);
  const items = links.map(([href, name]) => (
    <li key={href}><a href={href} aria-current={current === href ? "page" : undefined}>{name}</a></li>
  ));
  return (
    <header className={`px-header header ${blue ? "header-blue" : "header-plain"}`}>
      <a className="skip" href="#noi-dung">Tới nội dung</a>
      <div className="wrap header-row">
        <a className="header-logo" href="/" aria-label="GoOPC, trang chủ"><Logo /></a>
        <nav className="nav" aria-label="Chính"><ul>{items}</ul></nav>
        <details className="menu">
          <summary>Menu<span className="menu-icon" aria-hidden="true"><i /><i /></span></summary>
          <nav aria-label="Chính"><ul>{items}</ul></nav>
        </details>
      </div>
    </header>
  );
}

export function Footer({ site }: { site: Site }) {
  const column = (title: string, hrefs: string[], extra: [string, string][] = []) => {
    const list: [string, string][] = [...hrefs.filter((h) => site.paths.has(h)).map((h): [string, string] => [h, label(site, h)]), ...extra];
    return list.length ? (
      <div key={title}>
        <h2>{title}</h2>
        <ul>{list.map(([href, name]) => <li key={href}><a href={href}>{name}</a></li>)}</ul>
      </div>
    ) : null;
  };
  const contact: [string, string] = site.config.email
    ? [`mailto:${site.config.email}`, site.config.email]
    : [`${site.config.repo}/issues`, "Liên hệ, báo lỗi"];
  return (
    <footer className="px-footer footer">
      <div className="wrap">
        <div className="footer-grid">
          <div className="footer-about">
            <a href="/" aria-label="GoOPC, trang chủ"><Logo /></a>
            <p>Do AI viết và cập nhật, có nguồn và ngày kiểm tra. Không phải tư vấn pháp lý hay thuế.</p>
          </div>
          {column("Theo dõi", ["/lo-trinh", "/thay-doi", "/the-gioi", "/bai-viet", "/bai-viet/chu-de/lam-mot-minh"])}
          {column("Hỏi đáp", questionPages(site))}
          {column("Về GoOPC", ["/gioi-thieu", "/cach-lam-viec", "/quyen-rieng-tu"], [contact])}
        </div>
        <div className="footer-small">
          {site.config.operator && <p>{operatorLine(site.config.operator)}</p>}
          {site.config.ga4 && <p><button type="button" data-cookie="open">Lựa chọn cookie</button></p>}
          <p>Dữ liệu lộ trình: <a href="/lo-trinh.json">JSON</a> và <a href="/lo-trinh.xml">RSS</a>, dùng lại tự do kèm liên kết.</p>
        </div>
      </div>
    </footer>
  );
}

export function Shell({ site, current, blue, children }: { site: Site; current?: string; blue?: boolean; children: React.ReactNode }) {
  return (
    <>
      <Header site={site} current={current} blue={blue} />
      <main id="noi-dung">{children}</main>
      <Footer site={site} />
    </>
  );
}
