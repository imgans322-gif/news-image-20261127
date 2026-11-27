// Front page for 27 November 2026. Deterministic: no clock, no randomness, no network.
import { deflateSync } from "node:zlib";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const W = 1024;
const H = 1024;
type RGB = [number, number, number];
const buf = new Uint8Array(W * H * 3);

function setPx(x: number, y: number, c: RGB): void {
  if (x < 0 || y < 0 || x >= W || y >= H) return;
  const i = (y * W + x) * 3;
  buf[i] = c[0]; buf[i + 1] = c[1]; buf[i + 2] = c[2];
}
function rect(x: number, y: number, w: number, h: number, c: RGB): void {
  for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) setPx(i, j, c);
}
function circle(cx: number, cy: number, r: number, c: RGB): void {
  for (let j = cy - r; j <= cy + r; j++)
    for (let i = cx - r; i <= cx + r; i++)
      if ((i - cx) * (i - cx) + (j - cy) * (j - cy) <= r * r) setPx(i, j, c);
}
function ring(cx: number, cy: number, r: number, t: number, c: RGB): void {
  for (let j = cy - r; j <= cy + r; j++)
    for (let i = cx - r; i <= cx + r; i++) {
      const d = Math.sqrt((i - cx) * (i - cx) + (j - cy) * (j - cy));
      if (d <= r && d >= r - t) setPx(i, j, c);
    }
}
function line(x0: number, y0: number, x1: number, y1: number, t: number, c: RGB): void {
  const steps = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1);
  for (let s = 0; s <= steps; s++) {
    const x = Math.round(x0 + ((x1 - x0) * s) / steps);
    const y = Math.round(y0 + ((y1 - y0) * s) / steps);
    circle(x, y, Math.floor(t / 2), c);
  }
}
function tri(x0: number, y0: number, x1: number, y1: number, x2: number, y2: number, c: RGB): void {
  const minX = Math.min(x0, x1, x2), maxX = Math.max(x0, x1, x2);
  const minY = Math.min(y0, y1, y2), maxY = Math.max(y0, y1, y2);
  const d = (y1 - y2) * (x0 - x2) + (x2 - x1) * (y0 - y2);
  for (let y = minY; y <= maxY; y++)
    for (let x = minX; x <= maxX; x++) {
      const a = ((y1 - y2) * (x - x2) + (x2 - x1) * (y - y2)) / d;
      const b = ((y2 - y0) * (x - x2) + (x0 - x2) * (y - y2)) / d;
      if (a >= 0 && b >= 0 && a + b <= 1) setPx(x, y, c);
    }
}

// 5x7 bitmap font, rows top to bottom, '#' = ink.
const FONT: Record<string, string[]> = {
  " ": ["     ", "     ", "     ", "     ", "     ", "     ", "     "],
  "0": [" ### ", "#   #", "#  ##", "# # #", "##  #", "#   #", " ### "],
  "2": [" ### ", "#   #", "    #", "   # ", "  #  ", " #   ", "#####"],
  "6": ["  ## ", " #   ", "#    ", "#### ", "#   #", "#   #", " ### "],
  "7": ["#####", "    #", "   # ", "  #  ", " #   ", " #   ", " #   "],
  A: [" ### ", "#   #", "#   #", "#####", "#   #", "#   #", "#   #"],
  B: ["#### ", "#   #", "#   #", "#### ", "#   #", "#   #", "#### "],
  C: [" ### ", "#   #", "#    ", "#    ", "#    ", "#   #", " ### "],
  D: ["#### ", "#   #", "#   #", "#   #", "#   #", "#   #", "#### "],
  E: ["#####", "#    ", "#    ", "#### ", "#    ", "#    ", "#####"],
  F: ["#####", "#    ", "#    ", "#### ", "#    ", "#    ", "#    "],
  G: [" ### ", "#   #", "#    ", "#  ##", "#   #", "#   #", " ### "],
  H: ["#   #", "#   #", "#   #", "#####", "#   #", "#   #", "#   #"],
  I: ["#####", "  #  ", "  #  ", "  #  ", "  #  ", "  #  ", "#####"],
  K: ["#   #", "#  # ", "# #  ", "##   ", "# #  ", "#  # ", "#   #"],
  L: ["#    ", "#    ", "#    ", "#    ", "#    ", "#    ", "#####"],
  M: ["#   #", "## ##", "# # #", "# # #", "#   #", "#   #", "#   #"],
  N: ["#   #", "##  #", "# # #", "#  ##", "#   #", "#   #", "#   #"],
  O: [" ### ", "#   #", "#   #", "#   #", "#   #", "#   #", " ### "],
  P: ["#### ", "#   #", "#   #", "#### ", "#    ", "#    ", "#    "],
  R: ["#### ", "#   #", "#   #", "#### ", "# #  ", "#  # ", "#   #"],
  S: [" ####", "#    ", "#    ", " ### ", "    #", "    #", "#### "],
  T: ["#####", "  #  ", "  #  ", "  #  ", "  #  ", "  #  ", "  #  "],
  U: ["#   #", "#   #", "#   #", "#   #", "#   #", "#   #", " ### "],
  V: ["#   #", "#   #", "#   #", "#   #", "#   #", " # # ", "  #  "],
  W: ["#   #", "#   #", "#   #", "# # #", "# # #", "## ##", "#   #"],
  Y: ["#   #", "#   #", " # # ", "  #  ", "  #  ", "  #  ", "  #  "],
  Z: ["#####", "    #", "   # ", "  #  ", " #   ", "#    ", "#####"],
  ":": ["     ", "  #  ", "  #  ", "     ", "  #  ", "  #  ", "     "],
  "-": ["     ", "     ", "     ", "#####", "     ", "     ", "     "],
};

function textW(s: string, scale: number): number {
  return s.length * 6 * scale - scale;
}
function text(s: string, x: number, y: number, scale: number, c: RGB): void {
  let cx = x;
  for (const ch of s.toUpperCase()) {
    const g = FONT[ch] ?? FONT[" "];
    for (let r = 0; r < 7; r++)
      for (let col = 0; col < 5; col++)
        if (g[r][col] === "#") rect(cx + col * scale, y + r * scale, scale, scale, c);
    cx += 6 * scale;
  }
}
function textC(s: string, cx: number, y: number, scale: number, c: RGB): void {
  text(s, Math.round(cx - textW(s, scale) / 2), y, scale, c);
}

const CREAM: RGB = [247, 242, 231];
const INK: RGB = [20, 20, 20];
const RED: RGB = [178, 34, 34];
const BLUE: RGB = [30, 80, 160];
const GREEN: RGB = [24, 120, 70];
const GOLD: RGB = [232, 164, 32];
const SLATE: RGB = [70, 84, 102];
const WHITE: RGB = [255, 255, 255];
const SKY: RGB = [190, 220, 245];

rect(0, 0, W, H, CREAM);
// Masthead
rect(0, 0, W, 14, INK);
textC("FRONT PAGE", 512, 34, 12, INK);
rect(40, 128, 944, 6, INK);
// Date banner
rect(0, 148, W, 118, RED);
textC("27 NOVEMBER 2026", 512, 172, 10, WHITE);

// Panels: 2x2 grid
function panel(x: number, y: number, w: number, h: number, head: RGB): void {
  rect(x, y, w, h, WHITE);
  rect(x, y, w, 8, INK); rect(x, y + h - 8, w, 8, INK);
  rect(x, y, 8, h, INK); rect(x + w - 8, y, 8, h, INK);
  rect(x + 8, y + 8, w - 16, 104, head);
}
const PW = 472, PH = 348, PX = [24, 528], PY = [286, 652];

// TL: Kuwait drone
panel(PX[0], PY[0], PW, PH, RED);
textC("KUWAIT", PX[0] + PW / 2, PY[0] + 22, 9, WHITE);
{
  const cx = PX[0] + PW / 2, cy = PY[0] + 205;
  line(cx - 95, cy - 50, cx + 95, cy + 50, 14, INK);
  line(cx + 95, cy - 50, cx - 95, cy + 50, 14, INK);
  for (const [dx, dy] of [[-95, -50], [95, -50], [-95, 50], [95, 50]] as const) {
    ring(cx + dx, cy + dy, 28, 8, SLATE);
    circle(cx + dx, cy + dy, 8, INK);
  }
  rect(cx - 55, cy - 30, 110, 60, INK);
  circle(cx, cy, 16, RED);
}
textC("TWO KILLED", PX[0] + PW / 2, PY[0] + 298, 6, INK);

// TR: NZ final count
panel(PX[1], PY[0], PW, PH, BLUE);
textC("NZ FINAL", PX[1] + PW / 2, PY[0] + 14, 6, WHITE);
textC("COUNT", PX[1] + PW / 2, PY[0] + 62, 6, WHITE);
{
  const cx = PX[1] + PW / 2, top = PY[0] + 122;
  rect(cx - 70, top, 140, 92, WHITE); // ballot paper
  rect(cx - 70, top, 140, 8, BLUE); rect(cx - 70, top + 84, 140, 8, BLUE);
  rect(cx - 70, top, 8, 92, BLUE); rect(cx + 62, top, 8, 92, BLUE);
  line(cx - 38, top + 46, cx - 8, top + 70, 14, GREEN);
  line(cx - 8, top + 70, cx + 42, top + 24, 14, GREEN);
  rect(cx - 130, top + 98, 260, 56, BLUE); // box
  rect(cx - 90, top + 92, 180, 12, INK); // slot
}
textC("VOTES DECIDE", PX[1] + PW / 2, PY[0] + 298, 6, INK);

// BL: storm stops parade
panel(PX[0], PY[1], PW, PH, SLATE);
textC("STORM STOPS", PX[0] + PW / 2, PY[1] + 14, 6, WHITE);
textC("PARADE", PX[0] + PW / 2, PY[1] + 62, 6, WHITE);
{
  const cx = PX[0] + 150, cy = PY[1] + 200;
  circle(cx - 60, cy, 52, SLATE); circle(cx + 10, cy - 20, 60, SLATE); circle(cx + 80, cy, 48, SLATE);
  rect(cx - 110, cy, 240, 42, SLATE);
  tri(cx + 5, cy + 42, cx - 30, cy + 78, cx + 18, cy + 78, GOLD); // bolt upper
  tri(cx + 18, cy + 78, cx - 8, cy + 94, cx + 48, cy + 70, GOLD); // bolt lower
  // deflated parade balloon with slash
  const bx = PX[0] + 360, by = PY[1] + 190;
  circle(bx, by, 52, GOLD);
  tri(bx - 14, by + 48, bx + 14, by + 48, bx, by + 72, GOLD);
  line(bx - 60, by - 60, bx + 60, by + 60, 12, RED);
}
textC("FLIGHTS CUT", PX[0] + PW / 2, PY[1] + 298, 6, INK);

// BR: chess dead level
panel(PX[1], PY[1], PW, PH, GREEN);
textC("CHESS", PX[1] + PW / 2, PY[1] + 22, 9, WHITE);
{
  const cx = PX[1] + PW / 2, base = PY[1] + 285;
  // knight silhouette (blocky)
  rect(cx - 120, base - 20, 110, 20, INK);
  rect(cx - 105, base - 120, 45, 100, INK);
  tri(cx - 105, base - 120, cx - 60, base - 170, cx - 20, base - 105, INK);
  rect(cx - 28, base - 118, 34, 26, INK); // muzzle
  circle(cx - 62, base - 128, 7, WHITE); // eye
  // pawn
  circle(cx + 70, base - 130, 34, GREEN);
  tri(cx + 38, base - 20, cx + 102, base - 20, cx + 70, base - 105, GREEN);
  rect(cx + 30, base - 20, 80, 20, GREEN);
  // equals sign between
  rect(cx - 18, base - 105, 52, 14, RED);
  rect(cx - 18, base - 72, 52, 14, RED);
}
textC("DEAD LEVEL", PX[1] + PW / 2, PY[1] + 298, 6, INK);

// PNG encode
const CRC_TABLE = new Int32Array(256);
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  CRC_TABLE[n] = c;
}
function crc32(data: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < data.length; i++) c = CRC_TABLE[(c ^ data[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function chunk(type: string, data: Uint8Array): Uint8Array {
  const out = new Uint8Array(12 + data.length);
  const dv = new DataView(out.buffer);
  dv.setUint32(0, data.length);
  for (let i = 0; i < 4; i++) out[4 + i] = type.charCodeAt(i);
  out.set(data, 8);
  dv.setUint32(8 + data.length, crc32(out.subarray(4, 8 + data.length)));
  return out;
}
const ihdr = new Uint8Array(13);
{
  const dv = new DataView(ihdr.buffer);
  dv.setUint32(0, W); dv.setUint32(4, H);
  ihdr[8] = 8; ihdr[9] = 2; // 8-bit truecolor
}
const raw = new Uint8Array(H * (1 + W * 3));
for (let y = 0; y < H; y++) {
  raw[y * (1 + W * 3)] = 0;
  raw.set(buf.subarray(y * W * 3, (y + 1) * W * 3), y * (1 + W * 3) + 1);
}
const png = Buffer.concat([
  Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
  chunk("IHDR", ihdr),
  chunk("IDAT", deflateSync(raw, { level: 9 })),
  chunk("IEND", new Uint8Array(0)),
]);
const outDir = process.env.MAKEFUN_OUTPUT_DIR ?? "/output";
mkdirSync(outDir, { recursive: true });
writeFileSync(join(outDir, "entry.png"), png);
console.log(`wrote ${join(outDir, "entry.png")} ${png.length} bytes`);
