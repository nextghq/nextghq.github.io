// Joins the devlog entries (devlog.js) with commit counts (devlogCommits.json)
// and lays out the activity chart. Fails the build if an entry and the counts disagree.
import { readFileSync } from "node:fs";
import { projects, entries } from "./devlog.js";

const commits = JSON.parse(readFileSync(new URL("./devlogCommits.json", import.meta.url), "utf8"));
const bySlug = Object.fromEntries(projects.map((p) => [p.slug, p]));

const DAY = 86400000;
const toDate = (s) => new Date(s + "T00:00:00Z");
const iso = (d) => d.toISOString().slice(0, 10);

function repoLink(repo, date, branch) {
  const b = branch || repo.branch;
  if (repo.host === "gitlab") return `${repo.url}/-/commits/${b}?ref_type=heads`;
  return `${repo.url}/commits/${b}/?since=${date}&until=${date}`;
}

const items = entries.map((e) => {
  const project = bySlug[e.project];
  if (!project) throw new Error(`devlog: unknown project "${e.project}" on ${e.date}`);
  const day = commits[e.project]?.[e.date];
  if (!day) throw new Error(`devlog: ${e.project} ${e.date} has an entry but no commits (rerun scripts/devlog-commits.mjs?)`);
  const links = project.repos
    .filter((r) => day.repos[r.key])
    .map((r) => ({ name: r.name, count: day.repos[r.key], url: repoLink(r, e.date, e.branch) }));
  return { ...e, id: `${e.date}-${e.project}`, projectName: project.name, commits: day.total, links };
});

// Every day with commits should have an entry.
const have = new Set(items.map((i) => i.id));
for (const [p, days] of Object.entries(commits)) {
  for (const d of Object.keys(days)) {
    if (!have.has(`${d}-${p}`)) throw new Error(`devlog: ${p} has commits on ${d} but no entry in devlog.js`);
  }
}

items.sort((a, b) => b.date.localeCompare(a.date) || projects.indexOf(bySlug[a.project]) - projects.indexOf(bySlug[b.project]));

// Timeline: entries grouped by day, newest first.
const days = [];
for (const it of items) {
  if (days.at(-1)?.date !== it.date) days.push({ date: it.date, entries: [] });
  days.at(-1).entries.push(it);
}

// Chart: whole weeks from the Monday before the first entry this year, to the latest entry.
const latestDate = items[0].date;
const recent = items.filter((i) => i.date >= "2026-01-01");
const first = toDate(recent.at(-1).date);
const start = new Date(first.getTime() - ((first.getUTCDay() + 6) % 7) * DAY);
const end = toDate(latestDate);
const nDays = Math.round((end - start) / DAY) + 1;

const entryById = Object.fromEntries(items.map((i) => [i.id, i]));
const level = (n) => (n === 0 ? 0 : n <= 2 ? 1 : n <= 7 ? 2 : n <= 15 ? 3 : 4);
const DOW = ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"];
const mon = (d) => d.toLocaleDateString("en-US", { month: "short", timeZone: "UTC" }).toUpperCase();

const columns = [];
for (let i = 0; i < nDays; i++) {
  const d = new Date(start.getTime() + i * DAY);
  const date = iso(d);
  const segments = projects
    .map((p) => ({ slug: p.slug, name: p.name, n: commits[p.slug]?.[date]?.total || 0 }))
    .filter((x) => x.n);
  columns.push({
    date, dow: DOW[d.getUTCDay()], dnum: d.getUTCDate(), weekStart: d.getUTCDay() === 1,
    total: segments.reduce((s, x) => s + x.n, 0), segments, latest: date === latestDate,
  });
}
const maxTotal = Math.max(...columns.map((c) => c.total));

const weeks = [];
for (let i = 0; i < nDays; i += 7) {
  const a = new Date(start.getTime() + i * DAY);
  const b = new Date(start.getTime() + Math.min(i + 6, nDays - 1) * DAY);
  const label = mon(a) === mon(b)
    ? `${mon(a)} ${a.getUTCDate()}–${b.getUTCDate()}`
    : `${mon(a)} ${a.getUTCDate()} – ${mon(b)} ${b.getUTCDate()}`;
  weeks.push({ label, span: Math.min(7, nDays - i) });
}

const rows = projects.map((p) => {
  let total = 0, milestones = 0;
  const cells = columns.map((c) => {
    const id = `${c.date}-${p.slug}`;
    const e = entryById[id];
    const n = commits[p.slug]?.[c.date]?.total || 0;
    total += n;
    if (e?.milestone) milestones++;
    return { id, n, level: level(n), milestone: Boolean(e?.milestone), title: e?.title, weekStart: c.weekStart, latest: c.latest, date: c.date };
  });
  return { ...p, cells, total, milestones };
});

const active = columns.filter((c) => c.total);
const parallel = active.reduce((s, c) => s + c.segments.length, 0) / active.length;

export default {
  projects,
  days,
  chart: {
    weeks, columns, rows, maxTotal, nDays,
    start: iso(start), end: latestDate,
    summary: {
      projects: projects.length,
      activeDays: active.length,
      commits: active.reduce((s, c) => s + c.total, 0),
      parallel: parallel.toFixed(1),
      milestones: rows.reduce((s, r) => s + r.milestones, 0),
    },
  },
};
