// The words of the home page. The daily job may rewrite this file when the law changes, so keep it small and typed.
export interface Home {
  title: string;
  description: string;
  /** The answer, as the h1. */
  headline: string;
  intro: string;
  /** When these words last changed. */
  updated: string;
}

export const HOME: Home = {
  title: "Doanh nghiệp một người ở Việt Nam: chưa có trong luật",
  description:
    "Luật Việt Nam chưa có loại hình doanh nghiệp một người. Xem điều gì đã quyết định, điều gì mới là dự thảo, kèm nguồn chính thức và ngày kiểm tra.",
  headline: "Doanh nghiệp một người chưa có trong luật.",
  intro: "Theo dõi điều gì đã quyết định, điều gì mới là dự thảo, và người làm một mình nên biết gì.",
  updated: "2026-12-22",
};
