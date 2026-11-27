import { describe, expect, it } from "vitest";
import { ease, fitSize, layout, loopsCleanly, motion, parseText, restWeight, STYLES } from "./engine";

// a monospace stand-in: every character is 0.6 of the type size wide
const mono = (text: string, size: number) => Array.from(text).length * size * 0.6;

describe("text", () => {
  it("keeps up to three lines and drops empty ones", () => {
    const lines = parseText("one\n\ntwo\nthree\nfour", false);
    expect(lines.map((l) => l.map((t) => t.ch).join(""))).toEqual(["one", "two", "three"]);
  });

  it("turns *words* into accent letters and hides the asterisks", () => {
    const [line] = parseText("Make *it* move", false);
    expect(line.map((t) => t.ch).join("")).toBe("Make it move");
    expect(line.filter((t) => t.accent).map((t) => t.ch).join("")).toBe("it");
  });

  it("can set everything in capitals", () => {
    expect(parseText("hey you", true)[0].map((t) => t.ch).join("")).toBe("HEY YOU");
  });

  it("never comes back empty", () => {
    expect(parseText("   \n ", false)[0].length).toBeGreaterThan(0);
  });
});

describe("easing", () => {
  it("starts at 0 and ends at 1", () => {
    for (const f of Object.values(ease)) {
      expect(f(0)).toBeCloseTo(0, 6);
      expect(f(1)).toBeCloseTo(1, 6);
      expect(f(-1)).toBeCloseTo(0, 6);
      expect(f(2)).toBeCloseTo(1, 6);
    }
  });
});

describe("layout", () => {
  it("fits the widest line inside the frame", () => {
    const size = fitSize(mono, ["short", "a much longer line"], 1080, 1920);
    expect(mono("a much longer line", size)).toBeLessThanOrEqual(1080 * 0.84 + 1e-6);
  });

  it("keeps a block of lines inside the frame's height", () => {
    const size = fitSize(mono, ["a", "b", "c"], 1920, 1080);
    expect(size * 1.08 * 3).toBeLessThanOrEqual(1080 * 0.72 + 1e-6);
  });

  it("centres each line and places every letter", () => {
    const lay = layout(mono, parseText("ab\ncdef", false), 1000, 1000);
    expect(lay.n).toBe(6);
    expect(lay.lines).toBe(2);
    lay.lineWidths.forEach((w, i) => expect(lay.lineX[i] + w / 2).toBeCloseTo(500, 6));
    const firstLine = lay.glyphs.filter((g) => g.line === 0);
    expect(firstLine[1].x).toBeCloseTo(firstLine[0].x + firstLine[0].w, 6);
  });
});

describe("motion", () => {
  it("loops without a jump in every style", () => {
    for (const s of STYLES) expect(loopsCleanly(s.id, 12)).toBe(true);
  });

  it("shows every letter in the middle of the loop", () => {
    for (const s of STYLES) {
      for (let i = 0; i < 10; i++) {
        const m = motion(s.id, i, 10, 2, 4);
        expect(m.visible, `${s.id} letter ${i}`).toBe(true);
        expect(m.alpha).toBeGreaterThan(0.99);
      }
    }
  });

  it("brings letters in one after another", () => {
    const early = motion("rise", 0, 10, 0.3, 4), late = motion("rise", 9, 10, 0.3, 4);
    expect(early.visible).toBe(true);
    expect(late.visible).toBe(false);
  });

  it("types one letter at a time", () => {
    const shown = (t: number) => Array.from({ length: 8 }, (_, i) => motion("type", i, 8, t, 4).visible).filter(Boolean).length;
    expect(shown(0)).toBe(0);
    expect(shown(0.5)).toBeGreaterThan(0);
    expect(shown(0.5)).toBeLessThan(8);
    expect(shown(2.5)).toBe(8);
  });

  it("keeps weights inside the font's range", () => {
    for (let t = 0; t < 4; t += 0.1) {
      const m = motion("wave", 3, 10, t, 4);
      expect(m.weight).toBeGreaterThanOrEqual(0);
      expect(m.weight).toBeLessThanOrEqual(1);
    }
    expect(restWeight("bricolage")).toBe(1);
  });
});
