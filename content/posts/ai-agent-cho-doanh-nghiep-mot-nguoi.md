---
title: "AI agent cho doanh nghiệp một người: cần gì, rủi ro gì"
h1: "AI agent cho người làm một mình: là gì, cần gì, giới hạn ở đâu"
description: "AI agent là phần mềm tự chọn bước làm và dùng công cụ để hoàn thành mục tiêu. Nó cần quyền gì, sai ở đâu và chặn rủi ro thế nào."
topic: lam-mot-minh
written: 2026-12-22
publish: 2027-02-09
approved: 2026-12-22
sources:
  - id: s1
    url: "https://www.anthropic.com/engineering/building-effective-agents"
    title: "Building effective agents, Anthropic"
    kind: company
    quotes:
      - "Workflows are systems where LLMs and tools are orchestrated through predefined code paths."
      - "PublishedDec 19, 2024"
      - "Agents, on the other hand, are systems where LLMs dynamically direct their own processes and tool usage, maintaining control over how they accomplish tasks."
      - "we recommend finding the simplest solution possible, and only increasing complexity when needed."
      - "The autonomous nature of agents means higher costs, and the potential for compounding errors."
  - id: s2
    url: "https://arxiv.org/abs/2412.14161"
    title: "TheAgentCompany: Benchmarking LLM Agents on Consequential Real World Tasks, arXiv"
    kind: study
    quotes:
      - "We build a self-contained environment with internal web sites and data that mimics a small software company environment"
      - "last revised 10 Sep 2025"
      - "the most competitive agent can complete 30% of tasks autonomously"
      - "a good portion of simpler tasks could be solved autonomously, but more difficult long-horizon tasks are still beyond the reach of current systems."
  - id: s3
    url: "https://genai.owasp.org/llmrisk/llm062025-excessive-agency/"
    title: "LLM06:2025 Excessive Agency, OWASP Gen AI Security Project"
    kind: study
    quotes:
      - "The root cause of Excessive Agency is typically one or more of:"
      - "excessive functionality"
      - "excessive permissions"
      - "excessive autonomy"
      - "Utilise human-in-the-loop control to require a human to approve high-impact actions before they are taken."
  - id: s4
    url: "https://simonwillison.net/2025/Jun/16/the-lethal-trifecta/"
    title: "The lethal trifecta for AI agents, Simon Willison"
    kind: study
    quotes:
      - "16th June 2025"
      - "If your agent combines these three features, an attacker can easily trick it into accessing your private data and sending it to that attacker."
      - "Exposure to untrusted content"
      - "The ability to externally communicate"
      - "They will happily follow any instructions"
---

AI agent là phần mềm dùng mô hình ngôn ngữ để tự quyết định các bước và dùng công cụ cho đến khi xong một mục tiêu bạn giao. Nó đỡ được việc nhiều bước nhưng vẫn sai, và sai một bước có thể kéo theo các bước sau. Anthropic nêu chi phí cao hơn và lỗi cộng dồn là hai cái giá của tính tự chủ, trong một bài đăng năm 2024 [[s1]].

## Agent khác chat và tự động hóa thế nào

Anthropic phân biệt hai loại. Quy trình (workflow) chạy theo đường đi đã định sẵn trong mã. Agent thì tự điều khiển quá trình và việc dùng công cụ để hoàn thành nhiệm vụ [[s1]].

Anthropic khuyên tìm giải pháp đơn giản nhất trước và chỉ thêm độ phức tạp khi cần [[s1]]. Theo chúng tôi, nếu việc của bạn lần nào cũng theo cùng một thứ tự, hãy thử quy trình cố định trước.

## Một agent cần những gì

Theo cách nhìn thực tế cho người làm một mình, có bốn thứ:

- **Mục tiêu rõ:** thế nào là xong, thế nào là phải dừng lại hỏi.
- **Công cụ:** quyền đọc hộp thư, bảng đơn hàng, lịch hay hệ thống bán hàng.
- **Ngữ cảnh:** giá, chính sách đổi trả, giọng văn, danh sách việc cấm.
- **Người duyệt:** bạn, ở những bước không thể làm lại.

Theo chúng tôi, trước khi chọn phần mềm, hãy thử viết ra những quy tắc bạn vẫn giữ trong đầu. Bạn có viết được thành câu rõ ràng không?

## Làm được đến đâu

Một nhóm nghiên cứu dựng TheAgentCompany, môi trường mô phỏng công việc trong một công ty phần mềm nhỏ, để đo agent. Trong bản sửa năm 2025 của bài trên arXiv, agent mạnh nhất họ thử tự hoàn thành được 30% số nhiệm vụ. Nhiều việc đơn giản làm được, còn việc dài và khó vẫn ngoài tầm [[s2]].

Con số này đo các mô hình ở thời điểm đó, trên bộ nhiệm vụ đó, nên không nói được agent của bạn hôm nay đạt bao nhiêu. Cái nó gợi ý là: hãy giao việc ngắn, có điểm kiểm tra rõ, rồi mới nối dài.

## Ba nguồn gây rủi ro do thiết kế

OWASP gọi việc agent được phép làm quá nhiều là "Excessive Agency". Gốc rễ thường là thừa chức năng, thừa quyền hoặc thừa tự chủ [[s3]].

Áp vào cửa hàng một người:

- Agent chỉ cần đọc đơn hàng thì đừng cho quyền sửa hay xóa.
- Agent soạn thư thì để nó lưu nháp, chưa gửi.
- Việc ảnh hưởng lớn phải có người duyệt trước khi thực hiện, đúng như OWASP khuyến nghị [[s3]].

## Rủi ro bị lừa qua nội dung

Simon Willison cảnh báo ngày 16/6/2025 về tổ hợp ba khả năng: truy cập dữ liệu riêng, tiếp xúc với nội dung không tin cậy và gửi thông tin ra ngoài. Khi agent có cả ba, kẻ xấu có thể dễ dàng lừa nó gửi dữ liệu riêng của bạn cho họ [[s4]].

Lý do là mô hình ngôn ngữ sẵn sàng làm theo chỉ dẫn nằm trong nội dung nó đọc [[s4]]. Vì vậy, theo chúng tôi, hãy coi email của người lạ và trang web bất kỳ là nội dung không tin cậy.

Theo chúng tôi, một cách phòng đơn giản là đừng gom đủ ba thứ vào một agent. Agent đọc thư khách không nên đồng thời có quyền mở toàn bộ sổ sách và tự gửi thư đi.

## Thử trước khi dùng thật

Trước khi nối agent vào công việc thật, hãy làm lần lượt:

- Chạy trên dữ liệu giả hoặc bản sao.
- Cho chạy song song với bạn một thời gian và so kết quả.
- Ghi lại mọi hành động để xem lại được.
- Đặt trần chi phí, và biết cách tắt ngay.

Cũng nên tính thời gian bạn bỏ ra để đọc nhật ký và sửa lỗi. Nếu nó nhiều hơn thời gian tiết kiệm, hãy quay lại cách cũ.

## Với người làm một mình ở Việt Nam

Trước khi cho agent gửi báo giá hay đụng đến thông tin khách, hãy tự hỏi: nếu nó làm sai, bạn sẽ xử lý thế nào? Hãy quyết định trước ai đứng tên và trách nhiệm tài chính đến đâu: đọc [hộ kinh doanh hay công ty](/ho-kinh-doanh-hay-cong-ty) và [doanh nghiệp một người là gì](/doanh-nghiep-mot-nguoi-la-gi).

Nếu dùng agent xử lý thông tin của khách, hãy tìm hiểu nghĩa vụ về dữ liệu cá nhân trước khi bật, và không đưa cho nó nhiều hơn mức việc đó cần.
