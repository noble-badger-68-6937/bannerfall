// Bannerfall entry point: canvas setup, mouse/keyboard command input,
// move/attack animation sequencing, the enemy phase driver, mission
// flow, screenshot scenes and the headless self-test bot.
import { BOARD, CLASSES, VIEW } from './config.js';
import { applyPlan, beginPhase, canHit, checkOver, forecast, healUnit,
  heroes, key, newBattle, pathTo, planFoe, reachable, strike, unitAt,
  useSkill } from './battle.js';
import { BUTTONS, draw } from './render.js';
import { setupShot } from './shots.js';
import { initAudio, isMuted, sfx, toggleMute } from './audio.js';
import { makeRng, seedFromQuery } from './random.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
canvas.width = VIEW.w;
canvas.height = VIEW.h;
const status = document.getElementById('status');

const params = new URLSearchParams(location.search);
const rng = makeRng(seedFromQuery());

const game = {
  battle: null, screen: 'title', time: 0, reach: new Map(),
  animating: false, showCursor: false, hintIdx: 0, lastMove: null,
  missionIdx: 0, tweens: [],
};
window.__game = game;

function startMission(idx) {
  game.missionIdx = idx;
  game.battle = newBattle(idx, rng);
  game.screen = 'battle';
  game.lastMove = null;
  const b = game.battle;
  b.banner = { text: b.mission.name.split('—')[1]?.trim().toUpperCase() || 'BATTLE',
    sub: b.mission.objective, t: 0 };
  select(heroes(b)[0]);
  announce(`${b.mission.name}. ${b.mission.objective}`);
}

function announce(msg) { if (status) status.textContent = msg; }

function select(unit) {
  const b = game.battle;
  b.selected = unit;
  b.targeting = null;
  game.reach = unit && unit.side === 'hero' && !unit.moved
    ? reachable(b, unit) : new Map();
  if (unit) announce(`${unit.name}, ${CLASSES[unit.cls].name}, HP ${unit.hp}.`);
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// Slide a unit along its path tile by tile.
function animateMove(unit, path) {
  return new Promise((resolve) => {
    if (path.length <= 1) { resolve(); return; }
    sfx.move();
    game.tweens.push({ unit, path, seg: 0, t: 0, resolve });
  });
}

function stepTweens(dt) {
  for (const tw of [...game.tweens]) {
    tw.t += dt * 5.2; // tiles per second
    while (tw.t >= 1 && tw.seg < tw.path.length - 1) { tw.t -= 1; tw.seg++; }
    const a = tw.path[tw.seg];
    const c = tw.path[Math.min(tw.seg + 1, tw.path.length - 1)];
    tw.unit.px = a.x + (c.x - a.x) * Math.min(1, tw.t);
    tw.unit.py = a.y + (c.y - a.y) * Math.min(1, tw.t);
    if (tw.seg >= tw.path.length - 1) {
      tw.unit.px = tw.unit.x; tw.unit.py = tw.unit.y;
      game.tweens.splice(game.tweens.indexOf(tw), 1);
      tw.resolve();
    }
  }
}

async function moveUnit(unit, dest) {
  const b = game.battle;
  const reach = reachable(b, unit);
  const path = pathTo(reach, dest.x, dest.y);
  const cost = reach.get(key(dest.x, dest.y))?.cost ?? 0;
  game.lastMove = { unit, from: { x: unit.x, y: unit.y },
    moveLeft: unit.moveLeft, charge: unit.charge };
  unit.x = dest.x; unit.y = dest.y;
  unit.charge = cost;
  unit.moveLeft = Math.max(0, unit.moveLeft - cost);
  unit.moved = true;
  await animateMove(unit, path);
  if (unit.side === 'hero') select(unit);
}

function attackSfx(unit) {
  if (unit.cls === 'archer' || unit.cls === 'bonearcher') sfx.bow();
  else if (unit.cls === 'mage' || unit.cls === 'warlock' || unit.cls === 'dreadlord') sfx.fire();
  else sfx.sword();
}

async function heroAttack(att, def) {
  const b = game.battle;
  game.animating = true;
  attackSfx(att);
  const before = def.hp;
  strike(b, att, def);
  if (def.hp < before && !def.alive) sfx.death();
  att.acted = true; att.moved = true;
  game.lastMove = null;
  await sleep(520);
  game.animating = false;
  afterAction(att);
}

function afterAction(unit) {
  const b = game.battle;
  if (checkOver(b)) { endBattle(); return; }
  const next = heroes(b).find((h) => !h.acted);
  if (next) select(next);
  else select(unit && unit.alive ? unit : heroes(b)[0]);
  game.reach = b.selected && !b.selected.moved ? reachable(b, b.selected) : new Map();
}

function endBattle() {
  const b = game.battle;
  game.screen = 'over';
  if (b.over === 'victory') sfx.victory(); else sfx.defeat();
  announce(b.over === 'victory' ? 'Victory!' : 'Defeat.');
}

async function enemyPhase() {
  const b = game.battle;
  game.animating = true;
  b.selected = null;
  b.banner = { text: 'ENEMY PHASE', sub: `Turn ${b.turn} — the Horde moves`, t: 0 };
  sfx.drum();
  beginPhase(b, 'foe');
  await sleep(900);
  if (checkOver(b)) { game.animating = false; endBattle(); return; }
  for (const foe of b.units.filter((u) => u.side === 'foe')) {
    if (!foe.alive || b.over) continue;
    const plan = planFoe(b, foe);
    select(null);
    b.selected = foe; // spotlight the acting foe in the panel
    if (plan.moveTo.x !== foe.x || plan.moveTo.y !== foe.y) {
      await moveUnit(foe, plan.moveTo);
      await sleep(140);
    }
    if (plan.attack && plan.attack.alive) {
      attackSfx(foe);
      strike(b, foe, plan.attack);
      await sleep(560);
    } else if (plan.heal && plan.heal.alive) {
      sfx.heal();
      healUnit(b, foe, plan.heal, 10);
      await sleep(480);
    }
    foe.acted = true;
    if (checkOver(b)) break;
  }
  game.animating = false;
  if (checkOver(b)) { endBattle(); return; }
  b.turn++;
  game.hintIdx++;
  beginPhase(b, 'hero');
  b.banner = { text: `TURN ${b.turn}`, sub: 'Your move, commander', t: 0 };
  sfx.horn();
  if (checkOver(b)) { endBattle(); return; }
  select(heroes(b)[0]);
}

async function endTurn() {
  const b = game.battle;
  if (game.animating || b.phase !== 'hero' || b.over) return;
  for (const h of heroes(b)) { h.acted = true; h.moved = true; }
  await enemyPhase();
}

async function useSelectedSkill() {
  const b = game.battle;
  const sel = b.selected;
  if (!sel || sel.side !== 'hero' || sel.acted || sel.cd > 0 || game.animating) return;
  const skill = CLASSES[sel.cls].skill;
  if (!skill) return;
  if (skill.id === 'fireball') {
    b.targeting = b.targeting === 'fireball' ? null : 'fireball';
    announce('Pick a tile for the fireball.');
    sfx.select();
    return;
  }
  game.animating = true;
  const ok = useSkill(b, sel);
  if (ok) {
    if (skill.id === 'radiance') sfx.heal();
    else if (skill.id === 'volley') sfx.bow();
    else sfx.sword();
    await sleep(560);
  }
  game.animating = false;
  if (ok && skill.id !== 'dash') afterAction(sel);
  else if (ok) select(sel);
}

function undoMove() {
  const b = game.battle;
  const lm = game.lastMove;
  if (!lm || game.animating || lm.unit.acted || b.phase !== 'hero') return;
  lm.unit.x = lm.from.x; lm.unit.y = lm.from.y;
  lm.unit.px = lm.from.x; lm.unit.py = lm.from.y;
  lm.unit.moveLeft = lm.moveLeft;
  lm.unit.charge = lm.charge;
  lm.unit.moved = false;
  game.lastMove = null;
  select(lm.unit);
  sfx.select();
}

async function clickTile(x, y) {
  const b = game.battle;
  if (game.animating || b.over || b.phase !== 'hero') return;
  const clicked = unitAt(b, x, y);
  const sel = b.selected;

  if (b.targeting === 'fireball' && sel) {
    const d = Math.abs(x - sel.x) + Math.abs(y - sel.y);
    if (d >= 1 && d <= 3) {
      game.animating = true;
      b.targeting = null;
      sfx.fire();
      useSkill(b, sel, x, y);
      await sleep(700);
      game.animating = false;
      afterAction(sel);
    } else { b.targeting = null; }
    return;
  }

  if (sel && sel.side === 'hero' && !sel.acted) {
    if (clicked && clicked.side === 'foe' && canHit(b, sel, clicked)) {
      await heroAttack(sel, clicked);
      return;
    }
    if (sel.cls === 'cleric' && clicked && clicked.side === 'hero' && clicked !== sel
      && Math.abs(clicked.x - sel.x) + Math.abs(clicked.y - sel.y) <= 2
      && clicked.hp < clicked.maxHp) {
      game.animating = true;
      sfx.heal();
      healUnit(b, sel, clicked, 12);
      sel.acted = true; sel.moved = true;
      await sleep(520);
      game.animating = false;
      afterAction(sel);
      return;
    }
    if (!sel.moved && game.reach.has(key(x, y)) && !(x === sel.x && y === sel.y)) {
      game.animating = true;
      await moveUnit(sel, { x, y });
      game.animating = false;
      game.reach = new Map();
      return;
    }
  }
  if (clicked) { select(clicked); sfx.select(); }
}

function toCanvas(evt) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: (evt.clientX - rect.left) * VIEW.w / rect.width,
    y: (evt.clientY - rect.top) * VIEW.h / rect.height,
  };
}

function tileFromPoint(p) {
  const x = Math.floor((p.x - BOARD.x) / BOARD.tile);
  const y = Math.floor((p.y - BOARD.y) / BOARD.tile);
  return x >= 0 && y >= 0 && x < BOARD.cols && y < BOARD.rows ? { x, y } : null;
}

canvas.addEventListener('mousemove', (evt) => {
  if (!game.battle) return;
  game.battle.hover = tileFromPoint(toCanvas(evt));
});

canvas.addEventListener('click', async (evt) => {
  initAudio();
  const p = toCanvas(evt);
  if (game.screen === 'title') { startMission(0); return; }
  if (game.screen === 'over') { advance(); return; }
  for (const [id, btn] of Object.entries(BUTTONS)) {
    if (p.x >= btn.x && p.x <= btn.x + btn.w && p.y >= btn.y && p.y <= btn.y + btn.h) {
      if (id === 'endTurn') endTurn();
      else if (id === 'skill') useSelectedSkill();
      else if (id === 'undo') undoMove();
      else if (id === 'mute') toggleMute();
      return;
    }
  }
  const tile = tileFromPoint(p);
  if (tile) { game.battle.cursor = tile; await clickTile(tile.x, tile.y); }
});

function advance() {
  const b = game.battle;
  if (b.over === 'victory' && game.missionIdx < 2) startMission(game.missionIdx + 1);
  else if (b.over === 'victory') startMission(0);
  else startMission(game.missionIdx);
}

window.addEventListener('keydown', async (evt) => {
  initAudio();
  const b = game.battle;
  const k = evt.key.toLowerCase();
  if (game.screen === 'title' && (k === 'enter' || k === ' ')) { startMission(0); return; }
  if (game.screen === 'over' && (k === 'enter' || k === ' ')) { advance(); return; }
  if (!b) return;
  if (k === 'm') { toggleMute(); return; }
  if (game.animating) return;
  const arrows = { arrowup: [0, -1], arrowdown: [0, 1], arrowleft: [-1, 0], arrowright: [1, 0],
    w: [0, -1], s: [0, 1], a: [-1, 0], d: [1, 0] };
  if (arrows[k]) {
    game.showCursor = true;
    b.cursor.x = Math.max(0, Math.min(BOARD.cols - 1, b.cursor.x + arrows[k][0]));
    b.cursor.y = Math.max(0, Math.min(BOARD.rows - 1, b.cursor.y + arrows[k][1]));
    b.hover = { ...b.cursor };
    evt.preventDefault();
  } else if (k === 'enter' || k === ' ') {
    game.showCursor = true;
    await clickTile(b.cursor.x, b.cursor.y);
    evt.preventDefault();
  } else if (k === 'tab') {
    evt.preventDefault();
    const ready = heroes(b).filter((h) => !h.acted);
    if (ready.length) {
      const idx = ready.indexOf(b.selected);
      select(ready[(idx + 1) % ready.length]);
      sfx.select();
    }
  } else if (k === 'e') endTurn();
  else if (k === 'q') useSelectedSkill();
  else if (k === 'u') undoMove();
  else if (k === 'escape') { b.targeting = null; select(null); }
});

// --- Self-test: a bot plays real battles through the rules engine -------
function selfTest() {
  const fails = [];
  const ok = (cond, label) => { if (!cond) fails.push(label); };

  // Movement respects terrain: the river blocks, the bridge crosses.
  {
    const b = newBattle(0, makeRng(11));
    const knight = b.units.find((u) => u.name === 'Ser Aldric');
    knight.x = 6; knight.y = 2; knight.moveLeft = 3;
    const reach = reachable(b, knight);
    ok(!reach.has(key(7, 2)), 'river should block movement');
    ok(reach.has(key(6, 4)), 'bridge approach reachable');
    const f = forecast(b, knight, b.units.find((u) => u.name === 'Ghor'));
    ok(f.dmg > 0 && f.hit >= 35 && f.hit <= 100, 'forecast sane');
  }
  // Fireball + heal + cleave skills resolve.
  {
    const b = newBattle(0, makeRng(12));
    const mage = b.units.find((u) => u.name === 'Ember');
    const foe = b.units.find((u) => u.name === 'Ghor');
    foe.x = mage.x + 2; foe.y = mage.y;
    const hpBefore = foe.hp;
    ok(useSkill(b, mage, foe.x, foe.y), 'fireball casts');
    ok(foe.hp < hpBefore && foe.burn > 0, 'fireball damages and burns');
    const cleric = b.units.find((u) => u.name === 'Mira');
    const knight = b.units.find((u) => u.name === 'Ser Aldric');
    knight.hp = 10;
    healUnit(b, cleric, knight, 12);
    ok(knight.hp === 22, 'heal restores 12');
  }
  // Full AI-vs-AI battles on all three missions must end.
  const outcomes = [];
  for (let m = 0; m < 3; m++) {
    const b = newBattle(m, makeRng(100 + m));
    let guard = 0;
    while (!b.over && guard++ < 80) {
      beginPhase(b, 'hero');
      for (const h of heroes(b)) {
        if (b.over) break;
        if (h.cls === 'mage' && h.cd <= 0) {
          const cluster = b.units.find((u) => u.side === 'foe' && u.alive
            && Math.abs(u.x - h.x) + Math.abs(u.y - h.y) <= 3);
          if (cluster) { useSkill(b, h, cluster.x, cluster.y); checkOver(b); continue; }
        }
        applyPlan(b, planFoe(b, h));
      }
      if (b.over) break;
      beginPhase(b, 'foe');
      for (const f of b.units.filter((u) => u.side === 'foe' && u.alive)) {
        if (b.over) break;
        applyPlan(b, planFoe(b, f));
      }
      b.turn++;
    }
    ok(!!b.over, `mission ${m + 1} battle ends`);
    outcomes.push(`m${m + 1}:${b.over}@t${b.turn}`);
  }
  // The hero bot should be able to win mission 1 (game is beatable).
  ok(outcomes[0].includes('victory'), `mission 1 beatable (${outcomes[0]})`);

  document.title = fails.length ? `SELFTEST FAIL ${fails.join('; ')}` : 'SELFTEST PASS';
  window.__selftest = { fails, outcomes };
  return fails.length === 0;
}

// --- Boot ------------------------------------------------------------------
const shot = params.get('shot');
if (shot) {
  game.battle = setupShot(shot, rng) || newBattle(0, rng);
  game.screen = game.battle.over ? 'over' : 'battle';
  game.missionIdx = game.battle.missionIdx;
  if (game.battle.selected && !game.battle.selected.moved) {
    game.reach = reachable(game.battle, game.battle.selected);
  }
} else {
  game.battle = newBattle(0, rng);
  // A lively title backdrop: armies already facing off at the ford.
  const b = game.battle;
  const place = (name, x, y) => {
    const u = b.units.find((v) => v.name === name);
    u.x = x; u.y = y; u.px = x; u.py = y;
  };
  place('Ser Aldric', 6, 4); place('Lyra', 5, 2); place('Ember', 5, 6);
  place('Mira', 4, 4); place('Rowan', 6, 7);
  place('Ghor', 8, 4); place('Makk', 9, 5); place('Cindrel', 9, 3);
  select(b.units.find((u) => u.name === 'Ser Aldric'));
}
if (params.get('selftest')) selfTest();

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  game.time += dt;
  const b = game.battle;
  stepTweens(dt);
  for (const u of b.units) {
    if (u.flash > 0) u.flash -= dt;
    if (u.lunge > 0) u.lunge -= dt;
  }
  for (const f of b.floaters) f.t += dt;
  b.floaters = b.floaters.filter((f) => f.t < 1.15);
  for (const p of b.particles) {
    p.t += dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 3.2 * dt;
  }
  b.particles = b.particles.filter((p) => p.t < p.life);
  if (b.banner) { b.banner.t += dt; if (b.banner.t > 2.1) b.banner = null; }
  if (b.shake > 0) b.shake = Math.max(0, b.shake - dt);
  draw(ctx, game);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
