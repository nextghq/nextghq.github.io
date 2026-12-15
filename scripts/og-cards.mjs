// Make the social preview images (Open Graph, 1200 x 630) for the blog.
//
//   npm run build && npm run og
//
// For each post in _site/blog/<slug>/, this writes src/static/og/<slug>.png.
// It also writes src/static/og/default.png for the other pages.
// The card shows the topic, the title and one diagram from the post:
// the first <figure class="diagram">, or the one that also has class "og".
// Commit the PNGs. The base layout uses /og/<slug>.png if it exists.
import { createRequire } from "node:module";
import fs from "node:fs";
import path from "node:path";

// Needs Playwright with Chromium (npm i -D playwright && npx playwright install chromium).
const { chromium } = createRequire(import.meta.url)("playwright");

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const site = path.join(root, "_site");
const out = path.join(root, "src/static/og");
fs.mkdirSync(out, { recursive: true });

const font = (pkg, file) =>
  "data:font/woff2;base64," +
  fs.readFileSync(path.join(root, "node_modules/@fontsource", pkg, "files", file)).toString("base64");
const faces = [
  ["IBM Plex Sans", 400, font("ibm-plex-sans", "ibm-plex-sans-latin-400-normal.woff2")],
  ["IBM Plex Sans", 600, font("ibm-plex-sans", "ibm-plex-sans-latin-600-normal.woff2")],
  ["IBM Plex Mono", 400, font("ibm-plex-mono", "ibm-plex-mono-latin-400-normal.woff2")],
  ["IBM Plex Mono", 500, font("ibm-plex-mono", "ibm-plex-mono-latin-500-normal.woff2")],
  ["Source Serif 4", 600, font("source-serif-4", "source-serif-4-latin-600-normal.woff2")],
]
  .map(([f, w, src]) => `@font-face{font-family:"${f}";font-weight:${w};src:url(${src}) format("woff2")}`)
  .join("");

// Site CSS without the dark-mode block, so the card is always light.
const css = fs
  .readFileSync(path.join(root, "src/css/style.css"), "utf8")
  .replace(/@media\s*\(prefers-color-scheme:\s*dark\)\s*\{(?:[^{}]*\{[^{}]*\})*[^{}]*\}/g, "");

const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;");

const card = ({ kicker, title, figure }) => `<!doctype html><html><head><meta charset="utf-8">
<style>${faces}${css}
html,body{margin:0;width:1200px;height:630px;overflow:hidden;background:var(--bg)}
.c{box-sizing:border-box;width:1200px;height:630px;padding:64px 64px 56px;display:flex;gap:48px;
   border-top:10px solid var(--accent)}
.l{flex:1 1 0;display:flex;flex-direction:column;min-width:0}
.k{font:500 19px var(--mono);color:var(--accent);letter-spacing:.06em;text-transform:uppercase;margin:0 0 26px}
.t{font:600 var(--ts,54px)/1.12 var(--serif);color:var(--fg);margin:0;letter-spacing:-.01em}
.b{margin-top:auto;font:500 22px var(--mono);color:var(--fg);display:flex;align-items:center;gap:14px}
.b .mark{width:20px;height:20px}
.r{flex:0 0 ${figure ? 560 : 360}px;display:flex;align-items:center;justify-content:center}
.r figure{margin:0;width:100%;padding:18px;box-sizing:border-box;background:var(--surface);
   border:1px solid var(--rule);border-radius:14px}
.r figure svg{width:100%;height:auto;max-height:470px;display:block}
.r figcaption{display:none}
.rings{width:300px;height:300px;border-radius:50%;border:3px solid var(--accent);
   box-shadow:0 0 0 22px var(--bg),0 0 0 26px var(--accent-soft),0 0 0 52px var(--bg),0 0 0 56px var(--rule)}
</style></head><body><div class="c">
<div class="l"><p class="k">${esc(kicker)}</p><h1 class="t">${esc(title)}</h1>
<div class="b"><span class="mark"></span>NextG Systems</div></div>
<div class="r">${figure || '<div class="rings"></div>'}</div>
</div></body></html>`;

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1200, height: 630 } });

async function render(name, data) {
  await page.setContent(card(data), { waitUntil: "load" });
  await page.evaluate(() => document.fonts.ready);
  // Shrink the title until it fits above the brand line.
  await page.evaluate(() => {
    const t = document.querySelector(".t"), b = document.querySelector(".b");
    let s = 54;
    while (s > 34 && t.getBoundingClientRect().bottom > b.getBoundingClientRect().top - 24) {
      s -= 2; t.style.setProperty("--ts", s + "px");
    }
  });
  await page.screenshot({ path: path.join(out, name + ".png") });
  console.log("og:", name);
}

const blog = path.join(site, "blog");
for (const slug of fs.readdirSync(blog)) {
  const f = path.join(blog, slug, "index.html");
  if (!fs.existsSync(f)) continue;
  await page.setContent(fs.readFileSync(f, "utf8"), { waitUntil: "domcontentloaded" });
  const data = await page.evaluate(() => {
    const fig = document.querySelector(".prose figure.diagram.og") || document.querySelector(".prose figure.diagram");
    return {
      kicker: document.querySelector(".post .kicker")?.textContent.trim() ?? "",
      title: document.querySelector(".post h1")?.textContent.trim() ?? document.title,
      figure: fig ? fig.outerHTML : "",
    };
  });
  await render(slug, data);
}
await render("default", { kicker: "Notes from NextG Systems LLC", title: "Open systems, from the radio to the GPU.", figure: "" });
await browser.close();
