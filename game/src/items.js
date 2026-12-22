// Sunspill Grand Prix — item boxes and the four things inside them.
// Turbo Chilli (boost), Bubble Shield (blocks one hit), Pebble Pop (a
// straight-flying projectile) and Honey Slick (a dropped trap). Racers
// further back roll stronger items, which keeps races undecided late.

export const ITEMS = {
  chilli: { name: 'Turbo Chilli', icon: '🌶', color: '#e63946' },
  shield: { name: 'Bubble Shield', icon: '🫧', color: '#4cc9f0' },
  pebble: { name: 'Pebble Pop', icon: '🪨', color: '#9c6644' },
  honey:  { name: 'Honey Slick', icon: '🍯', color: '#f4a261' },
};

// Weighted roll by race position (1 = leading). Leaders mostly get
// defensive tools; the tail of the field gets the chilli and the pebble.
export function rollItem(position, fieldSize = 8) {
  const back = (position - 1) / Math.max(1, fieldSize - 1);   // 0..1
  const table = [
    ['chilli', 0.12 + back * 0.42],
    ['shield', 0.34 - back * 0.14],
    ['pebble', 0.18 + back * 0.30],
    ['honey',  0.36 - back * 0.28],
  ];
  let total = 0;
  for (const [, w] of table) total += w;
  let r = Math.random() * total;
  for (const [id, w] of table) { r -= w; if (r <= 0) return id; }
  return 'chilli';
}

export function makeProjectiles() { return []; }
export function makeSlicks() { return []; }

// Use the held item. Returns an event string for sound/toast, or null.
export function useItem(kart, projectiles, slicks) {
  const item = kart.item;
  if (!item || kart.finished || kart.spin > 0) return null;
  kart.item = null;
  if (item === 'chilli') {
    kart.boost = Math.max(kart.boost, 1.6);
    return 'boost';
  }
  if (item === 'shield') {
    kart.shield = Math.max(kart.shield, 7);
    return 'shieldup';
  }
  if (item === 'pebble') {
    const fx = Math.cos(kart.angle), fy = Math.sin(kart.angle);
    projectiles.push({
      x: kart.x + fx * 34, y: kart.y + fy * 34,
      vx: fx * 640 + kart.vx * 0.35, vy: fy * 640 + kart.vy * 0.35,
      owner: kart, life: 2.4, spin: 0,
    });
    return 'throw';
  }
  if (item === 'honey') {
    const fx = Math.cos(kart.angle), fy = Math.sin(kart.angle);
    slicks.push({
      x: kart.x - fx * 40, y: kart.y - fy * 40,
      owner: kart, life: 26, arm: 0.8,
    });
    return 'drop';
  }
  return null;
}

// A hit either pops a shield or spins the kart. Returns what happened.
function hit(kart, events) {
  if (kart.shield > 0) {
    kart.shield = 0;
    events.push({ type: 'shieldpop', kart });
    return;
  }
  if (kart.spin <= 0) {
    kart.spin = 1.15;
    kart.boost = 0;
    kart.driftCharge = 0;
    events.push({ type: 'spin', kart });
  }
}

export function stepProjectiles(projectiles, karts, dt, events) {
  for (let i = projectiles.length - 1; i >= 0; i--) {
    const p = projectiles[i];
    p.life -= dt; p.spin += dt * 14;
    p.x += p.vx * dt; p.y += p.vy * dt;
    let dead = p.life <= 0 || p.x < 10 || p.y < 10 || p.x > 2590 || p.y > 1790;
    if (!dead) {
      for (const k of karts) {
        if (k === p.owner || k.finished) continue;
        const dx = k.x - p.x, dy = k.y - p.y;
        if (dx * dx + dy * dy < 30 * 30) { hit(k, events); dead = true; break; }
      }
    }
    if (dead) projectiles.splice(i, 1);
  }
}

export function stepSlicks(slicks, karts, dt, events) {
  for (let i = slicks.length - 1; i >= 0; i--) {
    const s = slicks[i];
    s.life -= dt;
    if (s.arm > 0) s.arm -= dt;
    let dead = s.life <= 0;
    if (!dead && s.arm <= 0) {
      for (const k of karts) {
        if (k.finished || k.spin > 0) continue;
        const dx = k.x - s.x, dy = k.y - s.y;
        if (dx * dx + dy * dy < 30 * 30) {
          hit(k, events);
          dead = true;
          break;
        }
      }
    }
    if (dead) slicks.splice(i, 1);
  }
}

// Item boxes: touching one with empty hands fills the slot and starts the
// box's respawn timer. Returns events for sound.
export function stepBoxes(boxes, karts, dt, events) {
  for (const box of boxes) {
    if (box.taken > 0) { box.taken -= dt; continue; }
    for (const k of karts) {
      if (k.item || k.finished) continue;
      const dx = k.x - box.x, dy = k.y - box.y;
      if (dx * dx + dy * dy < 34 * 34) {
        k.item = rollItem(k.position, karts.length);
        box.taken = 6;
        events.push({ type: 'pickup', kart: k, item: k.item });
        break;
      }
    }
  }
}

// Boost pads: a chevron strip that fires any kart crossing it.
export function stepPads(pads, karts, events) {
  for (const pad of pads)
    for (const k of karts) {
      if (k.padCooldown > 0 || k.finished) continue;
      const dx = k.x - pad.x, dy = k.y - pad.y;
      if (dx * dx + dy * dy < pad.r * pad.r) {
        k.boost = Math.max(k.boost, 1.05);
        k.padCooldown = 1.6;
        events.push({ type: 'pad', kart: k });
      }
    }
}
