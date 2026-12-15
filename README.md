# nextghq.github.io

The NextG Systems blog, built with [Eleventy](https://www.11ty.dev/) and
deployed to GitHub Pages by GitHub Actions on every push to `main`.

## Local preview

```sh
npm install
npm start        # serves at http://localhost:8080 with live reload
```

## Writing a post

Add a Markdown file to `src/posts/` named `YYYY-MM-DD-slug.md`:

```markdown
---
title: "Post title"
date: 2026-10-07
topic: wireless                     # required: wireless or ai-infra (see below)
description: "One or two sentences for the index page and link previews."
author: Dan Mihai Dumitriu          # optional
tags: [OCUDU, SDR]                  # optional, shown above the title
series: "Building NextG Systems"   # optional, shown instead of tags
draft: true                         # optional, leaves the post out of the build
---

Post body in Markdown.
```

The post appears at `/blog/<slug>/` and in the Atom feed at `/feed.xml`.

## Topics

Every post has one `topic`. The home page has filter links for each topic, and each
topic gets its own page at `/topics/<slug>/`. Topics are defined in
`src/_data/topics.js`. Add an entry there (slug, name, one-line blurb) to create a
new one. The build fails if a post names a topic that isn't in that file.

## Drafts

Drafts (`draft: true`) are not built or published. To preview them locally:

```sh
ELEVENTY_DRAFTS=1 npm start
```

Posts can use these HTML components inside the Markdown: `<div class="stats">` with
`<div class="stat"><b>…</b><span>…</span></div>` tiles, `<div class="callout">`,
`<div class="table-wrap">` around wide tables, and `<figure class="diagram">` with
inline SVG using the `dg-*` classes.

## Devlog

`/devlog/` is a day-by-day log of work across our projects, with an activity chart.
Each entry is one project on one day.

- Projects (name, blurb, repos) and the entries themselves are in `src/_data/devlog.js`.
- Commit counts per project per day are in `src/_data/devlogCommits.json`, generated
  from local clones by `node scripts/devlog-commits.mjs` (repo paths and branches are
  at the top of the script; override a path with e.g. `DEVLOG_GVISOR=/path`).

To add a day: fetch the repos, run the script, then write an entry for each new
project-day in `devlog.js`. The build fails if a day with commits has no entry, or an
entry has no commits, so the two stay in step.

## One-time setup

In the repository's **Settings → Pages**, set **Source** to **GitHub Actions**.

## Social preview images

Each post has an Open Graph image (1200 × 630) for LinkedIn, X and other sites.
After you publish a post or change its title or first diagram, run:

```sh
npm run build && npm run og
```

This writes `src/static/og/<slug>.png` for each post, plus `default.png` for the other pages. Commit the PNGs.
The card shows the topic, the title and the first `<figure class="diagram">` of the post. To use a different diagram, add the class `og` to it (`<figure class="diagram og">`).
A post without a PNG uses `default.png`. The script needs Playwright with Chromium.
