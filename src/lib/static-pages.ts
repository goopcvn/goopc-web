// The three pages about the site itself. A file of the same name in content/pages replaces one.
import type { Page } from "@/content/schema";
import { operatorLine, type SiteConfig } from "./site";

const WRITTEN = "2026-12-22";

export function staticPages(config: SiteConfig): Page[] {
  const contact = config.email
    ? `Gửi email tới [${config.email}](mailto:${config.email}).`
    : `Mở một mục mới ở [trang Issues của GoOPC](${config.repo}/issues). Trang này công khai, ai cũng đọc được, nên đừng ghi thông tin riêng.`;
  const analytics = config.analytics
    ? "GoOPC dùng Cloudflare Web Analytics để đếm lượt xem. Công cụ này không đặt cookie và không theo dõi bạn qua các trang web khác."
    : "Hiện GoOPC chưa bật công cụ đếm lượt xem. Khi bật, chúng tôi dùng Cloudflare Web Analytics, công cụ không đặt cookie.";
  const operator = config.operator ? `\n\n${operatorLine(config.operator)}` : "";
  const page = (slug: string, meta: Omit<Page, "slug" | "updated">): Page => ({ slug, updated: WRITTEN, ...meta });

  return [
    page("gioi-thieu", {
      title: "GoOPC là ai? Trang do AI viết và cập nhật",
      h1: "GoOPC là trang do AI viết và cập nhật",
      description: "GoOPC theo dõi quy định và tin về doanh nghiệp một người ở Việt Nam. AI đọc nguồn, viết và cập nhật, mỗi quy định đều có nguồn để bạn tự kiểm tra.",
      related: ["/cach-lam-viec", "/quyen-rieng-tu"],
      body: `GoOPC là trang nhỏ về doanh nghiệp một người ở Việt Nam. AI viết và cập nhật trang. Không có người biên tập nào duyệt từng thay đổi trước khi đăng.

## Trang theo dõi gì

Trang ghi lại điều gì đã quyết định, điều gì mới là dự thảo hoặc đề xuất, và điều đó có nghĩa gì với người làm một mình, kể cả người làm tự do và hộ kinh doanh chỉ có một người. Bạn xem toàn bộ ở [lộ trình](/lo-trinh). [Blog](/bai-viet) viết về mô hình này ở các nước khác và cách làm việc một mình.

## Trang không làm gì

GoOPC không bán gì, không nhận quảng cáo và không tư vấn pháp lý hay thuế.

## Liên hệ

Bạn thấy chỗ sai? ${contact}${operator}`,
    }),
    page("cach-lam-viec", {
      title: "GoOPC kiểm tra thông tin như thế nào?",
      h1: "Cách GoOPC kiểm tra thông tin",
      description: "Mỗi quy định trên GoOPC có nguồn và ngày kiểm tra. Thay đổi phải qua các bước kiểm tra tự động, nhưng vẫn có thể sai.",
      related: ["/gioi-thieu", "/thay-doi"],
      body: `Mỗi quy định trên trang đi kèm đường dẫn tới nguồn và ngày kiểm tra. Đoạn trích nguyên văn làm căn cứ nằm trong [kho mã công khai của GoOPC](${config.repo}/tree/main/content/facts). AI viết, còn các bước kiểm tra dưới đây quyết định có được đăng hay không.

## Trước khi đăng một thay đổi

1. Nguồn phải nằm trong danh sách cho phép. Quy định pháp luật và thuế phải lấy từ nguồn chính thức, không lấy từ báo chí.
2. Đoạn trích phải có đúng từng chữ trên trang nguồn.
3. Mọi con số, ngày tháng và số hiệu văn bản trong bài phải có trong đoạn trích được dẫn.
4. Dự thảo và đề xuất không bao giờ được viết như đã có hiệu lực.
5. Một lượt AI thứ hai chỉ đọc đoạn văn mới và các đoạn trích, và phải xác nhận từng câu đều có căn cứ.
6. Mỗi ngày chỉ được sửa một số trang giới hạn, trừ khi một quy định đổi và nhiều trang cùng dẫn quy định đó. Không tự xóa trang và không tự đổi địa chỉ.

Thay đổi nào không qua được thì không đăng.

## Theo dõi nguồn

Trang tự đọc các nguồn chính thức hằng ngày bằng một chương trình tự khai tên là GoOPCbot. Trang nào từ chối thì chúng tôi không đọc. Mọi thay đổi được ghi ở [trang thay đổi](/thay-doi). Ngày "Kiểm tra lần cuối" trên mỗi trang là ngày cũ nhất trong các lần kiểm tra nguồn của trang đó.

## Vẫn có thể sai

Các bước trên giảm lỗi chứ không loại hết được lỗi. AI có thể hiểu sai một đoạn, và quy định có thể đổi trước khi trang kịp cập nhật. Trước khi quyết định việc quan trọng, hãy đọc văn bản gốc hoặc hỏi người có chuyên môn. Bài trên [blog](/bai-viet) không được theo dõi nguồn hằng ngày như các trang quy định.

## Báo lỗi

${contact}`,
    }),
    page("quyen-rieng-tu", {
      title: "Quyền riêng tư trên GoOPC: không dùng cookie",
      h1: "Quyền riêng tư",
      description: "GoOPC không đặt cookie, không có tài khoản, biểu mẫu hay quảng cáo. Trang nói rõ dữ liệu nào được xử lý khi bạn đọc và cách liên hệ với chúng tôi.",
      related: ["/gioi-thieu", "/cach-lam-viec"],
      body: `GoOPC không đặt cookie, không có tài khoản, không có biểu mẫu, bình luận hay quảng cáo. Chúng tôi không yêu cầu bạn cung cấp thông tin cá nhân.

## Đếm lượt xem

${analytics}

## Máy chủ

Trang được phục vụ qua Cloudflare. Như mọi máy chủ web, Cloudflare xử lý địa chỉ IP và thông tin trình duyệt của bạn để gửi trang và chống tấn công.

## Khi bạn gửi email

Chúng tôi nhận địa chỉ email, tên và nội dung bạn gửi, chỉ để trả lời và sửa lỗi trên trang. Thư được Cloudflare chuyển tiếp tới hộp thư của người quản lý trang. Chúng tôi không bán hay chia sẻ thư của bạn, trừ khi pháp luật yêu cầu.

## Dữ liệu ở nước ngoài

Cloudflare và dịch vụ thư điện tử có thể xử lý những dữ liệu trên ở máy chủ ngoài Việt Nam.

## Quyền của bạn

Bạn có thể yêu cầu xem, sửa hoặc xóa dữ liệu của mình, hoặc phản đối việc xử lý, bằng cách gửi email cho chúng tôi.

## Liên kết ngoài

Trang dẫn tới nguồn ở các website khác. Những trang đó có chính sách riêng của họ.

## Liên hệ

${contact}${operator}`,
    }),
  ];
}
