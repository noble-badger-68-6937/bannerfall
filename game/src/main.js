// Bannerfall entry point: canvas, input, animation, enemy phase, self-test.
// Rules live in battle.js, pixels in render.js, data in config.js.

import { BOARD, VIEW } from './config.js';
import {
  alive, applyPlan, beginPhase, canHit, checkOver, clsOf, createState,
  fireballTargets, forecast, healUnit, pathTo, planFoe, reachable,
  strike, tileCenter, unitAt, useSkill, addLog,
} from './battle.js';
import { BUTTONS, draw } from './render.js';
import { makeShot } from './shots.js';
import { isMuted, sfx, toggleMute } from './audio.js';
import { dist } from './random.js';

const params = new URLSearchParams(location.search);
const seed = Number(params.get('seed') || 7);
const canvas = document.getElementById('game');
const statusEl = document.getElementById('status');
canvas.width = VIEW.w;
canvas.height = VIEW.h;
const ctx = canvas.getContext('2d');

window.addEventListener('error', (e) => {
  document.title = `GAME ERROR: ${e.message}`;
});

let state = createState(0, seed);
let screen = 'title';
let time = 0;
let lastLog = '';

const shotName = params.get('shot');
if (shotName) {
  const shot = makeShot(shotName, seed);
  state = shot.state;
  screen = shot.screen;
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const readyHeroes = () => alive(state, 'hero').filter((u) => !u.acted);

function startMission(idx) {
  state = createState(idx, seed);
  screen = 'battle';
  state.banner = { text: state.mission.name.toUpperCase(), sub: state.mission.objective, t: 0, color: '#ffd97a' };
  state.selected = readyHeroes()[0] || null;
  if (state.selected) state.cursor = { x: state.selected.x, y: state.selected.y };
  sfx.horn();
}

function finishIfOver() {
  if (!checkOver(state)) return false;
  screen = 'over';
  state.banner = null;
  if (state.over === 'victory') sfx.victory(); else sfx.defeat();
  return true;
}

function afterHeroActs(unit) {
  state.undo = null;
  state.targeting = null;
  if (finishIfOver()) return;
  const next = readyHeroes().find((u) => u !== unit) || readyHeroes()[0] || null;
  state.selected = next;
  if (next) state.cursor = { x: next.x, y: next.y };
}

// Animate a unit along a tile path at 5.2 tiles per second.
async function animateMove(unit, path) {
  if (path.length < 2) return;
  state.animating = true;
  sfx.move();
  for (let i = 1; i < path.length; i++) {
    const from = { px: unit.px, py: unit.py };
    const to = tileCenter(path[i].x, path[i].y);
    const dur = 1000 / 5.2;
    const t0 = performance.now();
    await new Promise((resolve) => {
      const step = (now) => {
        const k = Math.min(1, (now - t0) / dur);
        unit.px = from.px + (to.px - from.px) * k;
        unit.py = from.py + (to.py - from.py) * k;
        if (k < 1) requestAnimationFrame(step); else resolve();
      };
      requestAnimationFrame(step);
    });
    unit.x = path[i].x;
    unit.y = path[i].y;
  }
  const end = tileCenter(unit.x, unit.y);
  unit.px = end.px; unit.py = end.py;
  state.animating = false;
}

async function heroMove(unit, node) {
  const path = pathTo(node);
  state.undo = {
    unit, x: unit.x, y: unit.y, charge: unit.charge,
    moveLeft: unit.moveLeft, moved: unit.moved,
  };
  unit.charge = path.length - 1;
  unit.moveLeft -= node.cost;
  unit.moved = true;
  await animateMove(unit, path);
  state.cursor = { x: unit.x, y: unit.y };
}

function heroAttack(unit, foe) {
  if (clsOf(unit).range[1] > 1 && dist(unit.x, unit.y, foe.x, foe.y) > 1) sfx.bow();
  else sfx.sword();
  strike(state, unit, foe);
  unit.acted = true;
  unit.moved = true;
  afterHeroActs(unit);
}

function trySkill() {
  const unit = state.selected;
  if (!unit || unit.side !== 'hero' || unit.acted || state.phase !== 'hero') return;
  const skill = clsOf(unit).skill;
  if (!skill || unit.cd > 0) return;
  if (unit.cls === 'mage') {
    state.targeting = state.targeting === 'fireball' ? null : 'fireball';
    sfx.select();
    return;
  }
  if (useSkill(state, unit)) {
    if (unit.cls === 'cleric') sfx.heal();
    else if (unit.cls === 'archer') sfx.bow();
    else sfx.sword();
    if (unit.cls === 'lancer') {
      // Wind Dash refreshes movement; the lancer keeps his action.
      addLog(state, 'Rowan may move again — and still strike.');
      return;
    }
    afterHeroActs(unit);
  } else {
    addLog(state, `${skill.name} has no target in reach.`);
  }
}

async function enemyPhase() {
  beginPhase(state, 'foe');
  if (!state.banner) {
    state.banner = { text: 'ENEMY PHASE', sub: 'The Ashen Horde moves…', t: 0, color: '#ff5c4a' };
  }
  sfx.drum();
  await sleep(750);
  for (const foe of alive(state, 'foe')) {
    if (!foe.alive || state.over) break;
    state.selected = foe; // spotlight in the command panel
    state.cursor = { x: foe.x, y: foe.y };
    await sleep(240);
    const plan = planFoe(state, foe);
    if (plan.moveTo && (plan.moveTo.x !== foe.x || plan.moveTo.y !== foe.y)) {
      foe.charge = pathTo(plan.moveTo).length - 1;
      await animateMove(foe, pathTo(plan.moveTo));
    }
    foe.moved = true;
    if (plan.action === 'attack' && plan.target?.alive) {
      if (clsOf(foe).range[1] > 1 && dist(foe.x, foe.y, plan.target.x, plan.target.y) > 1) sfx.bow();
      else sfx.sword();
      strike(state, foe, plan.target);
      await sleep(430);
    } else if (plan.action === 'heal' && plan.target?.alive) {
      healUnit(state, plan.target, 10, foe.name);
      sfx.heal();
      await sleep(380);
    }
    foe.acted = true;
    if (finishIfOver()) return;
  }
  if (finishIfOver()) return;
  state.turn++;
  beginPhase(state, 'hero');
  if (finishIfOver()) return;
  state.banner = { text: `PLAYER PHASE — TURN ${state.turn}`, sub: state.mission.objective, t: 0, color: '#57b6ff' };
  sfx.horn();
  state.selected = readyHeroes()[0] || null;
  if (state.selected) state.cursor = { x: state.selected.x, y: state.selected.y };
}

function endTurn() {
  if (state.phase !== 'hero' || state.over || state.animating || screen !== 'battle') return;
  state.selected = null;
  state.targeting = null;
  state.undo = null;
  enemyPhase();
}

function undoMove() {
  const undo = state.undo;
  if (!undo || undo.unit.acted || state.animating) return;
  const u = undo.unit;
  u.x = undo.x; u.y = undo.y;
  const { px, py } = tileCenter(u.x, u.y);
  u.px = px; u.py = py;
  u.charge = undo.charge;
  u.moveLeft = undo.moveLeft;
  u.moved = undo.moved;
  state.selected = u;
  state.cursor = { x: u.x, y: u.y };
  state.undo = null;
  sfx.select();
}

function advanceFromEnd() {
  if (state.over === 'victory' && state.missionIdx < 2) startMission(state.missionIdx + 1);
  else if (state.over === 'victory') startMission(0);
  else startMission(state.missionIdx);
}

// ---------- pointer ----------
function pointerPos(event) {
  const rect = canvas.getBoundingClientRect();
  const scale = Math.min(rect.width / VIEW.w, rect.height / VIEW.h);
  const ox = rect.left + (rect.width - VIEW.w * scale) / 2;
  const oy = rect.top + (rect.height - VIEW.h * scale) / 2;
  return { x: (event.clientX - ox) / scale, y: (event.clientY - oy) / scale };
}
const tileAtPoint = (p) => {
  const x = Math.floor((p.x - BOARD.x) / BOARD.tile);
  const y = Math.floor((p.y - BOARD.y) / BOARD.tile);
  return x >= 0 && y >= 0 && x < BOARD.cols && y < BOARD.rows ? { x, y } : null;
};
const inRect = (p, r) => p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h;

canvas.addEventListener('pointermove', (event) => {
  const tile = tileAtPoint(pointerPos(event));
  state.hover = tile;
  if (tile) state.cursor = tile;
});

canvas.addEventListener('pointerdown', async (event) => {
  const p = pointerPos(event);
  if (screen === 'title') { startMission(0); return; }
  if (screen === 'over') { advanceFromEnd(); return; }
  if (state.animating || state.phase !== 'hero' || state.over) return;
  if (inRect(p, BUTTONS.endTurn)) { endTurn(); return; }
  if (inRect(p, BUTTONS.skill)) { trySkill(); return; }
  if (inRect(p, BUTTONS.undo)) { undoMove(); return; }
  if (inRect(p, BUTTONS.sound)) { toggleMute(); return; }
  const tile = tileAtPoint(p);
  if (!tile) return;
  state.hover = tile;
  state.cursor = tile;
  const clicked = unitAt(state, tile.x, tile.y);
  const sel = state.selected;

  if (state.targeting === 'fireball' && sel?.cls === 'mage') {
    if (dist(sel.x, sel.y, tile.x, tile.y) <= 3 && useSkill(state, sel, tile.x, tile.y)) {
      sfx.fire();
      afterHeroActs(sel);
    } else state.targeting = null;
    return;
  }
  // Cleric mends a wounded ally within 2.
  if (sel?.cls === 'cleric' && !sel.acted && clicked?.side === 'hero'
      && clicked !== sel && clicked.hp < clicked.maxHp
      && dist(sel.x, sel.y, clicked.x, clicked.y) <= 2) {
    healUnit(state, clicked, 12, sel.name);
    sfx.heal();
    sel.acted = true;
    sel.moved = true;
    afterHeroActs(sel);
    return;
  }
  // Attack a foe in range.
  if (sel?.side === 'hero' && !sel.acted && clicked?.side === 'foe' && canHit(state, sel, clicked)) {
    heroAttack(sel, clicked);
    return;
  }
  // Select one of our heroes.
  if (clicked?.side === 'hero') {
    state.selected = clicked;
    state.targeting = null;
    sfx.select();
    return;
  }
  // Move the selected hero over blue tiles.
  if (sel?.side === 'hero' && !sel.acted && !sel.moved) {
    const node = reachable(state, sel).get(`${tile.x},${tile.y}`);
    if (node && node.cost > 0) { await heroMove(sel, node); return; }
  }
  if (!clicked) { state.selected = null; state.targeting = null; }
});

// ---------- keyboard ----------
window.addEventListener('keydown', (event) => {
  const k = event.key.toLowerCase();
  if (screen === 'title' && (k === 'enter' || k === ' ')) { startMission(0); return; }
  if (screen === 'over' && (k === 'enter' || k === ' ')) { advanceFromEnd(); return; }
  if (screen !== 'battle') return;
  const moves = {
    arrowleft: [-1, 0], a: [-1, 0], arrowright: [1, 0], d: [1, 0],
    arrowup: [0, -1], w: [0, -1], arrowdown: [0, 1], s: [0, 1],
  };
  if (moves[k]) {
    const [dx, dy] = moves[k];
    state.cursor = {
      x: Math.max(0, Math.min(BOARD.cols - 1, state.cursor.x + dx)),
      y: Math.max(0, Math.min(BOARD.rows - 1, state.cursor.y + dy)),
    };
    state.hover = { ...state.cursor };
    event.preventDefault();
    return;
  }
  if (k === 'tab') {
    event.preventDefault();
    const ready = readyHeroes();
    if (!ready.length) return;
    const idx = ready.indexOf(state.selected);
    state.selected = ready[(idx + 1) % ready.length];
    state.cursor = { x: state.selected.x, y: state.selected.y };
    state.targeting = null;
    sfx.select();
  } else if (k === 'q') trySkill();
  else if (k === 'e') endTurn();
  else if (k === 'u') undoMove();
  else if (k === 'm') toggleMute();
  else if (k === 'escape') { state.selected = null; state.targeting = null; }
  else if (k === 'enter' || k === ' ') {
    // Confirm at the cursor: reuse the pointer path with board coordinates.
    const c = tileCenter(state.cursor.x, state.cursor.y);
    const rect = canvas.getBoundingClientRect();
    const scale = Math.min(rect.width / VIEW.w, rect.height / VIEW.h);
    const ox = rect.left + (rect.width - VIEW.w * scale) / 2;
    const oy = rect.top + (rect.height - VIEW.h * scale) / 2;
    canvas.dispatchEvent(new PointerEvent('pointerdown', {
      clientX: ox + c.px * scale, clientY: oy + c.py * scale, bubbles: true,
    }));
  }
});

// ---------- frame loop ----------
let lastNow = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - lastNow) / 1000);
  lastNow = now;
  time += dt;
  for (const f of state.floaters) f.t += dt;
  state.floaters = state.floaters.filter((f) => f.t < f.life);
  for (const p of state.particles) {
    p.t += dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vy += 260 * dt;
  }
  state.particles = state.particles.filter((p) => p.t < p.life);
  for (const u of state.units) {
    if (u.flash > 0) u.flash -= dt;
    if (u.lunge > 0) u.lunge -= dt;
  }
  if (state.shake > 0) state.shake = Math.max(0, state.shake - dt);
  if (state.banner) {
    state.banner.t += dt;
    if (state.banner.t > 2.1) state.banner = null;
  }
  const logLine = state.log[state.log.length - 1] || '';
  if (logLine !== lastLog) {
    lastLog = logLine;
    if (statusEl) statusEl.textContent = logLine;
  }
  draw(ctx, state, screen, time);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// ---------- self-test (?selftest=1): the bot plays real battles ----------
function heroBotTurn(s) {
  for (const hero of alive(s, 'hero')) {
    if (!hero.alive || s.over) break;
    // Ember fireballs any cluster of two or more.
    if (hero.cls === 'mage' && hero.cd <= 0) {
      let best = null;
      for (let y = 0; y < BOARD.rows; y++) for (let x = 0; x < BOARD.cols; x++) {
        if (dist(hero.x, hero.y, x, y) > 3) continue;
        const n = fireballTargets(s, x, y).length;
        if (n >= 2 && (!best || n > best.n)) best = { x, y, n };
      }
      if (best && useSkill(s, hero, best.x, best.y)) continue;
    }
    if (hero.cls === 'knight' && hero.cd <= 0
        && alive(s, 'foe').filter((f) => dist(hero.x, hero.y, f.x, f.y) === 1).length >= 2
        && useSkill(s, hero)) continue;
    if (hero.cls === 'archer' && hero.cd <= 0
        && alive(s, 'foe').filter((f) => canHit(s, hero, f)).length >= 2
        && useSkill(s, hero)) continue;
    if (hero.cls === 'cleric' && hero.cd <= 0
        && alive(s, 'hero').filter((a) => a.hp < a.maxHp * 0.7).length >= 3
        && useSkill(s, hero)) continue;
    applyPlan(s, hero, planFoe(s, hero));
  }
}

function runSelfTest() {
  const fail = (msg) => { throw new Error(msg); };
  // River blocks movement; the bridge is reachable; forecast is sane.
  const s1 = createState(0, seed);
  const aldric = s1.units.find((u) => u.name === 'Ser Aldric');
  const ghor = s1.units.find((u) => u.name === 'Ghor');
  aldric.x = 6; aldric.y = 4;
  ghor.x = 7; ghor.y = 4; ghor.hp = 18;
  const reach = reachable(s1, aldric);
  if (reach.has('7,5') || reach.has('8,5')) fail('river is walkable');
  if (![...reach.values()].some((n) => n.x === 6 && n.y === 3)) fail('bridge approach unreachable');
  const f = forecast(s1, aldric, ghor);
  if (f.dmg !== 9 || f.hit !== 92 || f.counter !== 3) {
    fail(`forecast ${f.dmg}/${f.hit}/${f.counter}, want 9/92/3`);
  }
  // Fireball damages and burns everyone in the blast.
  const s2 = createState(0, seed);
  const ember = s2.units.find((u) => u.name === 'Ember');
  ember.x = 6; ember.y = 5;
  const cluster = [['Ghor', 8, 4], ['Cindrel', 9, 4], ['Makk', 9, 5], ['Skrit', 9, 6]];
  const before = new Map();
  for (const [name, x, y] of cluster) {
    const u = s2.units.find((unit) => unit.name === name);
    u.x = x; u.y = y;
    before.set(name, u.hp);
  }
  if (!useSkill(s2, ember, 9, 5)) fail('fireball refused');
  for (const [name] of cluster) {
    const u = s2.units.find((unit) => unit.name === name);
    if (!(u.hp < before.get(name)) || u.burn <= 0) fail(`fireball missed ${name}`);
  }
  // Cleric heal restores exactly 12.
  const s3 = createState(0, seed);
  const wounded = s3.units.find((u) => u.name === 'Ser Aldric');
  wounded.hp = 20;
  if (healUnit(s3, wounded, 12, 'Mira') !== 12 || wounded.hp !== 32) fail('heal is not 12');
  // AI-vs-AI full battles on all three missions must end; mission 1 is won.
  for (let m = 0; m < 3; m++) {
    const s = createState(m, seed);
    let guard = 0;
    while (!s.over && guard++ < 80) {
      beginPhase(s, 'hero');
      if (s.over) break;
      heroBotTurn(s);
      if (s.over) break;
      beginPhase(s, 'foe');
      if (s.over) break;
      for (const foe of alive(s, 'foe')) {
        if (!foe.alive || s.over) break;
        applyPlan(s, foe, planFoe(s, foe));
      }
      s.turn++;
    }
    if (!s.over) fail(`mission ${m + 1} never ends`);
    if (m === 0 && s.over !== 'victory') fail('mission 1 is not a hero victory');
    console.log(`selftest mission ${m + 1}: ${s.over} in ${s.turn} turns`);
  }
  document.title = 'SELFTEST PASS';
}

if (params.get('selftest')) {
  try {
    runSelfTest();
  } catch (err) {
    document.title = `SELFTEST FAIL: ${err.message}`;
    console.error(err);
  }
}
