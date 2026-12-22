// Share images, drawn at build: the site's own and one per post, from the same shapes as the covers.
import sharp from "sharp";
import { coverSvg, shareSvg } from "@/lib/cover";
import { getSite } from "@/lib/site";

export const dynamic = "force-static";
export const dynamicParams = false;
export const generateStaticParams = () => ["goopc", ...getSite().posts.map((p) => p.slug)].map((s) => ({ file: `${s}.png` }));

export async function GET(_: Request, { params }: RouteContext<"/share/[file]">) {
  const name = (await params).file.replace(/\.png$/, "");
  const svg = name === "goopc" ? shareSvg() : coverSvg(name).replace("<svg ", '<svg width="1200" height="630" ');
  const png = await sharp(Buffer.from(svg)).png().toBuffer();
  return new Response(new Uint8Array(png), { headers: { "content-type": "image/png" } });
}
