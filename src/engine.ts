/**
 * The Kinetype engine: lays a line of type out on a canvas and draws it at any moment of its loop.
 * Everything is a function of time, so the preview, the scrubber and the exported video show the same frames.
 */

export type StyleId = "rise" | "wave" | "stretch" | "drop" | "split" | "type";
export type SizeId = "story" | "square" | "wide";
export type FontId = "bricolage" | "archivo" | "fraunces" | "shoulders";

export interface Project {
  id?: string;
  name: string;
  text: string;
  style: StyleId;
  font: FontId;
  bg: string;
  fg: string;
  accent: string;
  size: SizeId;
  /** seconds in one loop */
  duration: number;
  upper: boolean;
}

export const SIZES: Record<SizeId, { w: number; h: number; label: string; use: string }> = {
  story: { w: 1080, h: 1920, label: "9:16", use: "Reels, TikTok, Stories" },
  square: { w: 1080, h: 1080, label: "1:1", use: "Feed posts" },
  wide: { w: 1920, h: 1080, label: "16:9", use: "YouTube, slides" },
};

export const FONTS: Record<FontId, { family: string; label: string; min: number; max: number; rest: number }> = {
  bricolage: { family: "Bricolage Grotesque", label: "Bricolage", min: 200, max: 800, rest: 800 },
  archivo: { family: "Archivo", label: "Archivo", min: 100, max: 900, rest: 800 },
  fraunces: { family: "Fraunces", label: "Fraunces", min: 100, max: 900, rest: 700 },
  shoulders: { family: "Big Shoulders Display", label: "Big Shoulders", min: 100, max: 900, rest: 900 },
};

export const STYLES: { id: StyleId; label: string; about: string; loops: boolean }[] = [
  { id: "rise", label: "Rise", about: "Letters rise out of a line, hold, and lift away", loops: false },
  { id: "wave", label: "Wave", about: "A wave rolls through the letters and their weight", loops: true },
  { id: "stretch", label: "Stretch", about: "Letters stretch tall and thin in a ripple", loops: true },
  { id: "drop", label: "Drop", about: "Letters fall in with a bounce, then drop out", loops: false },
  { id: "split", label: "Split", about: "Each line slides in as two halves that lock together", loops: false },
  { id: "type", label: "Typewriter", about: "Typed out letter by letter, with a caret", loops: false },
];

/* ---------- text ---------- */
export interface Token { ch: string; accent: boolean }

/** Up to 3 lines of up to 32 characters. Words wrapped in *asterisks* get the accent colour. */
export function parseText(text: string, upper: boolean): Token[][] {
  const lines = (text || "").replace(/\r/g, "").split("\n").map((l) => l.trim()).filter((l) => l.length > 0).slice(0, 3);
  if (!lines.length) lines.push("Type something");
  return lines.map((line) => {
    const out: Token[] = [];
    let accent = false;
    for (const raw of Array.from(line)) {
      if (raw === "*") { accent = !accent; continue; }
      if (out.length >= 32) break;
      out.push({ ch: upper ? raw.toUpperCase() : raw, accent });
    }
    if (!out.length) out.push({ ch: " ", accent: false });
    return out;
  });
}

/* ---------- easing ---------- */
export const clamp01 = (x: number) => (x < 0 ? 0 : x > 1 ? 1 : x);
export const ease = {
  outCubic: (t: number) => 1 - Math.pow(1 - clamp01(t), 3),
  inCubic: (t: number) => Math.pow(clamp01(t), 3),
  outExpo: (t: number) => { t = clamp01(t); return t === 1 ? 1 : 1 - Math.pow(2, -10 * t); },
  inExpo: (t: number) => { t = clamp01(t); return t === 0 ? 0 : Math.pow(2, 10 * t - 10); },
  outBack: (t: number) => { t = clamp01(t); const c = 1.70158; return 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2); },
  outBounce: (t: number) => {
    t = clamp01(t);
    const n = 7.5625, d = 2.75;
    if (t < 1 / d) return n * t * t;
    if (t < 2 / d) return n * (t -= 1.5 / d) * t + 0.75;
    if (t < 2.5 / d) return n * (t -= 2.25 / d) * t + 0.9375;
    return n * (t -= 2.625 / d) * t + 0.984375;
  },
};

/* ---------- motion ---------- */
export interface Move { dx: number; dy: number; sx: number; sy: number; rot: number; alpha: number; weight: number; visible: boolean }
const still = (weight: number): Move => ({ dx: 0, dy: 0, sx: 1, sy: 1, rot: 0, alpha: 1, weight, visible: true });

/**
 * Where letter `i` of `n` is at time `t` of a `d`-second loop, in units of the font size (dx, dy) and weight 0..1.
 * Pure, so it can be tested and drawn the same everywhere.
 */
export function motion(style: StyleId, i: number, n: number, t: number, d: number): Move {
  const T = ((t % d) + d) % d, u = T / d;
  const stagger = Math.min(0.045, 0.32 / Math.max(n, 1)); // the whole line enters within about a third of the loop
  const inP = (len: number) => (u - i * stagger) / len;
  const outP = (start: number, len: number) => (u - start - i * stagger * 0.6) / len;
  switch (style) {
    case "rise": {
      // every letter is in by 0.54 of the loop and out by 0.97, so the loop restarts on an empty frame
      const a = inP(0.22), b = outP(0.62, 0.16);
      const m = still(1);
      if (a < 1) { m.dy = (1 - ease.outBack(a)) * 1.05; m.alpha = clamp01(a * 2.5); }
      else if (b > 0) { m.dy = -ease.inCubic(b) * 1.05; m.alpha = 1 - clamp01(b * 1.4); }
      m.visible = a > 0 && b < 1;
      return m;
    }
    case "wave": {
      const ph = 2 * Math.PI * (2 * u) - i * 0.55;
      const m = still(0.5 + 0.5 * Math.sin(ph));
      m.dy = -Math.sin(ph) * 0.13;
      return m;
    }
    case "stretch": {
      const ph = 2 * Math.PI * (2 * u) - i * 0.42, k = Math.max(0, Math.sin(ph));
      const m = still(1 - k);
      m.sy = 1 + 0.42 * k;
      m.sx = 1 - 0.12 * k;
      return m;
    }
    case "drop": {
      const a = inP(0.3), b = outP(0.64, 0.14);
      const m = still(1), side = i % 2 ? 1 : -1;
      if (a < 1) { m.dy = -(1 - ease.outBounce(a)) * 3.2; m.rot = (1 - ease.outCubic(a)) * 0.5 * side; }
      else if (b > 0) { m.dy = ease.inCubic(b) * 3.2; m.rot = ease.inCubic(b) * 0.6 * -side; m.alpha = 1 - clamp01(b * 1.2); }
      m.visible = a > 0 && b < 1;
      return m;
    }
    case "type": {
      const per = 0.42 / Math.max(n, 1), shown = Math.floor(u / per);
      const m = still(1);
      m.visible = i < shown && u < 0.9;
      return m;
    }
    case "split":
    default:
      return still(1); // split moves whole half-lines; see drawSplit
  }
}

/* ---------- layout ---------- */
export interface Glyph { ch: string; accent: boolean; line: number; x: number; w: number; index: number }
export interface Layout { glyphs: Glyph[]; size: number; baselines: number[]; lineWidths: number[]; lineX: number[]; n: number; lines: number }

type Measure = (text: string, size: number) => number;

/** The biggest type size that fits every line inside the frame. */
export function fitSize(measure: Measure, lines: string[], W: number, H: number): number {
  const probe = 100;
  const widest = Math.max(...lines.map((l) => measure(l, probe)), 1);
  const byWidth = (W * 0.84 * probe) / widest;
  const byHeight = (H * 0.72) / (lines.length * 1.08);
  return Math.max(12, Math.min(byWidth, byHeight, H * 0.34));
}

export function layout(measure: Measure, tokens: Token[][], W: number, H: number): Layout {
  const lines = tokens.map((l) => l.map((t) => t.ch).join(""));
  const size = fitSize(measure, lines, W, H);
  const lh = size * 1.08, block = lh * lines.length;
  const top = (H - block) / 2;
  const glyphs: Glyph[] = [], baselines: number[] = [], lineWidths: number[] = [], lineX: number[] = [];
  let index = 0;
  tokens.forEach((line, li) => {
    const text = lines[li], width = measure(text, size), x0 = (W - width) / 2;
    lineWidths.push(width);
    lineX.push(x0);
    baselines.push(top + lh * li + size * 0.86);
    let prefix = "";
    line.forEach((t) => {
      const x = measure(prefix, size);
      prefix += t.ch;
      const w = measure(prefix, size) - x;
      glyphs.push({ ch: t.ch, accent: t.accent, line: li, x: x0 + x, w, index: index++ });
    });
  });
  return { glyphs, size, baselines, lineWidths, lineX, n: index, lines: lines.length };
}

/* ---------- drawing ---------- */
/** The resting weight of a font, from 0 (lightest) to 1 (heaviest). */
export function restWeight(font: FontId): number {
  const f = FONTS[font];
  return (f.rest - f.min) / (f.max - f.min);
}

export function fontString(font: FontId, weight01: number, size: number): string {
  const f = FONTS[font];
  const w = Math.round(f.min + (f.max - f.min) * clamp01(weight01));
  return `${w} ${size}px "${f.family}"`;
}

export function measurer(ctx: CanvasRenderingContext2D, font: FontId, weight01: number): Measure {
  return (text, size) => { ctx.font = fontString(font, weight01, size); return ctx.measureText(text).width; };
}

/** Styles that animate weight are measured at the heaviest weight, so no frame can spill out of the frame. */
export const weightMoves = (style: StyleId) => style === "wave" || style === "stretch";

export function prepare(ctx: CanvasRenderingContext2D, p: Project, W: number, H: number): Layout {
  return layout(measurer(ctx, p.font, weightMoves(p.style) ? 1 : restWeight(p.font)), parseText(p.text, p.upper), W, H);
}

export function draw(ctx: CanvasRenderingContext2D, p: Project, t: number, W: number, H: number, lay: Layout): void {
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = p.bg;
  ctx.fillRect(0, 0, W, H);
  ctx.textBaseline = "alphabetic";
  ctx.textAlign = "center"; // each letter sits centred in its slot, whatever its weight at this moment
  const size = lay.size, d = p.duration, u = (((t % d) + d) % d) / d;

  if (p.style === "split") drawSplit(ctx, p, u, W, lay);
  else {
    // rise reveals letters from behind each line, like a mask
    for (const g of lay.glyphs) {
      const m = motion(p.style, g.index, lay.n, t, d);
      if (!m.visible || m.alpha <= 0) continue;
      const base = lay.baselines[g.line];
      ctx.save();
      if (p.style === "rise") {
        ctx.beginPath();
        ctx.rect(0, base - size * 1.02, W, size * 1.3);
        ctx.clip();
      }
      ctx.globalAlpha = m.alpha;
      ctx.fillStyle = g.accent ? p.accent : p.fg;
      ctx.font = fontString(p.font, weightMoves(p.style) ? m.weight : restWeight(p.font), size);
      const cx = g.x + g.w / 2;
      ctx.translate(cx + m.dx * size, base + m.dy * size);
      if (m.rot) ctx.rotate(m.rot);
      if (m.sx !== 1 || m.sy !== 1) ctx.scale(m.sx, m.sy);
      ctx.fillText(g.ch, 0, 0);
      ctx.restore();
    }
  }

  // one accent flourish per style
  ctx.fillStyle = p.accent;
  if (p.style === "rise") {
    const grow = ease.outExpo((u - 0.05) / 0.3) * (1 - ease.inCubic((u - 0.6) / 0.2));
    const last = lay.lines - 1, w = lay.lineWidths[last] * grow;
    if (w > 1) ctx.fillRect(lay.lineX[last] + (lay.lineWidths[last] - w) / 2, lay.baselines[last] + size * 0.16, w, Math.max(4, size * 0.06));
  }
  if (p.style === "type" && u < 0.9) {
    const per = 0.42 / Math.max(lay.n, 1), shown = Math.min(lay.n, Math.floor(u / per));
    const g = lay.glyphs[Math.max(0, shown - 1)];
    const line = shown === 0 ? 0 : g.line;
    const x = shown === 0 ? lay.lineX[0] : g.x + g.w + size * 0.04;
    const blink = shown >= lay.n ? Math.floor(u * d * 2.2) % 2 === 0 : true;
    if (blink) ctx.fillRect(x, lay.baselines[line] - size * 0.78, Math.max(3, size * 0.07), size * 0.9);
  }
  ctx.restore();
}

/** Split: each line arrives as a top half from the left and a bottom half from the right, then leaves the other way. */
function drawSplit(ctx: CanvasRenderingContext2D, p: Project, u: number, W: number, lay: Layout) {
  const size = lay.size;
  for (let li = 0; li < lay.lines; li++) {
    const start = li * 0.06;
    // halves travel a full frame width, and the last line is gone by 0.94 of the loop
    const a = ease.outExpo((u - start) / 0.28), b = ease.inExpo((u - 0.7 - start * 0.5) / 0.18);
    if (u < start || b >= 0.999) continue;
    const off = (1 - a) * W + b * W;
    const base = lay.baselines[li], top = base - size * 0.95, mid = base - size * 0.36, bottom = base + size * 0.3;
    // the halves overlap by a pixel so no hairline shows where they meet
    for (const [y0, y1, dir] of [[top, mid + 1, -1], [mid - 1, bottom, 1]] as const) {
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, y0, W, y1 - y0);
      ctx.clip();
      ctx.translate(dir * off * (b > 0 ? -1 : 1), 0);
      for (const g of lay.glyphs) {
        if (g.line !== li) continue;
        ctx.fillStyle = g.accent ? p.accent : p.fg;
        ctx.font = fontString(p.font, restWeight(p.font), size);
        ctx.fillText(g.ch, g.x + g.w / 2, base);
      }
      ctx.restore();
    }
    // a thin accent seam while the halves travel
    const seam = (1 - a) + b;
    if (seam > 0.02) { ctx.fillStyle = p.accent; ctx.fillRect(0, mid - 2, W * Math.min(1, seam), 4); }
  }
}

/** True if a style ends exactly where it starts, so a looped video has no jump. */
export function loopsCleanly(style: StyleId, n: number, d = 4): boolean {
  for (let i = 0; i < n; i++) {
    const a = motion(style, i, n, 0, d), b = motion(style, i, n, d - 1e-6, d);
    const va = a.visible && a.alpha > 0.01, vb = b.visible && b.alpha > 0.01;
    if (va !== vb) return false;
    if (!va) continue; // hidden at both ends: nothing to jump
    if (Math.abs(a.dy - b.dy) > 1e-3 || Math.abs(a.sy - b.sy) > 1e-3 || Math.abs(a.weight - b.weight) > 1e-2) return false;
  }
  return true;
}
