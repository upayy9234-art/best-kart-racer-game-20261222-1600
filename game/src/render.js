// Sunspill Grand Prix — world rendering.
// Top-down festival circuit: mown-grass stripes, spline asphalt with
// red/white kerbs, a dirt shortcut, pond, grandstand, tents and trees.
// The camera follows the player with look-ahead; everything is drawn
// with canvas paths — no images, no network.

import {
  SAMPLES, ROAD_HALF, SCENERY, POND, GRANDSTAND, SHORTCUT, BOOST_PADS,
  WORLD, pointAt, TRACK_LENGTH,
} from './track.js';

const TENT_COLORS = ['#ef476f', '#ffd166', '#06d6a0', '#4cc9f0'];
const FLOWER_COLORS = ['#ffffff', '#ffd166', '#ef476f', '#c77dff'];

function roadPath(ctx, halfWidth) {
  // One side of the road as a ribbon, then back along the other side.
  const n = SAMPLES.length;
  ctx.beginPath();
  for (let i = 0; i <= n; i++) {
    const s = SAMPLES[i % n];
    const rx = Math.cos(s.angle + Math.PI / 2), ry = Math.sin(s.angle + Math.PI / 2);
    const x = s.x + rx * halfWidth, y = s.y + ry * halfWidth;
    if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  }
  for (let i = n; i >= 0; i--) {
    const s = SAMPLES[i % n];
    const rx = Math.cos(s.angle + Math.PI / 2), ry = Math.sin(s.angle + Math.PI / 2);
    ctx.lineTo(s.x - rx * halfWidth, s.y - ry * halfWidth);
  }
  ctx.closePath();
}

function drawGrass(ctx, cam) {
  ctx.fillStyle = '#5da653';
  ctx.fillRect(cam.x - 700, cam.y - 450, 1400, 900);
  // Mowing stripes across the whole grounds.
  ctx.fillStyle = 'rgba(255,255,255,0.055)';
  const stripe = 130;
  const x0 = Math.floor((cam.x - 700) / stripe) * stripe;
  for (let x = x0; x < cam.x + 700; x += stripe * 2)
    ctx.fillRect(x, cam.y - 450, stripe, 900);
  // Festival bunting poles around the infield edge are implied by tents;
  // a soft vignette of darker grass frames the world bounds.
  ctx.strokeStyle = 'rgba(27,67,50,0.55)';
  ctx.lineWidth = 10;
  ctx.strokeRect(14, 14, WORLD.w - 28, WORLD.h - 28);
}

function drawPond(ctx, time) {
  ctx.save();
  ctx.translate(POND.x, POND.y);
  ctx.fillStyle = '#e9d8a6';
  ctx.beginPath(); ctx.ellipse(0, 0, POND.rx + 16, POND.ry + 14, 0.2, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#48cae4';
  ctx.beginPath(); ctx.ellipse(0, 0, POND.rx, POND.ry, 0.2, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.65)';
  ctx.lineWidth = 3;
  for (let i = 0; i < 3; i++) {
    const r = 34 + i * 38 + Math.sin(time * 1.4 + i) * 5;
    ctx.beginPath();
    ctx.ellipse(-30, 6, r, r * 0.55, 0.2, 0.3, Math.PI * 1.25);
    ctx.stroke();
  }
  // A little wooden jetty.
  ctx.fillStyle = '#9c6644';
  ctx.save(); ctx.rotate(0.5); ctx.fillRect(40, -9, 120, 18); ctx.restore();
  ctx.restore();
}

function drawShortcut(ctx) {
  const { ax, ay, bx, by, half } = SHORTCUT;
  ctx.save();
  ctx.lineCap = 'round';
  ctx.strokeStyle = '#b08954';
  ctx.lineWidth = half * 2 + 14;
  ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(bx, by); ctx.stroke();
  ctx.strokeStyle = '#c9a06b';
  ctx.lineWidth = half * 2;
  ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(bx, by); ctx.stroke();
  // Wheel ruts down the middle of the dirt.
  ctx.strokeStyle = 'rgba(120,82,40,0.5)';
  ctx.lineWidth = 7;
  ctx.setLineDash([26, 20]);
  for (const off of [-22, 22]) {
    const ang = Math.atan2(by - ay, bx - ax) + Math.PI / 2;
    ctx.beginPath();
    ctx.moveTo(ax + Math.cos(ang) * off, ay + Math.sin(ang) * off);
    ctx.lineTo(bx + Math.cos(ang) * off, by + Math.sin(ang) * off);
    ctx.stroke();
  }
  ctx.setLineDash([]);
  // Wooden sign at the entrance.
  const mx = ax + (bx - ax) * 0.06, my = ay + (by - ay) * 0.06;
  ctx.translate(mx, my);
  ctx.rotate(Math.atan2(by - ay, bx - ax));
  ctx.fillStyle = '#7f4f24';
  ctx.fillRect(-4, -4, 8, 44);
  ctx.fillStyle = '#a9713d';
  ctx.fillRect(-52, -34, 104, 30);
  ctx.fillStyle = '#fff8e7';
  ctx.font = 'bold 17px system-ui, sans-serif';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText('SHORTCUT →', 0, -18);
  ctx.restore();
}

function drawRoad(ctx) {
  // Kerbs first (wider ribbon), then asphalt, then centre dashes.
  roadPath(ctx, ROAD_HALF + 13);
  ctx.fillStyle = '#e63946';
  ctx.fill();
  // White kerb blocks: short ribbon segments every other sample run.
  ctx.fillStyle = '#f8f9fa';
  const n = SAMPLES.length;
  for (let i = 0; i < n; i += 14) {
    if ((i / 14) % 2 === 0) continue;
    ctx.beginPath();
    for (const side of [1, -1]) {
      for (let j = 0; j <= 14; j++) {
        const s = SAMPLES[(i + j) % n];
        const rx = Math.cos(s.angle + Math.PI / 2), ry = Math.sin(s.angle + Math.PI / 2);
        const x = s.x + rx * side * (ROAD_HALF + 13), y = s.y + ry * side * (ROAD_HALF + 13);
        if (j === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      for (let j = 14; j >= 0; j--) {
        const s = SAMPLES[(i + j) % n];
        const rx = Math.cos(s.angle + Math.PI / 2), ry = Math.sin(s.angle + Math.PI / 2);
        ctx.lineTo(s.x + rx * side * ROAD_HALF, s.y + ry * side * ROAD_HALF);
      }
      ctx.closePath();
    }
    ctx.fill();
  }
  roadPath(ctx, ROAD_HALF);
  ctx.fillStyle = '#4a4e57';
  ctx.fill();
  // Worn racing line sheen.
  roadPath(ctx, ROAD_HALF * 0.55);
  ctx.fillStyle = 'rgba(255,255,255,0.045)';
  ctx.fill();
  // Centre dashes.
  ctx.strokeStyle = 'rgba(248,249,250,0.75)';
  ctx.lineWidth = 5;
  ctx.setLineDash([30, 34]);
  ctx.beginPath();
  for (let i = 0; i <= n; i++) {
    const s = SAMPLES[i % n];
    if (i === 0) ctx.moveTo(s.x, s.y); else ctx.lineTo(s.x, s.y);
  }
  ctx.stroke();
  ctx.setLineDash([]);
}

function drawStartLine(ctx) {
  const p = pointAt(0, 0);
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.rotate(p.angle);
  const cols = 8, rows = 3, w = (ROAD_HALF * 2) / cols, h = 15;
  for (let c = 0; c < cols; c++)
    for (let r = 0; r < rows; r++) {
      ctx.fillStyle = (c + r) % 2 ? '#212529' : '#f8f9fa';
      ctx.fillRect(-h * rows / 2 + r * h, -ROAD_HALF + c * w, h, w);
    }
  // Gantry posts + banner over the line.
  ctx.fillStyle = '#343a40';
  ctx.fillRect(-7, -ROAD_HALF - 34, 14, 30);
  ctx.fillRect(-7, ROAD_HALF + 4, 14, 30);
  ctx.fillStyle = '#ffd166';
  ctx.fillRect(-52, -ROAD_HALF - 8, 30, ROAD_HALF * 2 + 16);
  ctx.fillStyle = '#7f4f24';
  ctx.font = 'bold 20px system-ui, sans-serif';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.save();
  ctx.translate(-37, 0);
  ctx.rotate(Math.PI / 2);
  ctx.fillText('SUNSPILL GRAND PRIX', 0, 1);
  ctx.restore();
  ctx.restore();
}

function drawGrandstand(ctx, time) {
  ctx.save();
  ctx.translate(GRANDSTAND.x, GRANDSTAND.y);
  ctx.rotate(GRANDSTAND.angle);
  ctx.fillStyle = '#8d6e63';
  ctx.fillRect(-190, -46, 380, 92);
  ctx.fillStyle = '#a1887f';
  ctx.fillRect(-190, -46, 380, 16);
  // Crowd: rows of bobbing dots in festival colours.
  const cols = ['#ef476f', '#ffd166', '#06d6a0', '#4cc9f0', '#f8f9fa', '#c77dff'];
  for (let row = 0; row < 4; row++)
    for (let i = 0; i < 34; i++) {
      const bob = Math.sin(time * 3 + i * 1.7 + row) * 2.2;
      ctx.fillStyle = cols[(i + row * 3) % cols.length];
      ctx.beginPath();
      ctx.arc(-176 + i * 10.6, -20 + row * 17 + bob, 4.4, 0, Math.PI * 2);
      ctx.fill();
    }
  ctx.fillStyle = '#5d4037';
  ctx.fillRect(-198, 40, 396, 10);
  ctx.restore();
}

function drawScenery(ctx, cam) {
  for (const f of SCENERY.flowers) {
    if (Math.abs(f.x - cam.x) > 720 || Math.abs(f.y - cam.y) > 470) continue;
    ctx.fillStyle = FLOWER_COLORS[f.c];
    ctx.beginPath(); ctx.arc(f.x, f.y, 3.4, 0, Math.PI * 2); ctx.fill();
  }
  for (const t of SCENERY.tents) {
    ctx.save();
    ctx.translate(t.x, t.y);
    ctx.fillStyle = 'rgba(0,0,0,0.18)';
    ctx.beginPath(); ctx.ellipse(8, 12, 62, 30, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = TENT_COLORS[t.c];
    ctx.beginPath();
    ctx.moveTo(-58, 26); ctx.lineTo(0, -52); ctx.lineTo(58, 26); ctx.closePath();
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.beginPath();
    ctx.moveTo(-20, 26); ctx.lineTo(0, -52); ctx.lineTo(20, 26); ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#343a40';
    ctx.fillRect(-2, -70, 4, 20);
    ctx.fillStyle = TENT_COLORS[(t.c + 1) % 4];
    ctx.beginPath();
    ctx.moveTo(2, -70); ctx.lineTo(30, -62); ctx.lineTo(2, -54); ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
  for (const tree of SCENERY.trees) {
    if (Math.abs(tree.x - cam.x) > 740 || Math.abs(tree.y - cam.y) > 490) continue;
    ctx.fillStyle = 'rgba(0,0,0,0.16)';
    ctx.beginPath(); ctx.ellipse(tree.x + 7, tree.y + 9, tree.r, tree.r * 0.6, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = tree.hue > 0.82 ? '#e9a13b' : tree.hue > 0.6 ? '#2d6a4f' : '#40916c';
    ctx.beginPath(); ctx.arc(tree.x, tree.y, tree.r, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.14)';
    ctx.beginPath(); ctx.arc(tree.x - tree.r * 0.32, tree.y - tree.r * 0.32, tree.r * 0.55, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#7f4f24';
    ctx.beginPath(); ctx.arc(tree.x, tree.y, 4.5, 0, Math.PI * 2); ctx.fill();
  }
}

function drawPadsAndBoxes(ctx, boxes, time) {
  for (const pad of BOOST_PADS) {
    ctx.save();
    ctx.translate(pad.x, pad.y);
    ctx.rotate(pad.angle);
    ctx.fillStyle = 'rgba(244,132,95,0.9)';
    ctx.fillRect(-34, -40, 68, 80);
    ctx.strokeStyle = '#fff3e2';
    ctx.lineWidth = 8;
    ctx.lineCap = 'round';
    for (const off of [-18, 8]) {
      ctx.beginPath();
      ctx.moveTo(off - 12, -24); ctx.lineTo(off + 12, 0); ctx.lineTo(off - 12, 24);
      ctx.stroke();
    }
    ctx.restore();
  }
  for (const box of boxes) {
    if (box.taken > 0) continue;
    const bob = Math.sin(time * 2.6 + box.x * 0.01) * 4;
    ctx.save();
    ctx.translate(box.x, box.y + bob);
    ctx.rotate(Math.sin(time * 1.8 + box.y * 0.01) * 0.16);
    ctx.fillStyle = 'rgba(0,0,0,0.2)';
    ctx.fillRect(-15, 14 - bob, 34, 8);
    const grad = ctx.createLinearGradient(-19, -19, 19, 19);
    grad.addColorStop(0, '#ffe66d'); grad.addColorStop(1, '#f4845f');
    ctx.fillStyle = grad;
    ctx.beginPath(); ctx.roundRect(-19, -19, 38, 38, 8); ctx.fill();
    ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 3; ctx.stroke();
    ctx.fillStyle = '#7f4f24';
    ctx.font = 'bold 27px system-ui, sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('?', 0, 2);
    ctx.restore();
  }
}

function drawSlicksAndPebbles(ctx, slicks, projectiles) {
  for (const s of slicks) {
    ctx.save();
    ctx.translate(s.x, s.y);
    ctx.fillStyle = 'rgba(244,162,97,0.85)';
    ctx.beginPath(); ctx.ellipse(0, 0, 30, 22, 0.4, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(255,214,165,0.9)';
    ctx.beginPath(); ctx.ellipse(-7, -5, 13, 8, 0.4, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }
  for (const p of projectiles) {
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(p.spin);
    ctx.fillStyle = '#8d8577';
    ctx.beginPath();
    ctx.moveTo(-11, 4); ctx.lineTo(-4, -10); ctx.lineTo(9, -7);
    ctx.lineTo(12, 6); ctx.lineTo(0, 11); ctx.closePath();
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.35)';
    ctx.beginPath(); ctx.arc(-3, -3, 4, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }
}

// One kart, drawn pointing along +x in local space: tyres, body, seat,
// driver helmet, spoiler, exhaust flames while boosting, bubble shield.
export function drawKart(ctx, k, time) {
  ctx.save();
  ctx.translate(k.x, k.y);
  // Shadow stays unrotated-ish under the kart.
  ctx.fillStyle = 'rgba(0,0,0,0.25)';
  ctx.beginPath(); ctx.ellipse(3, 7, 27, 17, k.angle, 0, Math.PI * 2); ctx.fill();
  ctx.rotate(k.angle);

  if (k.boost > 0) {
    const flick = 16 + Math.sin(time * 42 + k.slot) * 7;
    ctx.fillStyle = 'rgba(244,132,95,0.9)';
    ctx.beginPath();
    ctx.moveTo(-24, -7); ctx.lineTo(-24 - flick, 0); ctx.lineTo(-24, 7);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(255,230,109,0.95)';
    ctx.beginPath();
    ctx.moveTo(-24, -4); ctx.lineTo(-24 - flick * 0.6, 0); ctx.lineTo(-24, 4);
    ctx.closePath(); ctx.fill();
  }

  // Tyres.
  ctx.fillStyle = '#212529';
  for (const [tx, ty] of [[15, -17], [15, 17], [-16, -18], [-16, 18]]) {
    ctx.beginPath(); ctx.roundRect(tx - 8, ty - 5.5, 16, 11, 4); ctx.fill();
  }
  // Body shell with nose.
  ctx.fillStyle = k.color;
  ctx.beginPath();
  ctx.moveTo(30, 0); ctx.lineTo(16, -14); ctx.lineTo(-14, -16);
  ctx.lineTo(-24, -9); ctx.lineTo(-24, 9); ctx.lineTo(-14, 16);
  ctx.lineTo(16, 14); ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,0.28)'; ctx.lineWidth = 2; ctx.stroke();
  // Racing stripe + side pods in trim colour.
  ctx.fillStyle = k.trim;
  ctx.fillRect(2, -3.5, 27, 7);
  ctx.beginPath(); ctx.roundRect(-16, -19, 22, 7, 3); ctx.fill();
  ctx.beginPath(); ctx.roundRect(-16, 12, 22, 7, 3); ctx.fill();
  // Spoiler.
  ctx.fillStyle = k.trim;
  ctx.fillRect(-29, -19, 7, 38);
  // Seat and driver.
  ctx.fillStyle = '#343a40';
  ctx.beginPath(); ctx.roundRect(-16, -10, 20, 20, 6); ctx.fill();
  ctx.fillStyle = k.trim;
  ctx.beginPath(); ctx.arc(-4, 0, 10.5, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#f1faee';
  ctx.beginPath(); ctx.arc(-4, 0, 10.5, -0.7, 0.7); ctx.lineTo(-4, 0); ctx.fill();
  ctx.fillStyle = '#212529';
  ctx.beginPath(); ctx.roundRect(1, -6, 6, 12, 3); ctx.fill();
  // Steering wheel hint.
  ctx.strokeStyle = '#212529'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.arc(8, 0, 6, 0, Math.PI * 2); ctx.stroke();

  if (k.shield > 0) {
    ctx.strokeStyle = 'rgba(76,201,240,0.9)';
    ctx.fillStyle = 'rgba(76,201,240,0.16)';
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(0, 0, 38 + Math.sin(time * 5) * 2.5, 0, Math.PI * 2);
    ctx.fill(); ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    ctx.beginPath(); ctx.arc(-14, -16, 6, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();

  // Name plate for rivals (the player gets a marker arrow instead).
  ctx.save();
  ctx.font = 'bold 13px system-ui, sans-serif';
  ctx.textAlign = 'center';
  if (k.isPlayer) {
    const bob = Math.sin(time * 4) * 3;
    ctx.fillStyle = '#ffd166';
    ctx.strokeStyle = 'rgba(0,0,0,0.45)'; ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(k.x - 10, k.y - 52 + bob);
    ctx.lineTo(k.x + 10, k.y - 52 + bob);
    ctx.lineTo(k.x, k.y - 38 + bob);
    ctx.closePath(); ctx.fill(); ctx.stroke();
  } else {
    ctx.fillStyle = 'rgba(0,0,0,0.45)';
    const w = ctx.measureText(k.name).width + 12;
    ctx.beginPath(); ctx.roundRect(k.x - w / 2, k.y - 46, w, 18, 9); ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.textBaseline = 'middle';
    ctx.fillText(k.name, k.x, k.y - 36.5);
  }
  ctx.restore();
}

// Skid marks / dust are simple fading particles owned by main.
export function drawParticles(ctx, particles) {
  for (const p of particles) {
    ctx.globalAlpha = Math.max(0, 1 - p.life / p.maxLife) * (p.confetti ? 0.95 : 0.5);
    ctx.fillStyle = p.color;
    ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalAlpha = 1;
}

export function drawWorld(ctx, state, cam) {
  ctx.save();
  ctx.translate(640 - cam.x, 360 - cam.y);
  drawGrass(ctx, cam);
  drawPond(ctx, state.time);
  drawShortcut(ctx);
  drawRoad(ctx);
  drawStartLine(ctx);
  drawPadsAndBoxes(ctx, state.boxes, state.time);
  drawSlicksAndPebbles(ctx, state.slicks, state.projectiles);
  drawGrandstand(ctx, state.time);
  drawScenery(ctx, cam);
  drawParticles(ctx, state.particles);
  // Karts sorted by y so overlaps read naturally.
  for (const k of [...state.karts].sort((a, b) => a.y - b.y))
    drawKart(ctx, k, state.time);
  ctx.restore();
}

export { TRACK_LENGTH };
