# GoOPC

goopc.vn: a small Vietnamese site about one-person businesses ("doanh nghiệp một người"), kept up to date by AI.
This repo is public. Never commit a personal name, a private email, a local path or a key.

## Where things are

- `content/facts/<id>.json`: one checked fact per file, with its source and an exact quote (`src/content/schema.ts`).
- `content/pages/<slug>.md`: the tracked pages. `content/posts/<slug>.md`: the blog.
- `src/content/gates.ts`: the text gates. `pnpm check:content [slug]` runs them, `--live` also finds every quote on its page.
- `src/app`, `src/components`: the site, a Next.js static export. `src/autopilot`: the scheduled jobs. `reader/`: the Worker that reads the sources.
- `config/sources.json`: the only pages the jobs may read. `config/site.json`: address and the `indexable` switch. `state/`: what the jobs remember.

## Writing

- Vietnamese, natural and short, the answer in the first 2 to 3 sentences. No em dashes, no hype, no promises about saving tax.
- Cite with `[[fact-id]]`, or `[[s1]]` for a post's own source, inside the same paragraph, list item or table row as the claim. Every number, date and document number there must be in a cited quote.
- A legal or tax rule needs official text. A draft or a proposal is always called one. What can't be confirmed is left out.
- Never copy or retell a whole article. No invented people, experience, reviews or numbers. Nothing about health: OPC is also a pharma company.
- Body headings start at `##`. The h1 and title come from the front matter: title 60 characters at most, description 70 to 160.

## Checks

`pnpm typecheck && pnpm test && pnpm build`
