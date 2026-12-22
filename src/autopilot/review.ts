// 90 days after launch, once: go on, or no new pages and no further posts.
import { addDays, type Ctx, readJson } from "./ctx";
import { searchConsole, total } from "./gsc";
import { load, save } from "./state";

/** Returns the issue to open, or null when there is nothing to decide yet. */
export async function review(ctx: Ctx): Promise<{ title: string; body: string } | null> {
  const launch = readJson<{ date: string | null }>(ctx, "state/launch.json", { date: null }).date;
  if (!launch || load(ctx, "flags").reviewed || ctx.today < addDays(launch, 90)) return null;
  const gsc = await searchConsole(ctx);
  if (!gsc) throw new Error("the 90-day review is due and there is no Search Console data");
  const end = addDays(ctx.today, -3);
  const now = total(await gsc(addDays(end, -27), end, ["page"]));
  const before = total(await gsc(addDays(end, -55), addDays(end, -28), ["page"]));
  const go = now.impressions > before.impressions && now.impressions >= 1000 && now.clicks >= 30;
  save(ctx, "flags", { noNewPages: !go, reviewed: ctx.today });
  return {
    title: `Đánh giá 90 ngày: ${go ? "tiếp tục" : "dừng mở rộng"}`,
    body: [
      `28 ngày gần nhất: ${now.impressions} lượt hiển thị, ${now.clicks} lượt nhấp. 28 ngày trước đó: ${before.impressions} và ${before.clicks}.`,
      `Ngưỡng: hiển thị tăng và đạt ít nhất 1000, nhấp ít nhất 30.`,
      go ? "Trang tiếp tục như cũ." : "Từ nay không thêm trang hay đợt bài mới, chỉ kiểm tra thông tin. Nên để tên miền hết hạn (2027-12-04, không tự gia hạn).",
    ].join("\n\n"),
  };
}
