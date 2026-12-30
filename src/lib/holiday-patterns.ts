/*
 * The patterns behind the page on a holiday (Connor, 2026-12-30): plaid at
 * Christmas and Thanksgiving, stars at New Year's, pastel bands at Easter,
 * houses and hearts on Family Day, bats at Halloween, balloons on a family
 * birthday, hearts on Valentine's Day, trees on Arbor Day, maple leaves on
 * Canada Day. They are patterns, not pictures: small tiles that repeat.
 *
 * Each one is plain CSS: a `background-image` (an inline SVG tile or
 * gradients) and a `background-size` in rem, so it grows with the screen
 * like everything else (1rem = 16px at 1920×1080). Only the page behind the
 * panels gets it; panels, cards and buttons stay plain.
 *
 * No imports, so `node --test` can run the tests.
 */

export type HolidayPattern = {
  /** The CSS `background-image` value. */
  image: string;
  /** The CSS `background-size` value (rem), or null for gradients that carry their own sizes. */
  size: string | null;
  /** A wash in this colour over the pattern behind the page title, for a busy pattern the title would get lost on. */
  fade?: string;
};

const rem = (px: number) => `${px / 16}rem`;

/** An inline SVG tile, drawn at `w`×`h` px for a 1920-wide screen. */
function tile(w: number, h: number, body: string): HolidayPattern {
  const svg = `<svg xmlns='http://www.w3.org/2000/svg' width='${w}' height='${h}' viewBox='0 0 ${w} ${h}'>${body}</svg>`;
  return { image: `url("data:image/svg+xml,${encodeURIComponent(svg)}")`, size: `${rem(w)} ${rem(h)}` };
}

const LINE = "fill='none' stroke-linecap='round' stroke-linejoin='round'";

/** Plaid: two shades of the page colour in wide bands, a thick line and a thin line each way. */
function plaid(dark: string, light: string, thick: string, thin: string): HolidayPattern {
  const lines = (dir: string) =>
    `repeating-linear-gradient(${dir},transparent 0 ${rem(76)},${thick} ${rem(76)} ${rem(92)},transparent ${rem(92)} ${rem(116)},${thin} ${rem(116)} ${rem(122)},transparent ${rem(122)} ${rem(160)})`;
  return { image: `${lines("0deg")},${lines("90deg")},repeating-linear-gradient(0deg,${dark} 0 ${rem(80)},${light} ${rem(80)} ${rem(160)})`, size: null };
}

function star(cx: number, cy: number, r: number, fill: string, turn: number): string {
  const points: string[] = [];
  for (let i = 0; i < 10; i++) {
    const a = ((turn - 90 + i * 36) * Math.PI) / 180;
    const rr = i % 2 === 0 ? r : r * 0.42;
    points.push(`${(cx + rr * Math.cos(a)).toFixed(1)},${(cy + rr * Math.sin(a)).toFixed(1)}`);
  }
  return `<polygon points='${points.join(" ")}' fill='${fill}'/>`;
}

const house = (x: number, y: number, c: string) =>
  `<path d='M${x} ${y + 18} l20 -18 l20 18 M${x + 5} ${y + 14} v22 h30 v-22 M${x + 16} ${y + 36} v-12 h8 v12' ${LINE} stroke='${c}' stroke-width='3'/>`;

const heartPath = (x: number, y: number, s: number) =>
  `M${x} ${y + 6 * s} c${-8 * s} ${-12 * s} ${-20 * s} ${-2 * s} 0 ${14 * s} c${20 * s} ${-16 * s} ${8 * s} ${-26 * s} 0 ${-14 * s} z`;
const heartLine = (x: number, y: number, c: string) => `<path d='${heartPath(x, y, 1)}' ${LINE} stroke='${c}' stroke-width='3'/>`;
const heart = (x: number, y: number, c: string, s: number) => `<path d='${heartPath(x, y, s)}' fill='${c}'/>`;

const bat = (x: number, y: number, c: string, s: number) =>
  `<g transform='translate(${x} ${y}) scale(${s})'><path d='M0 0 c6 -8 12 -8 16 0 c2 -5 6 -5 8 0 c4 -8 10 -8 16 0 c-6 0 -8 4 -10 8 c-3 -4 -6 -4 -10 2 c-4 -6 -7 -6 -10 -2 c-2 -4 -4 -8 -10 -8 z' fill='${c}'/></g>`;

const roundTree = (x: number, y: number, c: string) =>
  `<g transform='translate(${x} ${y})'><circle cx='0' cy='0' r='20' ${LINE} stroke='${c}' stroke-width='3'/><circle cx='-16' cy='14' r='13' ${LINE} stroke='${c}' stroke-width='3'/><circle cx='16' cy='14' r='13' ${LINE} stroke='${c}' stroke-width='3'/><path d='M0 22 v34 M0 40 l-10 -10 M0 34 l9 -9 M-12 56 h24' ${LINE} stroke='${c}' stroke-width='3'/></g>`;
const evergreen = (x: number, y: number, c: string) =>
  `<g transform='translate(${x} ${y})'><path d='M0 -24 l-14 20 h8 l-14 20 h8 l-14 20 h52 l-14 -20 h8 l-14 -20 h8 z M0 36 v16' ${LINE} stroke='${c}' stroke-width='3'/></g>`;

/** The maple leaf of the Canadian flag (its real outline, 296 wide and 279 tall here). */
const MAPLE_LEAF =
  "M154.2 279l-3-59.7a6.6 6.6 0 0 1 7.6-6.8l59.5 10.4-8-22.1a5 5 0 0 1 1.3-5l65.2-52.8-14.8-7a4.5 4.5 0 0 1-2.4-5.5l13-39.6-37.6 8a4.5 4.5 0 0 1-5-2.6l-7.3-17.1-29.3 31.4a4.5 4.5 0 0 1-7.7-4l14.1-72.8-22.6 13.1a4.5 4.5 0 0 1-6.3-1.9L148 0l-23 45.1a4.5 4.5 0 0 1-6.3 2l-22.6-13.2 14.1 72.9a4.5 4.5 0 0 1-7.7 3.9l-29.3-31.4-7.2 17a4.5 4.5 0 0 1-5 2.7l-37.6-8 12.9 39.6a4.5 4.5 0 0 1-2.4 5.5l-14.7 6.9 65.2 52.7a5 5 0 0 1 1.4 5l-8 22.2 59.4-10.4a6.6 6.6 0 0 1 7.7 6.8l-3.1 59.7z";
const maple = (x: number, y: number, c: string, s: number, turn: number) => `<g transform='translate(${x} ${y}) rotate(${turn}) scale(${s})'><path d='${MAPLE_LEAF}' fill='${c}'/></g>`;

const balloon = (x: number, y: number, c: string) =>
  `<g opacity='0.85'><ellipse cx='${x}' cy='${y}' rx='56' ry='50' fill='${c}'/><path d='M${x - 8} ${y + 60} l8 -13 l8 13 z' fill='${c}'/><path d='M${x - 26} ${y - 26} q17 -12 34 -3' fill='none' stroke='#FFFFFF' stroke-width='8' stroke-linecap='round' opacity='0.9'/></g>`;

const PASTELS = ["#F7C9D9", "#FCE9B0", "#C9E8D5", "#CFE0F7", "#E0D0F2"];

/** Wide pastel bands up and down with zigzag edges, like a painted egg: about six across the screen. */
function easterBands(): HolidayPattern {
  const w = 300;
  const bands = PASTELS.map((colour, i) => {
    const x0 = i * w;
    const left = [0, 1, 2, 3, 4].map((j) => `${x0 + (j % 2 === 0 ? -14 : 14)},${j * 30}`);
    const right = [4, 3, 2, 1, 0].map((j) => `${x0 + w + (j % 2 === 0 ? -14 : 14)},${j * 30}`);
    return `<polygon points='${[...left, ...right].join(" ")}' fill='${colour}'/>`;
  }).join("");
  return tile(w * PASTELS.length, 120, `<rect width='${w * PASTELS.length}' height='120' fill='${PASTELS[PASTELS.length - 1]}'/>${bands}`);
}

/** Bright balloons with room between them and a few confetti dots, on white (Connor's wrapping-paper reference). */
function balloons(): HolidayPattern {
  const colours = ["#E0281E", "#1E8FD6", "#F5D43A", "#20B8B8", "#F08A2E", "#F4BFD3"];
  const at: [number, number][] = [
    [90, 80],
    [330, 110],
    [570, 70],
    [210, 270],
    [450, 290],
    [690, 250],
  ];
  const dots: [number, number][] = [
    [200, 40],
    [450, 30],
    [700, 120],
    [60, 200],
    [330, 230],
    [580, 190],
    [100, 330],
    [330, 350],
    [570, 370],
    [740, 350],
  ];
  return tile(
    780,
    400,
    at.map(([x, y], i) => balloon(x, y, colours[i % colours.length])).join("") + dots.map(([x, y], i) => `<circle cx='${x}' cy='${y}' r='6' fill='${colours[(i + 2) % colours.length]}'/>`).join(""),
  );
}

export const HOLIDAY_PATTERNS = {
  christmas: plaid("#1A3C2E", "#21483A", "rgba(163,29,43,0.62)", "rgba(214,180,95,0.55)"),
  newyear: tile(
    300,
    300,
    star(50, 58, 24, "#C9A227", 8) + star(196, 40, 13, "#B8B6B0", 20) + star(256, 150, 20, "#C9A227", -10) + star(128, 170, 11, "#C9A227", 0) + star(52, 244, 15, "#B8B6B0", 14) + star(204, 258, 24, "#C9A227", 30),
  ),
  easter: easterBands(),
  familyday: tile(200, 160, house(20, 18, "#B5CFE0") + heartLine(140, 34, "#B5CFE0") + heartLine(42, 104, "#B5CFE0") + house(120, 96, "#B5CFE0")),
  thanksgiving: plaid("#6A3312", "#783C16", "rgba(214,110,30,0.75)", "rgba(240,190,90,0.6)"),
  halloween: tile(320, 240, bat(20, 40, "#E0701A", 1.9) + bat(180, 90, "#8E5BD0", 1.9) + bat(60, 170, "#6FB34A", 1.9) + bat(220, 196, "#E0701A", 1.3) + bat(150, 20, "#8E5BD0", 1.2)),
  birthday: { ...balloons(), fade: "255,255,255" },
  valentine: tile(220, 200, heart(50, 40, "#F2A9BF", 2.6) + heart(160, 70, "#E0496F", 1.8) + heart(90, 140, "#F2A9BF", 1.6) + heart(180, 160, "#E0496F", 1.2) + heart(24, 120, "#F7C6D4", 1)),
  // The same spacing as Family Day: two of each tree, one size each.
  arbor: tile(200, 160, roundTree(50, 24, "#5C8F62") + evergreen(150, 28, "#5C8F62") + evergreen(50, 108, "#5C8F62") + roundTree(150, 104, "#5C8F62")),
  canada: tile(280, 240, maple(24, 20, "#C8424B", 0.3, -12) + maple(170, 46, "#D4666D", 0.2, 15) + maple(96, 132, "#C8424B", 0.24, 8) + maple(196, 150, "#C8424B", 0.28, -20) + maple(14, 166, "#D4666D", 0.17, 25)),
} satisfies Record<string, HolidayPattern>;

/** The CSS variables that draw a pattern on the page (see AppFrame): image, size and repeat lists. */
export function patternVariables(pattern: HolidayPattern): Record<string, string> {
  const size = pattern.size ?? "auto";
  if (!pattern.fade) return { "--holiday-pattern": pattern.image, "--holiday-pattern-size": size, "--holiday-pattern-repeat": "repeat" };
  const wash = `linear-gradient(to bottom, rgba(${pattern.fade},0.88) 0, rgba(${pattern.fade},0.88) 7.5rem, rgba(${pattern.fade},0) 10.5rem)`;
  return { "--holiday-pattern": `${wash}, ${pattern.image}`, "--holiday-pattern-size": `100% 100%, ${size}`, "--holiday-pattern-repeat": `no-repeat, repeat` };
}
