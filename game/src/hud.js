// hud.js — race HUD (lap counter, position, timer, standings, minimap, item
// slot, speedometer), countdown, menu, pause and the finish podium panel.

import { CENTRE, WORLD } from './track.js';
import { ITEMS } from './items.js';

export const BUTTONS = {
  start: { x: 850, y: 470, w: 330, h: 72, label: '🏁  START RACE' },
  laps: { x: 850, y: 348, w: 330, h: 52 },
  difficulty: { x: 850, y: 410, w: 330, h: 52 },
  again: { x: 490, y: 566, w: 300, h: 62, label: '↻  RACE AGAIN' },
};

export function fmtTime(sec) {
  if (!isFinite(sec) || sec < 0) return '--:--.-';
  const m = Math.floor(sec / 60), s = sec - m * 60;
  return `${m}:${s.toFixed(1).padStart(4, '0')}`;
}

function panel(ctx, x, y, w, h, alpha = 0.78) {
  ctx.fillStyle = `rgba(15,23,40,${alpha})`;
  ctx.beginPath(); ctx.roundRect(x, y, w, h, 16); ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,.22)'; ctx.lineWidth = 2; ctx.stroke();
}

function text(ctx, str, x, y, size, colour = '#fff', align = 'left', weight = 800) {
  ctx.fillStyle = colour; ctx.font = `${weight} ${size}px system-ui, sans-serif`;
  ctx.textAlign = align; ctx.textBaseline = 'middle';
  ctx.fillText(str, x, y);
}

const ordinal = (n) => n + (['th', 'st', 'nd', 'rd'][n] || 'th');

export function drawHud(ctx, state) {
  const p = state.karts[0];
  // Lap counter + race clock, top-left.
  panel(ctx, 18, 16, 252, 92);
  text(ctx, 'LAP', 38, 44, 19, '#9fd8ff');
  text(ctx, `${Math.min(p.lap, state.lapCount)} / ${state.lapCount}`, 38, 80, 42, '#ffffff');
  text(ctx, fmtTime(state.raceTime), 262, 80, 25, '#ffd23f', 'right');
  if (state.lastLap) text(ctx, `last ${fmtTime(state.lastLap)}`, 262, 44, 16, '#cfe6ff', 'right', 600);

  // Big position, top-centre.
  panel(ctx, 556, 16, 168, 92);
  text(ctx, ordinal(p.place), 640, 56, 52, p.place === 1 ? '#ffd23f' : '#ffffff', 'center', 900);
  text(ctx, `of ${state.karts.length}`, 640, 92, 16, '#9fd8ff', 'center', 600);

  drawMinimap(ctx, state);
  drawStandings(ctx, state);

  // Item slot, bottom-left.
  panel(ctx, 18, 566, 252, 136);
  text(ctx, 'ITEM', 38, 592, 16, '#9fd8ff');
  if (p.item) {
    const item = ITEMS[p.item];
    ctx.fillStyle = item.colour;
    ctx.beginPath(); ctx.roundRect(38, 610, 72, 72, 14); ctx.fill();
    ctx.font = '44px system-ui'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(item.icon, 74, 648);
    text(ctx, item.label, 124, 632, 21, '#fff');
    text(ctx, item.blurb, 124, 660, 15, '#cfe6ff', 'left', 600);
  } else {
    ctx.strokeStyle = 'rgba(255,255,255,.35)'; ctx.lineWidth = 3; ctx.setLineDash([8, 7]);
    ctx.beginPath(); ctx.roundRect(38, 610, 72, 72, 14); ctx.stroke(); ctx.setLineDash([]);
    text(ctx, 'Grab a ?', 124, 632, 21, '#cfe6ff');
    text(ctx, 'box on track', 124, 660, 15, '#8fb6d9', 'left', 600);
  }
  if (p.shield > 0) text(ctx, '🫧 shield up', 262, 592, 15, '#8fe3ff', 'right', 700);

  drawSpeedometer(ctx, p);

  // Drift charge bar above the speedometer.
  if (p.drift > 0) {
    panel(ctx, 1010, 522, 252, 34, 0.7);
    const ratio = Math.min(1, p.drift / 0.55);
    ctx.fillStyle = ratio >= 1 ? '#ffd23f' : '#57c8ff';
    ctx.beginPath(); ctx.roundRect(1020, 531, 232 * ratio, 16, 8); ctx.fill();
    text(ctx, ratio >= 1 ? 'MINI-TURBO READY!' : 'DRIFT…', 1136, 539, 14, '#10203a', 'center', 900);
  }

  if (state.toast && state.toast.until > state.time) {
    const msg = state.toast.text;
    ctx.font = '900 34px system-ui, sans-serif';
    const w = ctx.measureText(msg).width + 56;
    panel(ctx, 640 - w / 2, 128, w, 58, 0.85);
    text(ctx, msg, 640, 158, 34, state.toast.colour || '#ffd23f', 'center', 900);
  }
  text(ctx, 'WASD drive · SHIFT drift · SPACE item · P pause', 640, 700, 16,
    'rgba(255,255,255,.85)', 'center', 600);
}

function drawMinimap(ctx, state) {
  const x = 1032, y = 16, w = 230, h = 162;
  panel(ctx, x, y, w, h, 0.72);
  const sx = (v) => x + 14 + (v / WORLD.w) * (w - 28);
  const sy = (v) => y + 12 + (v / WORLD.h) * (h - 24);
  ctx.beginPath();
  CENTRE.line.forEach((pt, i) => i === 0 ? ctx.moveTo(sx(pt.x), sy(pt.y)) : ctx.lineTo(sx(pt.x), sy(pt.y)));
  ctx.closePath();
  ctx.strokeStyle = 'rgba(255,255,255,.9)'; ctx.lineWidth = 7; ctx.lineJoin = 'round'; ctx.stroke();
  ctx.strokeStyle = '#3d4453'; ctx.lineWidth = 4; ctx.stroke();
  for (const k of state.karts) {
    ctx.fillStyle = k.body; ctx.strokeStyle = k.isPlayer ? '#ffd23f' : '#10203a';
    ctx.lineWidth = k.isPlayer ? 3 : 1.5;
    ctx.beginPath(); ctx.arc(sx(k.x), sy(k.y), k.isPlayer ? 7 : 5, 0, 7); ctx.fill(); ctx.stroke();
  }
  text(ctx, 'SUNSPILL CIRCUIT', x + w / 2, y + h - 12, 12, '#9fd8ff', 'center', 700);
}

function drawStandings(ctx, state) {
  const x = 18, y = 122, w = 252;
  panel(ctx, x, y, w, 8 + state.standings.length * 27, 0.66);
  state.standings.forEach((k, i) => {
    const ry = y + 22 + i * 27;
    if (k.isPlayer) {
      ctx.fillStyle = 'rgba(255,210,63,.22)';
      ctx.beginPath(); ctx.roundRect(x + 7, ry - 12, w - 14, 24, 8); ctx.fill();
    }
    text(ctx, `${i + 1}`, x + 24, ry, 16, '#9fd8ff', 'center', 900);
    ctx.fillStyle = k.body;
    ctx.beginPath(); ctx.roundRect(x + 42, ry - 8, 22, 16, 5); ctx.fill();
    text(ctx, k.name, x + 74, ry, 16, k.isPlayer ? '#ffd23f' : '#fff');
    const gap = k.finished ? fmtTime(k.finishTime)
      : i === 0 ? '—' : `+${((state.standings[0].progress - k.progress) * 0.021).toFixed(1)}s`;
    text(ctx, gap, x + w - 14, ry, 14, '#cfe6ff', 'right', 600);
  });
}

function drawSpeedometer(ctx, p) {
  const cx = 1136, cy = 636, r = 76;
  panel(ctx, 1010, 566, 252, 136);
  ctx.strokeStyle = 'rgba(255,255,255,.25)'; ctx.lineWidth = 13; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.arc(cx, cy + 22, r - 18, Math.PI * 0.95, Math.PI * 2.05); ctx.stroke();
  const ratio = Math.min(1, Math.abs(p.speed) / 640);
  ctx.strokeStyle = p.boost > 0 ? '#ff8a3d' : '#57c8ff';
  ctx.beginPath(); ctx.arc(cx, cy + 22, r - 18, Math.PI * 0.95, Math.PI * (0.95 + 1.1 * ratio)); ctx.stroke();
  text(ctx, String(Math.round(Math.abs(p.speed) * 0.28)), cx, cy + 8, 44, '#fff', 'center', 900);
  text(ctx, 'km/h', cx, cy + 40, 15, '#9fd8ff', 'center', 600);
  if (p.offroad) text(ctx, 'OFF-ROAD!', cx, 590, 16, '#ffb347', 'center', 900);
  else if (p.boost > 0) text(ctx, 'BOOST!', cx, 590, 16, '#ff8a3d', 'center', 900);
}

export function drawCountdown(ctx, state) {
  const n = Math.ceil(state.countdown);
  const label = state.countdown <= 0 ? 'GO!' : String(n);
  ctx.fillStyle = 'rgba(10,16,30,.28)'; ctx.fillRect(0, 0, 1280, 720);
  ctx.save(); ctx.translate(640, 300);
  const scale = 1 + (state.countdown % 1) * 0.25;
  ctx.scale(scale, scale);
  ctx.font = '900 150px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.lineWidth = 18; ctx.strokeStyle = '#24365e';
  ctx.strokeText(label, 0, 0);
  ctx.fillStyle = label === 'GO!' ? '#5ee06e' : '#ffd23f';
  ctx.fillText(label, 0, 0);
  ctx.restore();
  // Start lights.
  for (let i = 0; i < 3; i++) {
    ctx.fillStyle = state.countdown <= 0 ? '#5ee06e' : (3 - n >= i ? '#ff5347' : 'rgba(255,255,255,.25)');
    ctx.strokeStyle = '#10203a'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.arc(580 + i * 60, 150, 24, 0, 7); ctx.fill(); ctx.stroke();
  }
}

function button(ctx, b, label, active = false) {
  ctx.fillStyle = active ? '#ffd23f' : 'rgba(255,255,255,.94)';
  ctx.beginPath(); ctx.roundRect(b.x, b.y, b.w, b.h, 16); ctx.fill();
  ctx.strokeStyle = '#24365e'; ctx.lineWidth = 3; ctx.stroke();
  text(ctx, label, b.x + b.w / 2, b.y + b.h / 2 + 1, 24, '#16263f', 'center', 900);
}

export function drawMenu(ctx, state) {
  ctx.fillStyle = 'rgba(10,18,36,.34)'; ctx.fillRect(0, 0, 1280, 720);
  panel(ctx, 44, 44, 760, 250, 0.88);
  text(ctx, 'SUNSPILL', 84, 118, 76, '#ffd23f', 'left', 900);
  text(ctx, 'GRAND PRIX', 84, 188, 76, '#ffffff', 'left', 900);
  text(ctx, '8 karts · item boxes · drift mini-turbos · one sneaky shortcut', 84, 248, 22, '#cfe6ff', 'left', 600);
  panel(ctx, 44, 322, 760, 354, 0.88);
  text(ctx, 'HOW TO RACE', 84, 362, 24, '#9fd8ff', 'left', 900);
  const lines = [
    ['W A S D / ←↑↓→', 'drive, brake & reverse'],
    ['SHIFT + steer', 'drift — release for a mini-turbo'],
    ['SPACE', 'use item: 🔥 boost · 🫧 shield · 🪨 pebble · 🍯 honey'],
    ['? boxes', 'pick up items — trailing racers draw stronger ones'],
    ['Orange pads', 'boost chevrons on the racing line'],
    ['Dirt cut NE', 'the shortcut: shorter, slower, worth it'],
    ['P pause · R restart · M mute', 'cross the finish first!'],
  ];
  lines.forEach(([key, desc], i) => {
    text(ctx, key, 84, 404 + i * 38, 19, '#ffd23f');
    text(ctx, desc, 372, 404 + i * 38, 19, '#ffffff', 'left', 600);
  });
  button(ctx, BUTTONS.laps, `LAPS: ${state.lapCount}  (click to change)`);
  button(ctx, BUTTONS.difficulty, `RIVALS: ${state.difficultyLabel}  (click)`);
  button(ctx, BUTTONS.start, BUTTONS.start.label, true);
  text(ctx, 'or press ENTER', 1015, 566, 17, '#ffffff', 'center', 600);
  if (state.bestTime) text(ctx, `best race ${fmtTime(state.bestTime)}`, 1015, 600, 17, '#ffd23f', 'center', 700);
}

export function drawPause(ctx) {
  ctx.fillStyle = 'rgba(10,16,30,.55)'; ctx.fillRect(0, 0, 1280, 720);
  panel(ctx, 440, 250, 400, 220, 0.92);
  text(ctx, '⏸ PAUSED', 640, 312, 46, '#fff', 'center', 900);
  text(ctx, 'P resume · R restart · ESC menu', 640, 372, 20, '#cfe6ff', 'center', 600);
}

export function drawResults(ctx, state) {
  const p = state.karts[0];
  ctx.fillStyle = 'rgba(10,16,30,.42)'; ctx.fillRect(0, 0, 1280, 720);
  panel(ctx, 340, 52, 600, 490, 0.94);
  text(ctx, p.place === 1 ? '🏆 YOU WIN!' : `🏁 FINISHED ${ordinal(p.place).toUpperCase()}`, 640, 104, 46,
    p.place === 1 ? '#ffd23f' : '#ffffff', 'center', 900);
  text(ctx, `your time ${fmtTime(p.finishTime)} · best lap ${fmtTime(state.bestLap)}`, 640, 146, 20, '#cfe6ff', 'center', 600);
  state.standings.forEach((k, i) => {
    const ry = 192 + i * 42;
    if (k.isPlayer) {
      ctx.fillStyle = 'rgba(255,210,63,.24)';
      ctx.beginPath(); ctx.roundRect(372, ry - 18, 536, 37, 10); ctx.fill();
    }
    text(ctx, `${i + 1}`, 404, ry, 22, '#9fd8ff', 'center', 900);
    ctx.fillStyle = k.body;
    ctx.beginPath(); ctx.roundRect(432, ry - 12, 34, 24, 7); ctx.fill();
    text(ctx, k.name, 482, ry, 22, k.isPlayer ? '#ffd23f' : '#fff');
    text(ctx, k.finished ? fmtTime(k.finishTime) : `+${((state.standings[0].progress - k.progress) * 0.021).toFixed(1)}s`,
      896, ry, 19, '#cfe6ff', 'right', 600);
  });
  button(ctx, BUTTONS.again, BUTTONS.again.label, true);
  text(ctx, 'or press ENTER · ESC for menu', 640, 656, 17, '#ffffff', 'center', 600);
}
