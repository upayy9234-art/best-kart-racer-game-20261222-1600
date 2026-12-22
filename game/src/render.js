// render.js — all canvas drawing of the world: a pre-rendered Sunspill circuit
// (grass, pond, grandstand, kerbs, start line, dirt shortcut), then dynamic
// item boxes, boost pads, slicks, projectiles, particles and detailed karts.

import { WORLD, TRACK_WIDTH, CENTRE, START_INDEX, SHORTCUT, ITEM_ROWS, BOOST_PADS, TREES, POND, GRANDSTAND, sampleAt } from './track.js';
import { ITEMS } from './items.js';

let staticLayer = null;

function seededDots(n, seedStart) {
  let seed = seedStart; const out = [];
  const rnd = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
  for (let i = 0; i < n; i++) out.push([rnd() * WORLD.w, rnd() * WORLD.h, rnd()]);
  return out;
}

function traceCentreline(ctx) {
  ctx.beginPath();
  CENTRE.line.forEach((p, i) => i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y));
  ctx.closePath();
}

function strokeTrack(ctx, width, style, dash = null, dashOffset = 0) {
  traceCentreline(ctx);
  ctx.lineWidth = width; ctx.strokeStyle = style;
  ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  ctx.setLineDash(dash || []); ctx.lineDashOffset = dashOffset;
  ctx.stroke(); ctx.setLineDash([]);
}

function drawGrandstand(ctx) {
  const { x, y } = GRANDSTAND;
  ctx.save(); ctx.translate(x, y);
  ctx.fillStyle = 'rgba(0,0,0,.22)'; ctx.fillRect(-258, -38, 540, 128);
  ctx.fillStyle = '#f4ead8'; ctx.fillRect(-270, -52, 540, 128);
  for (let row = 0; row < 5; row++) {
    ctx.fillStyle = ['#d94f4f', '#e8b64c', '#4f83d9', '#53b06a', '#9b6bff'][row];
    ctx.fillRect(-258, -40 + row * 21, 516, 17);
    for (let i = 0; i < 64; i++) {
      ctx.fillStyle = ['#fff', '#ffe3b3', '#c9e4ff', '#ffd6e0'][(i + row * 7) % 4];
      ctx.beginPath(); ctx.arc(-248 + i * 7.9 + ((row % 2) * 3), -31 + row * 21, 2.7, 0, 7); ctx.fill();
    }
  }
  ctx.fillStyle = '#24365e'; ctx.fillRect(-282, -86, 564, 38);
  ctx.fillStyle = '#ffd23f'; ctx.font = '900 27px system-ui, sans-serif';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText('★ SUNSPILL GRAND PRIX ★', 0, -66);
  ctx.restore();
}

function drawStartLine(ctx) {
  const p = sampleAt(START_INDEX);
  ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.angle);
  const cols = 8, rows = 3, cw = TRACK_WIDTH / cols, ch = 17;
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    ctx.fillStyle = (r + c) % 2 ? '#14181f' : '#ffffff';
    ctx.fillRect(-rows * ch / 2 + r * ch, -TRACK_WIDTH / 2 + c * cw, ch, cw);
  }
  // Grid slot outlines behind the line.
  ctx.strokeStyle = 'rgba(255,255,255,.75)'; ctx.lineWidth = 4;
  for (let row = 0; row < 4; row++) for (const side of [-42, 42]) {
    ctx.strokeRect(-86 - row * 118, side - 34, 74, 68);
  }
  ctx.restore();
  // Start gantry banner across the track.
  ctx.save(); ctx.translate(p.x + Math.cos(p.angle) * 86, p.y + Math.sin(p.angle) * 86); ctx.rotate(p.angle);
  ctx.fillStyle = '#24365e';
  ctx.fillRect(-16, -TRACK_WIDTH / 2 - 66, 32, 40);
  ctx.fillRect(-16, TRACK_WIDTH / 2 + 26, 32, 40);
  ctx.fillStyle = '#e63b7a'; ctx.fillRect(-24, -TRACK_WIDTH / 2 - 34, 48, TRACK_WIDTH + 68);
  ctx.fillStyle = '#fff'; ctx.font = '900 30px system-ui, sans-serif';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.save(); ctx.rotate(Math.PI / 2); ctx.fillText('SUNSPILL GP', 0, 2); ctx.restore();
  ctx.restore();
}

function buildStaticLayer() {
  const c = document.createElement('canvas');
  c.width = WORLD.w; c.height = WORLD.h;
  const ctx = c.getContext('2d');
  // Mown grass bands + speckle.
  ctx.fillStyle = '#69b84e'; ctx.fillRect(0, 0, WORLD.w, WORLD.h);
  for (let i = 0; i < 14; i++) {
    ctx.fillStyle = i % 2 ? 'rgba(255,255,190,.07)' : 'rgba(20,90,30,.08)';
    ctx.fillRect(i * 210, 0, 210, WORLD.h);
  }
  for (const [x, y, r] of seededDots(900, 987654)) {
    ctx.fillStyle = r > 0.86 ? 'rgba(255,240,150,.8)' : 'rgba(30,110,40,.35)';
    ctx.beginPath(); ctx.arc(x, y, r > 0.86 ? 3 : 5, 0, 7); ctx.fill();
  }
  // Pond with sandy rim and a little dock.
  ctx.fillStyle = '#ecd28f';
  ctx.beginPath(); ctx.ellipse(POND.x, POND.y, POND.rx + 26, POND.ry + 24, -0.25, 0, 7); ctx.fill();
  const water = ctx.createRadialGradient(POND.x - 90, POND.y - 70, 40, POND.x, POND.y, POND.rx);
  water.addColorStop(0, '#7fd8f2'); water.addColorStop(1, '#2b8fc7');
  ctx.fillStyle = water;
  ctx.beginPath(); ctx.ellipse(POND.x, POND.y, POND.rx, POND.ry, -0.25, 0, 7); ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,.55)'; ctx.lineWidth = 4;
  for (let i = 0; i < 7; i++) {
    ctx.beginPath();
    ctx.ellipse(POND.x - 140 + i * 46, POND.y - 60 + (i % 3) * 58, 34, 9, -0.25, 0.2, 2.6);
    ctx.stroke();
  }
  ctx.fillStyle = '#a9743f'; ctx.fillRect(POND.x + 190, POND.y + 96, 130, 26);
  ctx.fillStyle = '#8a5a2e';
  for (let i = 0; i < 6; i++) ctx.fillRect(POND.x + 198 + i * 21, POND.y + 96, 4, 26);

  // Dirt shortcut under the asphalt joins.
  ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  ctx.beginPath();
  SHORTCUT.pts.forEach((p, i) => i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y));
  ctx.lineWidth = SHORTCUT.width + 26; ctx.strokeStyle = '#c9a15e'; ctx.stroke();
  ctx.lineWidth = SHORTCUT.width; ctx.strokeStyle = '#b98a4b'; ctx.stroke();
  ctx.lineWidth = 7; ctx.strokeStyle = 'rgba(90,60,25,.5)'; ctx.setLineDash([26, 30]); ctx.stroke(); ctx.setLineDash([]);

  // Asphalt: cream verge, red/white kerbs, tarmac, edge lines, centre dashes.
  strokeTrack(ctx, TRACK_WIDTH + 44, '#e8e0c8');
  strokeTrack(ctx, TRACK_WIDTH + 26, '#ffffff', [52, 52]);
  strokeTrack(ctx, TRACK_WIDTH + 26, '#d94f4f', [52, 52], 52);
  const tarmac = ctx.createLinearGradient(0, 0, WORLD.w, WORLD.h);
  tarmac.addColorStop(0, '#4a5261'); tarmac.addColorStop(0.5, '#3d4453'); tarmac.addColorStop(1, '#49505e');
  strokeTrack(ctx, TRACK_WIDTH, tarmac);
  strokeTrack(ctx, TRACK_WIDTH - 14, 'rgba(255,255,255,.10)');
  strokeTrack(ctx, 7, 'rgba(255,255,255,.85)', [44, 40]);
  // Tyre marks through the bends.
  strokeTrack(ctx, TRACK_WIDTH - 70, 'rgba(15,18,24,.13)');
  drawStartLine(ctx);

  // Shortcut sign.
  const s0 = SHORTCUT.pts[3];
  ctx.save(); ctx.translate(s0.x - 30, s0.y + 92); ctx.rotate(-0.18);
  ctx.fillStyle = '#6b4a26'; ctx.fillRect(-5, 0, 10, 54);
  ctx.fillStyle = '#8a5a2e'; ctx.fillRect(-86, -46, 172, 50);
  ctx.strokeStyle = '#5e3d1c'; ctx.lineWidth = 4; ctx.strokeRect(-86, -46, 172, 50);
  ctx.fillStyle = '#ffe9b8'; ctx.font = '900 25px system-ui, sans-serif';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText('SHORTCUT →', 0, -20);
  ctx.restore();

  drawGrandstand(ctx);
  // Festival tents near the start straight.
  for (const [x, y, col] of [[420, 1830, '#e63b7a'], [560, 1860, '#2ea6ff'], [1760, 1845, '#ffb347'], [1920, 1820, '#37c978']]) {
    ctx.fillStyle = 'rgba(0,0,0,.18)';
    ctx.beginPath(); ctx.ellipse(x + 8, y + 34, 62, 16, 0, 0, 7); ctx.fill();
    ctx.fillStyle = '#fff7ea'; ctx.fillRect(x - 52, y - 6, 104, 42);
    ctx.fillStyle = col;
    ctx.beginPath(); ctx.moveTo(x - 62, y - 4); ctx.lineTo(x, y - 58); ctx.lineTo(x + 62, y - 4); ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,.85)';
    ctx.beginPath(); ctx.moveTo(x - 20, y - 4); ctx.lineTo(x, y - 58); ctx.lineTo(x + 20, y - 4); ctx.closePath(); ctx.fill();
  }
  // Trees: layered canopies with a sunlit side.
  for (const t of TREES) {
    ctx.fillStyle = 'rgba(0,0,0,.20)';
    ctx.beginPath(); ctx.ellipse(t.x + 10, t.y + 12, t.r, t.r * 0.72, 0, 0, 7); ctx.fill();
    ctx.fillStyle = t.tone > 0.5 ? '#2f7d3c' : '#3c9448';
    ctx.beginPath(); ctx.arc(t.x, t.y, t.r, 0, 7); ctx.fill();
    ctx.fillStyle = t.tone > 0.5 ? '#43a855' : '#55b964';
    ctx.beginPath(); ctx.arc(t.x - t.r * 0.3, t.y - t.r * 0.32, t.r * 0.66, 0, 7); ctx.fill();
    ctx.fillStyle = 'rgba(220,255,190,.5)';
    ctx.beginPath(); ctx.arc(t.x - t.r * 0.42, t.y - t.r * 0.46, t.r * 0.3, 0, 7); ctx.fill();
  }
  return c;
}

export function spawnParticles(world, x, y, n, colour, speed = 130, life = 0.7, size = 5, up = 0) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2, v = speed * (0.35 + Math.random() * 0.85);
    world.particles.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - up,
      life: life * (0.6 + Math.random() * 0.8), maxLife: life, colour, size: size * (0.6 + Math.random()) });
  }
  if (world.particles.length > 700) world.particles.splice(0, world.particles.length - 700);
}

function drawItemBox(ctx, box, time) {
  const bob = Math.sin(time * 3.4 + box.x * 0.01) * 5;
  ctx.save(); ctx.translate(box.x, box.y + bob); ctx.rotate(Math.sin(time * 2.2 + box.y) * 0.16);
  ctx.shadowColor = 'rgba(87,200,255,.95)'; ctx.shadowBlur = 24;
  const g = ctx.createLinearGradient(-24, -24, 24, 24);
  g.addColorStop(0, '#aef1ff'); g.addColorStop(0.5, '#57c8ff'); g.addColorStop(1, '#2b7fe0');
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.roundRect(-25, -25, 50, 50, 11); ctx.fill();
  ctx.shadowBlur = 0;
  ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 4; ctx.stroke();
  ctx.fillStyle = '#ffffff'; ctx.font = '900 34px system-ui, sans-serif';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText('?', 0, 2);
  ctx.restore();
  ctx.fillStyle = 'rgba(0,0,0,.22)';
  ctx.beginPath(); ctx.ellipse(box.x, box.y + 34, 24, 7, 0, 0, 7); ctx.fill();
}

function drawBoostPad(ctx, pad, time) {
  ctx.save(); ctx.translate(pad.x, pad.y); ctx.rotate(pad.angle);
  const pulse = 0.75 + Math.sin(time * 6) * 0.25;
  ctx.fillStyle = `rgba(255,150,40,${0.30 * pulse})`;
  ctx.beginPath(); ctx.roundRect(-58, -56, 116, 112, 16); ctx.fill();
  ctx.strokeStyle = `rgba(255,190,60,${pulse})`; ctx.lineWidth = 6;
  for (let i = -1; i <= 1; i++) {
    ctx.beginPath();
    ctx.moveTo(i * 34 - 16, -36); ctx.lineTo(i * 34 + 18, 0); ctx.lineTo(i * 34 - 16, 36);
    ctx.stroke();
  }
  ctx.restore();
}

export function drawKart(ctx, k, time) {
  ctx.save(); ctx.translate(k.x, k.y);
  ctx.fillStyle = 'rgba(0,0,0,.30)';
  ctx.beginPath(); ctx.ellipse(5, 9, 36, 24, k.angle, 0, 7); ctx.fill();
  ctx.rotate(k.angle);
  // Boost flames behind the exhausts.
  if (k.boost > 0) {
    const fl = 44 + Math.sin(time * 42 + k.id * 3) * 13;
    for (const side of [-11, 11]) {
      const g = ctx.createLinearGradient(-30, side, -30 - fl, side);
      g.addColorStop(0, '#fff6c9'); g.addColorStop(0.35, '#ffb347'); g.addColorStop(1, 'rgba(255,83,71,0)');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.moveTo(-29, side - 8); ctx.lineTo(-30 - fl, side); ctx.lineTo(-29, side + 8);
      ctx.closePath(); ctx.fill();
    }
  }
  // Wheels (front pair steers).
  ctx.fillStyle = '#171b22';
  for (const [wx, wy, front] of [[20, -23, 1], [20, 23, 1], [-20, -24, 0], [-20, 24, 0]]) {
    ctx.save(); ctx.translate(wx, wy); ctx.rotate(front ? k.steerVis : 0);
    ctx.beginPath(); ctx.roundRect(-11, -7, 22, 14, 5); ctx.fill();
    ctx.fillStyle = '#cfd8e3'; ctx.beginPath(); ctx.arc(0, 0, 4.4, 0, 7); ctx.fill();
    ctx.fillStyle = '#171b22'; ctx.restore();
  }
  // Body: nose, side pods, cockpit, rear wing.
  ctx.fillStyle = k.trim;
  ctx.beginPath(); ctx.roundRect(-34, -25, 22, 50, 7); ctx.fill();          // rear wing base
  ctx.fillStyle = k.body;
  ctx.beginPath(); ctx.roundRect(-30, -21, 58, 42, 15); ctx.fill();         // main tub
  ctx.beginPath(); ctx.moveTo(24, -15); ctx.quadraticCurveTo(46, 0, 24, 15);
  ctx.quadraticCurveTo(14, 0, 24, -15); ctx.fill();                          // nose cone
  ctx.fillStyle = k.trim;
  ctx.beginPath(); ctx.roundRect(-8, -24, 30, 9, 4); ctx.fill();             // side pods
  ctx.beginPath(); ctx.roundRect(-8, 15, 30, 9, 4); ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath(); ctx.ellipse(20, 0, 13, 9, 0, 0, 7); ctx.fill();           // nose roundel
  ctx.fillStyle = '#24365e'; ctx.font = '900 15px system-ui, sans-serif';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(String(k.id + 1), 20, 1);
  ctx.fillStyle = '#232a36';
  ctx.beginPath(); ctx.roundRect(-22, -13, 30, 26, 9); ctx.fill();          // seat
  // Driver: suit shoulders, arms to the wheel, helmet with visor.
  ctx.fillStyle = k.trim;
  ctx.beginPath(); ctx.ellipse(-6, 0, 13, 14, 0, 0, 7); ctx.fill();
  ctx.strokeStyle = k.trim; ctx.lineWidth = 7; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(-4, -11); ctx.lineTo(9, -7); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(-4, 11); ctx.lineTo(9, 7); ctx.stroke();
  ctx.strokeStyle = '#171b22'; ctx.lineWidth = 4;
  ctx.beginPath(); ctx.arc(11, 0, 8, 0, 7); ctx.stroke();                    // steering wheel
  ctx.fillStyle = k.helmet;
  ctx.beginPath(); ctx.arc(-7, 0, 11.5, 0, 7); ctx.fill();
  ctx.fillStyle = k.body;
  ctx.beginPath(); ctx.arc(-7, 0, 11.5, -0.7, 0.7); ctx.lineTo(-7, 0); ctx.fill(); // helmet stripe
  ctx.fillStyle = '#1c2735';
  ctx.beginPath(); ctx.ellipse(1, 0, 4.5, 8, 0, 0, 7); ctx.fill();           // visor
  ctx.restore();

  if (k.shield > 0) {
    ctx.save(); ctx.translate(k.x, k.y);
    ctx.strokeStyle = `rgba(120,220,255,${0.65 + Math.sin(time * 7) * 0.25})`;
    ctx.lineWidth = 4; ctx.fillStyle = 'rgba(120,220,255,.14)';
    ctx.beginPath(); ctx.arc(0, 0, 46, 0, 7); ctx.fill(); ctx.stroke();
    ctx.restore();
  }
  // Name plate (player gets a bouncing marker instead).
  ctx.save(); ctx.translate(k.x, k.y);
  if (k.isPlayer) {
    const bob = Math.sin(time * 5) * 4;
    ctx.fillStyle = '#ffd23f'; ctx.strokeStyle = '#24365e'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(0, -52 + bob); ctx.lineTo(-13, -72 + bob); ctx.lineTo(13, -72 + bob);
    ctx.closePath(); ctx.fill(); ctx.stroke();
  } else {
    ctx.font = '700 15px system-ui, sans-serif';
    const w = ctx.measureText(k.short).width + 16;
    ctx.fillStyle = 'rgba(16,24,40,.72)';
    ctx.beginPath(); ctx.roundRect(-w / 2, -62, w, 22, 11); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(k.short, 0, -50);
  }
  if (k.item) {
    ctx.font = '21px system-ui, sans-serif'; ctx.textAlign = 'center';
    ctx.fillText(ITEMS[k.item].icon, 30, -44);
  }
  ctx.restore();
}

export function drawWorld(ctx, state) {
  if (!staticLayer) staticLayer = buildStaticLayer();
  const { camera, time } = state;
  const sky = ctx.createLinearGradient(0, 0, 0, 720);
  sky.addColorStop(0, '#8fd0f2'); sky.addColorStop(1, '#5da85e');
  ctx.fillStyle = sky; ctx.fillRect(0, 0, 1280, 720);
  ctx.save();
  ctx.translate(640, 360); ctx.scale(camera.zoom, camera.zoom); ctx.translate(-camera.x, -camera.y);
  ctx.drawImage(staticLayer, 0, 0);
  // Drifting cloud shadows.
  ctx.fillStyle = 'rgba(30,60,40,.13)';
  for (let i = 0; i < 5; i++) {
    const cx = ((time * 26 + i * 640) % (WORLD.w + 700)) - 350;
    ctx.beginPath(); ctx.ellipse(cx, 300 + i * 330, 260, 84, 0.2, 0, 7); ctx.fill();
  }
  for (const pad of BOOST_PADS) drawBoostPad(ctx, pad, time);
  for (const s of state.slicks) {
    ctx.save(); ctx.translate(s.x, s.y);
    ctx.fillStyle = 'rgba(245,180,30,.88)';
    ctx.beginPath(); ctx.ellipse(0, 0, 34, 25, 0.4, 0, 7); ctx.fill();
    ctx.fillStyle = 'rgba(255,230,140,.9)';
    ctx.beginPath(); ctx.ellipse(-8, -6, 15, 9, 0.4, 0, 7); ctx.fill();
    ctx.font = '20px system-ui'; ctx.textAlign = 'center'; ctx.fillText('🍯', 0, 7);
    ctx.restore();
  }
  for (const row of ITEM_ROWS) for (const box of row.boxes) if (box.taken <= 0) drawItemBox(ctx, box, time);
  // Skid marks fade from the particle pool's dark entries (drawn under karts).
  for (const p of state.particles) {
    ctx.globalAlpha = Math.max(0, p.life / p.maxLife) * 0.85;
    ctx.fillStyle = p.colour;
    ctx.beginPath(); ctx.arc(p.x, p.y, p.size, 0, 7); ctx.fill();
  }
  ctx.globalAlpha = 1;
  for (const p of state.projectiles) {
    ctx.save(); ctx.translate(p.x, p.y);
    ctx.shadowColor = 'rgba(255,170,60,.9)'; ctx.shadowBlur = 16;
    ctx.fillStyle = '#8d99ae'; ctx.beginPath(); ctx.arc(0, 0, 13, 0, 7); ctx.fill();
    ctx.shadowBlur = 0; ctx.fillStyle = '#c7d2e0';
    ctx.beginPath(); ctx.arc(-4, -4, 5, 0, 7); ctx.fill();
    ctx.restore();
  }
  const drawOrder = [...state.karts].sort((a, b) => a.y - b.y);
  for (const k of drawOrder) drawKart(ctx, k, time);
  ctx.restore();
}
