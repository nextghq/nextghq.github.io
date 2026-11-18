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

// Chart: whole weeks (Monday to Sunday) from the first week with work this year to the latest entry.
const latest = toDate(items[0].date);
const recent = items.filter((i) => i.date >= "2026-01-01");
const first = toDate(recent.at(-1).date);
const start = new Date(first.getTime() - ((first.getUTCDay() + 6) % 7) * DAY);
const end = new Date(latest.getTime() + ((7 - latest.getUTCDay()) % 7) * DAY);
const nDays = Math.round((end - start) / DAY) + 1;

const level = (n) => (n === 0 ? 0 : n <= 2 ? 1 : n <= 7 ? 2 : n <= 15 ? 3 : 4);
const rows = projects.map((p) => {
  const cells = [];
  let total = 0, active = 0;
  for (let i = 0; i < nDays; i++) {
    const date = iso(new Date(start.getTime() + i * DAY));
    const n = commits[p.slug]?.[date]?.total || 0;
    if (n) { total += n; active++; }
    cells.push({ date, n, level: level(n), id: `${date}-${p.slug}` });
  }
  return { ...p, cells, total, active };
});

const months = [];
for (let i = 0; i < nDays; i++) {
  const d = new Date(start.getTime() + i * DAY);
  if (d.getUTCDate() === 1 || i === 0) {
    months.push({ col: i + 1, label: d.toLocaleDateString("en-US", { month: "short", timeZone: "UTC" }) });
  }
}
// Drop a leading partial-month label that would collide with the next one.
if (months.length > 1 && months[1].col - months[0].col < 10) months.shift();

const chartItems = recent;
export default {
  projects,
  days,
  chart: { rows, months, nDays, start: iso(start), end: iso(end) },
  stats: {
    entries: items.length,
    commits: chartItems.reduce((s, i) => s + i.commits, 0),
    activeDays: new Set(chartItems.map((i) => i.date)).size,
    projects: projects.length,
    since: recent.at(-1).date,
  },
};
