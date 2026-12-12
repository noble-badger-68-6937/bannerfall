// All drawing: the battlefield, terrain, unit figures, range overlays,
// the command panel, turn-order strip, banners and end screens.
// Canvas 2D only; every figure is vector shapes drawn in code.
import { BOARD, CLASSES, HINTS, PANEL, TERRAIN, VIEW } from './config.js';
import { attackTiles, canHit, forecast, foes, heroes, key, reachable,
  starsFor, tileCode, turnOrder, unitAt } from './battle.js';

export const BUTTONS = {
  endTurn: { x: PANEL.x, y: 556, w: 210, h: 54, label: 'END TURN  (E)' },
  skill: { x: PANEL.x + 222, y: 556, w: 218, h: 54, label: 'SKILL  (Q)' },
  undo: { x: PANEL.x, y: 618, w: 210, h: 40, label: 'UNDO MOVE  (U)' },
  mute: { x: PANEL.x + 222, y: 618, w: 218, h: 40, label: 'SOUND  (M)' },
};

const tilePx = (x) => BOARD.x + x * BOARD.tile;
const tilePy = (y) => BOARD.y + y * BOARD.tile;
const hash = (x, y, s = 0) => {
  let h = (x * 374761393 + y * 668265263 + s * 974634211) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function panel(ctx, x, y, w, h, fill = 'rgba(16,22,34,0.88)') {
  roundRect(ctx, x, y, w, h, 10);
  ctx.fillStyle = fill; ctx.fill();
  ctx.strokeStyle = 'rgba(255,217,122,0.35)'; ctx.lineWidth = 1.5; ctx.stroke();
}

function text(ctx, str, x, y, size, color, align = 'left', weight = 'bold') {
  ctx.font = `${weight} ${size}px Georgia, 'Times New Roman', serif`;
  ctx.textAlign = align; ctx.textBaseline = 'middle';
  ctx.fillStyle = color;
  ctx.fillText(str, x, y);
}

function wrapText(ctx, str, x, y, maxW, size, color, lh = 19) {
  ctx.font = `${size}px Georgia, serif`;
  ctx.textAlign = 'left'; ctx.textBaseline = 'middle'; ctx.fillStyle = color;
  const words = str.split(' ');
  let line = '', yy = y;
  for (const w of words) {
    if (ctx.measureText(line + w).width > maxW && line) {
      ctx.fillText(line.trim(), x, yy); yy += lh; line = '';
    }
    line += w + ' ';
  }
  if (line.trim()) ctx.fillText(line.trim(), x, yy);
  return yy;
}

// --- Terrain ---------------------------------------------------------------
function drawTile(ctx, b, x, y, t) {
  const px = tilePx(x), py = tilePy(y), s = BOARD.tile;
  const pal = b.mission.palette;
  const code = tileCode(b, x, y);
  ctx.fillStyle = pal.plain[(x + y) % 2];
  ctx.fillRect(px, py, s, s);
  // deterministic grass tufts / pebbles
  ctx.strokeStyle = 'rgba(0,0,0,0.18)'; ctx.lineWidth = 1.4;
  for (let i = 0; i < 3; i++) {
    const gx = px + 8 + hash(x, y, i) * (s - 16), gy = py + 10 + hash(y, x, i + 9) * (s - 16);
    ctx.beginPath(); ctx.moveTo(gx, gy); ctx.lineTo(gx - 2, gy - 5);
    ctx.moveTo(gx + 3, gy); ctx.lineTo(gx + 5, gy - 6); ctx.stroke();
  }
  if (code === 'F') {
    for (const [ox, oy, sc] of [[18, 40, 1], [42, 34, 1.25], [30, 50, 0.85]]) {
      ctx.fillStyle = '#5a4030'; ctx.fillRect(px + ox - 2, py + oy - 6, 4, 8);
      ctx.fillStyle = pal.forest;
      for (let i = 0; i < 3; i++) {
        const w = (22 - i * 5) * sc, yy = py + oy - 8 - i * 11 * sc;
        ctx.beginPath();
        ctx.moveTo(px + ox - w / 2, yy); ctx.lineTo(px + ox + w / 2, yy);
        ctx.lineTo(px + ox, yy - 15 * sc); ctx.closePath(); ctx.fill();
      }
      ctx.fillStyle = 'rgba(255,255,255,0.14)';
      ctx.beginPath(); ctx.moveTo(px + ox, py + oy - 38 * sc);
      ctx.lineTo(px + ox + 5 * sc, py + oy - 24 * sc); ctx.lineTo(px + ox, py + oy - 24 * sc);
      ctx.closePath(); ctx.fill();
    }
  } else if (code === 'H') {
    ctx.fillStyle = pal.hill;
    ctx.beginPath(); ctx.ellipse(px + 32, py + 46, 27, 15, 0, Math.PI, 0); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.22)';
    ctx.beginPath(); ctx.ellipse(px + 24, py + 38, 13, 7, -0.4, Math.PI, 0); ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.25)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(px + 14, py + 48); ctx.lineTo(px + 50, py + 48); ctx.stroke();
    text(ctx, '▲', px + 52, py + 14, 13, '#fff3cf', 'center');
  } else if (code === 'R') {
    ctx.fillStyle = pal.ruins;
    ctx.fillRect(px + 8, py + 44, 48, 10);
    ctx.fillRect(px + 12, py + 16, 9, 30); ctx.fillRect(px + 43, py + 22, 9, 24);
    ctx.fillRect(px + 8, py + 10, 30, 8);
    ctx.fillStyle = 'rgba(0,0,0,0.22)';
    ctx.fillRect(px + 12, py + 16, 3, 30); ctx.fillRect(px + 43, py + 22, 3, 24);
    ctx.strokeStyle = 'rgba(0,0,0,0.3)'; ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.moveTo(px + 26, py + 50); ctx.lineTo(px + 34, py + 42); ctx.stroke();
  } else if (code === '~') {
    ctx.fillStyle = pal.water; ctx.fillRect(px, py, s, s);
    ctx.strokeStyle = 'rgba(255,255,255,0.4)'; ctx.lineWidth = 2;
    for (let i = 0; i < 3; i++) {
      const wy = py + 14 + i * 18, off = Math.sin(t * 1.6 + x * 1.3 + i * 2) * 4;
      ctx.beginPath();
      ctx.moveTo(px + 8 + off, wy); ctx.quadraticCurveTo(px + 22 + off, wy - 5, px + 36 + off, wy);
      ctx.quadraticCurveTo(px + 48 + off, wy + 5, px + 58 + off, wy); ctx.stroke();
    }
  } else if (code === '=') {
    ctx.fillStyle = pal.water; ctx.fillRect(px, py, s, s);
    ctx.fillStyle = '#8a6844'; ctx.fillRect(px, py + 8, s, s - 16);
    ctx.strokeStyle = 'rgba(0,0,0,0.35)'; ctx.lineWidth = 2;
    for (let i = 0; i <= 4; i++) {
      ctx.beginPath(); ctx.moveTo(px + i * 16, py + 8); ctx.lineTo(px + i * 16, py + s - 8); ctx.stroke();
    }
    ctx.fillStyle = '#6e5133'; ctx.fillRect(px, py + 8, s, 5); ctx.fillRect(px, py + s - 13, s, 5);
  } else if (code === '^') {
    ctx.fillStyle = '#5c5666';
    ctx.beginPath(); ctx.moveTo(px + 6, py + 54); ctx.lineTo(px + 30, py + 12);
    ctx.lineTo(px + 46, py + 34); ctx.lineTo(px + 58, py + 54); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#e8ecf4';
    ctx.beginPath(); ctx.moveTo(px + 30, py + 12); ctx.lineTo(px + 38, py + 25);
    ctx.lineTo(px + 30, py + 29); ctx.lineTo(px + 23, py + 24); ctx.closePath(); ctx.fill();
  } else if (code === '*') {
    const glow = 0.55 + Math.sin(t * 3 + x * 2 + y) * 0.25;
    ctx.strokeStyle = `rgba(255,${110 + glow * 60},40,${glow})`; ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(px + 6, py + 50); ctx.lineTo(px + 24, py + 34); ctx.lineTo(px + 34, py + 42);
    ctx.lineTo(px + 52, py + 20); ctx.stroke();
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(px + 24, py + 34); ctx.lineTo(px + 16, py + 18); ctx.stroke();
  }
  ctx.strokeStyle = 'rgba(10,16,24,0.35)'; ctx.lineWidth = 1;
  ctx.strokeRect(px + 0.5, py + 0.5, s - 1, s - 1);
}

// --- Unit figures ----------------------------------------------------------
// Each class is a distinct silhouette drawn around (cx, cy) with radius r.
function drawFigure(ctx, u, cx, cy, r, t) {
  const bob = Math.sin(t * 2.4 + u.id * 1.7) * 1.6;
  cy += bob;
  const skin = '#f0c8a0';
  const robe = (color, trim) => {
    ctx.fillStyle = color;
    ctx.beginPath(); ctx.moveTo(cx - r * 0.62, cy + r * 0.95);
    ctx.lineTo(cx - r * 0.34, cy - r * 0.25); ctx.lineTo(cx + r * 0.34, cy - r * 0.25);
    ctx.lineTo(cx + r * 0.62, cy + r * 0.95); ctx.closePath(); ctx.fill();
    ctx.fillStyle = trim; ctx.fillRect(cx - r * 0.5, cy + r * 0.72, r, r * 0.14);
  };
  const head = (color = skin, rad = 0.34) => {
    ctx.fillStyle = color;
    ctx.beginPath(); ctx.arc(cx, cy - r * 0.52, r * rad, 0, Math.PI * 2); ctx.fill();
  };
  const eyes = (color = '#222') => {
    ctx.fillStyle = color;
    ctx.beginPath(); ctx.arc(cx - r * 0.12, cy - r * 0.52, r * 0.045, 0, Math.PI * 2);
    ctx.arc(cx + r * 0.12, cy - r * 0.52, r * 0.045, 0, Math.PI * 2); ctx.fill();
  };
  const staff = (orb) => {
    ctx.strokeStyle = '#6e5133'; ctx.lineWidth = r * 0.11;
    ctx.beginPath(); ctx.moveTo(cx + r * 0.55, cy + r * 0.9);
    ctx.lineTo(cx + r * 0.72, cy - r * 0.95); ctx.stroke();
    const pulse = 1 + Math.sin(t * 5 + u.id) * 0.15;
    ctx.fillStyle = orb;
    ctx.beginPath(); ctx.arc(cx + r * 0.74, cy - r * 1.02, r * 0.2 * pulse, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    ctx.beginPath(); ctx.arc(cx + r * 0.68, cy - r * 1.08, r * 0.07, 0, Math.PI * 2); ctx.fill();
  };
  const sword = (color = '#dfe7f2') => {
    ctx.strokeStyle = color; ctx.lineWidth = r * 0.13; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(cx + r * 0.42, cy + r * 0.3);
    ctx.lineTo(cx + r * 0.95, cy - r * 0.55); ctx.stroke();
    ctx.strokeStyle = '#c9a44a'; ctx.lineWidth = r * 0.1;
    ctx.beginPath(); ctx.moveTo(cx + r * 0.3, cy + r * 0.12);
    ctx.lineTo(cx + r * 0.56, cy + r * 0.42); ctx.stroke();
  };
  const bow = (color = '#8a6844') => {
    ctx.strokeStyle = color; ctx.lineWidth = r * 0.1;
    ctx.beginPath(); ctx.arc(cx + r * 0.45, cy - r * 0.05, r * 0.72, -1.15, 1.15); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.8)'; ctx.lineWidth = 1.4;
    const bx = cx + r * 0.45 + Math.cos(1.15) * r * 0.72;
    ctx.beginPath(); ctx.moveTo(bx, cy - r * 0.05 - Math.sin(1.15) * r * 0.72);
    ctx.lineTo(bx, cy - r * 0.05 + Math.sin(1.15) * r * 0.72); ctx.stroke();
    ctx.strokeStyle = '#e8dcc0'; ctx.lineWidth = r * 0.07;
    ctx.beginPath(); ctx.moveTo(cx - r * 0.1, cy - r * 0.05);
    ctx.lineTo(cx + r * 0.95, cy - r * 0.05); ctx.stroke();
  };

  switch (u.cls) {
    case 'knight': {
      robe('#3f6fb5', '#c9a44a'); head('#c8d2de', 0.36);
      ctx.fillStyle = '#e05545'; // plume
      ctx.beginPath(); ctx.ellipse(cx, cy - r * 0.92, r * 0.14, r * 0.3, 0.3, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#22344d'; ctx.fillRect(cx - r * 0.26, cy - r * 0.58, r * 0.52, r * 0.12);
      ctx.fillStyle = '#dfe7f2'; // shield
      ctx.beginPath(); ctx.moveTo(cx - r * 0.78, cy - r * 0.3); ctx.lineTo(cx - r * 0.3, cy - r * 0.3);
      ctx.lineTo(cx - r * 0.3, cy + r * 0.45); ctx.lineTo(cx - r * 0.54, cy + r * 0.78);
      ctx.lineTo(cx - r * 0.78, cy + r * 0.45); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#3f6fb5';
      ctx.beginPath(); ctx.moveTo(cx - r * 0.7, cy - r * 0.2); ctx.lineTo(cx - r * 0.38, cy - r * 0.2);
      ctx.lineTo(cx - r * 0.54, cy + r * 0.5); ctx.closePath(); ctx.fill();
      text(ctx, '⚑', cx - r * 0.54, cy + r * 0.08, r * 0.5, '#ffd97a', 'center');
      sword();
      break;
    }
    case 'archer': {
      robe('#3e7a44', '#8a6844'); head();
      ctx.fillStyle = '#2e5c34'; // hood
      ctx.beginPath(); ctx.arc(cx, cy - r * 0.56, r * 0.42, Math.PI * 0.95, Math.PI * 2.05);
      ctx.lineTo(cx + r * 0.3, cy - r * 0.3); ctx.lineTo(cx - r * 0.3, cy - r * 0.3);
      ctx.closePath(); ctx.fill();
      eyes(); bow();
      break;
    }
    case 'mage': {
      robe('#6b3fa0', '#ff9a5c'); head(); eyes();
      ctx.fillStyle = '#4a2a73'; // pointed hat
      ctx.beginPath(); ctx.moveTo(cx - r * 0.45, cy - r * 0.72);
      ctx.lineTo(cx + r * 0.45, cy - r * 0.72); ctx.lineTo(cx + r * 0.12, cy - r * 1.45);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#ffd97a';
      ctx.beginPath(); ctx.arc(cx + r * 0.12, cy - r * 1.45, r * 0.09, 0, Math.PI * 2); ctx.fill();
      staff('#ff7a3c');
      break;
    }
    case 'cleric': {
      robe('#f2ead8', '#c9a44a'); head(); eyes();
      ctx.strokeStyle = '#ffd97a'; ctx.lineWidth = r * 0.09; // halo
      ctx.beginPath(); ctx.ellipse(cx, cy - r * 1.02, r * 0.34, r * 0.12, 0, 0, Math.PI * 2); ctx.stroke();
      ctx.fillStyle = '#7a4a2e'; ctx.fillRect(cx - r * 0.36, cy - r * 0.88, r * 0.72, r * 0.24);
      staff('#ffe9a8');
      break;
    }
    case 'lancer': {
      // horse
      ctx.fillStyle = '#8a5a3a';
      ctx.beginPath(); ctx.ellipse(cx - r * 0.05, cy + r * 0.42, r * 0.78, r * 0.4, 0, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.ellipse(cx + r * 0.68, cy + r * 0.05, r * 0.3, r * 0.2, -0.6, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#8a5a3a'; ctx.lineWidth = r * 0.16; ctx.lineCap = 'round';
      for (const lx of [-0.55, -0.25, 0.35, 0.6]) {
        ctx.beginPath(); ctx.moveTo(cx + r * lx, cy + r * 0.65);
        ctx.lineTo(cx + r * lx, cy + r * 1.0); ctx.stroke();
      }
      ctx.strokeStyle = '#5a3a24'; ctx.lineWidth = r * 0.13;
      ctx.beginPath(); ctx.moveTo(cx - r * 0.8, cy + r * 0.3);
      ctx.quadraticCurveTo(cx - r * 1.05, cy + r * 0.6, cx - r * 0.9, cy + r * 0.9); ctx.stroke();
      ctx.fillStyle = '#b03a2e'; ctx.fillRect(cx - r * 0.5, cy + r * 0.12, r * 0.85, r * 0.34);
      ctx.fillStyle = '#3f6fb5'; // rider torso above the horse
      ctx.beginPath(); ctx.moveTo(cx - r * 0.34, cy + r * 0.22);
      ctx.lineTo(cx - r * 0.26, cy - r * 0.42); ctx.lineTo(cx + r * 0.3, cy - r * 0.42);
      ctx.lineTo(cx + r * 0.38, cy + r * 0.22); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#ffd97a'; ctx.fillRect(cx - r * 0.3, cy + r * 0.08, r * 0.64, r * 0.12);
      head('#c8d2de', 0.33);
      ctx.fillStyle = '#e05545';
      ctx.beginPath(); ctx.ellipse(cx, cy - r * 0.9, r * 0.12, r * 0.26, 0.3, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#dfe7f2'; ctx.lineWidth = r * 0.1; // lance
      ctx.beginPath(); ctx.moveTo(cx + r * 0.2, cy + r * 0.15);
      ctx.lineTo(cx + r * 1.25, cy - r * 0.35); ctx.stroke();
      ctx.fillStyle = '#e05545'; // pennant
      ctx.beginPath(); ctx.moveTo(cx + r * 0.85, cy - r * 0.22);
      ctx.lineTo(cx + r * 0.55, cy - r * 0.02); ctx.lineTo(cx + r * 0.9, cy + r * 0.02);
      ctx.closePath(); ctx.fill();
      break;
    }
    case 'brute': case 'ogre': {
      const big = u.cls === 'ogre';
      robe(big ? '#8a5f3a' : '#7a8a4a', '#3a2c1c');
      head(big ? '#a8b07a' : '#8fa35c', 0.4); eyes('#7a1f1f');
      ctx.strokeStyle = '#e8dcc0'; ctx.lineWidth = r * 0.13; ctx.lineCap = 'round'; // horns
      ctx.beginPath(); ctx.moveTo(cx - r * 0.32, cy - r * 0.78);
      ctx.quadraticCurveTo(cx - r * 0.75, cy - r * 0.95, cx - r * 0.8, cy - r * 0.55); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(cx + r * 0.32, cy - r * 0.78);
      ctx.quadraticCurveTo(cx + r * 0.75, cy - r * 0.95, cx + r * 0.8, cy - r * 0.55); ctx.stroke();
      ctx.fillStyle = '#fff'; // tusks
      ctx.beginPath(); ctx.moveTo(cx - r * 0.18, cy - r * 0.28);
      ctx.lineTo(cx - r * 0.1, cy - r * 0.44); ctx.lineTo(cx - r * 0.02, cy - r * 0.28); ctx.fill();
      ctx.beginPath(); ctx.moveTo(cx + r * 0.04, cy - r * 0.28);
      ctx.lineTo(cx + r * 0.12, cy - r * 0.44); ctx.lineTo(cx + r * 0.2, cy - r * 0.28); ctx.fill();
      ctx.strokeStyle = '#6e5133'; ctx.lineWidth = r * 0.16; // club / axe haft
      ctx.beginPath(); ctx.moveTo(cx + r * 0.45, cy + r * 0.4);
      ctx.lineTo(cx + r * 0.95, cy - r * 0.6); ctx.stroke();
      ctx.fillStyle = big ? '#5a4030' : '#b8c2cc';
      if (big) { ctx.beginPath(); ctx.ellipse(cx + r * 1.0, cy - r * 0.72, r * 0.3, r * 0.42, 0.5, 0, Math.PI * 2); ctx.fill(); }
      else {
        ctx.beginPath(); ctx.moveTo(cx + r * 0.78, cy - r * 0.85);
        ctx.quadraticCurveTo(cx + r * 1.3, cy - r * 0.55, cx + r * 0.85, cy - r * 0.2);
        ctx.closePath(); ctx.fill();
      }
      break;
    }
    case 'stalker': {
      ctx.fillStyle = '#3a3348'; // crouched beast body
      ctx.beginPath(); ctx.ellipse(cx, cy + r * 0.35, r * 0.8, r * 0.45, 0, 0, Math.PI * 2); ctx.fill();
      head('#4a4258', 0.36);
      ctx.fillStyle = '#3a3348'; // ears
      for (const s of [-1, 1]) {
        ctx.beginPath(); ctx.moveTo(cx + s * r * 0.3, cy - r * 0.78);
        ctx.lineTo(cx + s * r * 0.52, cy - r * 1.15); ctx.lineTo(cx + s * r * 0.08, cy - r * 0.9);
        ctx.closePath(); ctx.fill();
      }
      eyes('#ffd97a');
      ctx.strokeStyle = '#dfe7f2'; ctx.lineWidth = r * 0.09; // claws
      for (const s of [-1, 1]) for (let i = 0; i < 3; i++) {
        ctx.beginPath(); ctx.moveTo(cx + s * r * (0.5 + i * 0.14), cy + r * 0.72);
        ctx.lineTo(cx + s * r * (0.62 + i * 0.14), cy + r * 0.95); ctx.stroke();
      }
      break;
    }
    case 'bonearcher': {
      robe('#4a4a52', '#8d8578'); head('#e8e4d8', 0.36);
      ctx.fillStyle = '#222';
      ctx.beginPath(); ctx.arc(cx - r * 0.13, cy - r * 0.55, r * 0.09, 0, Math.PI * 2);
      ctx.arc(cx + r * 0.13, cy - r * 0.55, r * 0.09, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#7ee8c8';
      ctx.beginPath(); ctx.arc(cx - r * 0.13, cy - r * 0.55, r * 0.035, 0, Math.PI * 2);
      ctx.arc(cx + r * 0.13, cy - r * 0.55, r * 0.035, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#222'; ctx.lineWidth = 1.6;
      for (let i = -1; i <= 1; i++) {
        ctx.beginPath(); ctx.moveTo(cx + i * r * 0.12, cy - r * 0.36);
        ctx.lineTo(cx + i * r * 0.12, cy - r * 0.24); ctx.stroke();
      }
      bow('#cbbfa5');
      break;
    }
    case 'warlock': case 'dreadlord': {
      const dl = u.cls === 'dreadlord';
      if (dl) { // cape
        ctx.fillStyle = '#8a2432';
        ctx.beginPath(); ctx.moveTo(cx - r * 0.4, cy - r * 0.4);
        ctx.lineTo(cx - r * 0.95, cy + r * 1.0); ctx.lineTo(cx + r * 0.2, cy + r * 1.0);
        ctx.closePath(); ctx.fill();
      }
      robe(dl ? '#2c2c38' : '#3c2a4a', dl ? '#e05545' : '#7ee8c8');
      head(dl ? '#c8ccd8' : '#d8b898', 0.35); eyes('#ff5c4a');
      if (dl) {
        ctx.strokeStyle = '#1c1c26'; ctx.lineWidth = r * 0.14; ctx.lineCap = 'round';
        for (const s of [-1, 1]) {
          ctx.beginPath(); ctx.moveTo(cx + s * r * 0.28, cy - r * 0.8);
          ctx.quadraticCurveTo(cx + s * r * 0.7, cy - r * 1.05, cx + s * r * 0.78, cy - r * 0.7);
          ctx.stroke();
        }
        sword('#ffb3a0');
      } else {
        ctx.fillStyle = '#2a1e38'; // deep hood
        ctx.beginPath(); ctx.arc(cx, cy - r * 0.58, r * 0.46, Math.PI * 0.9, Math.PI * 2.1);
        ctx.lineTo(cx + r * 0.34, cy - r * 0.25); ctx.lineTo(cx - r * 0.34, cy - r * 0.25);
        ctx.closePath(); ctx.fill();
        staff('#7ee8c8');
      }
      break;
    }
    case 'shaman': {
      robe('#7a4a6e', '#ffd97a'); head('#a87a52', 0.36);
      ctx.fillStyle = '#e8dcc0'; // mask
      ctx.beginPath(); ctx.ellipse(cx, cy - r * 0.52, r * 0.3, r * 0.38, 0, 0, Math.PI * 2); ctx.fill();
      eyes('#7a1f1f');
      ctx.strokeStyle = '#e05545'; ctx.lineWidth = r * 0.07;
      ctx.beginPath(); ctx.moveTo(cx - r * 0.2, cy - r * 0.34);
      ctx.lineTo(cx + r * 0.2, cy - r * 0.34); ctx.stroke();
      for (let i = 0; i < 5; i++) { // feather crest
        ctx.strokeStyle = ['#e05545', '#ffd97a', '#7ee8c8'][i % 3]; ctx.lineWidth = r * 0.09;
        ctx.beginPath(); ctx.moveTo(cx, cy - r * 0.85);
        ctx.lineTo(cx + (i - 2) * r * 0.22, cy - r * 1.3); ctx.stroke();
      }
      staff('#ffd97a');
      break;
    }
    default: robe('#888', '#555'); head(); eyes();
  }
}

function drawUnit(ctx, b, u, t) {
  const cx = tilePx(u.px) + BOARD.tile / 2;
  const cy = tilePy(u.py) + BOARD.tile / 2;
  const boss = CLASSES[u.cls].boss;
  const r = boss ? 34 : 24;
  // team base ring + shadow
  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  ctx.beginPath(); ctx.ellipse(cx, cy + r * 0.92, r * 0.85, r * 0.3, 0, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = u.side === 'hero' ? '#57b6ff' : '#ff5c4a';
  ctx.lineWidth = 3.5;
  ctx.beginPath(); ctx.ellipse(cx, cy + r * 0.92, r * 0.85, r * 0.3, 0, 0, Math.PI * 2); ctx.stroke();
  ctx.fillStyle = u.side === 'hero' ? 'rgba(87,182,255,0.2)' : 'rgba(255,92,74,0.2)';
  ctx.beginPath(); ctx.ellipse(cx, cy + r * 0.92, r * 0.85, r * 0.3, 0, 0, Math.PI * 2); ctx.fill();

  const done = u.side === 'hero' && u.acted && b.phase === 'hero';
  ctx.save();
  if (done) ctx.globalAlpha = 0.55;
  if (u.flash > 0) { ctx.shadowColor = '#fff'; ctx.shadowBlur = 18; }
  const lx = u.lunge > 0 ? u.lungeDir[0] * Math.sin((0.28 - u.lunge) / 0.28 * Math.PI) * 14 : 0;
  const ly = u.lunge > 0 ? u.lungeDir[1] * Math.sin((0.28 - u.lunge) / 0.28 * Math.PI) * 14 : 0;
  drawFigure(ctx, u, cx + lx, cy + ly - 4, r, t);
  ctx.restore();

  if (u.burn > 0) {
    text(ctx, '🔥', cx + r * 0.8, cy - r * 0.9, 15, '#ff9a5c', 'center');
  }
  // HP bar + number
  const bw = boss ? 56 : 46, bx = cx - bw / 2, by = tilePy(u.py) + 3;
  ctx.fillStyle = 'rgba(8,12,20,0.85)'; roundRect(ctx, bx - 1, by - 1, bw + 2, 11, 3); ctx.fill();
  const frac = Math.max(0, u.hp / u.maxHp);
  ctx.fillStyle = frac > 0.5 ? '#5fd35f' : frac > 0.25 ? '#ffc44d' : '#ff5c4a';
  if (frac > 0) { roundRect(ctx, bx, by, bw * frac, 9, 3); ctx.fill(); }
  text(ctx, `${Math.max(0, u.hp)}`, cx, by + 4.5, 10, '#fff', 'center');
  if (done) text(ctx, 'DONE', cx, cy + r + 9, 10, '#bcd3e8', 'center');
  if (boss) text(ctx, '★ BOSS', cx, by - 10, 11, '#ffd97a', 'center');
}

// --- Overlays --------------------------------------------------------------
function drawOverlays(ctx, b, game, t) {
  const sel = b.selected;
  const hl = (x, y, fill, stroke) => {
    ctx.fillStyle = fill;
    ctx.fillRect(tilePx(x) + 2, tilePy(y) + 2, BOARD.tile - 4, BOARD.tile - 4);
    if (stroke) {
      ctx.strokeStyle = stroke; ctx.lineWidth = 2.5;
      ctx.strokeRect(tilePx(x) + 2, tilePy(y) + 2, BOARD.tile - 4, BOARD.tile - 4);
    }
  };
  if (sel && sel.alive && b.phase === 'hero' && !game.animating) {
    if (b.targeting === 'fireball') {
      for (const tile of attackTiles(b, { ...sel, cls: 'archer' })) {
        hl(tile.x, tile.y, 'rgba(255,122,60,0.16)');
      }
      if (b.hover) {
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
          const x = b.hover.x + dx, y = b.hover.y + dy;
          if (x >= 0 && y >= 0 && x < BOARD.cols && y < BOARD.rows) {
            hl(x, y, 'rgba(255,90,40,0.45)', '#ffb37a');
          }
        }
      }
    } else if (!sel.acted) {
      if (!sel.moved) {
        for (const k of game.reach.keys()) {
          const [x, y] = k.split(',').map(Number);
          if (x === sel.x && y === sel.y) continue;
          hl(x, y, 'rgba(60,140,255,0.48)', 'rgba(160,210,255,0.55)');
          ctx.fillStyle = 'rgba(220,240,255,0.9)';
          ctx.beginPath(); ctx.arc(tilePx(x) + 32, tilePy(y) + 32, 4, 0, Math.PI * 2); ctx.fill();
        }
      }
      for (const tile of attackTiles(b, sel)) {
        const occ = unitAt(b, tile.x, tile.y);
        if (occ && occ.side === 'foe') hl(tile.x, tile.y, 'rgba(255,60,45,0.4)', '#ff8a7a');
        else if (!sel.moved) hl(tile.x, tile.y, 'rgba(255,60,45,0.22)');
      }
      if (sel.cls === 'cleric') {
        for (const h of heroes(b)) {
          const d = Math.abs(h.x - sel.x) + Math.abs(h.y - sel.y);
          if (h !== sel && d <= 2 && h.hp < h.maxHp) hl(h.x, h.y, 'rgba(90,220,120,0.4)', '#8fe388');
        }
      }
      // path preview to hovered move tile
      if (b.hover && !sel.moved && game.reach.has(key(b.hover.x, b.hover.y))
        && !(b.hover.x === sel.x && b.hover.y === sel.y)) {
        ctx.strokeStyle = '#ffe9a8'; ctx.lineWidth = 4; ctx.lineCap = 'round';
        ctx.setLineDash([2, 9]);
        ctx.beginPath();
        let k = key(b.hover.x, b.hover.y);
        const pts = [];
        while (k) { const [x, y] = k.split(',').map(Number); pts.unshift([x, y]); k = game.reach.get(k)?.prev; }
        pts.forEach(([x, y], i) => {
          const cx = tilePx(x) + 32, cy = tilePy(y) + 32;
          if (i === 0) ctx.moveTo(cx, cy); else ctx.lineTo(cx, cy);
        });
        ctx.stroke(); ctx.setLineDash([]);
        const cost = game.reach.get(key(b.hover.x, b.hover.y)).cost;
        text(ctx, `${cost} move`, tilePx(b.hover.x) + 32, tilePy(b.hover.y) + 12, 12, '#ffe9a8', 'center');
      }
    }
    // selection ring
    const pulse = 1 + Math.sin(t * 5) * 0.06;
    ctx.strokeStyle = '#ffd97a'; ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.ellipse(tilePx(sel.px) + 32, tilePy(sel.py) + 32 + 21, 24 * pulse, 9 * pulse, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
  // keyboard cursor
  if (game.showCursor) {
    const { x, y } = b.cursor;
    ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 3;
    const px = tilePx(x), py = tilePy(y), s = BOARD.tile, c = 14;
    for (const [cx, cy, dx, dy] of [[px, py, 1, 1], [px + s, py, -1, 1], [px, py + s, 1, -1], [px + s, py + s, -1, -1]]) {
      ctx.beginPath(); ctx.moveTo(cx + dx * c, cy); ctx.lineTo(cx, cy); ctx.lineTo(cx, cy + dy * c); ctx.stroke();
    }
  }
}

// --- HUD -------------------------------------------------------------------
function drawTopBar(ctx, b, game) {
  panel(ctx, 12, 10, VIEW.w - 24, 78, 'rgba(12,18,30,0.92)');
  text(ctx, '⚑ BANNERFALL', 28, 34, 27, '#ffd97a');
  text(ctx, 'Ashes of the Vale', 30, 62, 14, '#bcd3e8', 'left', 'normal');
  text(ctx, b.mission.name, 330, 34, 19, '#ffffff');
  const phaseText = b.over ? (b.over === 'victory' ? 'VICTORY!' : 'DEFEAT')
    : b.phase === 'hero' ? `▶ PLAYER PHASE — TURN ${b.turn}` : `▶ ENEMY PHASE — TURN ${b.turn}`;
  const phaseColor = b.over === 'victory' ? '#8fe388' : b.phase === 'hero' ? '#57b6ff' : '#ff8a7a';
  roundRect(ctx, 330, 50, 300, 28, 8);
  ctx.fillStyle = 'rgba(255,255,255,0.08)'; ctx.fill();
  text(ctx, phaseText, 342, 65, 16, phaseColor);
  text(ctx, `Heroes ${heroes(b).length}/5   Foes ${foes(b).length}   Kills ${b.kills}`,
    648, 65, 15, '#e8eef8');
  // turn-order strip
  text(ctx, 'TURN ORDER', 880, 24, 11, '#8fa3bd', 'left');
  const order = turnOrder(b).slice(0, 14);
  order.forEach((u, i) => {
    const x = 880 + i * 27, y = 36;
    const active = (b.phase === 'hero') === (u.side === 'hero') && !b.over;
    roundRect(ctx, x, y, 24, 38, 5);
    ctx.fillStyle = u.side === 'hero' ? 'rgba(63,111,181,0.85)' : 'rgba(150,52,44,0.85)';
    ctx.globalAlpha = active ? 1 : 0.45; ctx.fill(); ctx.globalAlpha = 1;
    if (b.selected === u) { ctx.strokeStyle = '#ffd97a'; ctx.lineWidth = 2.5; ctx.stroke(); }
    ctx.save();
    ctx.beginPath(); ctx.rect(x, y, 24, 38); ctx.clip();
    drawFigure(ctx, u, x + 12, y + 22, 11, 0);
    ctx.restore();
    text(ctx, `${CLASSES[u.cls].spd}`, x + 12, y + 33, 9, '#fff', 'center');
  });
}

function statLine(ctx, x, y, label, value) {
  text(ctx, label, x, y, 13, '#8fa3bd');
  text(ctx, value, x + 118, y, 15, '#ffffff', 'right');
}

function drawPanel(ctx, b, game) {
  const x = PANEL.x, w = PANEL.w;
  // objective
  panel(ctx, x, 100, w, 62);
  text(ctx, '⚔ OBJECTIVE', x + 16, 118, 14, '#ffd97a');
  wrapText(ctx, b.mission.objective, x + 16, 140, w - 32, 15, '#ffffff');

  // selected unit / forecast
  panel(ctx, x, 170, w, 218);
  const sel = b.selected;
  const hoverUnit = b.hover ? unitAt(b, b.hover.x, b.hover.y) : null;
  if (sel) {
    const c = CLASSES[sel.cls];
    ctx.save();
    roundRect(ctx, x + 14, 184, 74, 92, 8); ctx.clip();
    ctx.fillStyle = sel.side === 'hero' ? 'rgba(63,111,181,0.5)' : 'rgba(150,52,44,0.5)';
    ctx.fillRect(x + 14, 184, 74, 92);
    drawFigure(ctx, sel, x + 51, 238, 30, game.time);
    ctx.restore();
    text(ctx, sel.name, x + 100, 196, 21, '#ffffff');
    text(ctx, `${c.name}${c.boss ? ' ★ BOSS' : ''} — ${sel.side === 'hero' ? 'Vale hero' : 'Ashen Horde'}`,
      x + 100, 220, 13, sel.side === 'hero' ? '#8fd3ff' : '#ff8a7a');
    // hp bar
    roundRect(ctx, x + 100, 234, 220, 15, 4);
    ctx.fillStyle = 'rgba(255,255,255,0.14)'; ctx.fill();
    const frac = Math.max(0, sel.hp / sel.maxHp);
    ctx.fillStyle = frac > 0.5 ? '#5fd35f' : frac > 0.25 ? '#ffc44d' : '#ff5c4a';
    if (frac > 0) { roundRect(ctx, x + 100, 234, 220 * frac, 15, 4); ctx.fill(); }
    text(ctx, `HP ${Math.max(0, sel.hp)} / ${sel.maxHp}`, x + 210, 242, 12, '#fff', 'center');
    statLine(ctx, x + 100, 266, 'Attack', `${c.atk}`);
    statLine(ctx, x + 100, 288, 'Defence', `${c.def}`);
    statLine(ctx, x + 240, 266, 'Move', `${sel.side === 'hero' && b.phase === 'hero' ? sel.moveLeft : c.mov} / ${c.mov}`);
    statLine(ctx, x + 240, 288, 'Range', c.rng[0] === c.rng[1] ? `${c.rng[0]}` : `${c.rng[0]}–${c.rng[1]}`);
    if (sel.burn > 0) text(ctx, `🔥 Burning (${sel.burn} turns)`, x + 100, 310, 13, '#ff9a5c');
    if (c.skill) {
      const ready = sel.cd <= 0 && !sel.acted;
      text(ctx, `Q ${c.skill.name}${sel.cd > 0 ? ` — ready in ${sel.cd}` : ready ? ' — READY' : ''} — ${c.skill.text}`,
        x + 16, 320, 13, ready ? '#8fe388' : '#8fa3bd');
    } else {
      wrapText(ctx, c.blurb, x + 16, 340, w - 32, 13, '#c8d6ea', 17);
    }
    // forecast strip
    if (sel.side === 'hero' && hoverUnit && hoverUnit.side === 'foe' && !sel.acted
      && b.phase === 'hero' && canHit(b, sel, hoverUnit)) {
      const f = forecast(b, sel, hoverUnit);
      roundRect(ctx, x + 12, 334, w - 24, 44, 8);
      ctx.fillStyle = 'rgba(150,52,44,0.55)'; ctx.fill();
      ctx.strokeStyle = '#ff8a7a'; ctx.lineWidth = 1.5; ctx.stroke();
      text(ctx, `${sel.name} → ${hoverUnit.name}:  ${f.hit}% HIT · ${f.dmg} DMG${f.kill ? ' · LETHAL!' : ''}`,
        x + w / 2, 348, 16, '#ffffff', 'center');
      text(ctx, f.counter !== null
        ? `Counterattack: ${f.counter} dmg back · ${f.cover} cover`
        : `No counterattack · ${f.cover} cover`, x + w / 2, 368, 13, '#ffd9d2', 'center');
    } else if (b.targeting === 'fireball' && b.hover) {
      const victims = foes(b).filter((f) => Math.abs(f.x - b.hover.x) <= 1 && Math.abs(f.y - b.hover.y) <= 1);
      roundRect(ctx, x + 12, 334, w - 24, 44, 8);
      ctx.fillStyle = 'rgba(160,80,30,0.6)'; ctx.fill();
      ctx.strokeStyle = '#ffb37a'; ctx.lineWidth = 1.5; ctx.stroke();
      text(ctx, `🔥 FIREBALL: ${victims.length} foe${victims.length === 1 ? '' : 's'} in the blast`,
        x + w / 2, 348, 16, '#ffffff', 'center');
      text(ctx, victims.map((v) => `${v.name} ${Math.max(1, 13 - CLASSES[v.cls].def)} dmg`).join(' · ') || 'Click a tile to hurl it',
        x + w / 2, 368, 12, '#ffe2cc', 'center');
    }
  } else if (hoverUnit) {
    text(ctx, hoverUnit.name, x + 16, 196, 20, '#ffffff');
    text(ctx, `${CLASSES[hoverUnit.cls].name} · HP ${hoverUnit.hp}/${hoverUnit.maxHp}`,
      x + 16, 222, 14, '#c8d6ea');
    wrapText(ctx, CLASSES[hoverUnit.cls].blurb, x + 16, 250, w - 32, 14, '#c8d6ea');
    text(ctx, 'Click a hero to command them.', x + 16, 330, 14, '#ffd97a');
  } else {
    text(ctx, 'COMMAND', x + 16, 196, 17, '#ffd97a');
    wrapText(ctx, 'Click a hero (blue ring). Blue tiles = move, red = attack range, green = heal. Hover a foe for the damage forecast, then click to strike.',
      x + 16, 228, w - 32, 15, '#e8eef8', 21);
    text(ctx, 'Forest/ruins = cover · Hill = +range', x + 16, 316, 14, '#8fd3ff');
    text(ctx, 'Tab cycle · Q skill · E end turn', x + 16, 340, 14, '#8fd3ff');
  }

  // battle log
  panel(ctx, x, 396, w, 150);
  text(ctx, '📜 BATTLE LOG', x + 16, 414, 13, '#ffd97a');
  b.log.slice(-6).forEach((line, i) => {
    wrapText(ctx, line, x + 16, 436 + i * 19, w - 32, 13,
      i === b.log.slice(-6).length - 1 ? '#ffffff' : '#aebfd6', 19);
  });

  // buttons
  for (const [id, btn] of Object.entries(BUTTONS)) {
    const isEnd = id === 'endTurn';
    const skillReady = id === 'skill' && sel && sel.side === 'hero'
      && CLASSES[sel.cls].skill && sel.cd <= 0 && !sel.acted && b.phase === 'hero';
    roundRect(ctx, btn.x, btn.y, btn.w, btn.h, 9);
    ctx.fillStyle = isEnd && b.phase === 'hero' && !b.over ? '#b03a2e'
      : skillReady ? '#2e6b3a' : 'rgba(40,54,78,0.9)';
    ctx.fill();
    ctx.strokeStyle = isEnd || skillReady ? '#ffd97a' : 'rgba(255,217,122,0.3)';
    ctx.lineWidth = 2; ctx.stroke();
    const label = id === 'skill' && sel && CLASSES[sel.cls].skill
      ? `${CLASSES[sel.cls].skill.name.toUpperCase()}  (Q)` : btn.label;
    text(ctx, label, btn.x + btn.w / 2, btn.y + btn.h / 2, isEnd ? 19 : 15, '#ffffff', 'center');
  }
  text(ctx, HINTS[game.hintIdx % HINTS.length], x + w / 2, 686, 13, '#8fa3bd', 'center', 'normal');
}

function drawBanner(ctx, b) {
  if (!b.banner) return;
  const a = Math.min(1, b.banner.t * 4) * (b.banner.t > 1.5 ? Math.max(0, 1 - (b.banner.t - 1.5) * 3) : 1);
  ctx.save(); ctx.globalAlpha = a;
  const cx = BOARD.x + BOARD.cols * BOARD.tile / 2;
  panel(ctx, cx - 300, 330, 600, 104, 'rgba(10,14,24,0.9)');
  text(ctx, b.banner.text, cx, 368, 42, '#ffd97a', 'center');
  if (b.banner.sub) text(ctx, b.banner.sub, cx, 406, 17, '#e8eef8', 'center', 'normal');
  ctx.restore();
}

function drawTitle(ctx, b, game) {
  ctx.fillStyle = 'rgba(8,12,22,0.62)';
  ctx.fillRect(0, 0, VIEW.w, VIEW.h);
  const cx = VIEW.w / 2;
  text(ctx, '⚑', cx, 130, 54, '#ffd97a', 'center');
  ctx.font = 'bold 92px Georgia, serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillStyle = 'rgba(0,0,0,0.55)'; ctx.fillText('BANNERFALL', cx + 4, 224);
  ctx.fillStyle = '#ffd97a'; ctx.fillText('BANNERFALL', cx, 220);
  text(ctx, '— Ashes of the Vale —', cx, 282, 28, '#e8eef8', 'center', 'normal');
  panel(ctx, cx - 360, 322, 720, 190);
  wrapText(ctx, 'The Ashen Horde has come for the Vale. Command five heroes — knight, archer, pyromancer, cleric and lancer — across three battles: hold Ember Ford, break the Ogre Warlord in the Ruins of Vhal, and close the Ashen Gate.',
    cx - 330, 352, 660, 17, '#e8eef8', 24);
  text(ctx, 'Click a hero · blue = move · red = attack · Q = skill · E = end turn',
    cx, 452, 16, '#8fd3ff', 'center');
  text(ctx, 'Forest and ruins give cover. Hills stretch bow range. Forecasts never lie.',
    cx, 480, 15, '#aebfd6', 'center', 'normal');
  const pulse = 0.75 + Math.sin(game.time * 3.5) * 0.25;
  ctx.globalAlpha = pulse;
  text(ctx, '▶  CLICK OR PRESS ENTER TO BEGIN', cx, 580, 26, '#8fe388', 'center');
  ctx.globalAlpha = 1;
}

function drawEnd(ctx, b, game) {
  ctx.fillStyle = 'rgba(8,12,22,0.58)';
  ctx.fillRect(0, 0, VIEW.w, VIEW.h);
  const cx = BOARD.x + BOARD.cols * BOARD.tile / 2;
  const victory = b.over === 'victory';
  const campaignDone = victory && b.missionIdx >= 2;
  panel(ctx, cx - 300, 150, 600, 312, 'rgba(12,18,30,0.95)');
  text(ctx, campaignDone ? '🏆 THE VALE IS SAVED!' : victory ? '⚑ VICTORY!' : '💀 THE BANNER FALLS',
    cx, 204, 44, victory ? '#ffd97a' : '#ff8a7a', 'center');
  text(ctx, b.mission.name, cx, 246, 19, '#e8eef8', 'center', 'normal');
  if (victory) {
    const stars = starsFor(b);
    text(ctx, '★'.repeat(stars) + '☆'.repeat(3 - stars), cx, 290, 46, '#ffd97a', 'center');
  }
  const lines = [
    `Turns taken: ${b.turn}`,
    `Heroes standing: ${heroes(b).length} / 5`,
    `Foes defeated: ${b.kills}`,
  ];
  lines.forEach((line, i) => text(ctx, line, cx, 340 + i * 28, 19, '#e8eef8', 'center'));
  const prompt = campaignDone ? 'ENTER — play the campaign again'
    : victory ? `ENTER — ${'next mission'}` : 'ENTER — retry this mission';
  const pulse = 0.75 + Math.sin(game.time * 3.5) * 0.25;
  ctx.globalAlpha = pulse;
  text(ctx, prompt, cx, 436, 20, '#8fe388', 'center');
  ctx.globalAlpha = 1;
}

export function draw(ctx, game) {
  const b = game.battle;
  const pal = b.mission.palette;
  const grad = ctx.createLinearGradient(0, 0, 0, VIEW.h);
  grad.addColorStop(0, pal.sky[0]); grad.addColorStop(1, pal.sky[1]);
  ctx.fillStyle = grad; ctx.fillRect(0, 0, VIEW.w, VIEW.h);
  // distant peaks
  ctx.fillStyle = 'rgba(0,0,0,0.22)';
  ctx.beginPath(); ctx.moveTo(0, 100);
  for (let i = 0; i <= 8; i++) ctx.lineTo(i * 160, 100 - (i % 2 ? 46 : 12) - hash(i, 3) * 22);
  ctx.lineTo(VIEW.w, 100); ctx.closePath(); ctx.fill();

  ctx.save();
  if (b.shake > 0) {
    ctx.translate((Math.random() - 0.5) * b.shake * 22, (Math.random() - 0.5) * b.shake * 22);
  }
  // board frame
  roundRect(ctx, BOARD.x - 8, BOARD.y - 8, BOARD.cols * BOARD.tile + 16, BOARD.rows * BOARD.tile + 16, 12);
  ctx.fillStyle = 'rgba(10,14,24,0.85)'; ctx.fill();
  ctx.strokeStyle = 'rgba(255,217,122,0.5)'; ctx.lineWidth = 2.5; ctx.stroke();
  for (let y = 0; y < BOARD.rows; y++) for (let x = 0; x < BOARD.cols; x++) drawTile(ctx, b, x, y, game.time);
  drawOverlays(ctx, b, game, game.time);
  const sorted = b.units.filter((u) => u.alive).slice().sort((a, c) => a.py - c.py);
  for (const u of sorted) drawUnit(ctx, b, u, game.time);
  // particles + floaters
  for (const p of b.particles) {
    ctx.globalAlpha = Math.max(0, 1 - p.t / p.life);
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(tilePx(p.x), tilePy(p.y), p.r, 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalAlpha = 1;
  for (const f of b.floaters) {
    const fy = tilePy(f.y) + 18 - f.t * 42;
    ctx.globalAlpha = Math.max(0, 1 - f.t / 1.15);
    ctx.font = `bold ${f.big ? 24 : 18}px Georgia, serif`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.strokeStyle = 'rgba(0,0,0,0.75)'; ctx.lineWidth = 4;
    ctx.strokeText(f.text, tilePx(f.x) + 32, fy);
    ctx.fillStyle = f.color;
    ctx.fillText(f.text, tilePx(f.x) + 32, fy);
  }
  ctx.globalAlpha = 1;
  ctx.restore();

  drawTopBar(ctx, b, game);
  drawPanel(ctx, b, game);
  text(ctx, 'Click hero → blue tile moves · red tile attacks · hover foe = forecast',
    BOARD.x + BOARD.cols * BOARD.tile / 2, 694, 14, '#aebfd6', 'center', 'normal');
  if (game.screen === 'title') drawTitle(ctx, b, game);
  else if (b.over && game.screen === 'over') drawEnd(ctx, b, game);
  else drawBanner(ctx, b);
}
