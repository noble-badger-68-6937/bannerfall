// Bannerfall rendering — every pixel is vector-drawn on one 1280x720 canvas.
// Layout: top bar, 12x9 board of 64px tiles, 440px command panel on the right.

import { BOARD, CLASSES, HINTS, PANEL, TERRAIN, VIEW } from './config.js';
import {
  alive, attackTiles, canHit, clsOf, fireballTargets, forecast,
  pathTo, reachable, starsFor, terrainAt, tileCenter, tileChar, turnOrder, unitAt,
} from './battle.js';
import { dist, tileHash } from './random.js';
import { isMuted } from './audio.js';

export const BUTTONS = {
  endTurn: { x: PANEL.x, y: 556, w: 214, h: 54 },
  skill: { x: PANEL.x + 226, y: 556, w: 214, h: 54 },
  undo: { x: PANEL.x, y: 618, w: 214, h: 40 },
  sound: { x: PANEL.x + 226, y: 618, w: 214, h: 40 },
};

const GOLD = '#ffd97a';
const INK = '#f2ead8';
const PANEL_BG = 'rgba(12,18,30,.92)';

function rr(ctx, x, y, w, h, r = 10) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}
function panel(ctx, x, y, w, h, stroke = 'rgba(255,217,122,.45)') {
  rr(ctx, x, y, w, h, 12);
  ctx.fillStyle = PANEL_BG;
  ctx.fill();
  ctx.strokeStyle = stroke;
  ctx.lineWidth = 1.5;
  ctx.stroke();
}
function text(ctx, s, x, y, size, color = INK, align = 'left', weight = 'bold') {
  ctx.font = `${weight} ${size}px Georgia, serif`;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillStyle = color;
  ctx.fillText(s, x, y);
}
function wrap(ctx, s, x, y, maxW, size, color = INK, lh = size + 5, align = 'left') {
  ctx.font = `${size}px Georgia, serif`;
  const words = s.split(' ');
  let line = '', yy = y;
  for (const w of words) {
    if (ctx.measureText(`${line} ${w}`).width > maxW && line) {
      text(ctx, line, x, yy, size, color, align, 'normal');
      line = w; yy += lh;
    } else line = line ? `${line} ${w}` : w;
  }
  if (line) text(ctx, line, x, yy, size, color, align, 'normal');
  return yy + lh;
}

// ---------- scenery ----------
function drawBackground(ctx, state, time) {
  const pal = state.mission.palette;
  const grad = ctx.createLinearGradient(0, 0, 0, VIEW.h);
  grad.addColorStop(0, pal.sky[0]);
  grad.addColorStop(1, pal.sky[1]);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, VIEW.w, VIEW.h);
  // Distant peaks silhouetted against the sky.
  ctx.fillStyle = 'rgba(6,10,20,.55)';
  ctx.beginPath();
  ctx.moveTo(0, 110);
  const peaks = [70, 150, 240, 350, 470, 590, 700, 820, 950, 1080, 1190, 1280];
  peaks.forEach((x, i) => {
    ctx.lineTo(x - 45, 110 - 34 - tileHash(i, 3) * 46);
    ctx.lineTo(x, 110);
  });
  ctx.lineTo(VIEW.w, 0); ctx.lineTo(0, 0);
  ctx.closePath(); ctx.fill();
  // Drifting embers / motes for atmosphere.
  ctx.fillStyle = 'rgba(255,190,110,.5)';
  for (let i = 0; i < 26; i++) {
    const x = (tileHash(i, 7) * VIEW.w + time * (6 + i % 5)) % VIEW.w;
    const y = (tileHash(i, 11) * VIEW.h + Math.sin(time + i) * 8 + VIEW.h) % VIEW.h;
    ctx.beginPath(); ctx.arc(x, y, 1.4, 0, Math.PI * 2); ctx.fill();
  }
}

function pine(ctx, x, y, s, color) {
  ctx.fillStyle = '#4a3220';
  ctx.fillRect(x - 2 * s, y + 8 * s, 4 * s, 8 * s);
  ctx.fillStyle = color;
  for (let i = 0; i < 3; i++) {
    const w = (17 - i * 4) * s, top = y - (16 - i * 9) * s;
    ctx.beginPath();
    ctx.moveTo(x - w, top + 16 * s);
    ctx.lineTo(x, top);
    ctx.lineTo(x + w, top + 16 * s);
    ctx.closePath(); ctx.fill();
  }
}

function drawTile(ctx, state, x, y, time) {
  const pal = state.mission.palette;
  const ch = tileChar(state, x, y);
  const px = BOARD.x + x * BOARD.tile, py = BOARD.y + y * BOARD.tile;
  const T = BOARD.tile;
  ctx.fillStyle = pal.plain[(x + y) % 2];
  ctx.fillRect(px, py, T, T);
  // Deterministic grass tufts.
  ctx.strokeStyle = 'rgba(0,0,0,.22)';
  ctx.lineWidth = 1.6;
  for (let i = 0; i < 4; i++) {
    const gx = px + 8 + tileHash(x, y, i) * (T - 16);
    const gy = py + 10 + tileHash(y, x, i + 9) * (T - 18);
    ctx.beginPath();
    ctx.moveTo(gx, gy); ctx.lineTo(gx - 3, gy - 6);
    ctx.moveTo(gx + 3, gy); ctx.lineTo(gx + 5, gy - 7);
    ctx.stroke();
  }
  if (ch === 'F') {
    pine(ctx, px + 20, py + 26, 1.05, pal.forest);
    pine(ctx, px + 44, py + 20, 0.85, pal.forest);
    pine(ctx, px + 33, py + 42, 1.2, pal.forest);
  } else if (ch === 'H') {
    ctx.fillStyle = pal.hill;
    ctx.beginPath();
    ctx.moveTo(px + 6, py + 52);
    ctx.quadraticCurveTo(px + 32, py + 4, px + 58, py + 52);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,.75)';
    ctx.beginPath();
    ctx.moveTo(px + 32, py + 12); ctx.lineTo(px + 39, py + 24); ctx.lineTo(px + 25, py + 24);
    ctx.closePath(); ctx.fill();
    text(ctx, '▲', px + 32, py + 44, 13, 'rgba(255,255,255,.8)', 'center');
  } else if (ch === 'R') {
    ctx.fillStyle = pal.ruins;
    ctx.fillRect(px + 8, py + 40, 48, 14);
    ctx.fillRect(px + 12, py + 16, 9, 28);
    ctx.fillRect(px + 30, py + 26, 9, 18);
    ctx.fillRect(px + 46, py + 12, 9, 32);
    ctx.fillStyle = 'rgba(0,0,0,.25)';
    ctx.fillRect(px + 12, py + 16, 9, 5);
    ctx.fillRect(px + 46, py + 12, 9, 5);
    ctx.strokeStyle = 'rgba(0,0,0,.3)';
    ctx.beginPath(); ctx.moveTo(px + 16, py + 20); ctx.lineTo(px + 14, py + 38); ctx.stroke();
  } else if (ch === '~' || ch === '=') {
    ctx.fillStyle = pal.water;
    ctx.fillRect(px, py, T, T);
    ctx.strokeStyle = 'rgba(190,230,255,.55)';
    ctx.lineWidth = 2;
    for (let i = 0; i < 3; i++) {
      const wy = py + 14 + i * 18 + Math.sin(time * 2 + x + i) * 2;
      ctx.beginPath();
      ctx.moveTo(px + 6, wy);
      ctx.quadraticCurveTo(px + 20, wy - 5, px + 32, wy);
      ctx.quadraticCurveTo(px + 44, wy + 5, px + 58, wy);
      ctx.stroke();
    }
    if (ch === '=') {
      ctx.fillStyle = '#8a6238';
      ctx.fillRect(px, py + 8, T, 48);
      ctx.fillStyle = '#a1763f';
      for (let i = 0; i < 4; i++) ctx.fillRect(px + 3 + i * 16, py + 8, 12, 48);
      ctx.fillStyle = '#5f4222';
      ctx.fillRect(px, py + 8, T, 6);
      ctx.fillRect(px, py + 50, T, 6);
    }
  } else if (ch === '^') {
    ctx.fillStyle = '#5a5f6e';
    ctx.beginPath();
    ctx.moveTo(px + 4, py + 56); ctx.lineTo(px + 32, py + 6); ctx.lineTo(px + 60, py + 56);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#eef2f8';
    ctx.beginPath();
    ctx.moveTo(px + 32, py + 6); ctx.lineTo(px + 42, py + 24); ctx.lineTo(px + 35, py + 20);
    ctx.lineTo(px + 29, py + 26); ctx.lineTo(px + 22, py + 24);
    ctx.closePath(); ctx.fill();
  } else if (ch === '*') {
    ctx.fillStyle = '#2c211c';
    ctx.fillRect(px, py, T, T);
    const pulse = 0.55 + 0.45 * Math.sin(time * 3 + x * 1.7 + y);
    ctx.strokeStyle = `rgba(255,${Math.floor(90 + pulse * 70)},30,${0.65 + pulse * 0.35})`;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(px + 8, py + 50); ctx.lineTo(px + 24, py + 34); ctx.lineTo(px + 30, py + 44);
    ctx.lineTo(px + 44, py + 22); ctx.lineTo(px + 56, py + 30);
    ctx.moveTo(px + 24, py + 34); ctx.lineTo(px + 18, py + 16);
    ctx.stroke();
  }
  ctx.strokeStyle = 'rgba(0,0,0,.18)';
  ctx.lineWidth = 1;
  ctx.strokeRect(px + 0.5, py + 0.5, T - 1, T - 1);
}

// ---------- overlays ----------
function tileRect(ctx, x, y, fill, stroke = null) {
  const px = BOARD.x + x * BOARD.tile, py = BOARD.y + y * BOARD.tile;
  ctx.fillStyle = fill;
  ctx.fillRect(px + 2, py + 2, BOARD.tile - 4, BOARD.tile - 4);
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = 2.5;
    ctx.strokeRect(px + 3, py + 3, BOARD.tile - 6, BOARD.tile - 6);
  }
}

function drawOverlays(ctx, state, time) {
  const sel = state.selected;
  if (!sel || !sel.alive || state.phase !== 'hero' || state.animating || state.over) {
    // Still show the keyboard cursor.
  } else if (state.targeting === 'fireball') {
    for (let y = 0; y < BOARD.rows; y++) for (let x = 0; x < BOARD.cols; x++) {
      if (dist(sel.x, sel.y, x, y) <= 3) tileRect(ctx, x, y, 'rgba(255,140,50,.16)');
    }
    if (state.hover && dist(sel.x, sel.y, state.hover.x, state.hover.y) <= 3) {
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const x = state.hover.x + dx, y = state.hover.y + dy;
        if (x >= 0 && y >= 0 && x < BOARD.cols && y < BOARD.rows) {
          tileRect(ctx, x, y, 'rgba(255,120,30,.45)', '#ffb36b');
        }
      }
    }
  } else if (!sel.acted) {
    // Attack range first, movement over it, foe tiles re-asserted in red.
    for (const t of attackTiles(state, sel)) tileRect(ctx, t.x, t.y, 'rgba(255,60,45,.22)');
    let reach = null;
    if (!sel.moved) {
      reach = reachable(state, sel);
      for (const node of reach.values()) {
        if (node.x === sel.x && node.y === sel.y) continue;
        tileRect(ctx, node.x, node.y, 'rgba(60,140,255,.48)', 'rgba(160,210,255,.8)');
        const c = tileCenter(node.x, node.y);
        ctx.fillStyle = 'rgba(230,245,255,.9)';
        ctx.beginPath(); ctx.arc(c.px, c.py, 4, 0, Math.PI * 2); ctx.fill();
      }
    }
    for (const foe of alive(state, 'foe')) {
      if (canHit(state, sel, foe)) tileRect(ctx, foe.x, foe.y, 'rgba(255,60,45,.4)', '#ff8a7a');
    }
    if (sel.cls === 'cleric') {
      for (const ally of alive(state, 'hero')) {
        if (ally !== sel && ally.hp < ally.maxHp && dist(sel.x, sel.y, ally.x, ally.y) <= 2) {
          tileRect(ctx, ally.x, ally.y, 'rgba(60,255,130,.38)', '#7dff9a');
        }
      }
    }
    // Dotted path preview to the hovered move tile.
    if (reach && state.hover) {
      const node = reach.get(`${state.hover.x},${state.hover.y}`);
      if (node && node.cost > 0) {
        const path = pathTo(node);
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 3;
        ctx.setLineDash([2, 7]);
        ctx.beginPath();
        path.forEach((p, i) => {
          const c = tileCenter(p.x, p.y);
          if (i === 0) ctx.moveTo(c.px, c.py); else ctx.lineTo(c.px, c.py);
        });
        ctx.stroke();
        ctx.setLineDash([]);
        const c = tileCenter(node.x, node.y);
        text(ctx, `${node.cost} move`, c.px, c.py - 24, 14, '#ffffff', 'center');
      }
    }
  }
  // Pulsing gold selection ellipse.
  if (sel && sel.alive) {
    const pulse = 1 + Math.sin(time * 4) * 0.06;
    ctx.strokeStyle = GOLD;
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.ellipse(sel.px, sel.py + 20, 27 * pulse, 11 * pulse, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
  // Keyboard cursor corner brackets.
  const cx = BOARD.x + state.cursor.x * BOARD.tile;
  const cy = BOARD.y + state.cursor.y * BOARD.tile;
  ctx.strokeStyle = 'rgba(255,255,255,.85)';
  ctx.lineWidth = 2.5;
  const L = 13;
  for (const [ox, oy, sx, sy] of [[2, 2, 1, 1], [62, 2, -1, 1], [2, 62, 1, -1], [62, 62, -1, -1]]) {
    ctx.beginPath();
    ctx.moveTo(cx + ox + sx * L, cy + oy);
    ctx.lineTo(cx + ox, cy + oy);
    ctx.lineTo(cx + ox, cy + oy + sy * L);
    ctx.stroke();
  }
}

// ---------- unit figures ----------
function figure(ctx, cls, x, y, r, time, seed = 0) {
  const bob = Math.sin(time * 2.4 + seed) * 1.6;
  y += bob;
  ctx.save();
  ctx.translate(x, y);
  const u = r / 24; // scale unit
  ctx.scale(u, u);
  const robe = (color, trim) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(-13, 22); ctx.lineTo(-8, -6); ctx.lineTo(8, -6); ctx.lineTo(13, 22);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = trim;
    ctx.fillRect(-2, -6, 4, 28);
  };
  const head = (skin = '#f0c8a0') => {
    ctx.fillStyle = skin;
    ctx.beginPath(); ctx.arc(0, -13, 8, 0, Math.PI * 2); ctx.fill();
  };
  const staff = (color, orb) => {
    ctx.strokeStyle = '#6a4a26'; ctx.lineWidth = 3.4;
    ctx.beginPath(); ctx.moveTo(14, 20); ctx.lineTo(17, -22); ctx.stroke();
    ctx.fillStyle = orb;
    ctx.beginPath(); ctx.arc(17, -26, 6, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = color;
    ctx.beginPath(); ctx.arc(15, -28, 2.4, 0, Math.PI * 2); ctx.fill();
  };
  switch (cls) {
    case 'knight': {
      robe('#3a5a8a', '#c8d4e4');
      ctx.fillStyle = '#2a4a7a'; ctx.fillRect(-15, -4, 13, 22); // shield
      ctx.strokeStyle = GOLD; ctx.lineWidth = 2; ctx.strokeRect(-15, -4, 13, 22);
      text(ctx, '⚑', -8.5, 7, 13, GOLD, 'center');
      ctx.strokeStyle = '#e8eef8'; ctx.lineWidth = 3.6; // sword
      ctx.beginPath(); ctx.moveTo(12, 8); ctx.lineTo(22, -16); ctx.stroke();
      head('#d8dee8');
      ctx.fillStyle = '#aebad0'; ctx.fillRect(-8, -22, 16, 9); // helm
      ctx.fillStyle = '#20242e'; ctx.fillRect(-6, -15, 12, 3); // visor
      ctx.fillStyle = '#d83a2e'; // plume
      ctx.beginPath(); ctx.moveTo(0, -22); ctx.quadraticCurveTo(10, -32, 15, -24);
      ctx.quadraticCurveTo(7, -24, 2, -18); ctx.closePath(); ctx.fill();
      break;
    }
    case 'archer': {
      robe('#2e6b34', '#8a6238');
      ctx.strokeStyle = '#7a4a22'; ctx.lineWidth = 3.4; // bow
      ctx.beginPath(); ctx.arc(15, -2, 17, -1.25, 1.25); ctx.stroke();
      ctx.strokeStyle = '#e8e2d0'; ctx.lineWidth = 1.4;
      ctx.beginPath(); ctx.moveTo(20, -18); ctx.lineTo(20, 14); ctx.stroke();
      head();
      ctx.fillStyle = '#24562a'; // hood
      ctx.beginPath(); ctx.arc(0, -14, 10, Math.PI, 0); ctx.lineTo(10, -6); ctx.lineTo(-10, -6);
      ctx.closePath(); ctx.fill();
      break;
    }
    case 'mage': {
      robe('#5a2e8a', '#ffb36b');
      staff('#fff2cc', '#ff8a3c');
      head();
      ctx.fillStyle = '#3d1e66'; // pointed hat
      ctx.beginPath(); ctx.moveTo(-11, -17); ctx.lineTo(3, -38); ctx.lineTo(11, -17);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = GOLD; ctx.fillRect(-11, -19, 22, 4);
      break;
    }
    case 'cleric': {
      robe('#f0e8d8', '#d8a83a');
      staff('#ffffff', '#ffe9a8');
      head();
      ctx.strokeStyle = GOLD; ctx.lineWidth = 2.6; // halo
      ctx.beginPath(); ctx.ellipse(0, -25, 9, 3.4, 0, 0, Math.PI * 2); ctx.stroke();
      ctx.fillStyle = '#e8d8a8';
      ctx.beginPath(); ctx.arc(0, -15, 9.5, Math.PI, 0); ctx.lineTo(9.5, -8); ctx.lineTo(-9.5, -8);
      ctx.closePath(); ctx.fill();
      break;
    }
    case 'lancer': {
      ctx.fillStyle = '#7a4a28'; // horse body
      ctx.beginPath(); ctx.ellipse(-2, 12, 19, 9, 0, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.moveTo(12, 8); ctx.lineTo(24, -6); ctx.lineTo(29, -2); ctx.lineTo(18, 12);
      ctx.closePath(); ctx.fill(); // neck+head
      ctx.strokeStyle = '#5a3418'; ctx.lineWidth = 3.6; // legs + tail
      for (const lx of [-15, -8, 8, 14]) { ctx.beginPath(); ctx.moveTo(lx, 17); ctx.lineTo(lx, 27); ctx.stroke(); }
      ctx.beginPath(); ctx.moveTo(-20, 8); ctx.quadraticCurveTo(-27, 16, -24, 26); ctx.stroke();
      ctx.fillStyle = '#c03a2e'; ctx.fillRect(-9, 2, 15, 9); // saddle
      // Rider torso only, so the horse stays visible beneath him.
      ctx.fillStyle = '#2a5a9a';
      ctx.beginPath();
      ctx.moveTo(-8, 6); ctx.lineTo(-6, -8); ctx.lineTo(6, -8); ctx.lineTo(8, 6);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#c8d4e4'; ctx.fillRect(-1.6, -8, 3.2, 14);
      ctx.strokeStyle = '#2a5a9a'; ctx.lineWidth = 4; // rider leg
      ctx.beginPath(); ctx.moveTo(0, 5); ctx.lineTo(5, 16); ctx.stroke();
      ctx.strokeStyle = '#d8dee8'; ctx.lineWidth = 3.2; // lance
      ctx.beginPath(); ctx.moveTo(-6, 14); ctx.lineTo(30, -14); ctx.stroke();
      ctx.fillStyle = '#57b6ff'; // pennant
      ctx.beginPath(); ctx.moveTo(24, -9); ctx.lineTo(13, -6); ctx.lineTo(22, -3); ctx.closePath(); ctx.fill();
      head('#d8dee8');
      ctx.fillStyle = '#aebad0'; ctx.fillRect(-7, -21, 14, 7);
      break;
    }
    case 'brute': case 'ogre': {
      const skin = cls === 'ogre' ? '#5a7a34' : '#6b8a3e';
      robe('#4a3826', '#2e2118');
      ctx.fillStyle = skin;
      ctx.beginPath(); ctx.ellipse(0, 4, 15, 16, 0, 0, Math.PI * 2); ctx.fill(); // bulk
      ctx.strokeStyle = '#8a6238'; ctx.lineWidth = 4.4; // club / axe haft
      ctx.beginPath(); ctx.moveTo(13, 14); ctx.lineTo(23, -14); ctx.stroke();
      ctx.fillStyle = '#9aa4b4';
      ctx.beginPath(); ctx.moveTo(23, -20); ctx.lineTo(31, -10); ctx.lineTo(21, -6); ctx.closePath(); ctx.fill();
      head(skin);
      ctx.fillStyle = '#e8e2d0'; // horns + tusks
      ctx.beginPath(); ctx.moveTo(-8, -18); ctx.lineTo(-15, -26); ctx.lineTo(-4, -21); ctx.closePath(); ctx.fill();
      ctx.beginPath(); ctx.moveTo(8, -18); ctx.lineTo(15, -26); ctx.lineTo(4, -21); ctx.closePath(); ctx.fill();
      ctx.beginPath(); ctx.moveTo(-5, -6); ctx.lineTo(-4, -11); ctx.lineTo(-2, -6); ctx.closePath(); ctx.fill();
      ctx.beginPath(); ctx.moveTo(5, -6); ctx.lineTo(4, -11); ctx.lineTo(2, -6); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#1c1408';
      ctx.beginPath(); ctx.arc(-3.4, -14, 1.7, 0, Math.PI * 2); ctx.arc(3.4, -14, 1.7, 0, Math.PI * 2); ctx.fill();
      break;
    }
    case 'stalker': {
      ctx.fillStyle = '#2c2434'; // crouched beast
      ctx.beginPath(); ctx.ellipse(0, 10, 19, 11, 0, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(13, -2, 10, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); // ears
      ctx.moveTo(6, -9); ctx.lineTo(4, -20); ctx.lineTo(11, -12);
      ctx.moveTo(15, -11); ctx.lineTo(17, -21); ctx.lineTo(20, -10);
      ctx.closePath(); ctx.fill();
      ctx.strokeStyle = '#2c2434'; ctx.lineWidth = 4; // tail
      ctx.beginPath(); ctx.moveTo(-17, 8); ctx.quadraticCurveTo(-28, 2, -26, -10); ctx.stroke();
      ctx.strokeStyle = '#e8e2d0'; ctx.lineWidth = 2; // claws
      for (const cx of [8, 14, 20]) { ctx.beginPath(); ctx.moveTo(cx, 19); ctx.lineTo(cx + 4, 24); ctx.stroke(); }
      ctx.fillStyle = '#ffd94a'; // glowing eyes
      ctx.beginPath(); ctx.arc(10, -3, 2, 0, Math.PI * 2); ctx.arc(17, -3, 2, 0, Math.PI * 2); ctx.fill();
      break;
    }
    case 'bonearcher': {
      robe('#3a4048', '#8a94a4');
      ctx.strokeStyle = '#d8d2c0'; ctx.lineWidth = 3.2;
      ctx.beginPath(); ctx.arc(15, -2, 17, -1.25, 1.25); ctx.stroke();
      head('#ece6d4'); // skull
      ctx.fillStyle = '#14181f';
      ctx.beginPath(); ctx.arc(-3.6, -13, 2.8, 0, Math.PI * 2); ctx.arc(3.6, -13, 2.8, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#4ae8d8';
      ctx.beginPath(); ctx.arc(-3.6, -13, 1.2, 0, Math.PI * 2); ctx.arc(3.6, -13, 1.2, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#b8b09a'; ctx.lineWidth = 1.4;
      ctx.beginPath(); ctx.moveTo(-4, -6); ctx.lineTo(4, -6); ctx.stroke();
      break;
    }
    case 'warlock': {
      robe('#241a33', '#3fae6a');
      staff('#d8ffe8', '#3fae6a');
      head('#c8b8a8');
      ctx.fillStyle = '#17102a'; // dark hood
      ctx.beginPath(); ctx.arc(0, -14, 11, Math.PI, 0); ctx.lineTo(11, -4); ctx.lineTo(-11, -4);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#7dff9a';
      ctx.beginPath(); ctx.arc(-3.4, -13, 1.5, 0, Math.PI * 2); ctx.arc(3.4, -13, 1.5, 0, Math.PI * 2); ctx.fill();
      break;
    }
    case 'shaman': {
      robe('#6b4a2a', '#d83a2e');
      staff('#ffe9a8', '#ffb36b');
      head('#a87848');
      ctx.fillStyle = '#e8e2d0'; // mask
      ctx.beginPath(); ctx.ellipse(0, -13, 7.5, 9, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#1c1408';
      ctx.beginPath(); ctx.arc(-3, -15, 1.8, 0, Math.PI * 2); ctx.arc(3, -15, 1.8, 0, Math.PI * 2); ctx.fill();
      for (let i = -2; i <= 2; i++) { // feather crest
        ctx.fillStyle = ['#d83a2e', '#ffb36b', '#3fae6a', '#57b6ff', '#d83a2e'][i + 2];
        ctx.beginPath();
        ctx.moveTo(i * 4, -20); ctx.lineTo(i * 6, -34); ctx.lineTo(i * 4 + 4, -20);
        ctx.closePath(); ctx.fill();
      }
      break;
    }
    case 'dreadlord': {
      ctx.fillStyle = '#8a1616'; // cape
      ctx.beginPath(); ctx.moveTo(-10, -8); ctx.lineTo(-20, 24); ctx.lineTo(16, 24); ctx.lineTo(10, -8);
      ctx.closePath(); ctx.fill();
      robe('#1a1c26', '#8a1616');
      ctx.strokeStyle = '#ff5c3c'; ctx.lineWidth = 3.8; // glowing sword
      ctx.beginPath(); ctx.moveTo(12, 10); ctx.lineTo(24, -18); ctx.stroke();
      head('#3a3f4e');
      ctx.fillStyle = '#10121c'; ctx.fillRect(-8, -22, 16, 10);
      ctx.fillStyle = '#d8d2c0'; // horns
      ctx.beginPath(); ctx.moveTo(-8, -20); ctx.lineTo(-17, -30); ctx.lineTo(-3, -23); ctx.closePath(); ctx.fill();
      ctx.beginPath(); ctx.moveTo(8, -20); ctx.lineTo(17, -30); ctx.lineTo(3, -23); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#ff4a2e';
      ctx.beginPath(); ctx.arc(-3.4, -14, 1.8, 0, Math.PI * 2); ctx.arc(3.4, -14, 1.8, 0, Math.PI * 2); ctx.fill();
      break;
    }
    default: robe('#555', '#999'); head();
  }
  ctx.restore();
}

function drawUnit(ctx, state, u, time) {
  const boss = !!clsOf(u).boss;
  const r = boss ? 34 : 24;
  const lungeOff = u.lunge > 0 ? Math.sin((0.32 - u.lunge) / 0.32 * Math.PI) * 13 : 0;
  const x = u.px + u.lungeX * lungeOff;
  const y = u.py + u.lungeY * lungeOff;
  // Shadow + team base ring.
  ctx.fillStyle = 'rgba(0,0,0,.35)';
  ctx.beginPath(); ctx.ellipse(u.px, u.py + 22, r * 0.95, 9, 0, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = u.side === 'hero' ? '#57b6ff' : '#ff5c4a';
  ctx.lineWidth = 3;
  ctx.beginPath(); ctx.ellipse(u.px, u.py + 20, r * 0.92, 10, 0, 0, Math.PI * 2); ctx.stroke();
  const dimmed = u.side === 'hero' && u.acted && state.phase === 'hero' && !state.over;
  ctx.save();
  if (dimmed) ctx.globalAlpha = 0.55;
  figure(ctx, u.cls, x, y, r, time, u.id * 1.37);
  if (u.flash > 0) {
    ctx.globalAlpha = Math.min(0.75, u.flash * 2.4);
    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.arc(x, y - 4, r * 0.95, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
  // HP bar with number.
  const bw = boss ? 58 : 46, bx = u.px - bw / 2, by = u.py - (boss ? 52 : 42);
  ctx.fillStyle = 'rgba(8,10,16,.85)';
  rr(ctx, bx - 2, by - 8, bw + 4, 17, 5); ctx.fill();
  const frac = Math.max(0, u.hp / u.maxHp);
  ctx.fillStyle = frac > 0.5 ? '#57d95e' : frac > 0.25 ? '#ffb36b' : '#ff5c4a';
  ctx.fillRect(bx, by - 5, bw * frac, 5);
  text(ctx, `${u.hp}`, u.px, by + 5, 11, '#ffffff', 'center');
  if (boss) text(ctx, '★ BOSS', u.px, by - 17, 13, GOLD, 'center');
  if (u.burn > 0) text(ctx, '🔥', u.px + bw / 2 + 9, by, 15, '#ffb36b', 'center');
  if (dimmed) text(ctx, 'DONE', u.px, u.py + 33, 11, 'rgba(255,255,255,.85)', 'center');
}

// ---------- chrome: top bar, panel, buttons ----------
function drawTopBar(ctx, state, time) {
  panel(ctx, 12, 10, 1256, 78);
  text(ctx, '⚑ BANNERFALL', 30, 34, 30, GOLD);
  text(ctx, 'Ashes of the Vale', 32, 64, 16, '#c8d4e8', 'left', 'italic');
  text(ctx, state.mission.name, 330, 32, 21, INK);
  const heroes = alive(state, 'hero').length;
  const foes = alive(state, 'foe').length;
  text(ctx, `Heroes ${heroes}/5   Foes ${foes}   Kills ${state.kills}`, 330, 62, 16, '#c8d4e8', 'left', 'normal');
  // Phase pill.
  const pill = state.over === 'victory' ? ['★ VICTORY', '#2e8a3e']
    : state.over === 'defeat' ? ['✖ DEFEAT', '#8a2e2e']
    : state.phase === 'hero' ? [`▶ PLAYER PHASE — TURN ${state.turn}`, '#2a6ab0']
    : [`▶ ENEMY PHASE — TURN ${state.turn}`, '#b03a2a'];
  rr(ctx, 620, 26, 252, 46, 23);
  ctx.fillStyle = pill[1]; ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,.5)'; ctx.lineWidth = 1.5; ctx.stroke();
  text(ctx, pill[0], 746, 50, 17, '#ffffff', 'center');
  // Turn-order strip: chips sorted by SPD.
  text(ctx, 'TURN ORDER', 892, 24, 12, '#9ab4d8', 'left');
  const order = turnOrder(state).slice(0, 14);
  order.forEach((u, i) => {
    const x = 892 + i * 26.5, y = 34;
    const active = (state.phase === 'hero') === (u.side === 'hero') && !state.over;
    ctx.save();
    ctx.globalAlpha = active ? 1 : 0.45;
    rr(ctx, x, y, 24, 38, 5);
    ctx.fillStyle = u.side === 'hero' ? 'rgba(42,90,150,.9)' : 'rgba(140,45,35,.9)';
    ctx.fill();
    if (state.selected === u) { ctx.strokeStyle = GOLD; ctx.lineWidth = 2.5; ctx.stroke(); }
    figure(ctx, u.cls, x + 12, y + 17, 11, time, u.id);
    text(ctx, `${clsOf(u).spd}`, x + 12, y + 33, 10, '#ffffff', 'center');
    ctx.restore();
  });
}

function forecastStrip(ctx, state) {
  const sel = state.selected;
  const x = PANEL.x + 14, w = PANEL.w - 28, y = 338, h = 42;
  if (state.targeting === 'fireball' && sel && state.hover
      && dist(sel.x, sel.y, state.hover.x, state.hover.y) <= 3) {
    const targets = fireballTargets(state, state.hover.x, state.hover.y);
    rr(ctx, x, y, w, h, 8);
    ctx.fillStyle = 'rgba(150,60,10,.92)'; ctx.fill();
    ctx.strokeStyle = '#ffb36b'; ctx.stroke();
    text(ctx, `🔥 FIREBALL: ${targets.length} foe${targets.length === 1 ? '' : 's'} in the blast`, x + 12, y + 13, 16, '#ffe9cc');
    const detail = targets.map((t) => `${t.name} ${Math.max(1, 13 - clsOf(t).def)}`).join(' · ');
    text(ctx, detail || 'Click a tile within range 3', x + 12, y + 31, 13.5, '#ffd9ae', 'left', 'normal');
    return;
  }
  if (!sel || !state.hover || sel.side !== 'hero' || sel.acted) return;
  const def = unitAt(state, state.hover.x, state.hover.y);
  if (!def || def.side !== 'foe' || !canHit(state, sel, def)) return;
  const f = forecast(state, sel, def);
  rr(ctx, x, y, w, h, 8);
  ctx.fillStyle = 'rgba(120,25,20,.92)'; ctx.fill();
  ctx.strokeStyle = '#ff8a7a'; ctx.stroke();
  text(ctx, `${sel.name} → ${def.name}: ${f.hit}% HIT · ${f.dmg} DMG${f.kill ? ' · LETHAL!' : ''}`,
    x + 12, y + 13, 16.5, '#ffe9e4');
  const counter = f.counter > 0 ? `Counterattack: ${f.counter} dmg back` : 'No counterattack';
  text(ctx, f.cover ? `${counter} · ${f.cover} cover` : counter, x + 12, y + 31, 13.5, '#ffc9be', 'left', 'normal');
}

function drawPanel(ctx, state, time) {
  const px = PANEL.x;
  // Objective.
  panel(ctx, px, 100, PANEL.w, 62);
  text(ctx, '🎯 OBJECTIVE', px + 16, 118, 14, GOLD);
  wrap(ctx, state.mission.objective, px + 16, 140, PANEL.w - 32, 17, INK, 21);
  // Selected-unit card / command help.
  panel(ctx, px, 170, PANEL.w, 218);
  const sel = state.selected;
  const hoverUnit = state.hover ? unitAt(state, state.hover.x, state.hover.y) : null;
  const shown = sel || hoverUnit;
  if (shown) {
    const c = clsOf(shown);
    rr(ctx, px + 14, 184, 92, 104, 10);
    ctx.fillStyle = shown.side === 'hero' ? 'rgba(42,90,150,.55)' : 'rgba(140,45,35,.55)';
    ctx.fill();
    ctx.strokeStyle = shown.side === 'hero' ? '#57b6ff' : '#ff5c4a';
    ctx.lineWidth = 2; ctx.stroke();
    figure(ctx, shown.cls, px + 60, 240, c.boss ? 40 : 34, time, shown.id);
    text(ctx, shown.name, px + 120, 196, 24, INK);
    text(ctx, `${c.label} · ${shown.side === 'hero' ? 'Hero of the Vale' : 'Ashen Horde'}${c.boss ? ' · ★ BOSS' : ''}`,
      px + 120, 220, 15, '#c8d4e8', 'left', 'italic');
    // HP bar.
    const bw = 300;
    ctx.fillStyle = 'rgba(255,255,255,.14)';
    rr(ctx, px + 120, 234, bw, 16, 6); ctx.fill();
    const frac = Math.max(0, shown.hp / shown.maxHp);
    ctx.fillStyle = frac > 0.5 ? '#57d95e' : frac > 0.25 ? '#ffb36b' : '#ff5c4a';
    if (frac > 0) { rr(ctx, px + 120, 234, Math.max(10, bw * frac), 16, 6); ctx.fill(); }
    text(ctx, `HP ${shown.hp}/${shown.maxHp}`, px + 120 + bw / 2, 243, 13.5, '#ffffff', 'center');
    const stats = [
      ['⚔ Attack', c.atk], ['🛡 Defence', c.def], ['👢 Move', c.mov],
      ['🎯 Range', c.range[0] === c.range[1] ? `${c.range[0]}` : `${c.range[0]}–${c.range[1]}`],
    ];
    stats.forEach(([label, v], i) => {
      const sx = px + 120 + (i % 2) * 156, sy = 268 + Math.floor(i / 2) * 26;
      text(ctx, `${label} ${v}`, sx, sy, 16, INK, 'left', 'normal');
    });
    if (shown.burn > 0) text(ctx, '🔥 Burning — 3 dmg at phase start', px + 16, 306, 14.5, '#ffb36b', 'left', 'normal');
    if (c.skill) {
      const ready = shown.cd <= 0 && !shown.acted;
      text(ctx, `Q ${c.skill.name} — ${shown.cd > 0 ? `cooldown ${shown.cd}` : ready ? 'READY' : 'spent'} — ${c.skill.text}`,
        px + 16, 326, 14.5, ready ? '#7dff9a' : '#9ab4d8', 'left', 'normal');
    } else {
      wrap(ctx, c.blurb, px + 16, 322, PANEL.w - 32, 14.5, '#c8d4e8', 19);
    }
    if (sel && sel !== shown) { /* hover card only when nothing selected */ }
  } else {
    text(ctx, '⚑ COMMAND', px + 16, 192, 19, GOLD);
    const lines = [
      'Click a hero to select them. Blue tiles are',
      'movement, red tiles are attack range — hover',
      'a foe to see the damage forecast before you',
      'commit. Forest, ruins and hills grant cover.',
      '',
      'Move + one action per hero. Q = skill,',
      'Tab = next hero, E = end turn, U = undo.',
    ];
    lines.forEach((l, i) => text(ctx, l, px + 16, 222 + i * 22, 15.5, '#d8e2f2', 'left', 'normal'));
  }
  forecastStrip(ctx, state);
  // Battle log.
  panel(ctx, px, 396, PANEL.w, 150);
  text(ctx, '📜 BATTLE LOG', px + 16, 414, 14, GOLD);
  const lines = state.log.slice(-6);
  lines.forEach((l, i) => {
    const newest = i === lines.length - 1;
    wrap(ctx, l, px + 16, 438 + i * 18, PANEL.w - 32, 13.5,
      newest ? '#ffffff' : 'rgba(200,212,232,.72)', 16);
  });
  // Buttons.
  const selHero = sel && sel.side === 'hero' && !sel.acted;
  const skillReady = !!(selHero && clsOf(sel).skill && sel.cd <= 0);
  const btn = (rect, label, fill, fg = '#ffffff', enabled = true) => {
    rr(ctx, rect.x, rect.y, rect.w, rect.h, 12);
    ctx.fillStyle = enabled ? fill : 'rgba(60,70,90,.75)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,.45)'; ctx.lineWidth = 1.5; ctx.stroke();
    text(ctx, label, rect.x + rect.w / 2, rect.y + rect.h / 2, rect.h > 45 ? 19 : 15.5,
      enabled ? fg : 'rgba(255,255,255,.55)', 'center');
  };
  btn(BUTTONS.endTurn, '⏭ END TURN (E)', '#b03a2a', '#fff', state.phase === 'hero' && !state.over);
  btn(BUTTONS.skill, selHero && clsOf(sel).skill ? `✦ ${clsOf(sel).skill.name.toUpperCase()} (Q)` : '✦ SKILL (Q)',
    '#2e8a3e', '#fff', skillReady);
  btn(BUTTONS.undo, '↩ UNDO MOVE (U)', '#3a4a66', '#fff', !!state.undo);
  btn(BUTTONS.sound, isMuted() ? '🔇 SOUND (M)' : '🔊 SOUND (M)', '#3a4a66');
  const hint = HINTS[Math.floor(time / 6) % HINTS.length];
  text(ctx, hint, px + PANEL.w / 2, 686, 13, 'rgba(200,212,232,.8)', 'center', 'italic');
}

function drawBanner(ctx, state) {
  if (!state.banner) return;
  const b = state.banner;
  const alpha = b.t < 0.25 ? b.t / 0.25 : b.t > 1.5 ? Math.max(0, 1 - (b.t - 1.5) / 0.6) : 1;
  ctx.save();
  ctx.globalAlpha = alpha;
  const x = BOARD.x + 90, y = BOARD.y + 210, w = BOARD.cols * BOARD.tile - 180, h = 108;
  rr(ctx, x, y, w, h, 16);
  ctx.fillStyle = 'rgba(10,14,24,.88)'; ctx.fill();
  ctx.strokeStyle = b.color || GOLD; ctx.lineWidth = 2.5; ctx.stroke();
  text(ctx, b.text, x + w / 2, y + 38, 38, b.color || GOLD, 'center');
  if (b.sub) text(ctx, b.sub, x + w / 2, y + 76, 17, INK, 'center', 'italic');
  ctx.restore();
}

function drawEffects(ctx, state) {
  for (const p of state.particles) {
    ctx.globalAlpha = Math.max(0, 1 - p.t / p.life);
    ctx.fillStyle = p.color;
    ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalAlpha = 1;
  for (const f of state.floaters) {
    const rise = f.t * 42;
    ctx.globalAlpha = Math.max(0, 1 - f.t / f.life);
    ctx.font = `bold ${f.big ? 25 : 19}px Georgia, serif`;
    ctx.textAlign = 'center';
    ctx.lineWidth = 4;
    ctx.strokeStyle = 'rgba(8,10,16,.9)';
    ctx.strokeText(f.text, f.x, f.y - rise);
    ctx.fillStyle = f.color;
    ctx.fillText(f.text, f.x, f.y - rise);
  }
  ctx.globalAlpha = 1;
}

function drawTitle(ctx, state, time) {
  ctx.fillStyle = 'rgba(6,10,20,.62)';
  ctx.fillRect(0, 0, VIEW.w, VIEW.h);
  text(ctx, '⚑', VIEW.w / 2, 118, 54, GOLD, 'center');
  ctx.save();
  ctx.shadowColor = 'rgba(255,180,60,.65)';
  ctx.shadowBlur = 34;
  text(ctx, 'BANNERFALL', VIEW.w / 2, 196, 96, GOLD, 'center');
  ctx.restore();
  text(ctx, '— Ashes of the Vale —', VIEW.w / 2, 252, 30, '#e8dcc0', 'center', 'italic');
  panel(ctx, VIEW.w / 2 - 380, 292, 760, 238);
  const story = 'The Ashen Horde has come for the Vale. Five heroes — knight, archer, '
    + 'pyromancer, cleric and lancer — hold the ford, break the ogre warlord, '
    + 'and close the Ashen Gate. Every strike is forecast before you commit: '
    + 'read the odds, use the ground, spend your skills well.';
  wrap(ctx, story, VIEW.w / 2 - 340, 332, 680, 18, INK, 25, 'center');
  const controls = 'Click hero → blue move · red attack · hover foe for forecast   |   '
    + 'Q skill · Tab next hero · E end turn · U undo · M sound';
  wrap(ctx, controls, VIEW.w / 2 - 340, 452, 680, 15.5, '#c8d4e8', 21, 'center');
  if (Math.sin(time * 3.2) > -0.25) {
    text(ctx, '▶  CLICK OR PRESS ENTER TO TAKE THE FIELD', VIEW.w / 2, 592, 24, '#ffffff', 'center');
  }
}

function drawEnd(ctx, state, time) {
  const won = state.over === 'victory';
  ctx.fillStyle = won ? 'rgba(10,30,16,.45)' : 'rgba(30,8,8,.55)';
  ctx.fillRect(0, 0, VIEW.w, VIEW.h);
  // Panel sits high over the board so the standing heroes show below it
  // and the command panel stays readable on the right.
  const w = 600, h = 312, cx = BOARD.x + (BOARD.cols * BOARD.tile) / 2;
  const x = cx - w / 2, y = 74;
  panel(ctx, x, y, w, h, won ? GOLD : '#ff5c4a');
  text(ctx, won ? '★ VICTORY! ★' : 'THE BANNER FALLS', cx, y + 58, 52, won ? GOLD : '#ff8a7a', 'center');
  text(ctx, state.mission.name, cx, y + 104, 20, INK, 'center', 'italic');
  if (won) {
    const stars = starsFor(state);
    text(ctx, '★'.repeat(stars) + '☆'.repeat(3 - stars), cx, y + 152, 46, GOLD, 'center');
  }
  const standing = alive(state, 'hero').length;
  text(ctx, `Turns ${state.turn}   ·   Heroes standing ${standing}/5   ·   Foes defeated ${state.kills}`,
    cx, y + 200, 18, '#d8e2f2', 'center', 'normal');
  const prompt = !won ? 'Press ENTER to try this mission again'
    : state.missionIdx < 2 ? 'Press ENTER for the next mission'
    : 'The Vale is free. Press ENTER to play the campaign again';
  if (Math.sin(time * 3.2) > -0.25) text(ctx, prompt, cx, y + 256, 19, '#ffffff', 'center');
}

// Main entry: screen is 'title' | 'battle' | 'over'.
export function draw(ctx, state, screen, time) {
  ctx.save();
  if (state.shake > 0) {
    const s = state.shake * 16;
    ctx.translate((Math.random() - 0.5) * s, (Math.random() - 0.5) * s);
  }
  drawBackground(ctx, state, time);
  // Board frame.
  rr(ctx, BOARD.x - 8, BOARD.y - 8, BOARD.cols * BOARD.tile + 16, BOARD.rows * BOARD.tile + 16, 14);
  ctx.fillStyle = 'rgba(10,14,24,.92)'; ctx.fill();
  ctx.strokeStyle = 'rgba(255,217,122,.65)'; ctx.lineWidth = 2.5; ctx.stroke();
  for (let y = 0; y < BOARD.rows; y++) for (let x = 0; x < BOARD.cols; x++) drawTile(ctx, state, x, y, time);
  drawOverlays(ctx, state, time);
  const sorted = [...state.units].filter((u) => u.alive).sort((a, b) => a.py - b.py);
  for (const u of sorted) drawUnit(ctx, state, u, time);
  drawEffects(ctx, state);
  text(ctx, 'Hover a foe to preview damage · forest/ruins/hills grant cover',
    BOARD.x + (BOARD.cols * BOARD.tile) / 2, 694, 13.5, 'rgba(220,230,248,.85)', 'center', 'italic');
  drawTopBar(ctx, state, time);
  drawPanel(ctx, state, time);
  drawBanner(ctx, state);
  if (screen === 'title') drawTitle(ctx, state, time);
  if (screen === 'over') drawEnd(ctx, state, time);
  ctx.restore();
}

export { CLASSES, TERRAIN };
