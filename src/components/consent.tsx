// Google Analytics only after a yes. A plain inline script: the pages need no React in the browser for this.
// Nothing is sent to Google, and no cookie is set, before the visitor agrees.
const run = (id: string, host: string) => {
  const KEY = "goopc-ga", box = document.getElementById("cookie-box")!;
  const w = window as unknown as Record<string, unknown> & { dataLayer: unknown[] };
  let loaded = false;
  const read = () => { try { return localStorage.getItem(KEY); } catch { return null; } };
  const start = () => {
    w[`ga-disable-${id}`] = false;
    if (loaded || location.hostname !== host) return;
    loaded = true;
    w.dataLayer = w.dataLayer || [];
    // gtag.js reads the arguments object itself, not an array.
    const gtag: (...a: unknown[]) => void = function () { w.dataLayer.push(arguments); };
    gtag("consent", "default", { ad_storage: "denied", ad_user_data: "denied", ad_personalization: "denied", analytics_storage: "granted" });
    gtag("js", new Date());
    gtag("config", id, { allow_google_signals: false, allow_ad_personalization_signals: false });
    const s = document.createElement("script");
    s.async = true;
    s.src = `https://www.googletagmanager.com/gtag/js?id=${id}`;
    document.head.appendChild(s);
  };
  const stop = () => {
    w[`ga-disable-${id}`] = true;
    for (const c of document.cookie.split("; ")) {
      const name = c.split("=")[0];
      if (name.startsWith("_ga")) for (const d of ["", `; domain=.${location.hostname}`]) document.cookie = `${name}=; path=/; max-age=0${d}`;
    }
  };
  document.addEventListener("click", (e) => {
    const choice = (e.target as Element).closest?.("[data-cookie]")?.getAttribute("data-cookie");
    if (!choice) return;
    if (choice === "open") { box.hidden = false; box.querySelector("button")!.focus(); return; }
    try { localStorage.setItem(KEY, choice); } catch { /* asked again next time */ }
    box.hidden = true;
    if (choice === "yes") start(); else stop();
  });
  const saved = read();
  if (saved === "yes") start(); else if (saved !== "no") box.hidden = false;
};

export const Consent = ({ id, host }: { id: string; host: string }) => (
  <>
    <section id="cookie-box" className="px-consent consent" aria-label="Lựa chọn cookie" hidden suppressHydrationWarning>
      <p>Cho GoOPC dùng cookie của Google Analytics để đếm lượt xem? Từ chối thì trang vẫn đọc bình thường. <a href="/quyen-rieng-tu">Xem chi tiết</a></p>
      <div>
        <button type="button" data-cookie="no">Từ chối</button>
        <button type="button" data-cookie="yes">Đồng ý</button>
      </div>
    </section>
    <script dangerouslySetInnerHTML={{ __html: `(${run.toString()})(${JSON.stringify(id)},${JSON.stringify(host)})` }} />
  </>
);
