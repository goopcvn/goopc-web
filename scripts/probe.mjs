// Reads every watched source through the reader and directly, and prints both. Used from GitHub to see what works there.
import { readFileSync } from "node:fs";
const { watch } = JSON.parse(readFileSync("config/watch.json", "utf8"));
const UA = "GoOPCbot/1.0 (+https://goopc.vn/cach-lam-viec)";
const words = (h) => h.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>|<[^>]+>/g, " ").split(/\s+/).length;
async function timed(f) { const t = Date.now(); try { return `${await f()} ${Date.now() - t}ms`; } catch (e) { return `FAILED ${e.message} ${e.cause?.code ?? ""} ${Date.now() - t}ms`; } }
const rows = await Promise.all(watch.map(async (s) => {
  const [reader, direct] = await Promise.all([
    timed(async () => { const r = await fetch(`${process.env.READER_URL}/read?source=${s.id}`, { headers: { "x-reader-key": process.env.READER_KEY }, signal: AbortSignal.timeout(55000) }); const j = await r.json(); return `${j.status} ${j.location} ${words(j.body ?? "")} words ${j.error ?? ""}`; }),
    timed(async () => { const r = await fetch(s.url, { headers: { "user-agent": UA }, signal: AbortSignal.timeout(20000) }); return `${r.status} ${words(await r.text())} words`; }),
  ]);
  return `${s.id}\n  reader: ${reader}\n  direct: ${direct}`;
}));
console.log(rows.join("\n"));
process.exit(0); // a socket a slow site keeps open must not hold the job
