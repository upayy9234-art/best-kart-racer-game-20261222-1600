// Sunspill Grand Prix — game state machine and main loop.
// Modes: menu → countdown → race → podium, with pause over the race.
// The player is Pip (slot 4 on the grid, third row); seven named rivals
// run the AI in karts.js. Items, pads, laps, toasts, confetti and the
// camera all live here; drawing is render.js + hud.js.

import { TRACK_LENGTH, itemBoxSpots, BOOST_PADS } from './track.js';
import {
  RACERS, makeKart, placeGrid, stepKart, aiControl, aiPace,
  releaseDrift, collideKarts, rankKarts,
} from './karts.js';
import {
  useItem, stepProjectiles, stepSlicks, stepBoxes, stepPads, ITEMS,
} from './items.js';
import { drawWorld } from './render.js';
import {
  drawHud, drawMenu, drawCountdown, drawPause, drawPodium,
  menuButtons, ordinal,
} from './hud.js';
import { Input } from './input.js';
import { SoundBank } from './audio.js';
import { stageShot, shotName } from './shots.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const input = new Input(canvas);
const sound = new SoundBank();
document.getElementById('fallback')?.remove();

// Grid order: rivals fill the front rows, Pip starts seventh of eight
// (slot 6 in draw order below is re-sorted so karts[0] is the player).
const GRID_ORDER = [1, 2, 3, 4, 5, 6, 0, 7];
const karts = RACERS.map((def, i) => makeKart(def, i, i === 0));
const gridKarts = GRID_ORDER.map((i) => karts[i]);

const state = {
  mode: 'menu',           // menu | countdown | race | podium
  paused: false,
  laps: 3,
  difficulty: 'club',
  karts,
  standings: [...karts],
  boxes: itemBoxSpots(),
  projectiles: [],
  slicks: [],
  particles: [],
  time: 0,
  raceTime: 0,
  lastLap: 0,
  lapStart: 0,
  countdown: 0,
  toast: null,
  muted: false,
  cam: { x: 1280, y: 900 },
  confettiBurst(x, y) { burst(x, y, 90, true); },
};

function toast(msg, color = '#ffffff', secs = 2.2) {
  state.toast = { msg, color, until: state.time + secs };
}

function burst(x, y, count, confetti = false) {
  const colors = confetti
    ? ['#ef476f', '#ffd166', '#06d6a0', '#4cc9f0', '#c77dff', '#ffffff']
    : ['rgba(90,70,50,1)', 'rgba(200,190,170,1)'];
  for (let i = 0; i < count; i++) {
    const a = Math.random() * Math.PI * 2;
    const sp = confetti ? 60 + Math.random() * 260 : 20 + Math.random() * 70;
    state.particles.push({
      x, y,
      vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - (confetti ? 130 : 0),
      r: confetti ? 3 + Math.random() * 4 : 4 + Math.random() * 6,
      life: 0, maxLife: confetti ? 1.6 + Math.random() : 0.55,
      color: colors[i % colors.length], confetti,
    });
  }
}

function resetRace() {
  // placeGrid expects grid order; karts[0] stays the player afterwards.
  gridKarts.forEach((k, slot) => { k.slot = slot; });
  placeGrid(gridKarts);
  state.boxes = itemBoxSpots();
  state.projectiles = [];
  state.slicks = [];
  state.particles = [];
  state.raceTime = 0;
  state.lastLap = 0;
  state.lapStart = 0;
  state.toast = null;
  state.standings = rankKarts(karts);
  snapCamera();
}

function startRace() {
  resetRace();
  state.mode = 'countdown';
  state.countdown = 3.6;
  state.paused = false;
}

function snapCamera() {
  const p = karts[0];
  state.cam.x = p.x; state.cam.y = p.y;
}

function updateCamera(dt) {
  const p = karts[0];
  const lookX = p.x + p.vx * 0.34, lookY = p.y + p.vy * 0.34;
  const k = Math.min(1, dt * 4.2);
  state.cam.x += (lookX - state.cam.x) * k;
  state.cam.y += (lookY - state.cam.y) * k;
  state.cam.x = Math.max(620, Math.min(1980, state.cam.x));
  state.cam.y = Math.max(350, Math.min(1450, state.cam.y));
}

function handleEvents(events, autopilot) {
  const player = karts[0];
  for (const ev of events) {
    const mine = ev.kart === player;
    if (ev.type === 'pickup' && mine && !autopilot) {
      sound.pickup();
      toast(`${ITEMS[ev.item].icon} ${ITEMS[ev.item].name}`, '#ffd166', 1.6);
    } else if (ev.type === 'pad' && mine && !autopilot) sound.pad();
    else if (ev.type === 'spin') {
      burst(ev.kart.x, ev.kart.y, 16);
      if (mine && !autopilot) { sound.spin(); toast('💫 Spun out!', '#ff595e'); }
    } else if (ev.type === 'shieldpop' && mine && !autopilot) {
      sound.shieldPop(); toast('🫧 Shield popped!', '#4cc9f0');
    }
  }
}

function aiUseItems(dt, autopilot) {
  for (const k of karts) {
    if (!k.item || k.finished || k.spin > 0) continue;
    if (k.isPlayer && !autopilot) continue;
    k.ai.itemDelay -= dt;
    if (k.ai.itemDelay > 0) continue;
    const ev = useItem(k, state.projectiles, state.slicks);
    k.ai.itemDelay = 2.5 + Math.random() * 4;
    if (k.isPlayer && ev && !autopilot) sound.boost();
  }
}

// One fixed simulation step. `autopilot` drives the player with AI too
// (screenshot staging and the headless test hook).
function stepRace(dt, autopilot = false) {
  state.raceTime += dt;
  const player = karts[0];
  const events = [];

  for (const k of karts) {
    if (k.finished) {
      // Victory lap cruise: keep rolling gently so the podium scene lives.
      stepKart(k, aiControl(k, karts, dt, state.time), dt, 0.55);
      continue;
    }
    if (k.isPlayer && !autopilot) {
      const ctl = input.control();
      const wasDrifting = k.drifting;
      stepKart(k, ctl, dt, 1);
      if (wasDrifting && !ctl.drift) {
        const boost = releaseDrift(k);
        if (boost > 0) { sound.boost(); toast('🔥 Mini-turbo!', '#f4845f', 1.1); }
      }
    } else {
      const pace = k.isPlayer ? 1.0 : aiPace(k, player, state.difficulty);
      stepKart(k, aiControl(k, karts, dt, state.time), dt, pace);
    }
    // Dust while drifting or tearing up the grass.
    if ((k.drifting || (k.surface === 'grass' && Math.abs(k.speed) > 140)) &&
        Math.random() < 0.55) {
      state.particles.push({
        x: k.x - Math.cos(k.angle) * 20, y: k.y - Math.sin(k.angle) * 20,
        vx: -k.vx * 0.12, vy: -k.vy * 0.12,
        r: 5 + Math.random() * 5, life: 0, maxLife: 0.5,
        color: k.surface === 'dirt' ? 'rgba(176,137,84,1)' : 'rgba(210,205,190,1)',
      });
    }
  }

  collideKarts(karts);
  aiUseItems(dt, autopilot);
  stepBoxes(state.boxes, karts, dt, events);
  stepPads(BOOST_PADS, karts, events);
  stepProjectiles(state.projectiles, karts, dt, events);
  stepSlicks(state.slicks, karts, dt, events);
  handleEvents(events, autopilot);
  state.standings = rankKarts(karts);

  // Laps and finishes from integrated progress.
  for (const k of karts) {
    const lapNow = Math.floor(k.progress / TRACK_LENGTH) + 1;
    if (!k.finished && k.progress >= TRACK_LENGTH * state.laps) {
      k.finished = true;
      k.finishTime = state.raceTime;
      k.lap = state.laps;
      burst(k.x, k.y, k.isPlayer ? 110 : 40, true);
      if (k.isPlayer && !autopilot) {
        sound.fanfare();
        toast(`🏁 Finish — ${ordinal(k.position)}!`, '#ffd166', 4);
        state.finishAt = state.time + 2.6;
      }
    } else if (lapNow > k.lap && lapNow <= state.laps) {
      k.lap = lapNow;
      if (k.isPlayer && !autopilot) {
        state.lastLap = state.raceTime - state.lapStart;
        state.lapStart = state.raceTime;
        sound.lap();
        toast(lapNow === state.laps ? '🔔 Final lap!' : `Lap ${lapNow}/${state.laps}`,
              lapNow === state.laps ? '#ffd166' : '#ffffff');
      }
    }
  }
  if (player.lap === 1 && state.lapStart === 0 && player.progress > 0)
    state.lapStart = state.raceTime;

  // Player finishing (or everyone) moves to the podium shortly after.
  if (state.mode === 'race' && player.finished && state.finishAt &&
      state.time >= state.finishAt) {
    state.mode = 'podium';
    sound.engineOff();
  }
}

function stepParticles(dt) {
  for (let i = state.particles.length - 1; i >= 0; i--) {
    const p = state.particles[i];
    p.life += dt;
    p.x += p.vx * dt; p.y += p.vy * dt;
    if (p.confetti) { p.vy += 300 * dt; p.vx *= 0.99; }
    if (p.life >= p.maxLife) state.particles.splice(i, 1);
  }
}

function handleClicks() {
  const clicks = input.takeClicks();
  if (!clicks.length) return;
  sound.ensure();
  for (const c of clicks) {
    if (state.mode === 'menu') {
      for (const b of menuButtons(state)) {
        if (c.x < b.x || c.x > b.x + b.w || c.y < b.y || c.y > b.y + b.h) continue;
        if (b.id.startsWith('laps')) state.laps = Number(b.id.slice(4));
        else if (b.id.startsWith('diff-')) state.difficulty = b.id.slice(5);
        else if (b.id === 'start') startRace();
      }
    } else if (state.mode === 'race' && !state.paused) {
      usePlayerItem();
    } else if (state.mode === 'podium') {
      startRace();
    }
  }
}

function usePlayerItem() {
  const player = karts[0];
  const ev = useItem(player, state.projectiles, state.slicks);
  if (!ev) return;
  if (ev === 'boost') sound.boost();
  else if (ev === 'shieldup') sound.shieldUp();
  else if (ev === 'throw') sound.throwPebble();
  else if (ev === 'drop') sound.drop();
}

function handleKeys() {
  if (input.hit('m')) {
    sound.ensure();
    state.muted = sound.toggleMute();
  }
  if (state.mode === 'menu') {
    if (input.hit('enter', ' ')) { sound.ensure(); startRace(); }
    if (input.hit('2')) state.laps = 2;
    if (input.hit('3')) state.laps = 3;
    if (input.hit('5')) state.laps = 5;
  } else if (state.mode === 'race' || state.mode === 'countdown') {
    if (input.hit('p', 'escape')) {
      state.paused = !state.paused;
      if (state.paused) sound.engineOff();
    }
    if (input.hit('r')) startRace();
    if (!state.paused && state.mode === 'race' && input.itemPressed()) {
      sound.ensure();
      usePlayerItem();
    }
  } else if (state.mode === 'podium') {
    if (input.hit('enter', ' ')) startRace();
    if (input.hit('escape')) { state.mode = 'menu'; resetRace(); }
  }
  if (input.pressed.size) sound.ensure();
}

// Menu backdrop: slow orbit over the circuit with the grid parked.
function menuCamera(dt) {
  const t = state.time * 0.045;
  state.cam.x = 1300 + Math.cos(t) * 620;
  state.cam.y = 900 + Math.sin(t * 1.3) * 380;
  void dt;
}

let last = performance.now();
let accumulator = 0;
let lastCountBeep = 4;
const shot = shotName();
let staged = false;

function frame(now) {
  requestAnimationFrame(frame);
  let dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  state.time += dt;

  handleKeys();
  handleClicks();

  if (!staged) {
    staged = true;
    if (shot) {
      stageShot(state, stepRace, startRace, shot);
      snapCamera();
      // A staged frame is frozen: render once per frame without stepping,
      // so screenshots are composed exactly as posed.
      state.frozen = true;
    } else {
      resetRace();
    }
  }

  if (state.frozen) {
    drawWorld(ctx, state, state.cam);
    drawHud(ctx, state);
    input.endFrame();
    return;
  }

  if (state.mode === 'menu') {
    menuCamera(dt);
    stepParticles(dt);
  } else if (state.mode === 'countdown' && !state.paused) {
    state.countdown -= dt;
    const n = Math.ceil(state.countdown);
    if (n !== lastCountBeep && n >= 0 && n <= 3) {
      lastCountBeep = n;
      sound.countBeep(n === 0);
    }
    if (state.countdown <= -0.55) {
      state.mode = 'race';
      state.countdown = 0;
      lastCountBeep = 4;
      toast('GO! 🏁', '#06d6a0', 1.2);
    }
    updateCamera(dt);
    stepParticles(dt);
  } else if (state.mode === 'race' && !state.paused) {
    accumulator += dt;
    const step = 1 / 120;
    while (accumulator >= step) {
      stepRace(step);
      accumulator -= step;
    }
    updateCamera(dt);
    stepParticles(dt);
    const player = karts[0];
    sound.engine(player.speed / 620, player.boost > 0);
  } else if (state.mode === 'podium') {
    accumulator += dt;
    const step = 1 / 120;
    while (accumulator >= step) {
      stepRace(step, true);
      accumulator -= step;
    }
    updateCamera(dt);
    stepParticles(dt);
    if (Math.random() < 0.05) burst(karts[0].x, karts[0].y - 60, 14, true);
  }

  drawWorld(ctx, state, state.cam);
  if (state.mode === 'menu') drawMenu(ctx, state, input.mouse);
  else {
    drawHud(ctx, state);
    if (state.mode === 'countdown') drawCountdown(ctx, state);
    if (state.paused) drawPause(ctx);
    if (state.mode === 'podium') drawPodium(ctx, state, input.mouse);
  }
  input.endFrame();
}

// Headless test hook: lets a Node harness verify a full race finishes.
window.__sunspill = { state, stepRace, startRace, karts };
resetRace();
requestAnimationFrame(frame);
