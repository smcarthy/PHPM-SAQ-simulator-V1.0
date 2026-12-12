# Canadian public health news

Residents can scan recent Canadian publications, narrow the list and open the
original source without starting an exam. `news.html` reads one local
`content/news.json` file, so GitHub Pages needs no service or credentials.
Written and Applied share the navigation. Their exam logic, Hot Topics panel,
assistants, banks and scores are outside this change.

## Review the page

The branch ships an empty snapshot pending project-lead review. The browser
tests supply offline examples. To try the three proposed sources privately,
run these commands in a **disposable local checkout** using Python 3.11 or later.

```sh
python3 scripts/refresh_news.py --output content/news.json
python3 -m http.server 4173 --bind 127.0.0.1
```

Open [the local briefing](http://127.0.0.1:4173/news.html). Keep generated
records out of public commits until approved. To generate a separate candidate
without changing the site, use `--output ../news-review.json`.

## Source selection and dates

- [Canada's news feeds](https://www.canada.ca/en/news/subscribe-emails.html)
  provide separate Public Health Agency of Canada and Health Canada Atom feeds.
  Skip media advisories and speeches.
- [Statistics Canada, The Daily — Health](https://www150.statcan.gc.ca/n1/en/rss/dai-quo/13-eng.atom)
  includes catalogue results. Accept only Daily release links.
- Each adapter limits URLs to the publisher's HTTPS news paths. Review additions
  with the project lead and keep the browser's source checks in sync.
- Each source contributes up to 12 entries. Prefer the newest revision when
  identifiers, normalized titles or link paths match. The displayed link keeps
  the original URL. Excerpts use at most 185 characters from the feed.
- The publisher and title keywords determine categories. They are browsing
  aids. The page makes no judgement about exam relevance.
- Dates retain the publisher's calendar day. Prefer the revision date, label a
  publication date when available and mark missing dates as unavailable.
  Retrieval time is UTC. Date filters use UTC calendar days including today.
- A failed or empty feed reuses that publisher's records and last success from
  the checked-in snapshot. If every source fails, the process exits nonzero
  and preserves the last successful timestamp. The page flags snapshots aged
  48 hours or more and offers direct publisher links even without any data.

## Review and release

The read-only workflow in `.github/workflows/news.yml` runs offline tests on
relevant pull requests. The proposed daily run at 11:17 UTC and manual runs
require the workflow on the default branch and the repository variable
`NEWS_REVIEW_ENABLED=true`. Leave it unset until the project lead approves the
sources **and** storing candidate metadata in Actions. People with repository
read access can download artifacts, including in a public repository.

The workflow retains the candidate `news-review` for seven days. It cannot
push, merge or deploy. Before release, review the candidate's source status,
dates, links, categories and excerpts against the original documents. Put the
approved subset in `content/news.json` through a reviewed change. Review the
first snapshot before merging the new navigation into the public site.

## Acceptance checks

```sh
python3 -B -m unittest discover -s tests -p 'test_news.py'
node --check news.js
npx playwright test --workers=2
```

Use the existing Playwright setup in [the smoke test guide](local_smoke_tests.md).
Check the following behaviours on a populated preview.

- Follow all three navigation links. Start Written practice and verify the
  site tabs disappear. Open the existing Applied station builder.
- At 320, 390, 768, 1024 and 1366 pixels, check text wrapping, focus outlines,
  search, filters, clear, view selection and loading another page.
- Follow an original link and compare the date and excerpt with its source.
- Test empty, missing, malformed, duplicate, stale and partially available
  data. An outage must not advance the affected publisher's retrieval time.
