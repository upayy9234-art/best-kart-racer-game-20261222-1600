// Sunspill Grand Prix — screenshot staging.
// `?shot=grid|race|drift|finish` poses a deterministic scene (used for the
// dossier screenshots) by driving the real simulation with AI control for
// every kart, player included, then freezing on a composed frame. Normal
// play never touches this module's staging path.

import { pointAt, TRACK_LENGTH } from './track.js';
import { rankKarts } from './karts.js';

// Run `seconds` of simulated racing with the supplied stepper.
function simulate(state, stepRace, seconds) {
  const dt = 1 / 60;
  for (let t = 0; t < seconds; t += dt) stepRace(dt, true);
}

export function stageShot(state, stepRace, startRace, name) {
  if (!name) return false;
  startRace();
  state.mode = 'race';
  state.countdown = 0;

  if (name === 'grid') {
    // On the grid, lights about to go: karts placed, HUD at lap 1/3,
    // camera framing the pack, item row visible up the road.
    state.raceTime = 0;
    state.toast = { msg: 'On your marks…', until: 9999, color: '#ffd166' };
    return true;
  }
  if (name === 'race') {
    simulate(state, stepRace, 26);
    // Hand the player a chilli and fire it for the boost flames.
    const player = state.karts[0];
    player.item = 'chilli';
    state.toast = { msg: 'Turbo Chilli!', until: 9999, color: '#ffd166' };
    return true;
  }
  if (name === 'drift') {
    simulate(state, stepRace, 41);
    const player = state.karts[0];
    player.drifting = true;
    player.driftCharge = 0.95;
    player.shield = Math.max(player.shield, 4);
    player.item = 'shield';
    state.toast = { msg: 'Mini-turbo ready!', until: 9999, color: '#f4845f' };
    return true;
  }
  if (name === 'finish') {
    // Fast-forward most of the race, then pose the player crossing the
    // line first with confetti already in the air.
    simulate(state, stepRace, 20);
    const player = state.karts[0];
    const total = TRACK_LENGTH * state.laps;
    player.progress = total - 6;
    const p = pointAt(-6, 0);
    player.x = p.x; player.y = p.y; player.angle = p.angle;
    player.vx = Math.cos(p.angle) * 420;
    player.vy = Math.sin(p.angle) * 420;
    player.lap = state.laps;
    player.boost = 1.2;
    state.karts.slice(1).forEach((k, i) => {
      const back = 240 + i * 150;
      k.progress = total - back;
      const rp = pointAt(-back, i % 2 ? 40 : -40);
      k.x = rp.x; k.y = rp.y; k.angle = rp.angle;
      k.vx = Math.cos(rp.angle) * 380;
      k.vy = Math.sin(rp.angle) * 380;
      k.lap = state.laps;
    });
    state.standings = rankKarts(state.karts);
    state.raceTime = 118.4;
    state.lastLap = 39.2;
    state.confettiBurst(player.x, player.y);
    state.toast = { msg: '🏁 Finish — 1st!', until: 9999, color: '#ffd166' };
    return true;
  }
  return false;
}

export function shotName() {
  try {
    return new URLSearchParams(window.location.search).get('shot');
  } catch {
    return null;
  }
}
