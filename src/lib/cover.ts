// Covers and share images drawn from the design language: solid and hollow circles. Same slug, same picture.
export const BLUE = "#1F3AD1", INK = "#10153A", AQUA = "#85CED1", WHITE = "#FFFFFF", MIST = "#E9ECFB";

export function seeded(text: string) {
  let h = 2166136261;
  for (const c of text) h = Math.imul(h ^ c.codePointAt(0)!, 16777619);
  return () => {
    h = Math.imul(h ^ (h >>> 15), 2246822507);
    h = Math.imul(h ^ (h >>> 13), 3266489909);
    h ^= h >>> 16;
    return (h >>> 0) / 4294967296;
  };
}

// [background, lines, accent]
const SCHEMES: [string, string, string][] = [
  [BLUE, WHITE, AQUA], [INK, WHITE, AQUA], [AQUA, INK, BLUE], [MIST, BLUE, INK], [BLUE, AQUA, WHITE], [INK, AQUA, WHITE], [AQUA, WHITE, INK],
];

const n = (x: number) => Math.round(x * 10) / 10;
const disc = (x: number, y: number, r: number, fill: string) => `<circle cx="${n(x)}" cy="${n(y)}" r="${n(r)}" fill="${fill}"/>`;
const ring = (x: number, y: number, r: number, w: number, stroke: string) =>
  `<circle cx="${n(x)}" cy="${n(y)}" r="${n(r - w / 2)}" fill="none" stroke="${stroke}" stroke-width="${n(w)}"/>`;
const half = (x: number, y: number, r: number, w: number, color: string, turn: number) =>
  `${ring(x, y, r, w, color)}<path transform="rotate(${turn} ${n(x)} ${n(y)})" d="M${n(x)} ${n(y - r)}a${n(r)} ${n(r)} 0 0 0 0 ${n(2 * r)}z" fill="${color}"/>`;

export function coverSvg(slug: string): string {
  const rnd = seeded(slug);
  const int = (a: number, b: number) => a + Math.floor(rnd() * (b - a + 1));
  const [bg, line, accent] = SCHEMES[int(0, SCHEMES.length - 1)];
  const flip = rnd() < 0.5;
  const fx = (x: number) => (flip ? 1200 - x : x);
  let s = "";
  switch (int(0, 4)) {
    case 0: { // many hollow, one solid
      const cols = int(5, 8), cell = 1200 / cols, rows = Math.ceil(630 / cell), top = (630 - rows * cell) / 2;
      const one = int(1, cols - 2), row = int(0, rows - 1);
      for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
        const cx = x * cell + cell / 2, cy = top + y * cell + cell / 2;
        if (x === one && y === row) s += disc(cx, cy, cell * 0.42, accent);
        else s += ring(cx, cy, cell * 0.32, cell * (rnd() < 0.2 ? 0.16 : 0.07), line);
      }
      break;
    }
    case 1: { // one large open circle and one small solid one, as in the logo
      const r = int(270, 390), x = int(680, 920), y = int(150, 480);
      s += ring(fx(x), y, r, r * (0.14 + rnd() * 0.14), line);
      const small = int(70, 130);
      s += disc(fx(int(150, 300)), int(small + 40, 590 - small), small, accent);
      if (rnd() < 0.6) s += ring(fx(x), y, r * 0.34, int(14, 30), line);
      break;
    }
    case 2: { // rings spreading from a corner
      const y = rnd() < 0.5 ? 630 : 0, x = fx(int(0, 260)), gap = int(120, 170), w = int(18, 46);
      for (let r = gap * 1.4, i = 0; r < 1350; r += gap, i++) s += ring(x, y, r, i % 2 ? w / 2.5 : w, line);
      s += disc(x, y, gap * 0.9, accent);
      break;
    }
    case 3: { // a row that grows: the first is decided, the rest are not yet
      const radii = [int(45, 70), int(90, 120), int(135, 170), int(200, 260)];
      const base = int(440, 540);
      let x = 80;
      radii.forEach((r, i) => {
        const cx = x + r, cy = base - r;
        s += i === 0 ? disc(fx(cx), cy, r, accent) : i === 1 && rnd() < 0.6 ? half(fx(cx), cy, r, r * 0.22, line, flip ? 180 : 0) : ring(fx(cx), cy, r, r * 0.2, line);
        x += r * 2 + 34;
      });
      s += `<rect x="0" y="${base + 26}" width="1200" height="8" fill="${line}"/>`;
      break;
    }
    default: { // tiles of solid, half and hollow
      const cell = 210;
      for (let y = 0; y < 3; y++) for (let x = 0; x < 6; x++) {
        const cx = x * cell + 75, cy = y * cell + 105, pick = int(0, 5);
        if (pick === 0) s += disc(cx, cy, 92, accent);
        else if (pick === 1) s += half(cx, cy, 92, 24, line, int(0, 3) * 90);
        else if (pick < 4) s += ring(cx, cy, 92, 24, line);
        else s += disc(cx, cy, 22, line);
      }
    }
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 630" preserveAspectRatio="xMidYMid slice"><rect width="1200" height="630" fill="${bg}"/>${s}</svg>`;
}

/** The logo as shapes, so it needs no font. Drawn in a 666 x 144 box. */
export const logoShapes = (color: string) =>
  `<g fill="none" stroke="${color}" stroke-width="22"><path d="M113.8 30.5A59 59 0 1 0 129 70H76"/><circle cx="334" cy="70" r="59"/><path d="M431 140V11H478A35 35 0 0 1 478 81H431"/><path d="M649.8 30.5A59 59 0 1 0 649.8 109.5"/></g><circle cx="202" cy="90" r="50" fill="${color}"/>`;

export const shareSvg = () =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630"><rect width="1200" height="630" fill="${BLUE}"/><g transform="translate(90 92) scale(1.1)">${logoShapes(WHITE)}</g>${disc(185, 455, 95, AQUA)}${ring(465, 420, 148, 46, WHITE)}<g>${disc(830, 510, 30, WHITE)}${half(940, 510, 30, 11, WHITE, 0)}${ring(1050, 510, 30, 11, WHITE)}</g></svg>`;
