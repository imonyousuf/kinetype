import { FONTS, SIZES, draw, prepare, type FontId, type Project } from "./engine";

/* ---------- fonts ---------- */
const loading = new Map<FontId, Promise<void>>();

/** Loads every weight a font will be drawn at before the canvas uses it. */
export function loadFont(id: FontId): Promise<void> {
  if (!loading.has(id)) {
    const f = FONTS[id];
    const weights = [f.min, Math.round((f.min + f.max) / 2), f.rest, f.max];
    loading.set(id, Promise.all(weights.map((w) => document.fonts.load(`${w} 100px "${f.family}"`))).then(() => undefined, () => undefined));
  }
  return loading.get(id)!;
}

/* ---------- templates ---------- */
export interface Template extends Project { id: string }

export const TEMPLATES: Template[] = [
  { id: "make-it-move", name: "Make it move", text: "*Make* it\nmove", style: "rise", font: "bricolage", bg: "#6a4bff", fg: "#ffffff", accent: "#d8ff3e", size: "story", duration: 4, upper: false },
  { id: "new-drop", name: "New drop", text: "New drop\n*Friday*", style: "drop", font: "shoulders", bg: "#ff5a36", fg: "#fff4e0", accent: "#1a1a1a", size: "square", duration: 4, upper: true },
  { id: "big-news", name: "Big news", text: "Big *news*\ncoming soon", style: "split", font: "archivo", bg: "#111114", fg: "#f4f4f0", accent: "#ff3d7f", size: "wide", duration: 4, upper: false },
  { id: "slow-down", name: "Slow down", text: "Slow\n*down*", style: "wave", font: "fraunces", bg: "#0e3b5c", fg: "#cff4ff", accent: "#ffd166", size: "story", duration: 5, upper: false },
  { id: "stretch-goals", name: "Stretch goals", text: "Stretch\n*goals*", style: "stretch", font: "bricolage", bg: "#d8ff3e", fg: "#1d1270", accent: "#6a4bff", size: "square", duration: 4, upper: true },
  { id: "hello-world", name: "Hello, world", text: "Hello,\n*world*", style: "type", font: "archivo", bg: "#fafaf7", fg: "#111114", accent: "#2f5bff", size: "wide", duration: 4, upper: false },
];

export const PALETTES: { name: string; bg: string; fg: string; accent: string }[] = [
  { name: "Electric", bg: "#6a4bff", fg: "#ffffff", accent: "#d8ff3e" },
  { name: "Tomato", bg: "#ff5a36", fg: "#fff4e0", accent: "#1a1a1a" },
  { name: "Ink", bg: "#111114", fg: "#f4f4f0", accent: "#ff3d7f" },
  { name: "Deep sea", bg: "#0e3b5c", fg: "#cff4ff", accent: "#ffd166" },
  { name: "Lime", bg: "#d8ff3e", fg: "#1d1270", accent: "#6a4bff" },
  { name: "Paper", bg: "#fafaf7", fg: "#111114", accent: "#2f5bff" },
  { name: "Bubblegum", bg: "#ffb3d9", fg: "#3a0d2e", accent: "#ffffff" },
  { name: "Forest", bg: "#103b2a", fg: "#e8f5d0", accent: "#ff9f1c" },
];

/* ---------- a canvas that keeps playing a project ---------- */
export class Player {
  readonly canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private project: Project;
  private lay: ReturnType<typeof prepare> | null = null;
  private raf = 0;
  private start = 0;
  private pausedAt = 0;
  playing = false;
  onTime: ((t: number) => void) | null = null;

  constructor(canvas: HTMLCanvasElement, project: Project, private scale = 1) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d")!;
    this.project = project;
    this.resize();
  }

  get time(): number {
    return this.playing ? ((performance.now() - this.start) / 1000) % this.project.duration : this.pausedAt;
  }

  private resize() {
    const s = SIZES[this.project.size];
    this.canvas.width = Math.round(s.w * this.scale);
    this.canvas.height = Math.round(s.h * this.scale);
    this.lay = null;
  }

  /** Swap in new settings; keeps playing from the same moment. */
  async set(project: Project) {
    const t = this.time;
    const sized = project.size !== this.project.size;
    this.project = project;
    if (sized) this.resize();
    this.lay = null;
    await loadFont(project.font);
    this.lay = null;
    if (this.playing) this.start = performance.now() - (t % project.duration) * 1000;
    else this.pausedAt = Math.min(t, project.duration);
    this.frame(this.time);
  }

  frame(t: number) {
    const { width: W, height: H } = this.canvas;
    if (!this.lay) this.lay = prepare(this.ctx, this.project, W, H);
    draw(this.ctx, this.project, t, W, H, this.lay);
    this.onTime?.(t);
  }

  play() {
    if (this.playing) return;
    this.playing = true;
    this.start = performance.now() - this.pausedAt * 1000;
    const loop = () => { if (!this.playing) return; this.frame(this.time); this.raf = requestAnimationFrame(loop); };
    this.raf = requestAnimationFrame(loop);
  }

  pause() {
    if (!this.playing) return;
    this.pausedAt = this.time;
    this.playing = false;
    cancelAnimationFrame(this.raf);
  }

  seek(t: number) {
    t = Math.max(0, Math.min(t, this.project.duration));
    if (this.playing) this.start = performance.now() - t * 1000;
    else { this.pausedAt = t; this.frame(t); }
  }
}

/* ---------- video export ---------- */
export function videoType(): { mime: string; ext: string } | null {
  if (typeof MediaRecorder === "undefined") return null;
  const options = [
    { mime: "video/mp4;codecs=avc1.640028", ext: "mp4" },
    { mime: "video/mp4", ext: "mp4" },
    { mime: "video/webm;codecs=vp9", ext: "webm" },
    { mime: "video/webm;codecs=vp8", ext: "webm" },
    { mime: "video/webm", ext: "webm" },
  ];
  return options.find((o) => MediaRecorder.isTypeSupported(o.mime)) || null;
}

/** Records one loop of a project at full size, in real time, and returns the video. */
export async function record(project: Project, onProgress: (p: number) => void): Promise<{ blob: Blob; ext: string }> {
  const type = videoType();
  if (!type) throw new Error("This browser can't record video. Try Chrome, Edge, Firefox or Safari 17 or later.");
  await loadFont(project.font);
  const s = SIZES[project.size];
  const canvas = document.createElement("canvas");
  canvas.width = s.w;
  canvas.height = s.h;
  // some browsers only feed a canvas stream while the canvas is in the page
  Object.assign(canvas.style, { position: "fixed", left: "0", top: "0", width: "8px", height: "8px", opacity: "0", pointerEvents: "none" });
  document.body.appendChild(canvas);
  const ctx = canvas.getContext("2d")!;
  const lay = prepare(ctx, project, s.w, s.h);
  draw(ctx, project, 0, s.w, s.h, lay);
  const stream = canvas.captureStream(30);
  const rec = new MediaRecorder(stream, { mimeType: type.mime, videoBitsPerSecond: 10_000_000 });
  const chunks: Blob[] = [];
  rec.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data); };
  const stopped = new Promise<void>((ok) => { rec.onstop = () => ok(); });
  rec.start(250);
  const t0 = performance.now();
  try {
    await new Promise<void>((ok) => {
      const step = () => {
        const t = (performance.now() - t0) / 1000;
        draw(ctx, project, Math.min(t, project.duration - 1e-3), s.w, s.h, lay);
        onProgress(Math.min(1, t / project.duration));
        if (t >= project.duration) return ok();
        requestAnimationFrame(step);
      };
      requestAnimationFrame(step);
    });
  } finally {
    rec.stop();
    await stopped;
    stream.getTracks().forEach((tr) => tr.stop());
    canvas.remove();
  }
  return { blob: new Blob(chunks, { type: type.mime.split(";")[0] }), ext: type.ext };
}

/* ---------- small things both pages use ---------- */
export function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls?: string, text?: string): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
}

export const reduceMotion = (): boolean => matchMedia("(prefers-reduced-motion: reduce)").matches;

export function slug(name: string): string {
  return name.toLowerCase().normalize("NFKD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "") || "kinetype";
}
