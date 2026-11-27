import "./styles/base.css";
import "./styles/landing.css";
import { STYLES, type Project } from "./engine";
import { el, Player, reduceMotion, TEMPLATES } from "./kit";

const players: { p: Player; base: Project }[] = [];
const still = reduceMotion();

function watch(player: Player, canvas: HTMLCanvasElement) {
  // only what's on screen is animated
  if (still) { player.seek(player.time + 1.4); return; }
  new IntersectionObserver((es) => (es[0].isIntersecting ? player.play() : player.pause()), { rootMargin: "80px" }).observe(canvas);
}

function add(canvas: HTMLCanvasElement, base: Project, scale: number) {
  const p = new Player(canvas, base, scale);
  players.push({ p, base });
  void p.set(base).then(() => watch(p, canvas));
  return p;
}

// three phones in the hero, each in a different motion
const heroPicks = [TEMPLATES[3], TEMPLATES[0], TEMPLATES[4]].map((t) => ({ ...t, size: "story" as const }));
const heroLine = ["Slow\n*down*", "*Make* it\nmove", "Stretch\n*goals*"];
document.querySelectorAll<HTMLCanvasElement>("canvas[data-demo]").forEach((c, i) => add(c, { ...heroPicks[i], text: heroLine[i] }, 0.32));

// the six motions, each a template
const tiles = document.getElementById("tiles")!;
TEMPLATES.forEach((t) => {
  const style = STYLES.find((s) => s.id === t.style)!;
  const a = el("a", "tile");
  a.href = `/app/?t=${t.id}`;
  a.setAttribute("aria-label", `${style.label}: ${style.about}. Open the ${t.name} template in the editor`);
  const c = el("canvas");
  c.setAttribute("aria-hidden", "true");
  const head = el("div", "tl");
  head.append(el("b", "", style.label), el("span", "use", "Use this"));
  a.append(c, head, el("p", "", style.about));
  tiles.appendChild(a);
  add(c, { ...t, size: "square" }, 0.36);
});

// the same project in every size
const sizeBase: Project = { ...TEMPLATES[0], text: "*Make* it\nmove" };
document.querySelectorAll<HTMLCanvasElement>("canvas[data-size]").forEach((c) => {
  const size = c.dataset.size as Project["size"];
  add(c, { ...sizeBase, size }, size === "wide" ? 0.3 : 0.32);
});

// typing in the hero rewrites the three phones
const input = document.getElementById("tryIn") as HTMLInputElement;
input.addEventListener("input", () => {
  const text = input.value.trim();
  players.slice(0, 3).forEach(({ p, base }, i) => void p.set({ ...base, text: text ? text : heroLine[i] }));
});
