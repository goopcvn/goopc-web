// Monday: every fact against its source, dead links, the search loop, the report.
import { quoteInPage } from "@/content/gates";
import { loadAllPosts, loadFacts } from "@/content/load";
import { pageText } from "@/content/page-text";
import { CAP_USD, monthSpend } from "./budget";
import { testsAndBuild } from "./check";
import { addDays, type Ctx, isOn, writeJson, writeText } from "./ctx";
import { writer } from "./docs";
import { dueFacts } from "./effective";
import { searchConsole, total } from "./gsc";
import { makeReader, sourceList } from "./read";
import { searchLoop } from "./seo";
import { load, type RunPlan, RUN_PLAN, save } from "./state";

export const REPORT = ".cache/report.md";

export async function weekly(ctx: Ctx): Promise<string> {
  writeJson(ctx, RUN_PLAN, { deploy: false, message: "", pages: [], items: [] } satisfies RunPlan);
  const notes: string[] = [];
  const read = makeReader(ctx);
  const sources = sourceList(ctx);
  const hashes = load(ctx, "hashes");
  const pages = new Map<string, string>();
  const dead: string[] = [];
  const pdfs = new Map<string, string>();
  await Promise.all(sources.map(async (s) => {
    try {
      const got = await read(s);
      if (got.sha256) pdfs.set(s.url, got.sha256);
      else pages.set(s.url, pageText(got.html));
    }
    catch (e) { dead.push(`${s.url}: ${(e as Error).message}`); }
  }));

  const files = writer(ctx);
  const lost: string[] = [];
  let checked = 0;
  for (const f of loadFacts(ctx.root).values()) {
    const text = pages.get(f.source_url), pdf = pdfs.get(f.source_url);
    if (text === undefined && pdf === undefined) continue;
    // A scan is the same file or it is reported; it is never edited from.
    if (pdf !== undefined ? f.pdf_sha256 !== pdf : !quoteInPage(f.quote, text!)) {
      lost.push(pdf !== undefined ? `${f.id}: the PDF at ${f.source_url} is not the file that was checked` : `${f.id}: quote no longer on ${f.source_url}`);
      continue;
    }
    checked++;
    // The date moves only for a source really read with its quote found.
    if (isOn(ctx) && f.checked !== ctx.today) files.write(`content/facts/${f.id}.json`, JSON.stringify({ ...f, checked: ctx.today }, null, 2) + "\n");
  }

  const gsc = await searchConsole(ctx);
  const seoBefore = load(ctx, "seo");
  const changed = isOn(ctx) ? await searchLoop(ctx, gsc, files, notes).catch((e: Error) => { notes.push(`search loop: ${e.message}`); return [] as string[]; }) : [];
  let deploy = files.changed().length > 0;
  if (deploy) {
    const failure = await testsAndBuild(ctx);
    if (failure) {
      files.restore();
      save(ctx, "seo", seoBefore);
      notes.push(`tests or build failed, nothing changed: ${failure.slice(-600)}`);
      deploy = false;
      changed.length = 0;
    }
  }
  writeJson(ctx, RUN_PLAN, { deploy, message: `Kiểm tra hằng tuần ${ctx.today}`, pages: changed, items: [] } satisfies RunPlan);

  const month = gsc ? await gsc(addDays(ctx.today, -31), addDays(ctx.today, -3), ["page"]).then(total).catch(() => null) : null;
  const published = load(ctx, "published");
  const waiting = loadAllPosts(ctx.root).filter((p) => !published.includes(p.slug)).sort((a, b) => a.publish.localeCompare(b.publish));
  const lastApproved = waiting.filter((p) => p.approved).at(-1)?.publish;
  const list = (title: string, items: string[]) => `\n## ${title}\n${items.length ? items.map((i) => `- ${i.replace(/\s+/g, " ").slice(0, 500)}`).join("\n") : "- không có"}\n`;
  const failing = sources.filter((s) => (hashes[s.id]?.fails ?? 0) >= 3).map((s) => `${s.url} (${hashes[s.id].fails} lần): ${hashes[s.id].error ?? ""}`);

  const report = [
    `# Báo cáo tuần ${ctx.today}`,
    isOn(ctx) ? "" : "\nAUTOPILOT đang tắt: chỉ chạy các kiểm tra miễn phí.",
    !lastApproved || lastApproved < addDays(ctx.today, 21) ? "\n**Còn dưới 3 tuần bài đã duyệt.** Cần duyệt thêm một đợt." : "",
    ctx.today >= "2027-11-01" ? "\n**Khóa API và tên miền cùng hết hạn ngày 2027-12-04.** Gia hạn tên miền thì cần khóa mới." : "",
    list("Đã đổi trong 7 ngày", load(ctx, "changes").filter((c) => c.date > addDays(ctx.today, -7)).map((c) => `${c.date} ${c.title}: ${c.detail} (${c.paths.join(", ")})`)),
    list("Bị chặn", load(ctx, "blocked").map((b) => `${b.date} ${b.url} (${b.tries} lần): ${b.reason}`)),
    list("Trích dẫn không còn", lost),
    list("Đến ngày hiệu lực mà chưa cập nhật", dueFacts(ctx).map((f) => `${f.id} (${f.effective})`)),
    list("Liên kết không đọc được", dead),
    list("Nguồn lỗi 3 lần liền", failing),
    list("Ghi chú và lỗi", notes),
    list("3 bài sắp đăng", waiting.slice(0, 3).map((p) => `${p.publish} ${p.slug}${p.approved ? "" : " (chưa duyệt)"}`)),
    `\n## Số liệu\n- Chi phí AI tháng này: $${monthSpend(ctx).toFixed(2)} / $${CAP_USD}`,
    `- Đã kiểm tra ${checked} thông tin, đọc ${pages.size + pdfs.size}/${sources.length} nguồn`,
    month ? `- Google 28 ngày: ${month.clicks} lượt nhấp, ${month.impressions} lượt hiển thị` : "- Google: no Search Console data",
  ].join("\n");
  writeText(ctx, REPORT, report);
  return report;
}
