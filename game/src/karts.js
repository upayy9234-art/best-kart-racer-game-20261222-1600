// Sunspill Grand Prix — kart physics and rival AI.
// A kart is a point with a heading and a velocity vector. Grip bleeds off
// the sideways part of velocity; drifting loosens that grip on purpose and
// banks a mini-turbo. The AI steers toward a look-ahead point on the
// spline with a per-driver racing-line offset and reaction wobble.

import { pointAt, nearest, surfaceAt, arcDelta, ROAD_HALF } from './track.js';

export const RACERS = [
  { name: 'Pip',    color: '#ffcf3f', trim: '#2b6cb0', skill: 1.00 },
  { name: 'Marnie', color: '#ef476f', trim: '#ffffff', skill: 0.985 },
  { name: 'Basil',  color: '#06d6a0', trim: '#14532d', skill: 0.975 },
  { name: 'Odette', color: '#8ecae6', trim: '#023047', skill: 0.99 },
  { name: 'Rocco',  color: '#f4845f', trim: '#5f0f40', skill: 0.965 },
  { name: 'Suki',   color: '#c77dff', trim: '#3c096c', skill: 0.98 },
  { name: 'Tomas',  color: '#90e0a8', trim: '#1b4332', skill: 0.955 },
  { name: 'Vera',   color: '#f1fa8c', trim: '#7f4f24', skill: 0.97 },
];

const BASE_TOP = 430;        // px/s on tarmac, no boost
const BOOST_TOP = 620;
const ACCEL = 340;
const BRAKE = 520;
const REVERSE_TOP = 130;

export function makeKart(def, slot, isPlayer) {
  return {
    def, name: def.name, color: def.color, trim: def.trim,
    isPlayer, slot,
    x: 0, y: 0, angle: 0, vx: 0, vy: 0,
    hint: -1, arc: 0, progress: 0, lap: 1, finished: false, finishTime: 0,
    position: slot + 1, item: null, itemTimer: 0,
    boost: 0, shield: 0, spin: 0, driftCharge: 0, drifting: false,
    surface: 'road', speed: 0, wrongWay: 0, padCooldown: 0,
    ai: {
      offset: (slot % 2 === 0 ? -1 : 1) * (18 + slot * 5),
      wobble: Math.random() * Math.PI * 2,
      itemDelay: 2 + Math.random() * 4,
      aggression: 0.85 + Math.random() * 0.3,
    },
  };
}

// Place the field on a 2x4 grid behind the start line, player in slot 4
// (third row) so there is a pack to fight through from the lights.
export function placeGrid(karts) {
  karts.forEach((k, i) => {
    const row = Math.floor(i / 2), col = i % 2;
    const p = pointAt(-70 - row * 64, col === 0 ? -42 : 42);
    k.x = p.x; k.y = p.y; k.angle = p.angle;
    k.vx = k.vy = 0; k.progress = -70 - row * 64; k.arc = k.progress;
    k.hint = nearest(k.x, k.y).index;
    k.lap = 1; k.finished = false; k.finishTime = 0;
    k.item = null; k.boost = k.shield = k.spin = 0; k.driftCharge = 0;
  });
}

function angleWrap(a) {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

// One physics step. `ctl` = { throttle:-1..1, steer:-1..1, drift:bool }.
// `pace` scales top speed (difficulty / rubber-banding for AI).
export function stepKart(k, ctl, dt, pace = 1) {
  const near = nearest(k.x, k.y, k.hint);
  k.hint = near.index;
  k.surface = surfaceAt(k.x, k.y, near);

  // Progress: integrate arc movement so laps survive shortcutting.
  const moved = arcDelta(k.arc, near.dist);
  if (Math.abs(moved) < 260) k.progress += moved;
  k.arc = near.dist;

  const fx = Math.cos(k.angle), fy = Math.sin(k.angle);
  const forward = k.vx * fx + k.vy * fy;
  k.speed = forward;

  if (k.spin > 0) {
    k.spin -= dt;
    k.angle += dt * 11;
    k.vx *= Math.pow(0.12, dt); k.vy *= Math.pow(0.12, dt);
    k.x += k.vx * dt; k.y += k.vy * dt;
    return;
  }

  const surfaceTop = k.surface === 'road' ? 1 : k.surface === 'dirt' ? 0.82 : 0.46;
  let top = BASE_TOP * pace * surfaceTop;
  if (k.boost > 0) { top = BOOST_TOP * Math.max(pace, 0.9); k.boost -= dt; }
  if (k.shield > 0) k.shield -= dt;
  if (k.padCooldown > 0) k.padCooldown -= dt;

  // Steering authority grows with speed, then eases off at the top end.
  const speedFactor = Math.min(1, Math.abs(forward) / 150);
  const wantDrift = ctl.drift && Math.abs(ctl.steer) > 0.15 && forward > 190;
  if (wantDrift && !k.drifting) k.driftCharge = 0;
  k.drifting = wantDrift;
  const turnRate = (k.drifting ? 3.1 : 2.45) * speedFactor;
  k.angle += ctl.steer * turnRate * dt * (forward < 0 ? -1 : 1);
  if (k.drifting) k.driftCharge = Math.min(1.6, k.driftCharge + dt);

  const nfx = Math.cos(k.angle), nfy = Math.sin(k.angle);
  if (ctl.throttle > 0) {
    const room = Math.max(0, 1 - forward / top);
    k.vx += nfx * ACCEL * room * ctl.throttle * dt * (k.boost > 0 ? 1.7 : 1);
    k.vy += nfy * ACCEL * room * ctl.throttle * dt * (k.boost > 0 ? 1.7 : 1);
  } else if (ctl.throttle < 0) {
    if (forward > 24) {           // brake
      k.vx -= nfx * BRAKE * dt; k.vy -= nfy * BRAKE * dt;
    } else if (forward > -REVERSE_TOP) {   // reverse away from trouble
      k.vx -= nfx * ACCEL * 0.55 * dt; k.vy -= nfy * ACCEL * 0.55 * dt;
    }
  }

  // Grip: kill lateral velocity. Drifting keeps a slide; grass is loose.
  const latX = -nfy, latY = nfx;
  const lateral = k.vx * latX + k.vy * latY;
  const grip = k.drifting ? 1.7 : k.surface === 'grass' ? 3.2 : 8.5;
  const bleed = lateral * Math.min(1, grip * dt);
  k.vx -= latX * bleed; k.vy -= latY * bleed;

  // Rolling drag, stronger off-road and when coasting.
  const drag = k.surface === 'grass' ? 1.15 : ctl.throttle === 0 ? 0.55 : 0.16;
  const keep = Math.pow(1 - drag * 0.32, dt * 3);
  k.vx *= keep; k.vy *= keep;

  // Soft world bounds so nobody leaves the festival grounds.
  k.x += k.vx * dt; k.y += k.vy * dt;
  k.x = Math.max(36, Math.min(2564, k.x));
  k.y = Math.max(36, Math.min(1764, k.y));

  // Wrong-way flag: heading opposed to the centreline while moving.
  const facing = Math.cos(angleWrap(k.angle - near.angle));
  k.wrongWay = (facing < -0.55 && Math.abs(forward) > 60)
    ? Math.min(2, k.wrongWay + dt) : Math.max(0, k.wrongWay - dt * 2);
}

// Release a drift: banked charge becomes a mini-turbo. Returns boost secs.
export function releaseDrift(k) {
  if (!k.drifting) return 0;
  k.drifting = false;
  const charge = k.driftCharge;
  k.driftCharge = 0;
  if (charge > 0.85) { k.boost = Math.max(k.boost, 0.95); return 0.95; }
  if (charge > 0.4) { k.boost = Math.max(k.boost, 0.5); return 0.5; }
  return 0;
}

// AI control for one rival. Looks ahead proportionally to speed, aims for
// its racing-line offset, brakes for sharp heading error, and occasionally
// changes line to pass a kart directly ahead.
export function aiControl(k, karts, dt, time) {
  const look = 150 + Math.abs(k.speed) * 0.62;
  const wob = Math.sin(time * 0.35 + k.ai.wobble) * 14;
  let target = pointAt(k.arc + look, k.ai.offset + wob);

  // Overtaking: if someone is just ahead, swing to the emptier side.
  for (const other of karts) {
    if (other === k) continue;
    const gap = other.progress - k.progress;
    if (gap > 6 && gap < 95) {
      const side = (other.x - k.x) * -Math.sin(k.angle) +
                   (other.y - k.y) * Math.cos(k.angle);
      target = pointAt(k.arc + look, (side > 0 ? -1 : 1) * (ROAD_HALF - 34));
      break;
    }
  }

  const want = Math.atan2(target.y - k.y, target.x - k.x);
  const err = angleWrap(want - k.angle);
  const steer = Math.max(-1, Math.min(1, err * 2.6));
  let throttle = 1;
  if (Math.abs(err) > 0.85) throttle = 0.25;
  else if (Math.abs(err) > 0.5) throttle = 0.62;
  if (k.surface === 'grass') throttle = 1;   // power out of trouble
  const drift = Math.abs(err) > 0.42 && k.speed > 260 && k.ai.aggression > 0.95;
  if (!drift && k.drifting) releaseDrift(k);
  return { throttle, steer, drift };
}

// Gentle rubber-banding keeps the pack honest without feeling scripted:
// rivals far behind the player gain a little pace, leaders lose a little.
export function aiPace(k, player, difficulty) {
  const base = { rookie: 0.90, club: 0.965, pro: 1.015 }[difficulty] ?? 0.965;
  const gap = player.progress - k.progress;
  const band = Math.max(-0.035, Math.min(0.05, gap / 9000));
  return base * k.def.skill + band;
}

// Kart-to-kart bumps: soft circle push-apart with a little speed exchange.
export function collideKarts(karts) {
  for (let i = 0; i < karts.length; i++)
    for (let j = i + 1; j < karts.length; j++) {
      const a = karts[i], b = karts[j];
      const dx = b.x - a.x, dy = b.y - a.y;
      const d2 = dx * dx + dy * dy, min = 44;
      if (d2 === 0 || d2 > min * min) continue;
      const d = Math.sqrt(d2), push = (min - d) / 2;
      const ux = dx / d, uy = dy / d;
      a.x -= ux * push; a.y -= uy * push;
      b.x += ux * push; b.y += uy * push;
      const rel = (b.vx - a.vx) * ux + (b.vy - a.vy) * uy;
      if (rel < 0) {
        const impulse = -rel * 0.42;
        a.vx -= ux * impulse; a.vy -= uy * impulse;
        b.vx += ux * impulse; b.vy += uy * impulse;
      }
    }
}

export function rankKarts(karts) {
  const sorted = [...karts].sort((a, b) =>
    (b.finished - a.finished) ||
    (a.finished && b.finished ? a.finishTime - b.finishTime
                               : b.progress - a.progress));
  sorted.forEach((k, i) => { k.position = i + 1; });
  return sorted;
}
