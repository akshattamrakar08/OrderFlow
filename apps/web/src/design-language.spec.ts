import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

/**
 * The design language (DESIGN.md) as checks. Every stylesheet must use the shared tokens, so a new
 * screen cannot drift: four font sizes, the 8-point grid, no loose colours.
 */
const SRC = join(process.cwd(), 'src');
const TOKENS = join('styles', '_tokens.scss');

function stylesheets(directory: string): string[] {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) return stylesheets(path);
    return entry.name.endsWith('.scss') ? [path] : [];
  });
}

const FILES = stylesheets(SRC).map((path) => ({
  name: path.slice(SRC.length + 1),
  text: readFileSync(path, 'utf8').replace(/\/\*[\s\S]*?\*\//g, ''),
}));

function lines(text: string): string[] {
  return text.split('\n');
}

const SPACING = /^(?:padding|margin|gap|row-gap|column-gap)(?:-[a-z]+)?:\s*(.+);/;

describe('design language', () => {
  it('finds the stylesheets', () => {
    expect(FILES.length).toBeGreaterThan(30);
  });

  it('uses only the four font sizes', () => {
    const bad = FILES.flatMap(({ name, text }) =>
      lines(text)
        .filter((line) => /^\s*font-size:/.test(line) && !/var\(--fs-[1-4]\)/.test(line))
        .map((line) => `${name}: ${line.trim()}`),
    );
    expect(bad).toEqual([]);
  });

  it('keeps padding, margin and gap on the 8-point grid', () => {
    const bad: string[] = [];
    for (const { name, text } of FILES) {
      for (const line of lines(text)) {
        const match = SPACING.exec(line.trim());
        if (!match) continue;
        for (const [, value] of match[1].matchAll(/(-?\d*\.?\d+)px/g)) {
          const px = Math.abs(Number(value));
          if (![0, 1, 2, 4].includes(px) && px % 8 !== 0) bad.push(`${name}: ${line.trim()}`);
        }
      }
    }
    expect(bad).toEqual([]);
  });

  it('takes colours from the tokens only', () => {
    const bad = FILES.filter(({ name }) => name !== TOKENS).flatMap(({ name, text }) =>
      lines(text)
        .filter((line) => /#[0-9a-f]{3,8}\b|\brgba?\(|\bhsla?\(|\boklch\(/i.test(line))
        .map((line) => `${name}: ${line.trim()}`),
    );
    expect(bad).toEqual([]);
  });

  it('uses only the three font weights', () => {
    const bad = FILES.flatMap(({ name, text }) =>
      lines(text)
        .filter((line) => /^\s*font-weight:\s*(?!400|600|700)\d/.test(line))
        .map((line) => `${name}: ${line.trim()}`),
    );
    expect(bad).toEqual([]);
  });

  it('has no purple in the palette', () => {
    const tokens = FILES.find(({ name }) => name === TOKENS)?.text ?? '';
    const hues = [...tokens.matchAll(/#([0-9a-f]{6})\b/gi)].map(([, hex]) => {
      const [r, g, b] = [0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
      const max = Math.max(r, g, b);
      const min = Math.min(r, g, b);
      if (max - min < 0.12) return null;
      const delta = max - min;
      const hue =
        max === r ? ((g - b) / delta) % 6 : max === g ? (b - r) / delta + 2 : (r - g) / delta + 4;
      return { hex, hue: (hue * 60 + 360) % 360 };
    });
    const purple = hues.filter((entry) => entry && entry.hue >= 255 && entry.hue <= 320);
    expect(purple).toEqual([]);
  });

  it('keeps to 60-30-10: warm neutrals, one accent hue, three status colours', () => {
    const tokens = FILES.find(({ name }) => name === TOKENS)?.text ?? '';
    const light = tokens.split(':root.app-dark')[0];
    const chromatic = new Set(
      [...light.matchAll(/--([a-z0-9-]+):\s*#([0-9a-f]{6})\b/gi)]
        .filter(([, , hex]) => {
          const [r, g, b] = [0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
          return Math.max(r, g, b) - Math.min(r, g, b) > 0.2;
        })
        .map(([, name]) => name),
    );
    expect([...chromatic].sort()).toEqual(['accent', 'accent-strong', 'danger', 'ok', 'warn']);
  });
});
