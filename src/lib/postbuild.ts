// Runs after `next build`: removes the stand-in Next needs when no post is live, and checks no review page got out.
import { existsSync, mkdirSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { contentRoot } from "./site";

const NONE = "__none__";
for (const dir of ["out/bai-viet", "out/share"])
  if (existsSync(dir))
    for (const f of readdirSync(dir)) if (f.startsWith(NONE)) rmSync(`${dir}/${f}`, { recursive: true });
if (existsSync("out/review")) throw new Error("out/review must never be deployed");
// The tests check out/ against the folder it was built from.
mkdirSync(".next", { recursive: true });
writeFileSync(".next/content-root", contentRoot());
