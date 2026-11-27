import "./styles/base.css";
import "./styles/app.css";
import { draw, FONTS, prepare, SIZES, STYLES, type FontId, type Project, type SizeId, type StyleId } from "./engine";
import { el, loadFont, PALETTES, Player, record, reduceMotion, slug, TEMPLATES, videoType } from "./kit";

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;

/* ---------- saved projects, in this browser ---------- */
interface Saved { id: string; name: string; updated: number; project: Project }
const KEY = "kinetype.projects", DRAFT = "kinetype.draft";
const read = <T,>(k: string, fallback: T): T => { try { const v = localStorage.getItem(k); return v ? (JSON.parse(v) as T) : fallback; } catch { return fallback; } };
const write = (k: string, v: unknown) => { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch { return false; } };

function valid(p: unknown): p is Project {
  const x = p as Project;
  return !!x && typeof x.text === "string" && STYLES.some((s) => s.id === x.style) && x.font in FONTS && x.size in SIZES &&
    [x.bg, x.fg, x.accent].every((c) => typeof c === "string" && /^#[0-9a-f]{6}$/i.test(c)) && typeof x.duration === "number";
}
const savedList = (): Saved[] => read<Saved[]>(KEY, []).filter((s) => s && typeof s.id === "string" && valid(s.project));

/* ---------- the project being edited ---------- */
function startProject(): Project {
  const q = new URLSearchParams(location.search);
  const t = TEMPLATES.find((x) => x.id === q.get("t"));
  if (t) return { ...t, id: undefined };
  const style = STYLES.find((s) => s.id === q.get("style"));
  const draft = read<Project | null>(DRAFT, null);
  const base = valid(draft) ? draft : { ...TEMPLATES[0], id: undefined };
  return style ? { ...base, style: style.id } : base;
}
let P: Project = startProject();
let savedId: string | undefined = P.id;

/* ---------- the preview ---------- */
const view = $<HTMLCanvasElement>("view"), frame = $("frame"), stage = $("stage");
const player = new Player(view, P, 0.5);
const scrub = $<HTMLInputElement>("scrub"), clock = $("clock");
player.onTime = (t) => {
  scrub.value = String(Math.round((t / P.duration) * 1000));
  clock.textContent = `${t.toFixed(1)} / ${P.duration.toFixed(1)} s`;
};

function fitFrame() {
  const s = SIZES[P.size], r = stage.getBoundingClientRect();
  const pad = 48, w = Math.max(120, r.width - pad), h = Math.max(120, r.height - pad);
  const k = Math.min(w / s.w, h / s.h);
  frame.style.width = Math.floor(s.w * k) + "px";
  frame.style.height = Math.floor(s.h * k) + "px";
}
new ResizeObserver(fitFrame).observe(stage);

/* ---------- side panels ---------- */
const motionHost = $("motions");
const minis: { id: StyleId; p: Player; c: HTMLCanvasElement }[] = [];
STYLES.forEach((s) => {
  const b = el("button");
  b.type = "button";
  b.setAttribute("role", "radio");
  b.dataset.v = s.id;
  b.title = s.about;
  const c = el("canvas");
  c.setAttribute("aria-hidden", "true");
  b.append(c, el("span", "", s.label));
  b.setAttribute("aria-label", `${s.label}: ${s.about}`);
  b.addEventListener("click", () => update({ style: s.id }));
  motionHost.appendChild(b);
  const mini = new Player(c, { ...P, style: s.id, size: "square" }, 0.13);
  minis.push({ id: s.id, p: mini, c });
});
const miniVisible = new Set<StyleId>();
const io = new IntersectionObserver((es) => es.forEach((e) => {
  const m = minis.find((x) => x.c === e.target)!;
  if (e.isIntersecting) { miniVisible.add(m.id); if (!reduceMotion()) m.p.play(); } else { miniVisible.delete(m.id); m.p.pause(); }
}));
minis.forEach((m) => io.observe(m.c));

const sizeHost = $("sizes");
(Object.keys(SIZES) as SizeId[]).forEach((id) => {
  const s = SIZES[id], b = el("button");
  b.type = "button";
  b.setAttribute("role", "radio");
  b.dataset.v = id;
  const icon = el("i");
  icon.style.width = Math.round(28 * Math.min(1, s.w / s.h)) + "px";
  icon.style.height = Math.round(28 * Math.min(1, s.h / s.w)) + "px";
  b.append(icon, el("b", "", s.label), el("small", "", s.use));
  b.addEventListener("click", () => update({ size: id }));
  sizeHost.appendChild(b);
});

const fontHost = $("fonts");
(Object.keys(FONTS) as FontId[]).forEach((id) => {
  const f = FONTS[id], b = el("button", "", f.label);
  b.type = "button";
  b.setAttribute("role", "radio");
  b.dataset.v = id;
  b.style.fontFamily = `"${f.family}", sans-serif`;
  b.style.fontWeight = String(f.rest);
  b.addEventListener("click", () => update({ font: id }));
  fontHost.appendChild(b);
});

const palHost = $("pals");
PALETTES.forEach((pal) => {
  const b = el("button", "", "Aa");
  b.type = "button";
  b.setAttribute("role", "radio");
  b.setAttribute("aria-label", `${pal.name} colours`);
  b.title = pal.name;
  b.style.background = pal.bg;
  b.style.color = pal.fg;
  b.style.textDecoration = `underline 3px ${pal.accent}`;
  b.addEventListener("click", () => update({ bg: pal.bg, fg: pal.fg, accent: pal.accent }));
  palHost.appendChild(b);
});

const textIn = $<HTMLTextAreaElement>("text"), nameIn = $<HTMLInputElement>("pname");
const bgIn = $<HTMLInputElement>("bg"), fgIn = $<HTMLInputElement>("fg"), acIn = $<HTMLInputElement>("accent");
const dur = $<HTMLInputElement>("dur"), upper = $<HTMLInputElement>("upper");

function syncControls() {
  textIn.value = P.text;
  nameIn.value = P.name;
  bgIn.value = P.bg; fgIn.value = P.fg; acIn.value = P.accent;
  dur.value = String(P.duration);
  $("durOut").textContent = `${P.duration} s`;
  upper.checked = P.upper;
  const mark = (host: HTMLElement, v: string) => host.querySelectorAll<HTMLButtonElement>("button").forEach((b) => b.setAttribute("aria-checked", String(b.dataset.v === v)));
  mark(motionHost, P.style); mark(sizeHost, P.size); mark(fontHost, P.font);
  palHost.querySelectorAll<HTMLButtonElement>("button").forEach((b, i) => {
    const pal = PALETTES[i];
    b.setAttribute("aria-checked", String(pal.bg === P.bg && pal.fg === P.fg && pal.accent === P.accent));
  });
}

let draftTimer = 0;
function update(change: Partial<Project>, fromControl = false) {
  P = { ...P, ...change };
  if (!fromControl) syncControls();
  else if (change.style || change.size || change.font || change.bg || change.fg || change.accent) syncControls();
  void player.set(P).then(fitFrame);
  minis.forEach((m) => void m.p.set({ ...P, style: m.id, size: "square" }));
  clearTimeout(draftTimer);
  draftTimer = window.setTimeout(() => write(DRAFT, { ...P, id: undefined }), 400);
}

textIn.addEventListener("input", () => update({ text: textIn.value }, true));
nameIn.addEventListener("input", () => { P.name = nameIn.value.trim().slice(0, 40) || "Untitled"; write(DRAFT, P); });
nameIn.addEventListener("keydown", (e) => { if (e.key === "Enter") nameIn.blur(); });
nameIn.addEventListener("blur", () => { nameIn.value = P.name; });
for (const [input, key] of [[bgIn, "bg"], [fgIn, "fg"], [acIn, "accent"]] as const) input.addEventListener("input", () => update({ [key]: input.value }, true));
dur.addEventListener("input", () => { $("durOut").textContent = `${dur.value} s`; update({ duration: Number(dur.value) }, true); });
upper.addEventListener("change", () => update({ upper: upper.checked }, true));

/* ---------- transport ---------- */
const playBtn = $("playBtn"), playIco = $("playIco");
function setPlaying(on: boolean) {
  if (on) player.play(); else player.pause();
  playIco.setAttribute("d", on ? "M6 4h3v12H6zM11 4h3v12h-3z" : "M6 4l10 6-10 6z");
  playBtn.setAttribute("aria-label", on ? "Pause" : "Play");
}
playBtn.addEventListener("click", () => setPlaying(!player.playing));
scrub.addEventListener("input", () => { setPlaying(false); player.seek((Number(scrub.value) / 1000) * P.duration); });
document.addEventListener("keydown", (e) => {
  const typing = e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement;
  if (e.code === "Space" && !typing && !(e.target instanceof HTMLButtonElement)) { e.preventDefault(); setPlaying(!player.playing); }
  if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "s") { e.preventDefault(); save(); }
});

/* ---------- toast ---------- */
let toastTimer = 0;
function toast(msg: string, action?: { label: string; run: () => void }) {
  const t = $("toast");
  t.textContent = msg;
  if (action) { const b = el("button", "", action.label); b.type = "button"; b.addEventListener("click", () => { action.run(); t.classList.remove("on"); }); t.appendChild(b); }
  t.classList.add("on");
  clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => t.classList.remove("on"), action ? 5000 : 2000);
}

/* ---------- save, projects, templates ---------- */
function save() {
  const list = savedList();
  const id = savedId || Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  const entry: Saved = { id, name: P.name, updated: Date.now(), project: { ...P, id } };
  const i = list.findIndex((s) => s.id === id);
  if (i >= 0) list[i] = entry; else list.unshift(entry);
  if (write(KEY, list)) { savedId = id; toast("Saved to your projects"); } else toast("This browser won't let Kinetype save right now");
  renderProjects();
}

function ago(t: number) {
  const s = (Date.now() - t) / 1000;
  if (s < 60) return "just now";
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 86400) return `${Math.floor(s / 3600)} h ago`;
  return new Date(t).toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

function open(project: Project, id?: string) {
  savedId = id;
  update({ ...project, id });
  $<HTMLDialogElement>("projects").close();
  setPlaying(true);
}

function renderProjects() {
  const ul = $("plist"), list = savedList();
  ul.textContent = "";
  $("pempty").hidden = list.length > 0;
  list.forEach((s) => {
    const li = el("li"), b = el("button", "open");
    b.type = "button";
    const sw = el("span", "sw", "Aa");
    sw.style.background = s.project.bg;
    sw.style.color = s.project.fg;
    const meta = el("span");
    meta.append(el("b", "", s.name), el("small", "", `${STYLES.find((x) => x.id === s.project.style)!.label}, ${SIZES[s.project.size].label}, ${ago(s.updated)}`));
    b.append(sw, meta);
    b.addEventListener("click", () => open(s.project, s.id));
    const del = el("button", "del");
    del.type = "button";
    del.setAttribute("aria-label", `Delete ${s.name}`);
    del.innerHTML = '<svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><path d="M4 4l8 8M12 4l-8 8" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>';
    del.addEventListener("click", () => {
      const before = savedList();
      write(KEY, before.filter((x) => x.id !== s.id));
      if (savedId === s.id) savedId = undefined;
      renderProjects();
      toast(`Deleted ${s.name}`, { label: "Undo", run: () => { write(KEY, before); renderProjects(); } });
    });
    li.append(b, del);
    ul.appendChild(li);
  });
}

const tgrid = $("tgrid");
TEMPLATES.forEach((t) => {
  const b = el("button");
  b.type = "button";
  const c = el("canvas");
  c.setAttribute("aria-hidden", "true");
  b.append(c, el("b", "", t.name));
  b.setAttribute("aria-label", `Start from the ${t.name} template`);
  b.addEventListener("click", () => open({ ...t, id: undefined }));
  tgrid.appendChild(b);
  const p = new Player(c, { ...t, size: "square" }, 0.18);
  void p.set({ ...t, size: "square" }).then(() => p.seek(t.duration * 0.5));
});

const projects = $<HTMLDialogElement>("projects");
$("projectsBtn").addEventListener("click", () => { renderProjects(); projects.showModal(); });
$("closeProjects").addEventListener("click", () => projects.close());
projects.addEventListener("click", (e) => { if (e.target === projects) projects.close(); });
$("saveBtn").addEventListener("click", save);

/* ---------- files ---------- */
function download(blob: Blob, name: string) {
  const a = el("a");
  a.href = URL.createObjectURL(blob);
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  return a.href;
}

$("pngBtn").addEventListener("click", async () => {
  await loadFont(P.font);
  const s = SIZES[P.size], c = document.createElement("canvas");
  c.width = s.w; c.height = s.h;
  const ctx = c.getContext("2d")!;
  // the frame on screen right now, at full size
  draw(ctx, P, player.time, s.w, s.h, prepare(ctx, P, s.w, s.h));
  c.toBlob((b) => { if (b) { const url = download(b, `${slug(P.name)}.png`); setTimeout(() => URL.revokeObjectURL(url), 2000); } }, "image/png");
});

const exporter = $<HTMLDialogElement>("exporter"), expBar = $("expBar"), expText = $("expText"), expAgain = $<HTMLAnchorElement>("expAgain");
let recording = false, lastUrl = "";
$("exportBtn").addEventListener("click", async () => {
  if (recording) return;
  const type = videoType();
  expAgain.hidden = true;
  expBar.style.width = "0";
  exporter.showModal();
  if (!type) { expText.textContent = "This browser can't record video. Try Chrome, Edge, Firefox or Safari 17 or later."; return; }
  recording = true;
  ($("exportBtn") as HTMLButtonElement).disabled = true;
  expText.textContent = `Recording one ${P.duration} s loop at ${SIZES[P.size].w} × ${SIZES[P.size].h}. Keep this tab open.`;
  try {
    const { blob, ext } = await record({ ...P }, (p) => { expBar.style.width = `${Math.round(p * 100)}%`; });
    if (lastUrl) URL.revokeObjectURL(lastUrl);
    lastUrl = download(blob, `${slug(P.name)}.${ext}`);
    expAgain.href = lastUrl;
    expAgain.download = `${slug(P.name)}.${ext}`;
    expAgain.hidden = false;
    expText.textContent = `Done: a ${ext.toUpperCase()} file, ${(blob.size / 1e6).toFixed(1)} MB. It loops cleanly, so set it to repeat when you post it.`;
  } catch (e) {
    expText.textContent = e instanceof Error ? e.message : "The recording stopped. Try again with this tab in front.";
  } finally {
    recording = false;
    ($("exportBtn") as HTMLButtonElement).disabled = false;
  }
});
$("expClose").addEventListener("click", () => exporter.close());

/* ---------- start ---------- */
syncControls();
void player.set(P).then(() => { fitFrame(); setPlaying(!reduceMotion()); if (reduceMotion()) player.seek(P.duration * 0.5); });
minis.forEach((m) => void m.p.set({ ...P, style: m.id, size: "square" }).then(() => { if (reduceMotion() || !miniVisible.has(m.id)) m.p.seek(P.duration * 0.5); }));
if (new URLSearchParams(location.search).has("t")) history.replaceState(null, "", location.pathname);
