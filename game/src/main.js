// main.js — Sunspill Grand Prix game loop and race state machine:
// menu → countdown → racing (laps, items, AI pack) → celebration → podium.

import { N, sampleAt } from './track.js';
import { makeKart, placeOnGrid, driveKart, collideKarts, aiControls, rankKarts, wrapAngle } from './karts.js';
import { resetItemBoxes, stepItems, useItem, ITEMS } from './items.js';
import { drawWorld, spawnParticles } from './render.js';
import { drawHud, drawCountdown, drawMenu, drawPause, drawResults, BUTTONS, fmtTime } from './hud.js';
import { installInput, playerControls, consumePress, consumeClick, pointer, endFrame } from './input.js';
import { initAudio, setEngine, sfx, toggleMute } from './audio.js';
import { applyShot } from './shots.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');
const DIFFICULTIES = [
  { label: 'ROOKIE', pace: 0.905 }, { label: 'CLUB', pace: 0.975 }, { label: 'PRO', pace: 1.025 },
];

const state = {
  mode: 'menu', time: 0, raceTime: 0, countdown: 0, lastBeep: 9,
  karts: Array.from({ length: 8 }, (_, i) => makeKart(i)),
  standings: [], projectiles: [], slicks: [], particles: [],
  camera: { x: 1260, y: 1470, zoom: 0.62 }, shake: 0,
  lapCount: 3, difficulty: 1, difficultyLabel: 'CLUB',
  lastLap: 0, bestLap: 0, lapStart: 0, playerLapSeen: 1, bestTime: 0,
  toast: null, celebrateUntil: 0, wrongWayAt: 0,
};
state.standings = state.karts;

function toast(text, colour = '#ffd23f', secs = 2.6) {
  state.toast = { text, colour, until: state.time + secs };
}

function resetRace() {
  placeOnGrid(state.karts);
  resetItemBoxes();
  state.projectiles = []; state.slicks = []; state.particles = [];
  state.raceTime = 0; state.lastLap = 0; state.bestLap = 0; state.lapStart = 0;
  state.playerLapSeen = 1; state.toast = null;
  state.standings = rankKarts(state.karts);
  const p = state.karts[0];
  state.camera = { x: p.x + 240, y: p.y - 40, zoom: 0.8 };
}

function startCountdown() {
  resetRace();
  state.mode = 'countdown';
  state.countdown = 3.4; state.lastBeep = 9;
  statusEl.textContent = 'On the grid. Countdown started.';
}

function handleEvents(events) {
  for (const e of events) {
    const k = e.kart;
    if (e.type === 'pickup') {
      spawnParticles(state, k.x, k.y - 10, 18, '#8fe3ff', 120, 0.6, 5, 40);
      if (k.isPlayer) { sfx.pickup(); toast(`${ITEMS[e.item].icon} ${ITEMS[e.item].label}!`, '#8fe3ff', 1.8); }
    }
    if (e.type === 'boost' || e.type === 'pad' || e.type === 'miniturbo') {
      spawnParticles(state, k.x, k.y, 16, '#ffb347', 90, 0.5, 6);
      if (k.isPlayer) (e.type === 'pad' ? sfx.pad : sfx.boost)();
    }
    if (e.type === 'spin') {
      spawnParticles(state, k.x, k.y, 30, '#ffd23f', 170, 0.8, 6, 50);
      if (k.isPlayer) { sfx.spin(); state.shake = 9; toast('💫 SPUN OUT!', '#ff8a7a'); }
      else if (state.karts[0].place > k.place) toast(`${k.short} spun out!`, '#8fe3ff', 1.6);
    }
    if (e.type === 'shieldblock') {
      spawnParticles(state, k.x, k.y, 24, '#8fe3ff', 160, 0.6, 5);
      if (k.isPlayer) { sfx.shield(); toast('🫧 SHIELD BLOCKED IT!', '#8fe3ff'); }
    }
    if (e.type === 'shieldup' && k.isPlayer) sfx.shield();
    if (e.type === 'fire' && k.isPlayer) sfx.fire();
    if (e.type === 'scrape') {
      spawnParticles(state, k.x, k.y, 10, '#ffe9a8', 200, 0.35, 3);
      if (k.isPlayer) { sfx.scrape(); state.shake = Math.max(state.shake, 4); }
    }
  }
}

function stepRace(dt) {
  state.raceTime += dt;
  const events = [];
  const player = state.karts[0];
  const difficulty = DIFFICULTIES[state.difficulty].pace;
  for (const k of state.karts) {
    if (k.finished && !k.isPlayer) {
      // Finished rivals cruise a victory lap at half pace.
      const c = aiControls(k, player, difficulty * 0.55, dt);
      k.paceCap = c.pace; driveKart(k, c, dt, events); continue;
    }
    if (k.isPlayer) {
      k.paceCap = 1;
      driveKart(k, state.mode === 'celebrate'
        ? aiControls(k, player, 0.8, dt) : playerControls(), dt, events);
      if (consumePress('Space') && state.mode === 'racing') useItem(k, state, events);
    } else {
      const c = aiControls(k, player, difficulty, dt);
      k.paceCap = c.pace;
      driveKart(k, c, dt, events);
      if (k.item) {
        k.itemTimer -= dt;
        if (k.itemTimer <= 0) useItem(k, state, events);
      }
    }
    // Exhaust puffs, drift smoke and off-road dust.
    if (Math.abs(k.speed) > 120 && Math.random() < 0.5) {
      const bx = k.x - Math.cos(k.angle) * 34, by = k.y - Math.sin(k.angle) * 34;
      if (k.drift > 0) spawnParticles(state, bx, by, 2, 'rgba(245,245,245,.85)', 36, 0.75, 7);
      else if (k.offroad) spawnParticles(state, bx, by, 2, '#b98a4b', 60, 0.6, 6);
      else if (k.boost > 0) spawnParticles(state, bx, by, 2, '#ff8a3d', 50, 0.4, 6);
    }
  }
  collideKarts(state.karts);
  stepItems(state, state.karts, dt, events);
  handleEvents(events);
  state.standings = rankKarts(state.karts);

  // Lap + finish detection (progress is measured in centreline samples).
  const target = state.lapCount * N;
  for (const k of state.karts) {
    if (!k.finished && k.progress >= target) {
      k.finished = true; k.finishTime = state.raceTime;
      spawnParticles(state, k.x, k.y - 20, 46, k.body, 220, 1.1, 6, 90);
      if (k.isPlayer) {
        state.mode = 'celebrate';
        state.celebrateUntil = state.time + 2.6;
        sfx.fanfare();
        toast(k.place === 1 ? '🏆 YOU CROSS FIRST!' : `🏁 FINISHED ${k.place}!`, '#ffd23f', 3);
        statusEl.textContent = `Finished in place ${k.place} with time ${fmtTime(k.finishTime)}.`;
        if (!state.bestTime || k.finishTime < state.bestTime) state.bestTime = k.finishTime;
      }
    }
  }
  if (player.lap > state.playerLapSeen && player.lap <= state.lapCount) {
    state.playerLapSeen = player.lap;
    const lapTime = state.raceTime - state.lapStart;
    state.lapStart = state.raceTime;
    if (state.raceTime > 5) {
      state.lastLap = lapTime;
      if (!state.bestLap || lapTime < state.bestLap) state.bestLap = lapTime;
    }
    sfx.lap();
    toast(player.lap === state.lapCount ? '🔔 FINAL LAP!' : `LAP ${player.lap} · ${fmtTime(lapTime)}`,
      player.lap === state.lapCount ? '#ff8a7a' : '#8fe3ff');
  }
  // Wrong-way warning.
  const tangent = sampleAt(player.sample).angle;
  if (Math.abs(wrapAngle(player.angle - tangent)) > 2.25 && player.speed > 140
      && state.time > state.wrongWayAt) {
    state.wrongWayAt = state.time + 3;
    toast('⚠️ WRONG WAY!', '#ff8a7a', 1.8);
  }
  if (state.mode === 'celebrate' && state.time >= state.celebrateUntil) state.mode = 'results';
}

function updateCamera(dt) {
  const p = state.karts[0];
  let tx, ty, tz;
  if (state.mode === 'menu' || state.mode === 'shot') return;
  if (state.mode === 'countdown') { tx = p.x + 300; ty = p.y - 30; tz = 0.78; }
  else {
    const look = 0.42;
    tx = p.x + p.vx * look; ty = p.y + p.vy * look;
    tz = 0.94 - Math.min(1, Math.abs(p.speed) / 640) * 0.17;
  }
  const ease = Math.min(1, dt * 3.4);
  state.camera.x += (tx - state.camera.x) * ease;
  state.camera.y += (ty - state.camera.y) * ease;
  state.camera.zoom += (tz - state.camera.zoom) * Math.min(1, dt * 2);
}

function inButton(b) {
  return pointer.x >= b.x && pointer.x <= b.x + b.w && pointer.y >= b.y && pointer.y <= b.y + b.h;
}

function handleMenus() {
  if (state.mode === 'menu') {
    if (consumeClick()) {
      if (inButton(BUTTONS.start)) { initAudio(); startCountdown(); }
      else if (inButton(BUTTONS.laps)) state.lapCount = state.lapCount === 3 ? 5 : state.lapCount === 5 ? 2 : 3;
      else if (inButton(BUTTONS.difficulty)) {
        state.difficulty = (state.difficulty + 1) % DIFFICULTIES.length;
        state.difficultyLabel = DIFFICULTIES[state.difficulty].label;
      }
    }
    if (consumePress('Enter')) { initAudio(); startCountdown(); }
  } else if (state.mode === 'results') {
    if (consumePress('Enter') || (consumeClick() && inButton(BUTTONS.again))) startCountdown();
    if (consumePress('Escape')) { state.mode = 'menu'; resetRace(); }
  } else if (state.mode === 'racing' || state.mode === 'countdown' || state.mode === 'celebrate') {
    if (consumePress('KeyP') && state.mode === 'racing') state.mode = 'paused';
    if (consumePress('KeyR')) startCountdown();
  } else if (state.mode === 'paused') {
    if (consumePress('KeyP') || consumePress('Enter')) state.mode = 'racing';
    if (consumePress('KeyR')) startCountdown();
    if (consumePress('Escape')) { state.mode = 'menu'; resetRace(); }
  }
  if (consumePress('KeyM')) toast(toggleMute() ? '🔇 muted' : '🔊 sound on', '#cfe6ff', 1.4);
}

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  state.time += dt;
  handleMenus();
  if (state.mode === 'countdown') {
    state.countdown -= dt;
    const n = Math.ceil(state.countdown);
    if (n !== state.lastBeep && n >= 0) { state.lastBeep = n; sfx.beep(n === 0); }
    if (state.countdown <= -0.55) { state.mode = 'racing'; toast('GO! GO! GO!', '#5ee06e', 1.4); }
  } else if (state.mode === 'racing' || state.mode === 'celebrate') {
    stepRace(dt);
  }
  // Particles always drift and fade (also behind menus).
  for (const p of state.particles) {
    p.life -= dt; p.x += p.vx * dt; p.y += p.vy * dt;
    p.vx *= Math.pow(0.25, dt); p.vy *= Math.pow(0.25, dt);
  }
  state.particles = state.particles.filter((p) => p.life > 0);
  updateCamera(dt);
  setEngine(state.karts[0].speed / 640, state.mode === 'racing' || state.mode === 'countdown');

  ctx.save();
  if (state.shake > 0) {
    ctx.translate((Math.random() - 0.5) * state.shake, (Math.random() - 0.5) * state.shake);
    state.shake = Math.max(0, state.shake - dt * 26);
  }
  drawWorld(ctx, state);
  ctx.restore();
  if (state.mode === 'menu') drawMenu(ctx, state);
  else {
    drawHud(ctx, state);
    if (state.mode === 'countdown') drawCountdown(ctx, state);
    if (state.mode === 'paused') drawPause(ctx);
    if (state.mode === 'results') drawResults(ctx, state);
  }
  endFrame();
  requestAnimationFrame(frame);
}

installInput(canvas, initAudio);
resetRace();
const shot = new URLSearchParams(location.search).get('shot');
if (shot) applyShot(state, shot);
requestAnimationFrame(frame);
