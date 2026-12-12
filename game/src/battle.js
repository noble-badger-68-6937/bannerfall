// Battle state and rules: deployment, movement (Dijkstra over terrain
// costs), attack ranges, damage forecasts, combat resolution, skills,
// the enemy AI planner and win/lose checks. Pure logic — rendering and
// animation live elsewhere, so the self-test can play whole battles.
import { BOARD, CLASSES, MISSIONS, TERRAIN } from './config.js';

let nextId = 1;

export function makeUnit(cls, name, side, x, y) {
  const c = CLASSES[cls];
  return {
    id: nextId++, cls, name, side, x, y, px: x, py: y,
    hp: c.hp, maxHp: c.hp, moved: false, acted: false, moveLeft: c.mov,
    cd: 0, burn: 0, charge: 0, alive: true, flash: 0, lunge: 0, lungeDir: [0, 0],
  };
}

export function newBattle(missionIdx, rng) {
  const m = MISSIONS[missionIdx];
  const units = [];
  for (const [cls, name, x, y] of m.heroes) units.push(makeUnit(cls, name, 'hero', x, y));
  for (const [cls, name, x, y] of m.foes) units.push(makeUnit(cls, name, 'foe', x, y));
  return {
    missionIdx, mission: m, units, rng, turn: 1, phase: 'hero',
    selected: null, hover: null, cursor: { x: 2, y: 4 },
    log: [`${m.name}. ${m.objective}`], floaters: [], particles: [],
    banner: null, over: null, waveDone: false, kills: 0, shake: 0,
    targeting: null, // 'fireball' while the mage picks a tile
  };
}

export const key = (x, y) => x + ',' + y;
export const inBoard = (x, y) => x >= 0 && y >= 0 && x < BOARD.cols && y < BOARD.rows;
export const tileAt = (b, x, y) => TERRAIN[b.mission.map[y][x]];
export const tileCode = (b, x, y) => b.mission.map[y][x];
export const unitAt = (b, x, y) => b.units.find((u) => u.alive && u.x === x && u.y === y) || null;
export const heroes = (b) => b.units.filter((u) => u.alive && u.side === 'hero');
export const foes = (b) => b.units.filter((u) => u.alive && u.side === 'foe');
export const dist = (a, b) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);

// Dijkstra from the unit's tile: returns Map key -> {cost, prev} for every
// tile the unit can enter with `budget` movement points. Occupied tiles
// block passage for foes; allies may be passed through but not stopped on.
export function reachable(b, unit, budget = unit.moveLeft) {
  const seen = new Map([[key(unit.x, unit.y), { cost: 0, prev: null }]]);
  const queue = [[0, unit.x, unit.y]];
  while (queue.length) {
    queue.sort((a, c) => a[0] - c[0]);
    const [cost, x, y] = queue.shift();
    if (cost > seen.get(key(x, y)).cost) continue;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx, ny = y + dy;
      if (!inBoard(nx, ny)) continue;
      const t = tileAt(b, nx, ny);
      if (t.cost >= 99) continue;
      const occ = unitAt(b, nx, ny);
      if (occ && occ.side !== unit.side) continue;
      const nc = cost + t.cost;
      if (nc > budget) continue;
      const k = key(nx, ny);
      if (!seen.has(k) || nc < seen.get(k).cost) {
        seen.set(k, { cost: nc, prev: key(x, y) });
        queue.push([nc, nx, ny]);
      }
    }
  }
  // Cannot stop on an occupied tile.
  for (const k of [...seen.keys()]) {
    const [x, y] = k.split(',').map(Number);
    const occ = unitAt(b, x, y);
    if (occ && occ !== unit) seen.delete(k);
  }
  return seen;
}

export function pathTo(reach, x, y) {
  const path = [];
  let k = key(x, y);
  while (k) {
    const [px, py] = k.split(',').map(Number);
    path.unshift({ x: px, y: py });
    k = reach.get(k)?.prev;
  }
  return path;
}

// Attack range from a tile: hills stretch ranged weapons by 1.
export function rangeOf(b, unit, x = unit.x, y = unit.y) {
  const [lo, hi] = CLASSES[unit.cls].rng;
  const hill = tileCode(b, x, y) === 'H' && hi >= 2 ? 1 : 0;
  return [lo, hi + hill];
}

export function attackTiles(b, unit, x = unit.x, y = unit.y) {
  const [lo, hi] = rangeOf(b, unit, x, y);
  const tiles = [];
  for (let ty = 0; ty < BOARD.rows; ty++) for (let tx = 0; tx < BOARD.cols; tx++) {
    const d = Math.abs(tx - x) + Math.abs(ty - y);
    if (d >= lo && d <= hi) tiles.push({ x: tx, y: ty });
  }
  return tiles;
}

export function canHit(b, att, def, ax = att.x, ay = att.y) {
  const [lo, hi] = rangeOf(b, att, ax, ay);
  const d = Math.abs(def.x - ax) + Math.abs(def.y - ay);
  return d >= lo && d <= hi;
}

// The forecast the panel shows before you commit: hit %, damage, and
// whether the defender strikes back (and for how much).
export function forecast(b, att, def, ax = att.x, ay = att.y) {
  const cover = tileAt(b, def.x, def.y);
  const hillBonus = tileCode(b, ax, ay) === 'H' && CLASSES[att.cls].rng[1] >= 2 ? 2 : 0;
  const chargeBonus = att.cls === 'lancer' && att.charge >= 3 ? 4 : 0;
  const dmg = Math.max(1, CLASSES[att.cls].atk + hillBonus + chargeBonus
    - CLASSES[def.cls].def - cover.def);
  const hit = Math.max(35, Math.min(100, 92 - cover.evade
    + (tileCode(b, ax, ay) === 'H' ? 5 : 0)));
  let counter = null;
  if (def.hp - dmg > 0 && canHit(b, def, att)) {
    counter = Math.max(1, Math.round((CLASSES[def.cls].atk
      - CLASSES[att.cls].def - tileAt(b, ax, ay).def) * 0.7));
  }
  return { hit, dmg, counter, kill: dmg >= def.hp, cover: cover.name };
}

function addFloater(b, x, y, text, color, big = false) {
  b.floaters.push({ x, y, text, color, big, t: 0 });
}

export function burst(b, x, y, color, n = 14, speed = 2.2) {
  for (let i = 0; i < n; i++) {
    const a = b.rng() * Math.PI * 2, s = (0.4 + b.rng()) * speed;
    b.particles.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 1,
      life: 0.5 + b.rng() * 0.5, t: 0, color, r: 2 + b.rng() * 3 });
  }
}

function log(b, text) {
  b.log.push(text);
  if (b.log.length > 7) b.log.shift();
}

export function hurt(b, unit, dmg, source) {
  unit.hp -= dmg;
  unit.flash = 0.35;
  addFloater(b, unit.x, unit.y, `-${dmg}`, unit.side === 'hero' ? '#ff8a7a' : '#ffd97a', dmg >= 12);
  burst(b, unit.x + 0.5, unit.y + 0.5, unit.side === 'hero' ? '#e05545' : '#ffb37a', 10);
  if (unit.hp <= 0 && unit.alive) {
    unit.alive = false;
    if (unit.side === 'foe') b.kills++;
    log(b, `${unit.name} falls${source ? ' to ' + source : ''}!`);
    addFloater(b, unit.x, unit.y, 'FALLEN', '#ffffff', true);
    burst(b, unit.x + 0.5, unit.y + 0.5, '#ffffff', 22, 3);
  }
}

// Resolve one attack (with counterattack). Returns a short result string.
export function strike(b, att, def, opts = {}) {
  const f = forecast(b, att, def);
  const scale = opts.scale ?? 1;
  att.lunge = 0.28;
  att.lungeDir = [Math.sign(def.x - att.x), Math.sign(def.y - att.y)];
  if (b.rng() * 100 >= f.hit) {
    addFloater(b, def.x, def.y, 'MISS', '#bcd3e8');
    log(b, `${att.name} misses ${def.name} (${f.hit}% — ${f.cover} cover).`);
    return 'miss';
  }
  let dmg = Math.max(1, Math.round(f.dmg * scale));
  const crit = b.rng() < 0.1;
  if (crit) { dmg = Math.round(dmg * 1.5); b.shake = Math.max(b.shake, 0.25); }
  hurt(b, def, dmg, att.name);
  log(b, `${att.name} hits ${def.name} for ${dmg}${crit ? ' CRIT!' : ''}.`);
  if ((att.cls === 'warlock' || att.cls === 'dreadlord') && def.alive) {
    def.burn = 2;
    addFloater(b, def.x, def.y, 'BURNING', '#ff9a5c');
  }
  if (opts.noCounter) return 'hit';
  if (def.alive && f.counter !== null && canHit(b, def, att)) {
    const back = Math.max(1, Math.round(f.counter * (b.rng() < 0.1 ? 1.5 : 1)));
    def.lunge = 0.28;
    def.lungeDir = [Math.sign(att.x - def.x), Math.sign(att.y - def.y)];
    hurt(b, att, back, def.name);
    log(b, `${def.name} counters for ${back}.`);
  }
  return 'hit';
}

export function healUnit(b, healer, target, amount = 12) {
  const healed = Math.min(amount, target.maxHp - target.hp);
  target.hp += healed;
  addFloater(b, target.x, target.y, `+${healed}`, '#8fe388', true);
  burst(b, target.x + 0.5, target.y + 0.5, '#8fe388', 12, 1.4);
  log(b, `${healer.name} mends ${target.name} (+${healed} HP).`);
  return healed;
}

// Skills (Q). Fireball needs a target tile, handled by the caller.
export function useSkill(b, unit, tx = null, ty = null) {
  const skill = CLASSES[unit.cls].skill;
  if (!skill || unit.cd > 0 || unit.acted) return false;
  if (skill.id === 'cleave') {
    const targets = foes(b).filter((f) => dist(unit, f) === 1);
    if (!targets.length) return false;
    for (const t of targets) strike(b, unit, t, { scale: 0.7, noCounter: true });
  } else if (skill.id === 'volley') {
    const targets = foes(b).filter((f) => canHit(b, unit, f));
    if (!targets.length) return false;
    for (const t of targets) strike(b, unit, t, { scale: 0.7, noCounter: true });
  } else if (skill.id === 'fireball') {
    if (tx === null) return false;
    b.shake = Math.max(b.shake, 0.4);
    burst(b, tx + 0.5, ty + 0.5, '#ff7a3c', 40, 3.4);
    burst(b, tx + 0.5, ty + 0.5, '#ffd97a', 24, 2.2);
    for (const f of foes(b)) {
      if (Math.abs(f.x - tx) <= 1 && Math.abs(f.y - ty) <= 1) {
        hurt(b, f, Math.max(1, 13 - CLASSES[f.cls].def), unit.name);
        if (f.alive) f.burn = 2;
      }
    }
    log(b, `${unit.name} hurls a fireball!`);
  } else if (skill.id === 'radiance') {
    for (const h of heroes(b)) healUnit(b, unit, h, 7);
  } else if (skill.id === 'dash') {
    unit.moveLeft += 3;
    unit.moved = false;
    addFloater(b, unit.x, unit.y, '+3 MOVE', '#8fd3ff', true);
    unit.cd = skill.cd;
    log(b, `${unit.name} dashes on the wind.`);
    return true; // dash does not consume the action
  } else return false;
  unit.cd = skill.cd;
  unit.acted = true;
  unit.moved = true;
  return true;
}

export function checkOver(b) {
  if (b.over) return b.over;
  const boss = b.units.find((u) => CLASSES[u.cls].boss);
  if (heroes(b).length === 0) b.over = 'defeat';
  else if (boss && !boss.alive) b.over = 'victory';
  else if (foes(b).length === 0 && (!b.mission.wave || b.waveDone)) b.over = 'victory';
  if (b.over === 'victory') log(b, 'The field is yours. Bannerfall holds!');
  if (b.over === 'defeat') log(b, 'The banner falls...');
  return b.over;
}

// Start-of-phase upkeep: burn ticks, cooldowns, fresh movement.
export function beginPhase(b, side) {
  b.phase = side;
  for (const u of b.units) {
    if (!u.alive || u.side !== side) continue;
    u.moved = false; u.acted = false; u.charge = 0;
    u.moveLeft = CLASSES[u.cls].mov;
    if (u.cd > 0) u.cd--;
    if (u.burn > 0) {
      u.burn--;
      hurt(b, u, 3, 'fire');
      log(b, `${u.name} burns for 3.`);
    }
    if (tileAt(b, u.x, u.y).burn) hurt(b, u, 2, 'ember cracks');
  }
  if (side === 'foe' && b.mission.wave && !b.waveDone && b.turn >= b.mission.wave.turn) {
    b.waveDone = true;
    for (const [cls, name, x, y] of b.mission.wave.foes) {
      if (!unitAt(b, x, y)) b.units.push(makeUnit(cls, name, 'foe', x, y));
    }
    log(b, 'Reinforcements pour in from the east!');
    b.banner = { text: 'REINFORCEMENTS!', sub: 'More of the Horde arrive', t: 0 };
  }
  checkOver(b);
}

// --- Enemy AI -------------------------------------------------------------
// Plan one foe's whole activation: pick the (tile, target) pair with the
// best expected value — damage and kills, minus the counterattack risk —
// preferring cover and, for ranged units, keeping distance. Shamans mend
// the most wounded ally instead. Returns an action the animator plays.
export function planFoe(b, unit) {
  const reach = reachable(b, unit);
  const foesOf = unit.side === 'foe' ? heroes(b) : foes(b);
  const allies = unit.side === 'foe' ? foes(b) : heroes(b);

  if (unit.cls === 'shaman' || unit.cls === 'cleric') {
    const wounded = allies.filter((a) => a !== unit && a.hp < a.maxHp * 0.75)
      .sort((a, c) => a.hp / a.maxHp - c.hp / c.maxHp)[0];
    if (wounded) {
      let best = null;
      for (const k of reach.keys()) {
        const [x, y] = k.split(',').map(Number);
        const d = Math.abs(x - wounded.x) + Math.abs(y - wounded.y);
        if (d >= 1 && d <= 2) {
          const score = -reach.get(k).cost + tileAt(b, x, y).def;
          if (!best || score > best.score) best = { x, y, score };
        }
      }
      if (best) return { unit, moveTo: best, heal: wounded };
    }
  }

  let best = null;
  for (const k of reach.keys()) {
    const [x, y] = k.split(',').map(Number);
    const cover = tileAt(b, x, y).def;
    for (const target of foesOf) {
      if (!canHit(b, unit, target, x, y)) continue;
      const savedCharge = unit.charge;
      unit.charge = reach.get(k).cost;
      const f = forecast(b, unit, target, x, y);
      unit.charge = savedCharge;
      let score = f.dmg * (f.hit / 100) * 2 - (f.counter || 0) * 1.1 + cover * 0.8;
      if (f.kill) score += 14;
      if (target.hp <= f.dmg + 4) score += 4;
      if (CLASSES[target.cls].rng[1] >= 2) score += 2; // silence their ranged
      if (target.cls === 'cleric' || target.cls === 'shaman') score += 3;
      score += b.rng() * 1.5;
      if (!best || score > best.score) best = { x, y, target, score };
    }
  }
  if (best) return { unit, moveTo: { x: best.x, y: best.y }, attack: best.target };

  // No attack reachable: advance toward the nearest opponent, preferring
  // cover and tiles that threaten next turn.
  const nearest = foesOf.slice().sort((a, c) => dist(unit, a) - dist(unit, c))[0];
  if (!nearest) return { unit, moveTo: { x: unit.x, y: unit.y } };
  let bestTile = { x: unit.x, y: unit.y }, bestScore = -1e9;
  for (const k of reach.keys()) {
    const [x, y] = k.split(',').map(Number);
    const d = Math.abs(x - nearest.x) + Math.abs(y - nearest.y);
    const ranged = CLASSES[unit.cls].rng[1] >= 2;
    const ideal = ranged ? 3 : 1;
    const score = -Math.abs(d - ideal) * 3 + tileAt(b, x, y).def * 1.5
      - reach.get(k).cost * 0.1 + b.rng() * 0.5;
    if (score > bestScore) { bestScore = score; bestTile = { x, y }; }
  }
  return { unit, moveTo: bestTile };
}

// Apply a planned activation instantly (self-test / AI-vs-AI simulation).
export function applyPlan(b, plan) {
  const { unit } = plan;
  const reach = reachable(b, unit);
  const dest = plan.moveTo;
  unit.charge = reach.get(key(dest.x, dest.y))?.cost ?? 0;
  unit.x = dest.x; unit.y = dest.y; unit.px = dest.x; unit.py = dest.y;
  unit.moved = true;
  if (plan.attack && plan.attack.alive) strike(b, unit, plan.attack);
  if (plan.heal && plan.heal.alive) healUnit(b, unit, plan.heal, 10);
  unit.acted = true;
  checkOver(b);
}

// Turn-order strip: every living unit by speed, fastest first.
export function turnOrder(b) {
  return b.units.filter((u) => u.alive)
    .slice().sort((a, c) => CLASSES[c.cls].spd - CLASSES[a.cls].spd || a.id - c.id);
}

export function starsFor(b) {
  const standing = heroes(b).length;
  if (standing >= 5 && b.turn <= 8) return 3;
  if (standing >= 3) return 2;
  return 1;
}
