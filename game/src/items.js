// items.js — item boxes and the four original pickups: Turbo Chilli (boost),
// Bubble Shield, Pebble Pop (a bouncing shot) and Honey Slick (dropped trap).
// Comeback weighting: racers further back draw stronger items more often.

import { ITEM_ROWS, BOOST_PADS } from './track.js';

export const ITEMS = {
  chilli: { label: 'Turbo Chilli', icon: '🔥', colour: '#ff5347', blurb: 'SPACE — fiery boost' },
  shield: { label: 'Bubble Shield', icon: '🫧', colour: '#57c8ff', blurb: 'SPACE — blocks one hit' },
  pebble: { label: 'Pebble Pop', icon: '🪨', colour: '#ffb347', blurb: 'SPACE — fire ahead' },
  honey:  { label: 'Honey Slick', icon: '🍯', colour: '#ffd23f', blurb: 'SPACE — drop behind' },
};

export function rollItem(place) {
  const r = Math.random();
  if (place <= 2) return r < 0.34 ? 'honey' : r < 0.62 ? 'shield' : r < 0.85 ? 'pebble' : 'chilli';
  if (place <= 5) return r < 0.34 ? 'chilli' : r < 0.6 ? 'pebble' : r < 0.82 ? 'shield' : 'honey';
  return r < 0.52 ? 'chilli' : r < 0.78 ? 'pebble' : r < 0.93 ? 'shield' : 'honey';
}

export function resetItemBoxes() {
  for (const row of ITEM_ROWS) for (const box of row.boxes) box.taken = 0;
}

// Spin a kart exactly once unless its shield eats the hit.
export function hitKart(k, events, cause) {
  if (k.finished || k.spin > 0) return;
  if (k.shield > 0) { k.shield = 0; events.push({ type: 'shieldblock', kart: k }); return; }
  k.spin = 1.05; k.boost = 0; k.drift = 0;
  events.push({ type: 'spin', kart: k, cause });
}

export function useItem(k, world, events) {
  if (!k.item || k.spin > 0 || k.finished) return;
  const item = k.item; k.item = null;
  if (item === 'chilli') { k.boost = Math.max(k.boost, 1.7); events.push({ type: 'boost', kart: k }); }
  if (item === 'shield') { k.shield = 9; events.push({ type: 'shieldup', kart: k }); }
  if (item === 'pebble') {
    world.projectiles.push({ x: k.x + Math.cos(k.angle) * 34, y: k.y + Math.sin(k.angle) * 34,
      vx: Math.cos(k.angle) * 760 + k.vx * 0.4, vy: Math.sin(k.angle) * 760 + k.vy * 0.4,
      life: 2.6, owner: k.id, bounces: 3 });
    events.push({ type: 'fire', kart: k });
  }
  if (item === 'honey') {
    world.slicks.push({ x: k.x - Math.cos(k.angle) * 42, y: k.y - Math.sin(k.angle) * 42,
      life: 26, owner: k.id, arm: 0.8 });
    events.push({ type: 'drop', kart: k });
  }
}

// Pickups, pads, projectiles and slicks, stepped once per frame.
export function stepItems(world, karts, dt, events) {
  for (const row of ITEM_ROWS) for (const box of row.boxes) {
    if (box.taken > 0) { box.taken -= dt; continue; }
    for (const k of karts) {
      if (!k.item && !k.finished && Math.hypot(k.x - box.x, k.y - box.y) < 40) {
        k.item = rollItem(k.place); k.itemTimer = 1.1 + Math.random() * 2.4;
        box.taken = 6;
        events.push({ type: 'pickup', kart: k, item: k.item });
        break;
      }
    }
  }
  for (const pad of BOOST_PADS) for (const k of karts) {
    if (Math.hypot(k.x - pad.x, k.y - pad.y) < 62 && k.boost < 0.9 && k.spin <= 0) {
      k.boost = 1.15; events.push({ type: 'pad', kart: k });
    }
  }
  world.projectiles = world.projectiles.filter((p) => {
    p.life -= dt; p.x += p.vx * dt; p.y += p.vy * dt;
    for (const k of karts) {
      if (k.id !== p.owner && Math.hypot(k.x - p.x, k.y - p.y) < 34) {
        hitKart(k, events, 'pebble'); return false;
      }
    }
    return p.life > 0;
  });
  world.slicks = world.slicks.filter((s) => {
    s.life -= dt; s.arm -= dt;
    if (s.arm <= 0) for (const k of karts) {
      if (Math.hypot(k.x - s.x, k.y - s.y) < 36) { hitKart(k, events, 'honey'); return false; }
    }
    return s.life > 0;
  });
  for (const k of karts) if (k.shield > 0) k.shield -= dt;
}
