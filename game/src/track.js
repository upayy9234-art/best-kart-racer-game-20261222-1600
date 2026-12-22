// track.js — the Sunspill circuit: a closed spline centreline, a dirt shortcut,
// boost pads, item-box rows and scenery anchors. Pure data + geometry helpers.

export const WORLD = { w: 2800, h: 1960 };
export const TRACK_WIDTH = 204;

// Control points of the main loop (clockwise). The start/finish straight is the
// long southern run; a hairpin sits north-east and a sweeping S-bend west.
const CONTROL = [
  [620, 1620], [1180, 1660], [1760, 1640], [2240, 1560], [2500, 1280],
  [2460, 940], [2180, 760], [2260, 470], [2020, 300], [1620, 360],
  [1330, 240], [980, 330], [760, 560], [430, 520], [300, 820],
  [470, 1120], [360, 1420],
];

function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t, t3 = t2 * t;
  return [
    0.5 * ((2 * p1[0]) + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * ((2 * p1[1]) + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

// Sample the spline densely; every sample carries its tangent angle and arc length.
export function buildCentreline(samplesPerSpan = 42) {
  const pts = [];
  const n = CONTROL.length;
  for (let i = 0; i < n; i++) {
    const p0 = CONTROL[(i - 1 + n) % n], p1 = CONTROL[i];
    const p2 = CONTROL[(i + 1) % n], p3 = CONTROL[(i + 2) % n];
    for (let s = 0; s < samplesPerSpan; s++) pts.push(catmullRom(p0, p1, p2, p3, s / samplesPerSpan));
  }
  let length = 0;
  const line = pts.map(([x, y], i) => {
    const [nx, ny] = pts[(i + 1) % pts.length];
    const seg = Math.hypot(nx - x, ny - y);
    const node = { x, y, angle: Math.atan2(ny - y, nx - x), seg, arc: length };
    length += seg;
    return node;
  });
  return { line, length };
}

export const CENTRE = buildCentreline();
export const N = CENTRE.line.length;

// Index of the centreline sample nearest to (x, y); global search is cheap (714 samples).
export function nearestSample(x, y) {
  let best = 0, bestD = Infinity;
  for (let i = 0; i < N; i++) {
    const p = CENTRE.line[i];
    const d = (p.x - x) * (p.x - x) + (p.y - y) * (p.y - y);
    if (d < bestD) { bestD = d; best = i; }
  }
  return { index: best, dist: Math.sqrt(bestD) };
}

export function sampleAt(index) { return CENTRE.line[((Math.round(index) % N) + N) % N]; }

// A point offset sideways from the centreline (positive = right of travel).
export function offsetPoint(index, side) {
  const p = sampleAt(index);
  return { x: p.x - Math.sin(p.angle) * side, y: p.y + Math.cos(p.angle) * side, angle: p.angle };
}

// The start line sits on the southern straight, sample 30.
export const START_INDEX = 30;

// Dirt shortcut: cuts the north-east hairpin from sample ~300 to ~392.
// Narrower and slower than asphalt, but much shorter — find it by trying.
export const SHORTCUT = (() => {
  const a = sampleAt(296), b = sampleAt(398);
  const mid = { x: (a.x + b.x) / 2 - 46, y: (a.y + b.y) / 2 + 78 };
  const pts = [];
  for (let i = 0; i <= 40; i++) {
    const t = i / 40, u = 1 - t;
    pts.push({ x: u * u * a.x + 2 * u * t * mid.x + t * t * b.x,
               y: u * u * a.y + 2 * u * t * mid.y + t * t * b.y });
  }
  return { pts, width: 118, from: 296, to: 398 };
})();

export function distToShortcut(x, y) {
  let best = Infinity;
  for (const p of SHORTCUT.pts) best = Math.min(best, Math.hypot(p.x - x, p.y - y));
  return best;
}

// Item-box rows: three rows of four boxes across the track.
export const ITEM_ROWS = [120, 330, 560].map((index) => ({
  index,
  boxes: [-66, -22, 22, 66].map((side) => ({ ...offsetPoint(index, side), taken: 0 })),
}));

// Boost pads on the racing line, chevrons pointing along travel.
export const BOOST_PADS = [196, 470, 640].map((index) => ({ ...offsetPoint(index, 0), index }));

// Scenery anchors kept clear of the asphalt (checked against the centreline).
export const TREES = (() => {
  const out = [];
  let seed = 1234567;
  const rnd = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
  while (out.length < 150) {
    const x = 60 + rnd() * (WORLD.w - 120), y = 60 + rnd() * (WORLD.h - 120);
    if (nearestSample(x, y).dist > TRACK_WIDTH / 2 + 70 && distToShortcut(x, y) > 110) {
      out.push({ x, y, r: 22 + rnd() * 26, tone: rnd() });
    }
  }
  return out;
})();

export const POND = { x: 1420, y: 980, rx: 330, ry: 215 };
export const GRANDSTAND = { x: 1120, y: 1825 };
