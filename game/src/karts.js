// karts.js — kart physics (drift, mini-turbo, off-road, wall scrape), the
// eight racers, grid placement, lap/progress tracking and rival AI driving.

import { N, START_INDEX, TRACK_WIDTH, SHORTCUT, distToShortcut, nearestSample, offsetPoint, sampleAt } from './track.js';

export const RACERS = [
  { name: 'YOU · Pip', short: 'Pip', body: '#ffcf3f', trim: '#e4572e', helmet: '#fff3d6', skill: 1 },
  { name: 'Zara', short: 'Zara', body: '#e63b7a', trim: '#7a1e46', helmet: '#ffe3ef', skill: 0.985 },
  { name: 'Milo', short: 'Milo', body: '#2ea6ff', trim: '#14507e', helmet: '#dff3ff', skill: 0.975 },
  { name: 'Fern', short: 'Fern', body: '#37c978', trim: '#17603a', helmet: '#e2ffe9', skill: 0.965 },
  { name: 'Otto', short: 'Otto', body: '#ff7a29', trim: '#8a3c0d', helmet: '#ffedd9', skill: 0.955 },
  { name: 'Lumi', short: 'Lumi', body: '#9b6bff', trim: '#4c2a8f', helmet: '#eee6ff', skill: 0.945 },
  { name: 'Bram', short: 'Bram', body: '#f2f2f2', trim: '#33404f', helmet: '#ffe08a', skill: 0.935 },
  { name: 'Nox', short: 'Nox', body: '#26324a', trim: '#67e8f9', helmet: '#c9f6ff', skill: 0.925 },
];

const TAU = Math.PI * 2;
export const wrapAngle = (a) => ((a + Math.PI) % TAU + TAU) % TAU - Math.PI;

export function makeKart(i) {
  return {
    id: i, ...RACERS[i], isPlayer: i === 0,
    x: 0, y: 0, angle: 0, vx: 0, vy: 0, speed: 0, steerVis: 0,
    sample: START_INDEX, progress: 0, lap: 1, place: i + 1,
    drift: 0, driftDir: 0, boost: 0, spin: 0, shield: 0, item: null,
    offroad: false, finished: false, finishTime: 0, aiOffset: 0, aiThink: Math.random() * 2,
    itemTimer: 0, wheel: 0, scrape: 0,
  };
}

// Two-by-two staggered grid behind the start line, player in pole position row 2
// (a fair fight: three rivals ahead to chase, four behind pressing).
export function placeOnGrid(karts) {
  const order = [1, 2, 0, 3, 4, 5, 6, 7];
  order.forEach((kartId, slot) => {
    const k = karts[kartId];
    const row = Math.floor(slot / 2), col = slot % 2;
    const index = START_INDEX - 6 - row * 9;
    const side = col === 0 ? -42 : 42;
    const p = offsetPoint(index, side);
    Object.assign(k, { x: p.x, y: p.y, angle: p.angle, vx: 0, vy: 0, speed: 0,
      sample: ((index % N) + N) % N, progress: -6 - row * 9, lap: 1, item: null,
      drift: 0, boost: 0, spin: 0, shield: 0, finished: false, finishTime: 0 });
  });
}

const MAX_SPEED = 432;          // px/s on asphalt
const BOOST_SPEED = 618;
const ACCEL = 385;

// Advance one kart. controls = { throttle:-1..1, steer:-1..1, drift:bool }.
export function driveKart(k, controls, dt, events) {
  if (k.spin > 0) {
    k.spin -= dt;
    k.angle += dt * 11 * (k.spin > 0.45 ? 1 : -0.4);   // one clean spin, then grip returns
    k.vx *= Math.pow(0.12, dt); k.vy *= Math.pow(0.12, dt);
  } else {
    const near = nearestSample(k.x, k.y);
    const onShortcut = distToShortcut(k.x, k.y) < SHORTCUT.width / 2;
    k.offroad = near.dist > TRACK_WIDTH / 2 && !onShortcut;
    const surfaceMax = (k.offroad ? 235 : (onShortcut ? 400 : MAX_SPEED)) * (k.paceCap || 1);
    const cap = k.boost > 0 ? BOOST_SPEED : surfaceMax;
    if (k.boost > 0) k.boost -= dt;

    const fwd = { x: Math.cos(k.angle), y: Math.sin(k.angle) };
    let fSpeed = k.vx * fwd.x + k.vy * fwd.y;

    // Drift: hold drift while steering at speed to charge a mini-turbo.
    const wantDrift = controls.drift && Math.abs(controls.steer) > 0.25 && fSpeed > 205;
    if (wantDrift && k.drift === 0) k.driftDir = Math.sign(controls.steer);
    if (wantDrift) k.drift = Math.min(1.6, k.drift + dt);
    else if (k.drift > 0) {
      if (k.drift > 0.55) { k.boost = Math.max(k.boost, 0.55 + k.drift * 0.45); events.push({ type: 'miniturbo', kart: k }); }
      k.drift = 0; k.driftDir = 0;
    }

    const steerAuthority = Math.min(1, Math.abs(fSpeed) / 190) * (fSpeed < 0 ? -1 : 1);
    const turnRate = (k.drift > 0 ? 3.15 : 2.35) * steerAuthority;
    k.angle += controls.steer * turnRate * dt;
    k.steerVis += ((controls.steer * 0.5) - k.steerVis) * Math.min(1, dt * 12);

    if (controls.throttle > 0) fSpeed += ACCEL * controls.throttle * dt * (fSpeed < cap ? 1 : 0.15);
    else if (controls.throttle < 0) fSpeed += (fSpeed > 30 ? -620 : -260) * dt;
    // Drag + rolling resistance; boost pins you toward boost speed.
    fSpeed -= fSpeed * (k.offroad ? 0.9 : 0.32) * dt;
    if (k.boost > 0) fSpeed += (BOOST_SPEED - fSpeed) * Math.min(1, dt * 3.2);
    fSpeed = Math.max(-150, Math.min(BOOST_SPEED + 36, fSpeed));

    // Grip: velocity is pulled toward the facing direction; drifting loosens it.
    const nf = { x: Math.cos(k.angle), y: Math.sin(k.angle) };
    const latX = k.vx - nf.x * (k.vx * nf.x + k.vy * nf.y);
    const latY = k.vy - nf.y * (k.vx * nf.x + k.vy * nf.y);
    const grip = Math.pow(k.drift > 0 ? 0.045 : 0.0001, dt);
    k.vx = nf.x * fSpeed + latX * grip;
    k.vy = nf.y * fSpeed + latY * grip;
    k.speed = fSpeed;
  }
  k.x += k.vx * dt; k.y += k.vy * dt;
  k.wheel += (k.speed * dt) / 13;
  k.scrape = Math.max(0, k.scrape - dt * 3);

  // Outer wall: a soft tyre barrier just beyond the grass verge.
  const near = nearestSample(k.x, k.y);
  const limit = TRACK_WIDTH / 2 + 118;
  if (near.dist > limit && distToShortcut(k.x, k.y) > SHORTCUT.width / 2 + 60) {
    const c = sampleAt(near.index);
    const dx = k.x - c.x, dy = k.y - c.y, d = Math.hypot(dx, dy) || 1;
    k.x = c.x + (dx / d) * limit; k.y = c.y + (dy / d) * limit;
    const push = (k.vx * dx + k.vy * dy) / d;
    if (push > 0) { k.vx -= (dx / d) * push * 1.35; k.vy -= (dy / d) * push * 1.35; }
    if (Math.abs(k.speed) > 180 && k.scrape === 0) { k.scrape = 1; events.push({ type: 'scrape', kart: k }); }
  }

  // Progress: accumulate sample-index deltas (shortcut jumps count, laps wrap).
  const idx = nearestSample(k.x, k.y).index;
  let delta = idx - k.sample;
  if (delta > N / 2) delta -= N; else if (delta < -N / 2) delta += N;
  if (Math.abs(delta) < 190) k.progress += delta;
  k.sample = idx;
  k.lap = Math.max(1, Math.floor(k.progress / N) + 1);
}

// Kart-to-kart bumps: gentle positional separation + a nudge, never a spin.
export function collideKarts(karts) {
  for (let i = 0; i < karts.length; i++) for (let j = i + 1; j < karts.length; j++) {
    const a = karts[i], b = karts[j];
    const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy);
    if (d > 0 && d < 46) {
      const push = (46 - d) / 2, ux = dx / d, uy = dy / d;
      a.x -= ux * push; a.y -= uy * push; b.x += ux * push; b.y += uy * push;
      a.vx -= ux * 26; a.vy -= uy * 26; b.vx += ux * 26; b.vy += uy * 26;
    }
  }
}

// Rival AI: aim at a point ahead on a personal racing line, brake for curvature,
// drift the tight bends, and use items with a human-ish delay. Mild rubber-banding
// keeps the pack honest without teleporting anyone.
export function aiControls(k, player, difficulty, dt) {
  k.aiThink -= dt;
  if (k.aiThink <= 0) { k.aiThink = 1.6 + Math.random() * 2.2; k.aiOffset = (Math.random() * 2 - 1) * 52; }
  const look = 26 + Math.abs(k.speed) * 0.075;
  const target = offsetPoint(k.sample + look, k.aiOffset);
  const desired = Math.atan2(target.y - k.y, target.x - k.x);
  const diff = wrapAngle(desired - k.angle);
  const ahead = sampleAt(k.sample + 34);
  const curvature = Math.abs(wrapAngle(ahead.angle - sampleAt(k.sample).angle));
  const gap = (player.progress - k.progress) / N;           // laps behind the player
  const band = 1 + Math.max(-0.05, Math.min(0.09, gap * 0.3));
  const pace = k.skill * difficulty * band;
  let throttle = 1;
  if (curvature > 0.85 && k.speed > 288 * pace) throttle = 0.25;
  if (Math.abs(diff) > 1.15) throttle = -0.4;
  const steer = Math.max(-1, Math.min(1, diff * 2.4));
  const drift = curvature > 0.62 && k.speed > 278 && Math.abs(steer) > 0.55;
  return { throttle, steer, drift, pace };
}

export function rankKarts(karts) {
  const sorted = [...karts].sort((a, b) =>
    (b.finished - a.finished) || (a.finished ? a.finishTime - b.finishTime : b.progress - a.progress));
  sorted.forEach((k, i) => { k.place = i + 1; });
  return sorted;
}
