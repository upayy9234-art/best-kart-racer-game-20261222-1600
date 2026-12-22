// shots.js — deterministic screenshot staging (?shot=grid|race|drift|finish).
// Each scene arranges the real game state (grid, mid-race pack, drift charge,
// finish-line win) so screenshots are genuine renders of the game's own code.

import { N, offsetPoint } from './track.js';
import { placeOnGrid, rankKarts } from './karts.js';
import { resetItemBoxes } from './items.js';
import { spawnParticles } from './render.js';

function setKart(state, id, sample, side, lap, extra = {}) {
  const k = state.karts[id];
  const p = offsetPoint(sample, side);
  Object.assign(k, { x: p.x, y: p.y, angle: p.angle + (extra.angleDelta || 0),
    sample: ((sample % N) + N) % N,
    progress: (lap - 1) * N + (((sample - 30) % N) + N) % N + (extra.progressDelta || 0),
    lap, speed: extra.speed ?? 392, item: extra.item ?? null,
    boost: extra.boost || 0, drift: extra.drift || 0, shield: extra.shield || 0,
    spin: 0, finished: !!extra.finished, finishTime: extra.finishTime || 0 });
  k.vx = Math.cos(k.angle) * k.speed; k.vy = Math.sin(k.angle) * k.speed;
  return k;
}

export function applyShot(state, name) {
  resetItemBoxes();
  state.mode = 'shot';
  state.lapCount = 3;
  if (name === 'grid') {
    placeOnGrid(state.karts);
    state.karts.forEach((k) => { k.progress += 30; });
    state.raceTime = 0; state.lastLap = 0;
    state.camera = { x: 1310, y: 1470, zoom: 0.62 };
    state.toast = { text: 'ON THE GRID — 8 KARTS · 3 LAPS', until: 1e9, colour: '#ffd23f' };
  } else if (name === 'race') {
    // Lap 2 on the south-east straight: item boxes ahead, pack all around.
    setKart(state, 1, 128, -38, 2, { item: 'pebble' });
    setKart(state, 2, 122, 40, 2);
    setKart(state, 0, 110, -16, 2, { item: 'chilli', boost: 1.2 });
    setKart(state, 3, 104, 46, 2, { shield: 6 });
    setKart(state, 4, 98, -52, 2);
    setKart(state, 5, 92, 18, 2, { item: 'honey' });
    setKart(state, 6, 86, -30, 2);
    setKart(state, 7, 80, 52, 2);
    state.raceTime = 52.6; state.lastLap = 49.2;
    const p = state.karts[0];
    state.camera = { x: p.x + 190, y: p.y - 60, zoom: 0.94 };
    state.projectiles.push({ x: p.x + 300, y: p.y - 96, vx: 700, vy: -60, life: 2, owner: 1 });
    state.slicks.push({ x: p.x - 260, y: p.y + 66, life: 20, owner: 5, arm: 0 });
    state.toast = { text: 'LAP 2 — ITEM BOXES AHEAD!', until: 1e9, colour: '#8fe3ff' };
    spawnParticles(state, p.x - 40, p.y + 8, 26, '#ffb347', 90, 0.6, 6);
  } else if (name === 'drift') {
    // Hairpin drift with the mini-turbo charged; dirt shortcut visible inside.
    setKart(state, 1, 344, -30, 2);
    setKart(state, 0, 330, 26, 2, { item: 'shield', drift: 0.9, angleDelta: 0.52, speed: 356 });
    setKart(state, 2, 318, -48, 2, { shield: 7 });
    setKart(state, 3, 308, 44, 2);
    setKart(state, 4, 296, -20, 2, { item: 'chilli' });
    setKart(state, 5, 284, 52, 2);
    setKart(state, 6, 272, -44, 2);
    setKart(state, 7, 260, 24, 2);
    state.raceTime = 84.4; state.lastLap = 44.8;
    const p = state.karts[0];
    state.camera = { x: p.x - 60, y: p.y + 120, zoom: 0.88 };
    state.toast = { text: 'DRIFT THE HAIRPIN — OR CUT THE DIRT!', until: 1e9, colour: '#ffd23f' };
    for (let i = 0; i < 42; i++) {
      spawnParticles(state, p.x - Math.cos(p.angle) * (20 + i * 3), p.y - Math.sin(p.angle) * (20 + i * 3) + (i % 5) * 4,
        1, i % 3 ? 'rgba(240,240,240,.9)' : '#ffd23f', 34, 0.9, 7);
    }
  } else if (name === 'finish') {
    // Crossing the chequered line first, confetti falling, rivals behind.
    setKart(state, 0, 38, -14, 4, { boost: 0.8, finished: true, finishTime: 132.4 });
    setKart(state, 1, 22, 40, 3, { item: 'chilli', boost: 1 });
    setKart(state, 2, 14, -46, 3);
    setKart(state, 3, 6, 30, 3, { shield: 5 });
    setKart(state, 4, 700, -38, 3);
    setKart(state, 5, 692, 44, 3);
    setKart(state, 6, 684, -18, 3);
    setKart(state, 7, 676, 52, 3);
    state.raceTime = 132.4; state.lastLap = 43.9; state.bestLap = 42.8;
    const p = state.karts[0];
    state.camera = { x: p.x + 60, y: p.y - 90, zoom: 0.9 };
    state.toast = { text: '🏆 YOU CROSS FIRST — YOU WIN!', until: 1e9, colour: '#ffd23f' };
    for (const colour of ['#ffd23f', '#e63b7a', '#57c8ff', '#5ee06e', '#ff8a3d']) {
      spawnParticles(state, p.x + (Math.random() * 520 - 160), p.y - 190 + Math.random() * 120, 34, colour, 150, 1.4, 6, 60);
    }
  }
  state.standings = rankKarts(state.karts);
}
