// Bannerfall rules engine — pure logic, no rendering, no DOM.
// main.js animates what this module decides; the self-test drives it headless.

import { BOARD, CLASSES, MISSIONS, TERRAIN } from './config.js';
import { clamp, dist, makeRng } from './random.js';

export const tileCenter = (x, y) => ({
  px: BOARD.x + x * BOARD.tile + BOARD.tile / 2,
  py: BOARD.y + y * BOARD.tile + BOARD.tile / 2,
});
export const inBoard = (x, y) => x >= 0 && y >= 0 && x < BOARD.cols && y < BOARD.rows;
export const key = (x, y) => `${x},${y}`;

let nextId = 1;
export function makeUnit(cls, name, side, x, y) {
  const c = CLASSES[cls];
  const { px, py } = tileCenter(x, y);
  return {
    id: nextId++, cls, name, side, x, y, px, py,
    hp: c.hp, maxHp: c.hp, moved: false, acted: false,
    moveLeft: c.mov, cd: 0, burn: 0, charge: 0, alive: true,
    flash: 0, lunge: 0, lungeX: 0, lungeY: 0,
  };
}

export function createState(missionIdx, seed = 7) {
  const mission = MISSIONS[missionIdx];
  const state = {
    missionIdx, mission, rng: makeRng(seed),
    units: [], turn: 1, phase: 'hero',
    selected: null, hover: null, cursor: { x: 2, y: 4 },
    log: [], floaters: [], particles: [],
    banner: null, over: null, waveDone: !mission.wave,
    kills: 0, shake: 0, targeting: null, undo: null, animating: false,
  };
  for (const [cls, name, x, y] of mission.heroes) state.units.push(makeUnit(cls, name, 'hero', x, y));
  for (const [cls, name, x, y] of mission.foes) state.units.push(makeUnit(cls, name, 'foe', x, y));
  addLog(state, `${mission.name}. ${mission.objective}`);
  return state;
}

export function addLog(state, text) {
  state.log.push(text);
  if (state.log.length > 7) state.log.splice(0, state.log.length - 7);
}

export const terrainAt = (state, x, y) => TERRAIN[state.mission.map[y][x]];
export const tileChar = (state, x, y) => state.mission.map[y][x];
export const unitAt = (state, x, y) => state.units.find((u) => u.alive && u.x === x && u.y === y) || null;
export const alive = (state, side) => state.units.filter((u) => u.alive && u.side === side);
export const clsOf = (u) => CLASSES[u.cls];

// Dijkstra over terrain costs. Enemy-occupied tiles block movement entirely;
// allies may be passed through but nobody may stop on an occupied tile.
export function reachable(state, unit, budget = unit.moveLeft) {
  const best = new Map([[key(unit.x, unit.y), { x: unit.x, y: unit.y, cost: 0, prev: null }]]);
  const queue = [best.get(key(unit.x, unit.y))];
  while (queue.length) {
    queue.sort((a, b) => a.cost - b.cost);
    const cur = queue.shift();
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = cur.x + dx, ny = cur.y + dy;
      if (!inBoard(nx, ny)) continue;
      const step = terrainAt(state, nx, ny).cost;
      if (!Number.isFinite(step)) continue;
      const occ = unitAt(state, nx, ny);
      if (occ && occ.side !== unit.side) continue;
      const cost = cur.cost + step;
      if (cost > budget) continue;
      const k = key(nx, ny);
      if (!best.has(k) || cost < best.get(k).cost) {
        const node = { x: nx, y: ny, cost, prev: cur };
        best.set(k, node);
        queue.push(node);
      }
    }
  }
  // Stoppable tiles only: unoccupied, plus the unit's own start tile.
  const out = new Map();
  for (const [k, node] of best) {
    const occ = unitAt(state, node.x, node.y);
    if (!occ || occ === unit) out.set(k, node);
  }
  return out;
}

export function pathTo(node) {
  const path = [];
  for (let n = node; n; n = n.prev) path.unshift({ x: n.x, y: n.y, cost: n.cost });
  return path;
}

// Attack range from a tile: hills extend ranged classes by one.
export function rangeOf(state, unit, x = unit.x, y = unit.y) {
  const [lo, hi] = clsOf(unit).range;
  const hillBonus = tileChar(state, x, y) === 'H' && hi > 1 ? 1 : 0;
  return [lo, hi + hillBonus];
}
export const canHit = (state, att, def, ax = att.x, ay = att.y) => {
  const [lo, hi] = rangeOf(state, att, ax, ay);
  const d = dist(ax, ay, def.x, def.y);
  return d >= lo && d <= hi;
};
export function attackTiles(state, unit, x = unit.x, y = unit.y) {
  const [lo, hi] = rangeOf(state, unit, x, y);
  const tiles = [];
  for (let ty = 0; ty < BOARD.rows; ty++) for (let tx = 0; tx < BOARD.cols; tx++) {
    const d = dist(x, y, tx, ty);
    if (d >= lo && d <= hi) tiles.push({ x: tx, y: ty });
  }
  return tiles;
}

// The damage forecast shown before committing — the heart of tactics feel.
export function forecast(state, att, def, ax = att.x, ay = att.y) {
  const a = clsOf(att), d = clsOf(def);
  const attTile = tileChar(state, ax, ay);
  const defTerrain = terrainAt(state, def.x, def.y);
  const hillAtk = attTile === 'H' && a.range[1] > 1 ? 2 : 0;
  const chargeBonus = att.cls === 'lancer' && att.charge >= 3 ? 4 : 0;
  const dmg = Math.max(1, a.atk + hillAtk + chargeBonus - d.def - defTerrain.def);
  const hit = clamp(92 - defTerrain.evade + (attTile === 'H' ? 5 : 0), 35, 100);
  let counter = 0;
  if (def.hp > dmg && canHit(state, def, att, def.x, def.y) && dist(def.x, def.y, ax, ay) >= clsOf(def).range[0]) {
    const attTerrainDef = terrainAt(state, ax, ay).def;
    counter = Math.max(0, Math.round((d.atk - a.def - attTerrainDef) * 0.7));
  }
  const cover = defTerrain.def > 0 || defTerrain.evade > 0 || tileChar(state, def.x, def.y) === '='
    ? defTerrain.name : null;
  return { dmg, hit, counter, kill: dmg >= def.hp, cover };
}

function floater(state, unit, text, color, big = false) {
  state.floaters.push({ x: unit.px, y: unit.py - 34, text, color, big, t: 0, life: 1.25 });
}
function burst(state, unit, color, n = 14, speed = 130) {
  for (let i = 0; i < n; i++) {
    const ang = state.rng() * Math.PI * 2;
    const v = speed * (0.35 + state.rng() * 0.85);
    state.particles.push({
      x: unit.px, y: unit.py - 8, vx: Math.cos(ang) * v, vy: Math.sin(ang) * v - 55,
      t: 0, life: 0.45 + state.rng() * 0.5, color, r: 2 + state.rng() * 3.5,
    });
  }
}

export function hurt(state, unit, amount, source = '') {
  if (!unit.alive) return;
  unit.hp -= amount;
  unit.flash = 0.28;
  floater(state, unit, `-${amount}`, unit.side === 'hero' ? '#ff9a8a' : '#ffd97a', amount >= 12);
  burst(state, unit, unit.side === 'hero' ? '#ff7a5c' : '#ffb36b', amount >= 12 ? 22 : 13);
  if (unit.hp <= 0) {
    unit.hp = 0;
    unit.alive = false;
    floater(state, unit, 'FALLEN', '#ffffff', true);
    burst(state, unit, '#e8e2d0', 26, 170);
    if (unit.side === 'foe') state.kills++;
    addLog(state, `${unit.name} falls${source ? ` to ${source}` : ''}!`);
    if (state.selected === unit) state.selected = null;
  }
}

export function healUnit(state, unit, amount, byName = '') {
  if (!unit.alive || unit.hp >= unit.maxHp) return 0;
  const healed = Math.min(amount, unit.maxHp - unit.hp);
  unit.hp += healed;
  floater(state, unit, `+${healed}`, '#7dff9a', healed >= 10);
  burst(state, unit, '#7dff9a', 16, 90);
  addLog(state, `${byName ? `${byName} heals ` : ''}${unit.name} for ${healed} HP.`);
  return healed;
}

// One strike (optionally scaled, optionally without counterattack).
export function strike(state, att, def, { scale = 1, counter = true } = {}) {
  const f = forecast(state, att, def);
  att.lunge = 0.32;
  att.lungeX = Math.sign(def.x - att.x);
  att.lungeY = Math.sign(def.y - att.y);
  if (state.rng() * 100 >= f.hit) {
    floater(state, def, 'MISS', '#cfd8e8');
    addLog(state, `${att.name} misses ${def.name} (${f.hit}%${f.cover ? `, ${f.cover} cover` : ''}).`);
    return { hit: false, dmg: 0 };
  }
  let dmg = Math.max(1, Math.round(f.dmg * scale));
  const crit = state.rng() < 0.10;
  if (crit) {
    dmg = Math.round(dmg * 1.5);
    state.shake = Math.max(state.shake, 0.35);
    floater(state, def, 'CRIT!', '#ffe14a', true);
  }
  addLog(state, `${att.name} hits ${def.name} for ${dmg}${crit ? ' (critical!)' : ''}.`);
  hurt(state, def, dmg, att.name);
  if (def.alive && (att.cls === 'warlock' || att.cls === 'dreadlord')) {
    def.burn = 2;
    addLog(state, `${def.name} is burning!`);
  }
  if (counter && def.alive && f.counter > 0 && canHit(state, def, att)) {
    att.lunge = 0; // defender answers
    def.lunge = 0.32;
    def.lungeX = Math.sign(att.x - def.x);
    def.lungeY = Math.sign(att.y - def.y);
    addLog(state, `${def.name} counterattacks for ${f.counter}.`);
    hurt(state, att, f.counter, def.name);
    if (att.alive && (def.cls === 'warlock' || def.cls === 'dreadlord')) att.burn = 2;
  }
  checkOver(state);
  return { hit: true, dmg, crit };
}

export function fireballTargets(state, cx, cy) {
  return alive(state, 'foe').filter((u) => Math.abs(u.x - cx) <= 1 && Math.abs(u.y - cy) <= 1);
}

// Q skills. Fireball needs a target tile; the rest fire immediately.
// Wind Dash is the exception: it refreshes movement without eating the action.
export function useSkill(state, unit, tx = null, ty = null) {
  const skill = clsOf(unit).skill;
  if (!skill || unit.cd > 0 || unit.acted || !unit.alive) return false;
  const foes = alive(state, unit.side === 'hero' ? 'foe' : 'hero');
  if (unit.cls === 'knight') {
    const targets = foes.filter((u) => dist(unit.x, unit.y, u.x, u.y) === 1);
    if (!targets.length) return false;
    addLog(state, `${unit.name} unleashes Cleave!`);
    for (const t of targets) strike(state, unit, t, { scale: 0.7, counter: false });
  } else if (unit.cls === 'archer') {
    const targets = foes.filter((u) => canHit(state, unit, u));
    if (!targets.length) return false;
    addLog(state, `${unit.name} looses an Arrow Volley!`);
    for (const t of targets) strike(state, unit, t, { scale: 0.7, counter: false });
  } else if (unit.cls === 'mage') {
    if (tx === null || dist(unit.x, unit.y, tx, ty) > 3) return false;
    const targets = fireballTargets(state, tx, ty);
    state.shake = Math.max(state.shake, 0.45);
    addLog(state, `${unit.name} hurls a Fireball — ${targets.length} foe${targets.length === 1 ? '' : 's'} in the blast!`);
    const centre = { px: tileCenter(tx, ty).px, py: tileCenter(tx, ty).py };
    burst(state, centre, '#ff8a3c', 42, 230);
    burst(state, centre, '#ffd97a', 24, 150);
    for (const t of targets) {
      hurt(state, t, Math.max(1, 13 - clsOf(t).def), 'the fireball');
      if (t.alive) t.burn = 2;
    }
    checkOver(state);
  } else if (unit.cls === 'cleric') {
    addLog(state, `${unit.name} calls down Radiance!`);
    for (const ally of alive(state, unit.side)) healUnit(state, ally, 7, unit.name);
  } else if (unit.cls === 'lancer') {
    unit.moveLeft += 3;
    unit.moved = false;
    unit.cd = skill.cd;
    floater(state, unit, 'WIND DASH', '#9adcff', true);
    addLog(state, `${unit.name} rides the wind (+3 movement).`);
    return true; // action not consumed
  } else return false;
  unit.cd = skill.cd;
  unit.acted = true;
  unit.moved = true;
  checkOver(state);
  return true;
}

export function beginPhase(state, side) {
  state.phase = side;
  state.selected = null;
  state.targeting = null;
  state.undo = null;
  for (const u of alive(state, side)) {
    u.moved = false;
    u.acted = false;
    u.charge = 0;
    u.moveLeft = clsOf(u).mov;
    if (u.cd > 0) u.cd--;
    if (u.burn > 0) {
      u.burn--;
      addLog(state, `${u.name} burns for 3.`);
      hurt(state, u, 3, 'the flames');
    }
    if (u.alive && terrainAt(state, u.x, u.y).ember) {
      addLog(state, `Ember cracks scorch ${u.name} for 2.`);
      hurt(state, u, 2, 'the ember cracks');
    }
  }
  const wave = state.mission.wave;
  if (side === 'foe' && wave && !state.waveDone && state.turn >= wave.turn) {
    state.waveDone = true;
    for (const [cls, name, x, y] of wave.units) {
      if (!unitAt(state, x, y)) state.units.push(makeUnit(cls, name, 'foe', x, y));
    }
    state.banner = { text: 'REINFORCEMENTS!', sub: 'More of the Ashen Horde arrive…', t: 0, color: '#ff5c4a' };
    addLog(state, 'Reinforcements arrive for the Ashen Horde!');
  }
  checkOver(state);
}

export function checkOver(state) {
  if (state.over) return state.over;
  const heroes = alive(state, 'hero');
  const foes = alive(state, 'foe');
  const boss = state.units.find((u) => clsOf(u).boss);
  if (!heroes.length) state.over = 'defeat';
  else if (boss && !boss.alive) state.over = 'victory';
  else if (!foes.length && state.waveDone) state.over = 'victory';
  if (state.over) state.selected = null;
  return state.over;
}

export const turnOrder = (state) =>
  state.units.filter((u) => u.alive).sort((a, b) => clsOf(b).spd - clsOf(a).spd || a.id - b.id);

export function starsFor(state) {
  const standing = alive(state, 'hero').length;
  if (standing >= 5 && state.turn <= 8) return 3;
  if (standing >= 3) return 2;
  return 1;
}

// ---- AI: works for either side (enemy phase + self-test hero bot) ----
// Returns a plan: {moveTo:{x,y,cost,path}, action:'attack'|'heal'|'wait', target}
export function planFoe(state, unit) {
  const enemies = alive(state, unit.side === 'hero' ? 'foe' : 'hero');
  const allies = alive(state, unit.side);
  const reach = reachable(state, unit);
  const tiles = [...reach.values()];

  // Healers mend the most wounded ally they can reach within range 2.
  if (unit.cls === 'shaman' || unit.cls === 'cleric') {
    const wounded = allies
      .filter((a) => a !== unit && a.hp < a.maxHp * 0.75)
      .sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp);
    for (const ally of wounded) {
      const spots = tiles.filter((t) => dist(t.x, t.y, ally.x, ally.y) <= 2)
        .sort((a, b) => a.cost - b.cost);
      if (spots.length) return { moveTo: spots[0], action: 'heal', target: ally };
    }
    if (unit.cls === 'shaman') {
      // No one to mend: stay behind the line rather than charging in.
      const safe = tiles.sort((a, b) =>
        Math.min(...enemies.map((e) => dist(b.x, b.y, e.x, e.y))) -
        Math.min(...enemies.map((e) => dist(a.x, a.y, e.x, e.y))))[0];
      return { moveTo: safe, action: 'wait', target: null };
    }
  }

  // Evaluate every reachable tile × every target in range from it.
  let best = null;
  for (const tile of tiles) {
    const cover = terrainAt(state, tile.x, tile.y).def + terrainAt(state, tile.x, tile.y).evade / 12;
    for (const target of enemies) {
      if (!canHit(state, unit, target, tile.x, tile.y)) continue;
      const savedCharge = unit.charge;
      unit.charge = pathTo(tile).length - 1;
      const f = forecast(state, unit, target, tile.x, tile.y);
      unit.charge = savedCharge;
      const expected = (f.dmg * f.hit) / 100;
      let score = expected * 2 - f.counter * 1.1 + cover * 0.8 + state.rng() * 1.5;
      if (f.kill) score += 14;
      else if (target.hp - f.dmg <= 4) score += 4;
      if (clsOf(target).range[1] > 1) score += 2;
      if (target.cls === 'shaman' || target.cls === 'cleric') score += 3;
      if (!best || score > best.score) best = { moveTo: tile, action: 'attack', target, score };
    }
  }
  if (best) return best;

  // Nobody in reach: advance toward the nearest enemy, preferring cover and
  // an ideal standoff (1 for melee, 3 for ranged).
  const ideal = clsOf(unit).range[1] > 1 ? 3 : 1;
  let bestTile = tiles[0], bestScore = -Infinity;
  for (const tile of tiles) {
    const nearest = Math.min(...enemies.map((e) => dist(tile.x, tile.y, e.x, e.y)));
    const cover = terrainAt(state, tile.x, tile.y).def;
    const score = -Math.abs(nearest - ideal) * 3 - nearest * 0.4 + cover * 0.9 + state.rng() * 0.6;
    if (score > bestScore) { bestScore = score; bestTile = tile; }
  }
  return { moveTo: bestTile, action: 'wait', target: null };
}

// Execute a plan instantly (self-test / bot battles).
export function applyPlan(state, unit, plan) {
  if (plan.moveTo && (plan.moveTo.x !== unit.x || plan.moveTo.y !== unit.y)) {
    unit.charge = pathTo(plan.moveTo).length - 1;
    unit.x = plan.moveTo.x;
    unit.y = plan.moveTo.y;
    const { px, py } = tileCenter(unit.x, unit.y);
    unit.px = px; unit.py = py;
  }
  unit.moved = true;
  if (plan.action === 'attack' && plan.target?.alive) strike(state, unit, plan.target);
  else if (plan.action === 'heal' && plan.target?.alive) {
    healUnit(state, plan.target, unit.cls === 'cleric' ? 12 : 10, unit.name);
  }
  unit.acted = true;
  checkOver(state);
}
