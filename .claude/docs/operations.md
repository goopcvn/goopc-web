# Running GoOPC

The site runs itself. One issue a week reports what happened; an alert issue appears when a run fails.

## The jobs (GitHub Actions)

| Workflow | When (Vietnam time) | Does |
|---|---|---|
| `daily` | 07:20 every day | Reads the sources, sorts the changes (Haiku), rewrites what changed (Sonnet), runs every gate, publishes, checks the live pages, reverts itself when they fail. Also publishes approved posts whose date has come |
| `weekly` | Monday 08:10 | Rechecks every quote on its page, improves pages from Search Console data, writes the report issue |
| `review` | Every day, acts once | 90 days after `state/launch.json`: continue, or stop adding pages |
| `ci` | Every push to `main` | Typecheck, tests, build, deploy |

GitHub turns scheduled workflows off after 60 days without a commit. The daily state commit prevents that; if the jobs stop, look at the Actions tab first.

## Off switches (repo variables)

- `AUTOPILOT`: anything but `on` means no AI call and no published change. Free source checks go on.
- `DEPLOY`: anything but `on` means nothing is deployed, by the jobs or by a push.

    gh variable set AUTOPILOT --body off -R goopcvn/goopc-web

## Limits

At most 3 pages change a day. One rule may update every page that cites it in one go; any other change that touches more than 3 pages is not published and appears in the weekly report.

## Undo a change

`git revert <commit>` and push. CI builds and deploys the earlier text. If the source still says the same thing, the job doesn't write it again, because it only acts when a source changes.

## Posts

- `pnpm review` shows every post, published or not, on this machine.
- A post goes live only with an `approved` date in its front matter and a `publish` date that has come. Only the owner's own answer fills in `approved`.

## Visitors

Google Analytics 4 (`ga4` in `config/site.json`, sets cookies, ads off; loads only after a yes in the banner, `src/components/consent.tsx`, so it counts fewer visits than Cloudflare) and Cloudflare Web Analytics (`analytics`, no cookies). Setting `ga4` to null removes the tag and turns the privacy page back to "no cookies".

## Money

`state/spend.json` is the ledger. A call that would take the month past $9.50 is refused; the API workspace has its own limit of $10. Never run `pnpm job:support` many times at once near the cap.

## Checks by hand

    pnpm check:content [slug] [--live]     # text gates; --live finds every quote on its page
    AUTOPILOT=on ANTHROPIC_API_KEY=... pnpm job:support <slug>   # the second AI check, about $0.05 a text
    gh workflow run daily -R goopcvn/goopc-web

A dry run on a changed source, publishing nothing: start `daily` with `dry_run` on and `replace` set to `<source id>=<file in the repo>`.

## Adding a source

Add its host to `official` or `news` and its address to `watch` in `config/watch.json`, then run `pnpm sources`, commit and push. CI also deploys the reader, which reads only the addresses in `config/sources.json`.

## Expires 2027-12-04

The API key and the domain. The domain doesn't renew by itself, so doing nothing ends the project.
