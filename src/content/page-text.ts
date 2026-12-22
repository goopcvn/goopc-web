import * as cheerio from "cheerio";

/** The visible text of a page, as gate 2 searches it. */
export function pageText(html: string): string {
  const $ = cheerio.load(html);
  $("script,style,noscript,svg").remove();
  // Blocks end a word; inline tags don't.
  $("p,div,li,td,th,tr,h1,h2,h3,h4,h5,h6,br,section,article").after(" ");
  return $("body").text() || $.root().text();
}
