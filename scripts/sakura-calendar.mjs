#!/usr/bin/env node
// Dibuja tu calendario de contribuciones de GitHub como un jardín de sakura
// animado (pétalos cayendo). Genera dos SVG: uno para tema oscuro y otro claro.
//
// Uso:
//   GITHUB_TOKEN=... node scripts/sakura-calendar.mjs --user peruvianMiau \
//     --out-dark assets/sakura-dark.svg --out-light assets/sakura-light.svg
//
// Para probar sin token:
//   node scripts/sakura-calendar.mjs --data ejemplo.json --out-dark d.svg --out-light l.svg
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { dirname } from "node:path";

const QUERY = `query($login: String!) {
  user(login: $login) {
    contributionsCollection {
      contributionCalendar {
        totalContributions
        weeks { contributionDays { date contributionCount contributionLevel } }
      }
    }
  }
}`;

const LEVEL = { NONE: 0, FIRST_QUARTILE: 1, SECOND_QUARTILE: 2, THIRD_QUARTILE: 3, FOURTH_QUARTILE: 4 };

const THEMES = {
  dark: {
    tiles: ["#21262d", "#5c2a4a", "#9c3d73", "#d6559a", "#ff7eb6"],
    petals: ["#ffc2dc", "#ff9ec8", "#ffd9e8"],
    caption: "#8b949e",
  },
  light: {
    tiles: ["#ebedf0", "#fbd0e3", "#f5a3c7", "#e8629f", "#c2185b"],
    petals: ["#f48fb1", "#f8bbd0", "#ec6fa0"],
    caption: "#57606a",
  },
};

const PITCH = 14, TILE = 11, PAD_X = 19, PAD_TOP = 18, PAD_BOTTOM = 34;

function arg(name) {
  const i = process.argv.indexOf(`--${name}`);
  return i > -1 ? process.argv[i + 1] : undefined;
}

// Generador pseudoaleatorio con semilla: el SVG solo cambia cuando cambian los datos.
function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

async function loadCalendar() {
  const file = arg("data");
  let json;
  if (file) {
    json = JSON.parse(readFileSync(file, "utf8"));
  } else {
    const user = arg("user");
    const token = process.env.GITHUB_TOKEN;
    if (!user || !token) throw new Error("Falta --user o la variable GITHUB_TOKEN");
    const res = await fetch("https://api.github.com/graphql", {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify({ query: QUERY, variables: { login: user } }),
    });
    if (!res.ok) throw new Error(`GitHub respondió ${res.status}`);
    json = await res.json();
    if (json.errors) throw new Error(JSON.stringify(json.errors));
  }
  const cal = json.data.user.contributionsCollection.contributionCalendar;
  return { weeks: cal.weeks, total: cal.totalContributions };
}

function render({ weeks, total }, theme) {
  const t = THEMES[theme];
  const width = PAD_X * 2 + weeks.length * PITCH - (PITCH - TILE);
  const height = PAD_TOP + 7 * PITCH + PAD_BOTTOM;
  const rand = rng(total * 31 + weeks.length);

  let tiles = "";
  weeks.forEach((week, x) => {
    week.contributionDays.forEach((day, y) => {
      const level = LEVEL[day.contributionLevel] ?? 0;
      const cls = level >= 3 ? ' class="glow" style="animation-delay:' + (rand() * 4).toFixed(2) + 's"' : "";
      tiles += `<rect x="${PAD_X + x * PITCH}" y="${PAD_TOP + y * PITCH}" width="${TILE}" height="${TILE}" rx="3" fill="${t.tiles[level]}"${cls}><title>${day.date}: ${day.contributionCount}</title></rect>`;
    });
  });

  let petals = "";
  const count = 16;
  for (let i = 0; i < count; i++) {
    const x = Math.round(rand() * width);
    const size = 3 + rand() * 2.5;
    const dur = 7 + rand() * 6;
    const delay = -rand() * dur;
    const drift = 20 + rand() * 50;
    const spin = rand() > 0.5 ? 360 : -360;
    const color = t.petals[i % t.petals.length];
    petals += `<g transform="translate(${x} 0)"><g class="petal" style="--drift:${drift.toFixed(0)}px;--spin:${spin}deg;animation-duration:${dur.toFixed(1)}s;animation-delay:${delay.toFixed(1)}s"><ellipse cx="0" cy="0" rx="${size.toFixed(1)}" ry="${(size * 0.6).toFixed(1)}" fill="${color}"/></g></g>`;
  }

  const label = `${total.toLocaleString("en-US")} contribuciones en el último año`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" role="img" aria-label="${label}">
<title>${label}</title>
<style>
  .glow { animation: glow 4s ease-in-out infinite; }
  @keyframes glow { 0%,100% { opacity: 1; } 50% { opacity: .55; } }
  .petal { animation-name: fall; animation-timing-function: linear; animation-iteration-count: infinite; }
  @keyframes fall {
    0%   { transform: translate(0, -10px) rotate(0deg); opacity: 0; }
    10%  { opacity: .9; }
    90%  { opacity: .9; }
    100% { transform: translate(var(--drift), ${height}px) rotate(var(--spin)); opacity: 0; }
  }
  @media (prefers-reduced-motion: reduce) { .glow, .petal { animation: none; } }
</style>
${tiles}
${petals}
<text x="${width / 2}" y="${height - 10}" text-anchor="middle" font-family="-apple-system,Segoe UI,Helvetica,Arial,sans-serif" font-size="12" fill="${t.caption}">${label} · 桜</text>
</svg>
`;
}

function write(path, content) {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, content);
}

const cal = await loadCalendar();
const outDark = arg("out-dark") ?? "sakura-dark.svg";
const outLight = arg("out-light") ?? "sakura-light.svg";
write(outDark, render(cal, "dark"));
write(outLight, render(cal, "light"));
console.log(`Listo: ${cal.total} contribuciones -> ${outDark}, ${outLight}`);
