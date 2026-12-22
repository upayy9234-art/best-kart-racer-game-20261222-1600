// Sunspill Grand Prix — HUD, menu and podium.
// Everything a driver needs at a glance: big position, lap counter,
// race timer, live standings with gaps, minimap, speedometer, item
// slot, drift charge and toasts. Menu buttons are plain rectangles the
// main loop hit-tests against mouse clicks.

import { SAMPLES, WORLD, SHORTCUT } from './track.js';
import { ITEMS } from './items.js';

export function fmtTime(sec) {
  if (!isFinite(sec) || sec < 0) sec = 0;
  const m = Math.floor(sec / 60), s = sec - m * 60;
  return `${m}:${s.toFixed(1).padStart(4, '0')}`;
}

export function ordinal(n) {
  return ['1st', '2nd', '3rd', '4th', '5th', '6th', '7th', '8th'][n - 1] || `${n}th`;
}

function panel(ctx, x, y, w, h, r = 14) {
  ctx.fillStyle = 'rgba(20,28,24,0.72)';
  ctx.beginPath(); ctx.roundRect(x, y, w, h, r); ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.22)';
  ctx.lineWidth = 1.5; ctx.stroke();
}

function text(ctx, str, x, y, size, color = '#ffffff', align = 'left', weight = 'bold') {
  ctx.fillStyle = color;
  ctx.font = `${weight} ${size}px system-ui, sans-serif`;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillText(str, x, y);
}

export function drawHud(ctx, state) {
  const player = state.karts[0];
  const sorted = state.standings;

  // Position + lap, top-left.
  panel(ctx, 18, 16, 196, 104);
  text(ctx, ordinal(player.position), 36, 58, 54, '#ffd166');
  text(ctx, `of ${state.karts.length}`, 132, 74, 18, '#ced4da');
  const lapShown = Math.min(player.lap, state.laps);
  text(ctx, `LAP ${lapShown}/${state.laps}`, 36, 100, 21, '#ffffff');

  // Timer + last lap, top-centre.
  panel(ctx, 520, 16, 240, 64);
  text(ctx, fmtTime(state.raceTime), 640, 40, 30, '#ffffff', 'center');
  text(ctx, state.lastLap ? `last lap ${fmtTime(state.lastLap)}` : 'race time',
       640, 66, 14, '#adb5bd', 'center', 'normal');

  // Standings with gaps, top-right.
  panel(ctx, 1046, 16, 216, 30 + sorted.length * 25);
  text(ctx, 'STANDINGS', 1062, 34, 14, '#ffd166');
  sorted.forEach((k, i) => {
    const y = 60 + i * 25;
    if (k.isPlayer) {
      ctx.fillStyle = 'rgba(255,209,102,0.22)';
      ctx.beginPath(); ctx.roundRect(1054, y - 11, 200, 22, 6); ctx.fill();
    }
    ctx.fillStyle = k.color;
    ctx.beginPath(); ctx.arc(1070, y, 7, 0, Math.PI * 2); ctx.fill();
    text(ctx, `${i + 1}. ${k.name}`, 1084, y, 15, k.isPlayer ? '#ffd166' : '#f1faee');
    let gap = '';
    if (k.finished) gap = fmtTime(k.finishTime);
    else if (i > 0) {
      const metres = Math.max(0, (sorted[0].progress - k.progress) / 9);
      gap = `+${metres.toFixed(0)}m`;
    }
    text(ctx, gap, 1248, y, 13, '#adb5bd', 'right', 'normal');
  });

  drawMinimap(ctx, state);
  drawSpeedo(ctx, player);
  drawItemSlot(ctx, player, state.time);
  drawDriftBar(ctx, player);

  // Toast (lap calls, wrong way, item names).
  if (state.toast && state.toast.until > state.time) {
    const remain = state.toast.until - state.time;
    ctx.globalAlpha = Math.min(1, remain / 0.35);
    panel(ctx, 440, 104, 400, 52, 26);
    text(ctx, state.toast.msg, 640, 131, 25,
         state.toast.color || '#ffffff', 'center');
    ctx.globalAlpha = 1;
  }
  if (player.wrongWay > 0.45) {
    const blink = Math.sin(state.time * 9) > 0;
    if (blink) text(ctx, '⚠ WRONG WAY ⚠', 640, 196, 34, '#ff595e', 'center');
  }
  if (state.muted) text(ctx, '🔇 muted (M)', 36, 692, 15, '#ced4da');
}

function drawMinimap(ctx, state) {
  const x = 18, y = 470, w = 212, h = 150;
  panel(ctx, x, y, w, h);
  const sx = (w - 24) / WORLD.w, sy = (h - 24) / WORLD.h;
  const px = (wx) => x + 12 + wx * sx, py = (wy) => y + 12 + wy * sy;
  // Dirt shortcut first, then the asphalt loop.
  ctx.strokeStyle = '#c9a06b'; ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(px(SHORTCUT.ax), py(SHORTCUT.ay));
  ctx.lineTo(px(SHORTCUT.bx), py(SHORTCUT.by));
  ctx.stroke();
  ctx.strokeStyle = '#e9ecef'; ctx.lineWidth = 5; ctx.lineJoin = 'round';
  ctx.beginPath();
  SAMPLES.forEach((s, i) => {
    if (i % 6) return;
    if (i === 0) ctx.moveTo(px(s.x), py(s.y)); else ctx.lineTo(px(s.x), py(s.y));
  });
  ctx.closePath(); ctx.stroke();
  for (const k of state.karts) {
    ctx.fillStyle = k.color;
    ctx.strokeStyle = k.isPlayer ? '#ffffff' : 'rgba(0,0,0,0.5)';
    ctx.lineWidth = k.isPlayer ? 2.4 : 1;
    ctx.beginPath();
    ctx.arc(px(k.x), py(k.y), k.isPlayer ? 6 : 4.4, 0, Math.PI * 2);
    ctx.fill(); ctx.stroke();
  }
}

function drawSpeedo(ctx, player) {
  const cx = 1176, cy = 616, r = 74;
  panel(ctx, cx - r - 14, cy - r - 14, (r + 14) * 2, (r + 14) * 2, 24);
  const kmh = Math.abs(player.speed) * 0.36;
  const frac = Math.min(1, kmh / 220);
  ctx.strokeStyle = 'rgba(255,255,255,0.18)';
  ctx.lineWidth = 11; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.arc(cx, cy, r - 12, Math.PI * 0.78, Math.PI * 2.22); ctx.stroke();
  ctx.strokeStyle = player.boost > 0 ? '#f4845f' : '#ffd166';
  ctx.beginPath();
  ctx.arc(cx, cy, r - 12, Math.PI * 0.78, Math.PI * (0.78 + 1.44 * frac));
  ctx.stroke();
  text(ctx, `${Math.round(kmh)}`, cx, cy - 8, 40, '#ffffff', 'center');
  text(ctx, 'km/h', cx, cy + 24, 15, '#adb5bd', 'center', 'normal');
  if (player.boost > 0) text(ctx, 'BOOST!', cx, cy + 48, 16, '#f4845f', 'center');
}

function drawItemSlot(ctx, player, time) {
  const x = 518, y = 612, s = 88;
  panel(ctx, x, y, s + 156, s, 16);
  ctx.strokeStyle = player.item ? '#ffd166' : 'rgba(255,255,255,0.3)';
  ctx.lineWidth = 3;
  ctx.beginPath(); ctx.roundRect(x + 10, y + 10, s - 20, s - 20, 12); ctx.stroke();
  if (player.item) {
    const item = ITEMS[player.item];
    const pulse = 1 + Math.sin(time * 5) * 0.05;
    ctx.save();
    ctx.translate(x + s / 2, y + s / 2);
    ctx.scale(pulse, pulse);
    text(ctx, item.icon, 0, 2, 42, '#ffffff', 'center');
    ctx.restore();
    text(ctx, item.name, x + s + 6, y + 34, 17, '#ffffff');
    text(ctx, 'SPACE / click', x + s + 6, y + 58, 13, '#adb5bd', 'left', 'normal');
  } else {
    text(ctx, '?', x + s / 2, y + s / 2 + 2, 38, 'rgba(255,255,255,0.35)', 'center');
    text(ctx, 'grab a ? box', x + s + 6, y + 44, 15, '#adb5bd', 'left', 'normal');
  }
}

function drawDriftBar(ctx, player) {
  if (!player.drifting && player.driftCharge <= 0) return;
  const x = 490, y = 576, w = 300;
  panel(ctx, x - 10, y - 16, w + 20, 34, 17);
  const frac = Math.min(1, player.driftCharge / 0.85);
  ctx.fillStyle = 'rgba(255,255,255,0.16)';
  ctx.beginPath(); ctx.roundRect(x, y - 7, w, 14, 7); ctx.fill();
  ctx.fillStyle = frac >= 1 ? '#f4845f' : frac > 0.47 ? '#ffd166' : '#4cc9f0';
  if (frac > 0) {
    ctx.beginPath(); ctx.roundRect(x, y - 7, Math.max(14, w * frac), 14, 7); ctx.fill();
  }
  text(ctx, frac >= 1 ? 'MINI-TURBO READY — release Shift!' : 'drifting…',
       640, y, 14, '#212529', 'center');
}

// --- Menu -----------------------------------------------------------------
// Buttons are returned so main can hit-test; drawing highlights hover.
export function menuButtons(state) {
  const btns = [];
  [2, 3, 5].forEach((laps, i) => btns.push({
    id: `laps${laps}`, label: `${laps} laps`, x: 430 + i * 150, y: 392, w: 132, h: 52,
    active: state.laps === laps,
  }));
  [['rookie', 'Rookie'], ['club', 'Club'], ['pro', 'Pro']].forEach(([id, label], i) =>
    btns.push({
      id: `diff-${id}`, label, x: 430 + i * 150, y: 478, w: 132, h: 52,
      active: state.difficulty === id,
    }));
  btns.push({ id: 'start', label: '🏁  START RACE', x: 500, y: 548, w: 280, h: 66, primary: true });
  return btns;
}

export function drawMenu(ctx, state, mouse) {
  // Sun-washed title card over the live circuit backdrop.
  ctx.fillStyle = 'rgba(16,36,24,0.55)';
  ctx.fillRect(0, 0, 1280, 720);
  panel(ctx, 330, 92, 620, 548, 28);
  text(ctx, '☀ SUNSPILL', 640, 168, 64, '#ffd166', 'center');
  text(ctx, 'GRAND PRIX', 640, 228, 64, '#ffffff', 'center');
  text(ctx, '8 karts · drift mini-turbos · item boxes · dirt shortcut',
       640, 276, 18, '#ced4da', 'center', 'normal');
  text(ctx, 'WASD / arrows drive · Shift drift · Space item · P pause',
       640, 306, 16, '#adb5bd', 'center', 'normal');
  text(ctx, 'Race length', 640, 362, 17, '#ffd166', 'center');
  text(ctx, 'Rival pace', 640, 462, 17, '#ffd166', 'center');

  for (const b of menuButtons(state)) {
    const hover = mouse.x >= b.x && mouse.x <= b.x + b.w &&
                  mouse.y >= b.y && mouse.y <= b.y + b.h;
    ctx.fillStyle = b.primary ? (hover ? '#ffb703' : '#ffd166')
      : b.active ? '#2d6a4f' : hover ? 'rgba(255,255,255,0.22)' : 'rgba(255,255,255,0.10)';
    ctx.beginPath(); ctx.roundRect(b.x, b.y, b.w, b.h, 14); ctx.fill();
    ctx.strokeStyle = b.active || b.primary ? '#ffd166' : 'rgba(255,255,255,0.35)';
    ctx.lineWidth = 2; ctx.stroke();
    text(ctx, b.label, b.x + b.w / 2, b.y + b.h / 2 + 1,
         b.primary ? 25 : 19, b.primary ? '#5f4300' : '#ffffff', 'center');
  }
  text(ctx, 'Tip: hold Shift through a corner, release for a mini-turbo.',
       640, 652, 15, '#adb5bd', 'center', 'normal');
}

export function drawCountdown(ctx, state) {
  const n = Math.ceil(state.countdown);
  panel(ctx, 540, 210, 200, 150, 24);
  // Start lights.
  for (let i = 0; i < 3; i++) {
    ctx.fillStyle = state.countdown > 0 && n <= 3 - i ? '#e63946' : 'rgba(255,255,255,0.2)';
    if (state.countdown <= 0) ctx.fillStyle = '#06d6a0';
    ctx.beginPath(); ctx.arc(590 + i * 50, 252, 17, 0, Math.PI * 2); ctx.fill();
  }
  text(ctx, state.countdown > 0 ? `${n}` : 'GO!', 640, 322, 56,
       state.countdown > 0 ? '#ffffff' : '#06d6a0', 'center');
}

export function drawPause(ctx) {
  ctx.fillStyle = 'rgba(10,18,14,0.6)';
  ctx.fillRect(0, 0, 1280, 720);
  panel(ctx, 440, 260, 400, 200, 24);
  text(ctx, '⏸ PAUSED', 640, 322, 42, '#ffffff', 'center');
  text(ctx, 'P / Esc resume · R restart · M mute', 640, 376, 17, '#ced4da', 'center', 'normal');
  text(ctx, 'WASD drive · Shift drift · Space item', 640, 406, 15, '#adb5bd', 'center', 'normal');
}

// --- Podium ---------------------------------------------------------------
export function drawPodium(ctx, state, mouse) {
  ctx.fillStyle = 'rgba(16,36,24,0.62)';
  ctx.fillRect(0, 0, 1280, 720);
  panel(ctx, 340, 66, 600, 588, 28);
  const player = state.karts[0];
  text(ctx, player.position === 1 ? '🏆 YOU WIN!' : `🏁 ${ordinal(player.position)} place`,
       640, 122, 46, '#ffd166', 'center');
  text(ctx, `${state.laps} laps · ${state.difficulty} pace · your time ${fmtTime(player.finishTime || state.raceTime)}`,
       640, 162, 16, '#ced4da', 'center', 'normal');

  // Podium blocks for the top three.
  const top = state.standings.slice(0, 3);
  const blocks = [
    { k: top[1], x: 452, h: 74, label: '2' },
    { k: top[0], x: 590, h: 116, label: '1' },
    { k: top[2], x: 728, h: 48, label: '3' },
  ];
  for (const b of blocks) {
    if (!b.k) continue;
    const base = 372;
    ctx.fillStyle = b.label === '1' ? '#ffd166' : b.label === '2' ? '#ced4da' : '#e0a458';
    ctx.beginPath(); ctx.roundRect(b.x, base - b.h, 118, b.h, 8); ctx.fill();
    text(ctx, b.label, b.x + 59, base - b.h / 2, 40, 'rgba(0,0,0,0.55)', 'center');
    ctx.fillStyle = b.k.color;
    ctx.beginPath(); ctx.arc(b.x + 59, base - b.h - 34, 21, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 3; ctx.stroke();
    text(ctx, b.k.name, b.x + 59, base - b.h - 70, 19,
         b.k.isPlayer ? '#ffd166' : '#ffffff', 'center');
  }

  // Full classification.
  state.standings.forEach((k, i) => {
    const y = 404 + i * 27;
    if (k.isPlayer) {
      ctx.fillStyle = 'rgba(255,209,102,0.2)';
      ctx.beginPath(); ctx.roundRect(420, y - 12, 440, 24, 7); ctx.fill();
    }
    ctx.fillStyle = k.color;
    ctx.beginPath(); ctx.arc(448, y, 7, 0, Math.PI * 2); ctx.fill();
    text(ctx, `${i + 1}. ${k.name}`, 464, y, 16, k.isPlayer ? '#ffd166' : '#f1faee');
    text(ctx, k.finished ? fmtTime(k.finishTime) : 'DNF', 838, y, 15, '#adb5bd', 'right', 'normal');
  });

  const btn = { id: 'again', x: 500, y: 626, w: 280, h: 0 }; // drawn below panel edge
  void btn; void mouse;
  text(ctx, 'Press Enter or click to race again · Esc for menu',
       640, 640, 16, '#ced4da', 'center', 'normal');
}
