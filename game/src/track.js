// Sunspill Grand Prix — circuit geometry.
// The track is a closed Catmull-Rom spline through hand-placed control
// points. Everything the rest of the game needs (road distance, racing
// progress, item-box rows, boost pads, the dirt shortcut, scenery) is
// derived from that one spline so rendering and physics always agree.

export const ROAD_HALF = 96;          // half the asphalt width, world px
export const WORLD = { w: 2600, h: 1800 };

// Control points, clockwise from the start straight on the south side.
// The north-east hairpin is deliberately tight: the dirt shortcut cuts it.
const CONTROL = [
  [520, 1420], [980, 1480], [1460, 1440], [1880, 1500], [2220, 1340],
  [2320, 1040], [2140, 820], [2260, 560], [2080, 330], [1720, 300],
  [1500, 520], [1180, 430], [900, 560], [640, 420], [380, 560],
  [300, 900], [380, 1220],
];

function catmull(p0, p1, p2, p3, t) {
  const t2 = t * t, t3 = t2 * t;
  return [
    0.5 * ((2 * p1[0]) + (-p0[0] + p2[0]) * t +
      (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 +
      (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * ((2 * p1[1]) + (-p0[1] + p2[1]) * t +
      (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 +
      (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

// Sample the spline densely and precompute arc length + heading per sample.
export const SAMPLES = (() => {
  const pts = [];
  const n = CONTROL.length, per = 42;
  for (let i = 0; i < n; i++) {
    const p0 = CONTROL[(i - 1 + n) % n], p1 = CONTROL[i];
    const p2 = CONTROL[(i + 1) % n], p3 = CONTROL[(i + 2) % n];
    for (let j = 0; j < per; j++) pts.push(catmull(p0, p1, p2, p3, j / per));
  }
  let length = 0;
  const out = pts.map(([x, y], i) => {
    const [nx, ny] = pts[(i + 1) % pts.length];
    const seg = Math.hypot(nx - x, ny - y);
    const s = { x, y, seg, dist: length, angle: Math.atan2(ny - y, nx - x) };
    length += seg;
    return s;
  });
  out.totalLength = length;
  return out;
})();

export const TRACK_LENGTH = SAMPLES.totalLength;

// Point on the centreline at arc distance d (wraps), shifted sideways by
// `lateral` px (positive = right of travel direction).
export function pointAt(d, lateral = 0) {
  const L = TRACK_LENGTH;
  const wrapped = ((d % L) + L) % L;
  // Binary search the sample whose arc distance brackets `wrapped`.
  let lo = 0, hi = SAMPLES.length - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (SAMPLES[mid].dist <= wrapped) lo = mid; else hi = mid - 1;
  }
  const a = SAMPLES[lo], b = SAMPLES[(lo + 1) % SAMPLES.length];
  const t = a.seg > 0 ? (wrapped - a.dist) / a.seg : 0;
  const x = a.x + (b.x - a.x) * t, y = a.y + (b.y - a.y) * t;
  const angle = Math.atan2(b.y - a.y, b.x - a.x);
  return {
    x: x + Math.cos(angle + Math.PI / 2) * lateral,
    y: y + Math.sin(angle + Math.PI / 2) * lateral,
    angle,
  };
}

// Nearest centreline sample to (x, y). `hint` is the caller's last sample
// index; searching a window around it keeps this O(1)-ish per kart while
// still recovering if a kart is teleported (window misses fall back wide).
export function nearest(x, y, hint = -1) {
  const n = SAMPLES.length;
  let best = -1, bestD2 = Infinity;
  const scan = (from, to) => {
    for (let k = from; k <= to; k++) {
      const i = ((k % n) + n) % n, s = SAMPLES[i];
      const dx = x - s.x, dy = y - s.y, d2 = dx * dx + dy * dy;
      if (d2 < bestD2) { bestD2 = d2; best = i; }
    }
  };
  if (hint >= 0) {
    scan(hint - 60, hint + 60);
    if (bestD2 > 420 * 420) { best = -1; bestD2 = Infinity; scan(0, n - 1); }
  } else scan(0, n - 1);
  const s = SAMPLES[best];
  // Signed lateral offset: positive when right of the direction of travel.
  const rx = Math.cos(s.angle + Math.PI / 2), ry = Math.sin(s.angle + Math.PI / 2);
  const lateral = (x - s.x) * rx + (y - s.y) * ry;
  return { index: best, dist: s.dist, lateral, gap: Math.sqrt(bestD2), angle: s.angle };
}

// Shortest signed arc difference from `from` to `to` along the lap.
export function arcDelta(from, to) {
  const L = TRACK_LENGTH;
  let d = ((to - from) % L + L) % L;
  if (d > L / 2) d -= L;
  return d;
}

// --- Dirt shortcut -------------------------------------------------------
// A straight dirt chute that cuts the north-east hairpin. It leaves the
// asphalt before the hairpin apex and rejoins after it; driving it is
// slower per metre than tarmac but much shorter, and it skips an item row.
export const SHORTCUT = (() => {
  const a = pointAt(TRACK_LENGTH * 0.335, 0);
  const b = pointAt(TRACK_LENGTH * 0.435, 0);
  return { ax: a.x, ay: a.y, bx: b.x, by: b.y, half: 52 };
})();

export function shortcutDistance(x, y) {
  const { ax, ay, bx, by } = SHORTCUT;
  const vx = bx - ax, vy = by - ay;
  const t = Math.max(0, Math.min(1, ((x - ax) * vx + (y - ay) * vy) / (vx * vx + vy * vy)));
  return Math.hypot(x - (ax + vx * t), y - (ay + vy * t));
}

// Surface under a point: 'road' | 'dirt' | 'grass'. Grass is the slow one.
export function surfaceAt(x, y, near) {
  if (Math.abs(near.lateral) <= ROAD_HALF) return 'road';
  if (shortcutDistance(x, y) <= SHORTCUT.half) return 'dirt';
  return 'grass';
}

// --- Furniture -----------------------------------------------------------
// Three rows of four item boxes, spaced around the lap.
export const ITEM_ROWS = [0.16, 0.52, 0.84].map((f) => TRACK_LENGTH * f);
export function itemBoxSpots() {
  const spots = [];
  for (const d of ITEM_ROWS)
    for (const lat of [-58, -20, 20, 58]) {
      const p = pointAt(d, lat);
      spots.push({ x: p.x, y: p.y, angle: p.angle, taken: 0 });
    }
  return spots;
}

// Orange chevron boost pads, two per lap, offset so they reward a line.
export const BOOST_PADS = [0.28, 0.68].map((f, i) => {
  const p = pointAt(TRACK_LENGTH * f, i === 0 ? -34 : 34);
  return { x: p.x, y: p.y, angle: p.angle, r: 44 };
});

// Deterministic scenery (seeded LCG) so every load looks identical and
// screenshots are stable. Trees/flowers keep clear of the road corridor.
function seeded(seed) {
  let s = seed >>> 0;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
}

export const SCENERY = (() => {
  const rnd = seeded(20261223);
  const trees = [], flowers = [], tents = [];
  let guard = 0;
  while (trees.length < 150 && guard++ < 4000) {
    const x = 60 + rnd() * (WORLD.w - 120), y = 60 + rnd() * (WORLD.h - 120);
    const near = nearest(x, y);
    if (Math.abs(near.lateral) < ROAD_HALF + 46) continue;
    if (shortcutDistance(x, y) < SHORTCUT.half + 34) continue;
    trees.push({ x, y, r: 16 + rnd() * 20, hue: rnd() });
  }
  guard = 0;
  while (flowers.length < 260 && guard++ < 4000) {
    const x = 40 + rnd() * (WORLD.w - 80), y = 40 + rnd() * (WORLD.h - 80);
    if (Math.abs(nearest(x, y).lateral) < ROAD_HALF + 10) continue;
    flowers.push({ x, y, c: Math.floor(rnd() * 4) });
  }
  // Festival tents in the infield, clear of the road by construction.
  for (const [x, y, c] of [[1180, 980, 0], [1360, 1040, 1], [1010, 1080, 2],
                           [1560, 900, 3], [760, 940, 1], [1760, 1080, 0]])
    tents.push({ x, y, c });
  return { trees, flowers, tents };
})();

// The pond sits inside the western loop; purely decorative.
export const POND = { x: 700, y: 860, rx: 170, ry: 105 };
// Grandstand overlooking the start straight.
export const GRANDSTAND = (() => {
  const p = pointAt(TRACK_LENGTH * 0.985, ROAD_HALF + 86);
  return { x: p.x, y: p.y, angle: p.angle };
})();

export const START = pointAt(0, 0);
