// WORLD NEWS — Saturday 5 December 2026
// Procedurally drawn front-page news collage.
// 100% procedural: own pixel buffer, own 5x7 bitmap font, own PNG encoder.
// Node stdlib only. Deterministic output.

import { deflateSync } from "node:zlib";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

// ---------------------------------------------------------------- canvas ---
type Color = [number, number, number];

const W = 1024;
const H = 1024;
const px = new Uint8Array(W * H * 3);

function setPixel(x: number, y: number, c: Color): void {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  if (xi < 0 || yi < 0 || xi >= W || yi >= H) return;
  const i = (yi * W + xi) * 3;
  px[i] = c[0];
  px[i + 1] = c[1];
  px[i + 2] = c[2];
}

function rect(x: number, y: number, w: number, h: number, c: Color): void {
  for (let yy = y; yy < y + h; yy++)
    for (let xx = x; xx < x + w; xx++) setPixel(xx, yy, c);
}

function frame(x: number, y: number, w: number, h: number, t: number, c: Color): void {
  rect(x, y, w, t, c);
  rect(x, y + h - t, w, t, c);
  rect(x, y, t, h, c);
  rect(x + w - t, y, t, h, c);
}

function line(x0: number, y0: number, x1: number, y1: number, t: number, c: Color): void {
  const steps = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1);
  const r = Math.floor(t / 2);
  for (let s = 0; s <= steps; s++) {
    const x = x0 + ((x1 - x0) * s) / steps;
    const y = y0 + ((y1 - y0) * s) / steps;
    for (let dy = -r; dy <= r; dy++)
      for (let dx = -r; dx <= r; dx++) setPixel(x + dx, y + dy, c);
  }
}

function circle(cx: number, cy: number, rad: number, c: Color): void {
  for (let y = cy - rad; y <= cy + rad; y++)
    for (let x = cx - rad; x <= cx + rad; x++) {
      const dx = x - cx;
      const dy = y - cy;
      if (dx * dx + dy * dy <= rad * rad) setPixel(x, y, c);
    }
}

function ring(cx: number, cy: number, rad: number, t: number, c: Color): void {
  for (let y = cy - rad - t; y <= cy + rad + t; y++)
    for (let x = cx - rad - t; x <= cx + rad + t; x++) {
      const d = Math.sqrt((x - cx) * (x - cx) + (y - cy) * (y - cy));
      if (d <= rad && d >= rad - t) setPixel(x, y, c);
    }
}

function triangle(x0: number, y0: number, x1: number, y1: number, x2: number, y2: number, c: Color): void {
  const minX = Math.floor(Math.min(x0, x1, x2));
  const maxX = Math.ceil(Math.max(x0, x1, x2));
  const minY = Math.floor(Math.min(y0, y1, y2));
  const maxY = Math.ceil(Math.max(y0, y1, y2));
  const area = (x1 - x0) * (y2 - y0) - (y1 - y0) * (x2 - x0);
  if (area === 0) return;
  for (let y = minY; y <= maxY; y++)
    for (let x = minX; x <= maxX; x++) {
      const w0 = ((x1 - x) * (y2 - y) - (y1 - y) * (x2 - x)) / area;
      const w1 = ((x2 - x) * (y0 - y) - (y2 - y) * (x0 - x)) / area;
      const w2 = 1 - w0 - w1;
      if (w0 >= 0 && w1 >= 0 && w2 >= 0) setPixel(x, y, c);
    }
}

function polygon(points: number[][], c: Color): void {
  // even-odd scanline fill
  let minY = Infinity;
  let maxY = -Infinity;
  for (const p of points) {
    if (p[1] < minY) minY = p[1];
    if (p[1] > maxY) maxY = p[1];
  }
  for (let y = Math.floor(minY); y <= Math.ceil(maxY); y++) {
    const xs: number[] = [];
    for (let i = 0; i < points.length; i++) {
      const a = points[i];
      const b = points[(i + 1) % points.length];
      if ((a[1] <= y && b[1] > y) || (b[1] <= y && a[1] > y)) {
        xs.push(a[0] + ((y - a[1]) / (b[1] - a[1])) * (b[0] - a[0]));
      }
    }
    xs.sort((m, n) => m - n);
    for (let i = 0; i + 1 < xs.length; i += 2)
      for (let x = Math.floor(xs[i]); x <= Math.ceil(xs[i + 1]); x++) setPixel(x, y, c);
  }
}

function star(cx: number, cy: number, rOut: number, rIn: number, spikes: number, c: Color): void {
  const pts: number[][] = [];
  for (let i = 0; i < spikes * 2; i++) {
    const r = i % 2 === 0 ? rOut : rIn;
    const a = (Math.PI * i) / spikes - Math.PI / 2;
    pts.push([cx + r * Math.cos(a), cy + r * Math.sin(a)]);
  }
  polygon(pts, c);
}

// ------------------------------------------------------------------ font ---
// Hand-written 5x7 bitmap glyphs. Each glyph: 7 rows of 5 bits, top to bottom.
const GLYPHS: Record<string, string[]> = {
  A: ["01110", "10001", "10001", "11111", "10001", "10001", "10001"],
  B: ["11110", "10001", "10001", "11110", "10001", "10001", "11110"],
  C: ["01110", "10001", "10000", "10000", "10000", "10001", "01110"],
  D: ["11100", "10010", "10001", "10001", "10001", "10010", "11100"],
  E: ["11111", "10000", "10000", "11110", "10000", "10000", "11111"],
  F: ["11111", "10000", "10000", "11110", "10000", "10000", "10000"],
  G: ["01110", "10001", "10000", "10111", "10001", "10001", "01111"],
  H: ["10001", "10001", "10001", "11111", "10001", "10001", "10001"],
  I: ["01110", "00100", "00100", "00100", "00100", "00100", "01110"],
  J: ["00111", "00010", "00010", "00010", "00010", "10010", "01100"],
  K: ["10001", "10010", "10100", "11000", "10100", "10010", "10001"],
  L: ["10000", "10000", "10000", "10000", "10000", "10000", "11111"],
  M: ["10001", "11011", "10101", "10101", "10001", "10001", "10001"],
  N: ["10001", "11001", "10101", "10011", "10001", "10001", "10001"],
  O: ["01110", "10001", "10001", "10001", "10001", "10001", "01110"],
  P: ["11110", "10001", "10001", "11110", "10000", "10000", "10000"],
  Q: ["01110", "10001", "10001", "10001", "10101", "10010", "01101"],
  R: ["11110", "10001", "10001", "11110", "10100", "10010", "10001"],
  S: ["01111", "10000", "10000", "01110", "00001", "00001", "11110"],
  T: ["11111", "00100", "00100", "00100", "00100", "00100", "00100"],
  U: ["10001", "10001", "10001", "10001", "10001", "10001", "01110"],
  V: ["10001", "10001", "10001", "10001", "10001", "01010", "00100"],
  W: ["10001", "10001", "10001", "10101", "10101", "10101", "01010"],
  X: ["10001", "01010", "00100", "00100", "00100", "01010", "10001"],
  Y: ["10001", "01010", "00100", "00100", "00100", "00100", "00100"],
  Z: ["11111", "00001", "00010", "00100", "01000", "10000", "11111"],
  "0": ["01110", "10001", "10011", "10101", "11001", "10001", "01110"],
  "1": ["00100", "01100", "00100", "00100", "00100", "00100", "01110"],
  "2": ["01110", "10001", "00001", "00110", "01000", "10000", "11111"],
  "3": ["11111", "00010", "00100", "00010", "00001", "10001", "01110"],
  "4": ["00010", "00110", "01010", "10010", "11111", "00010", "00010"],
  "5": ["11111", "10000", "11110", "00001", "00001", "10001", "01110"],
  "6": ["00110", "01000", "10000", "11110", "10001", "10001", "01110"],
  "7": ["11111", "00001", "00010", "00100", "01000", "01000", "01000"],
  "8": ["01110", "10001", "10001", "01110", "10001", "10001", "01110"],
  "9": ["01110", "10001", "10001", "01111", "00001", "00010", "01100"],
  " ": ["00000", "00000", "00000", "00000", "00000", "00000", "00000"],
  ".": ["00000", "00000", "00000", "00000", "00000", "01100", "01100"],
  ",": ["00000", "00000", "00000", "00000", "01100", "00100", "01000"],
  "'": ["00100", "00100", "01000", "00000", "00000", "00000", "00000"],
  "-": ["00000", "00000", "00000", "11111", "00000", "00000", "00000"],
  ":": ["00000", "01100", "01100", "00000", "01100", "01100", "00000"],
  ";": ["00000", "01100", "01100", "00000", "01100", "00100", "01000"],
  "!": ["00100", "00100", "00100", "00100", "00100", "00000", "00100"],
  "?": ["01110", "10001", "00001", "00110", "00100", "00000", "00100"],
  "%": ["11001", "11010", "00010", "00100", "01000", "01011", "10011"],
  "$": ["00100", "01111", "10100", "01110", "00101", "11110", "00100"],
  "/": ["00001", "00010", "00010", "00100", "01000", "01000", "10000"],
  "(": ["00010", "00100", "01000", "01000", "01000", "00100", "00010"],
  ")": ["01000", "00100", "00010", "00010", "00010", "00100", "01000"],
  "+": ["00000", "00100", "00100", "11111", "00100", "00100", "00000"],
  "&": ["01100", "10010", "10100", "01000", "10101", "10010", "01101"],
};

function textWidth(s: string, scale: number): number {
  if (s.length === 0) return 0;
  return s.length * 6 * scale - scale;
}

function drawText(x: number, y: number, s: string, scale: number, c: Color): void {
  const clean = s.toUpperCase().replace(/–/g, "-").replace(/·/g, ".");
  let cx = x;
  for (const ch of clean) {
    const g = GLYPHS[ch] || GLYPHS["?"];
    for (let row = 0; row < 7; row++)
      for (let col = 0; col < 5; col++)
        if (g[row][col] === "1") rect(cx + col * scale, y + row * scale, scale, scale, c);
    cx += 6 * scale;
  }
}

function drawTextCentered(y: number, s: string, scale: number, c: Color): void {
  drawText(Math.floor((W - textWidth(s, scale)) / 2), y, s, scale, c);
}

// ---------------------------------------------------------------- colors ---
const INK: Color = [18, 18, 22];
const PAPER: Color = [246, 242, 232];
const WHITE: Color = [255, 255, 255];
const RED: Color = [178, 30, 32];
const DARKRED: Color = [120, 18, 22];
const GOLD: Color = [232, 176, 32];
const BLUE: Color = [32, 84, 160];
const SKY: Color = [168, 205, 235];
const TEAL: Color = [20, 120, 110];
const GREEN: Color = [46, 125, 50];
const GRAY: Color = [105, 105, 110];
const LGRAY: Color = [205, 205, 200];
const BROWN: Color = [130, 84, 40];
const ORANGE: Color = [235, 120, 30];
const PURPLE: Color = [96, 52, 140];

// ------------------------------------------------------------ pictograms ---
// Each pictogram is drawn inside a 48x48 box at (x, y), unless noted.

function picFireBuilding(x: number, y: number): void {
  // Research-facility building with a fire on its roof. Deliberately NO
  // radiation trefoil: officials said the Sarov fire posed no radiation risk.
  rect(x + 10, y + 18, 28, 27, [228, 220, 196]);
  frame(x + 10, y + 18, 28, 27, 3, INK);
  rect(x + 7, y + 15, 34, 5, INK);
  for (let r = 0; r < 2; r++)
    for (let c = 0; c < 3; c++) rect(x + 15 + c * 8, y + 24 + r * 9, 5, 6, BLUE);
  rect(x + 21, y + 36, 6, 9, INK);
  // flame above the roof
  triangle(x + 24, y + 0, x + 17, y + 14, x + 31, y + 14, ORANGE);
  triangle(x + 24, y + 5, x + 20, y + 14, x + 28, y + 14, RED);
  circle(x + 24, y + 12, 3, GOLD);
  // smoke drifting off
  circle(x + 37, y + 6, 5, GRAY);
  circle(x + 42, y + 3, 4, LGRAY);
}

function picAid(x: number, y: number): void {
  // Sun over a wheat stalk: hunger and famine-relief appeal.
  circle(x + 11, y + 11, 7, GOLD);
  line(x + 11, y + 1, x + 11, y + 3, 2, GOLD);
  line(x + 2, y + 11, x + 4, y + 11, 2, GOLD);
  line(x + 19, y + 11, x + 21, y + 11, 2, GOLD);
  // wheat stem with grain heads
  line(x + 32, y + 46, x + 32, y + 13, 3, BROWN);
  for (let i = 0; i < 4; i++) {
    circle(x + 26, y + 17 + i * 7, 4, GOLD);
    circle(x + 38, y + 17 + i * 7, 4, GOLD);
  }
  circle(x + 32, y + 10, 4, GOLD);
  // dry ground
  line(x + 5, y + 46, x + 44, y + 46, 3, BROWN);
}

function picCoin(x: number, y: number): void {
  circle(x + 24, y + 24, 22, GOLD);
  ring(x + 24, y + 24, 22, 3, BROWN);
  drawText(x + 16, y + 10, "B", 4, INK);
  line(x + 20, y + 8, x + 20, y + 40, 3, INK);
  line(x + 28, y + 8, x + 28, y + 40, 3, INK);
  // down arrow
  line(x + 34, y + 34, x + 44, y + 44, 4, RED);
  line(x + 44, y + 36, x + 44, y + 44, 4, RED);
  line(x + 36, y + 44, x + 44, y + 44, 4, RED);
}

function picBars(x: number, y: number): void {
  rect(x + 4, y + 4, 40, 40, LGRAY);
  frame(x + 4, y + 4, 40, 40, 4, INK);
  for (let i = 0; i < 4; i++) rect(x + 10 + i * 9, y + 6, 4, 36, INK);
  rect(x + 4, y + 21, 40, 5, INK);
}

function picBurst(x: number, y: number): void {
  star(x + 24, y + 26, 21, 8, 8, ORANGE);
  star(x + 24, y + 26, 12, 5, 8, RED);
  circle(x + 24, y + 40, 8, GRAY);
  circle(x + 16, y + 43, 6, GRAY);
  circle(x + 33, y + 43, 6, LGRAY);
}

function picFlags(x: number, y: number): void {
  line(x + 10, y + 6, x + 10, y + 44, 3, INK);
  line(x + 38, y + 6, x + 38, y + 44, 3, INK);
  polygon([[x + 10, y + 6], [x + 26, y + 11], [x + 10, y + 17]], BLUE);
  polygon([[x + 38, y + 6], [x + 22, y + 11], [x + 38, y + 17]], TEAL);
  line(x + 14, y + 36, x + 34, y + 36, 3, INK);
  circle(x + 17, y + 31, 3, INK);
  circle(x + 24, y + 31, 3, INK);
  circle(x + 31, y + 31, 3, INK);
}

function picRain(x: number, y: number): void {
  // tent
  triangle(x + 6, y + 38, x + 24, y + 20, x + 42, y + 38, BROWN);
  triangle(x + 19, y + 38, x + 24, y + 29, x + 29, y + 38, INK);
  // rain lines
  for (let i = 0; i < 5; i++) line(x + 6 + i * 9, y + 3, x + 3 + i * 9, y + 13, 3, BLUE);
  // flood waves
  for (let i = 0; i < 3; i++) {
    line(x + 4 + i * 14, y + 44, x + 10 + i * 14, y + 41, 3, BLUE);
    line(x + 10 + i * 14, y + 41, x + 16 + i * 14, y + 44, 3, BLUE);
  }
}

function picBank(x: number, y: number): void {
  triangle(x + 24, y + 3, x + 4, y + 15, x + 44, y + 15, BLUE);
  circle(x + 24, y + 10, 3, WHITE);
  rect(x + 6, y + 17, 36, 4, INK);
  for (let i = 0; i < 4; i++) rect(x + 8 + i * 9, y + 23, 5, 14, BLUE);
  rect(x + 4, y + 39, 40, 4, INK);
  drawText(x + 33, y + 30, "%", 2, RED);
}

// ------------------------------------------------------------- lead scene --
function kyivScene(x: number, y: number, w: number, h: number): void {
  rect(x, y, w, h, SKY);
  // distant buildings
  rect(x + 10, y + 60, 46, h - 60, GRAY);
  rect(x + 66, y + 38, 54, h - 38, [140, 140, 148]);
  rect(x + 196, y + 52, 48, h - 52, GRAY);
  // embassy building (centre, lighter, with flag stripe)
  rect(x + 128, y + 70, 60, h - 70, [228, 220, 196]);
  rect(x + 128, y + 70, 60, 10, INK);
  rect(x + 152, y + 46, 4, 26, INK);
  polygon([[x + 156, y + 46], [x + 172, y + 50], [x + 156, y + 55]], RED);
  // windows
  for (let r = 0; r < 4; r++)
    for (let c = 0; c < 6; c++) {
      const bx = x + 18 + c * 38 + (r % 2) * 4;
      rect(bx, y + 78 + r * 26, 12, 14, GOLD);
    }
  for (let r = 0; r < 3; r++)
    for (let c = 0; c < 3; c++) rect(x + 138 + c * 18, y + 92 + r * 26, 10, 14, BLUE);
  // explosion burst above skyline
  star(x + 92, y + 34, 30, 12, 8, ORANGE);
  star(x + 92, y + 34, 17, 7, 8, RED);
  circle(x + 92, y + 34, 6, GOLD);
  // smoke
  circle(x + 216, y + 30, 14, GRAY);
  circle(x + 234, y + 22, 10, LGRAY);
  circle(x + 200, y + 20, 9, LGRAY);
  // ground
  rect(x, y + h - 14, w, 14, [86, 74, 60]);
}

// ---------------------------------------------------------------- layout ---
rect(0, 0, W, H, PAPER);

// Masthead: black band + title
rect(0, 0, W, 108, INK);
drawTextCentered(18, "WORLD NEWS", 9, WHITE);
rect(0, 84, W, 4, GOLD);
// Date banner: red band, day named big and unmissable
rect(0, 108, W, 54, RED);
drawTextCentered(114, "SATURDAY, 5 DECEMBER 2026", 6, WHITE);
rect(0, 162, W, 4, INK);

// Lead panel: Kyiv
const leadX = 16;
const leadY = 178;
const leadW = W - 32;
const leadH = 232;
rect(leadX, leadY, leadW, leadH, WHITE);
frame(leadX, leadY, leadW, leadH, 4, INK);
rect(leadX, leadY, leadW, 30, DARKRED);
drawText(leadX + 14, leadY + 6, "LEAD STORY", 2, WHITE);
kyivScene(leadX + 14, leadY + 44, 268, 174);
frame(leadX + 14, leadY + 44, 268, 174, 3, INK);
drawText(leadX + 302, leadY + 48, "KYIV STRIKES", 6, INK);
rect(leadX + 302, leadY + 96, 420, 5, RED);
drawText(leadX + 302, leadY + 116, "RUSSIAN AIRSTRIKES KILL 25", 3, DARKRED);
drawText(leadX + 302, leadY + 144, "GERMAN EMBASSY DAMAGED IN", 3, INK);
drawText(leadX + 302, leadY + 172, "DOWNTOWN KYIV; GERMANY", 3, INK);
drawText(leadX + 302, leadY + 200, "SUMMONS RUSSIAN AMBASSADOR", 3, INK);

// Small panels: 3 rows, but NOT nine equal boxes. The Sarov panel — the most
// consequential grid story — spans double width with scale-4 headlines, so
// the grid has a clear second headline under the Kyiv lead. Headlines are
// short and drawn at scale 3 (scale 4 on the wide panel) so they stay
// legible when the page is scaled down to ~300px across; the detail moves
// into short summary lines beside the pictogram badge.
type Panel = {
  bg: Color;
  accent: Color;
  head: string[];
  body: string[];
  pic: (x: number, y: number) => void;
  span: number; // grid columns occupied (1 = normal, 2 = double width)
};

const panelRows: Panel[][] = [
  [
    {
      bg: [253, 246, 214], accent: DARKRED, pic: picFireBuilding, span: 2,
      head: ["SAROV NUCLEAR", "CENTRE FIRE"],
      body: ["EXPLOSION KILLS 5 AT RUSSIA'S", "LARGEST NUCLEAR RESEARCH CENTRE;", "OFFICIALS: NO RADIATION RISK"],
    },
    {
      bg: [255, 240, 224], accent: BROWN, pic: picCoin, span: 1,
      head: ["BITCOIN", "BELOW $50,000"],
      body: ["SLIDE ON ENCRYPTION", "SECURITY CONCERNS;", "FEAR AT RECORD LOW"],
    },
  ],
  [
    {
      bg: [236, 238, 244], accent: INK, pic: picBars, span: 1,
      head: ["BOLTON", "JAILED"],
      body: ["EX-TRUMP ADVISER", "GETS 6 MONTHS OVER", "CLASSIFIED MATERIAL"],
    },
    {
      bg: [252, 240, 205], accent: ORANGE, pic: picAid, span: 1,
      head: ["HORN OF AFRICA", "AID APPEAL"],
      body: ["UN APPEALS FOR", "$2.8 BILLION AID VS", "HUNGER, FAMINE RISK"],
    },
    {
      bg: [250, 232, 228], accent: RED, pic: picBurst, span: 1,
      head: ["LEBANON", "GRENADE ATTACK"],
      body: ["GRENADE INJURES 3", "SOLDIERS AMID", "HEZBOLLAH PROTESTS"],
    },
  ],
  [
    {
      bg: [228, 244, 238], accent: TEAL, pic: picFlags, span: 1,
      head: ["VANCE / IRAN", "OUTREACH"],
      body: ["VP MEETS QATARI AND", "EMIRATI OFFICIALS", "COORDINATE ON IRAN"],
    },
    {
      bg: [226, 240, 250], accent: BLUE, pic: picRain, span: 1,
      head: ["GAZA RAINS", "FLOOD CAMPS"],
      body: ["HEAVY WINTER RAINS", "FLOOD DISPLACEMENT", "CAMPS"],
    },
    {
      bg: [232, 246, 230], accent: GREEN, pic: picBank, span: 1,
      head: ["INDIA", "RATE HIKE"],
      body: ["RESERVE BANK RAISES", "REPO RATE 50BP", "TO 6% VS INFLATION"],
    },
  ],
];

const gridX = 16;
const gridY = 422;
const gap = 10;
const colW = Math.floor((W - 32 - gap * 2) / 3); // 324
const rowH = 176;

for (let r = 0; r < panelRows.length; r++) {
  const cy = gridY + r * (rowH + gap);
  let cx = gridX;
  for (const p of panelRows[r]) {
    const pw = p.span * colW + (p.span - 1) * gap;
    const hs = p.span > 1 ? 4 : 3; // headline scale: bigger on the wide panel
    const hh = 7 * hs; // headline glyph height
    rect(cx, cy, pw, rowH, p.bg);
    frame(cx, cy, pw, rowH, 3, INK);
    rect(cx, cy, pw, p.span > 1 ? 12 : 8, p.accent);
    // headline across the top of the panel, large type, two short lines
    drawText(cx + 14, cy + 16, p.head[0], hs, INK);
    if (p.head.length > 1) drawText(cx + 14, cy + 16 + hh + 6, p.head[1], hs, p.accent);
    const divY = cy + 16 + 2 * hh + 12;
    rect(cx + 14, divY, pw - 28, 3, p.accent);
    // pictogram in a white badge, summary lines beside it
    const by = divY + 12;
    rect(cx + 12, by, 56, 56, WHITE);
    frame(cx + 12, by, 56, 56, 2, INK);
    p.pic(cx + 16, by + 4);
    for (let li = 0; li < p.body.length; li++)
      drawText(cx + 80, by + 4 + li * 26, p.body[li], 2, INK);
    cx += pw + gap;
  }
}

// Footer
const footY = gridY + 3 * rowH + 2 * gap + 12; // 982
rect(0, footY - 6, W, 3, INK);
drawTextCentered(footY + 4, "ALSO TODAY: WORLD SOIL DAY + INTERNATIONAL VOLUNTEER DAY", 2, INK);

// ------------------------------------------------------------ PNG encoder --
const CRC_TABLE: number[] = [];
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  CRC_TABLE.push(c >>> 0);
}

function crc32(buf: Buffer): number {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type: string, data: Buffer): Buffer {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const body = Buffer.concat([Buffer.from(type, "ascii"), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body), 0);
  return Buffer.concat([len, body, crc]);
}

function encodePng(): Buffer {
  const sig = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(W, 0);
  ihdr.writeUInt32BE(H, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // colour type: truecolour RGB
  ihdr[10] = 0; // compression
  ihdr[11] = 0; // filter
  ihdr[12] = 0; // interlace
  const raw = Buffer.alloc((W * 3 + 1) * H);
  for (let y = 0; y < H; y++) {
    raw[y * (W * 3 + 1)] = 0; // filter: none
    Buffer.from(px.buffer, y * W * 3, W * 3).copy(raw, y * (W * 3 + 1) + 1);
  }
  const idat = deflateSync(raw, { level: 9 });
  return Buffer.concat([sig, chunk("IHDR", ihdr), chunk("IDAT", idat), chunk("IEND", Buffer.alloc(0))]);
}

// ----------------------------------------------------------------- output --
const outDir = process.env.MAKEFUN_OUTPUT_DIR || "/output";
mkdirSync(outDir, { recursive: true });
writeFileSync(join(outDir, "entry.png"), encodePng());
