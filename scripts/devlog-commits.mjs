// Counts commits per project per day for the devlog, from local clones.
// Writes src/_data/devlogCommits.json: { project: { "YYYY-MM-DD": { total, repos: { repoKey: n } } } }
//
// Usage: node scripts/devlog-commits.mjs
// Each repo's local path can be overridden with an env var, e.g. DEVLOG_GVISOR=/path/to/gvisor.
// Projects and repos must match src/_data/devlog.js.

import { execFileSync } from "node:child_process";
import { writeFileSync } from "node:fs";
import { homedir } from "node:os";

const home = homedir();
const src = `${home}/.cache/devlog-src`;

// key: matches a repo key in src/_data/devlog.js
// rev: what to log; not: commits to leave out (upstream history); author: optional --author filter
const repos = [
  { project: "isac", key: "ocudu", path: `${home}/ocudu-isac`,
    rev: ["origin/isac", "origin/isac-ofh", "origin/isac-ofh-listener"], not: ["origin/main"], author: "Dumitriu" },
  { project: "ferrite", key: "ferrite-ue", path: `${home}/ferrite-ue`, rev: ["origin/master"] },
  { project: "krusty", key: "krustycast", path: `${home}/KrustyCast`, rev: ["origin/main"] },
  { project: "gpu", key: "vcluster", path: `${src}/vcluster-multitenant.git`, rev: ["master"] },
  { project: "gpu", key: "gvisor", path: `${home}/gvisor`, rev: ["origin/gpuslicing"], not: ["upstream/master"] },
  { project: "gpu", key: "nvidia", path: `${src}/open-gpu-kernel-modules.git`, rev: ["gpuslicing"], author: "dmd" },
  { project: "gpu", key: "amdgpu", path: `${src}/amdgpu.git`, rev: ["kfd-mmap"], author: "dmd" },
];

const out = {};
for (const r of repos) {
  const path = process.env[`DEVLOG_${r.key.toUpperCase().replace(/-/g, "_")}`] || r.path;
  const args = ["-C", path, "log", ...r.rev, "--format=%ad", "--date=short"];
  if (r.not) args.push("--not", ...r.not);
  if (r.author) args.push(`--author=${r.author}`);
  const dates = execFileSync("git", args, { encoding: "utf8" }).split("\n").filter(Boolean);
  const proj = (out[r.project] ??= {});
  for (const d of dates) {
    const day = (proj[d] ??= { total: 0, repos: {} });
    day.total++;
    day.repos[r.key] = (day.repos[r.key] || 0) + 1;
  }
  console.log(`${r.project}/${r.key}: ${dates.length} commits`);
}

// Stable key order: projects as listed, dates ascending.
const sorted = {};
for (const p of Object.keys(out)) {
  sorted[p] = Object.fromEntries(Object.entries(out[p]).sort(([a], [b]) => a.localeCompare(b)));
}
writeFileSync(new URL("../src/_data/devlogCommits.json", import.meta.url), JSON.stringify(sorted, null, 2) + "\n");
