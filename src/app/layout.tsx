import type { Metadata, Viewport } from "next";
import "./globals.css";
import { Consent } from "@/components/consent";
import { robotsMeta } from "@/lib/seo";
import { getSite } from "@/lib/site";

export function generateMetadata(): Metadata {
  const { config } = getSite();
  return { metadataBase: new URL(config.url), robots: robotsMeta(config) };
}
export const viewport: Viewport = { themeColor: "#1F3AD1" };

export default function Layout({ children }: { children: React.ReactNode }) {
  const { analytics, ga4, url } = getSite().config;
  return (
    <html lang="vi">
      <body>
        {children}
        {analytics ? <script defer src="https://static.cloudflareinsights.com/beacon.min.js" data-cf-beacon={JSON.stringify({ token: analytics })} /> : null}
        {ga4 ? <Consent id={ga4} host={new URL(url).hostname} /> : null}
      </body>
    </html>
  );
}
