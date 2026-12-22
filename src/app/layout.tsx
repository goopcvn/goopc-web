import type { Metadata, Viewport } from "next";
import "./globals.css";
import { robotsMeta } from "@/lib/seo";
import { getSite } from "@/lib/site";

export function generateMetadata(): Metadata {
  const { config } = getSite();
  return { metadataBase: new URL(config.url), robots: robotsMeta(config) };
}
export const viewport: Viewport = { themeColor: "#1F3AD1" };

/** GA4 on the live host only, for visits alone: everything to do with ads is off. */
const ga4Code = (id: string, host: string) => `if(location.hostname===${JSON.stringify(host)}){window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments)}gtag("consent","default",{ad_storage:"denied",ad_user_data:"denied",ad_personalization:"denied",analytics_storage:"granted"});gtag("js",new Date());gtag("config",${JSON.stringify(id)},{allow_google_signals:false,allow_ad_personalization_signals:false});var s=document.createElement("script");s.async=true;s.src="https://www.googletagmanager.com/gtag/js?id=${id}";document.head.appendChild(s)}`;

export default function Layout({ children }: { children: React.ReactNode }) {
  const { analytics, ga4, url } = getSite().config;
  return (
    <html lang="vi">
      <body>
        {children}
        {analytics ? <script defer src="https://static.cloudflareinsights.com/beacon.min.js" data-cf-beacon={JSON.stringify({ token: analytics })} /> : null}
        {ga4 ? <script dangerouslySetInnerHTML={{ __html: ga4Code(ga4, new URL(url).hostname) }} /> : null}
      </body>
    </html>
  );
}
