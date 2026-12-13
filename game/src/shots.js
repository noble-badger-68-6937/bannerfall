// Screenshot scenes (?shot=cover|fireball|boss|victory&seed=7).
// Each is a real mid-battle state: selected hero, overlays and forecast live,
// composed so the first glance tells the whole tactics story.

import { createState, tileCenter } from './battle.js';

function place(state, name, x, y, hp = null) {
  const u = state.units.find((unit) => unit.name === name);
  if (!u) return null;
  u.x = x; u.y = y;
  const { px, py } = tileCenter(x, y);
  u.px = px; u.py = py;
  if (hp !== null) u.hp = hp;
  u.alive = true;
  return u;
}
function remove(state, name) {
  const u = state.units.find((unit) => unit.name === name);
  if (u) { u.alive = false; u.hp = 0; }
}

export function makeShot(name, seed = 7) {
  if (name === 'fireball') {
    const s = createState(0, seed);
    s.turn = 4;
    place(s, 'Ser Aldric', 6, 3, 22);
    place(s, 'Lyra', 4, 2, 19);
    const ember = place(s, 'Ember', 6, 5);
    place(s, 'Mira', 5, 4);
    place(s, 'Rowan', 6, 7, 16);
    place(s, 'Ghor', 8, 4);
    place(s, 'Cindrel', 9, 4);
    place(s, 'Makk', 9, 5);
    place(s, 'Skrit', 9, 6);
    place(s, 'Venn', 10, 7, 11);
    place(s, 'Pale Bow', 10, 2);
    s.selected = ember;
    s.targeting = 'fireball';
    s.hover = { x: 9, y: 5 };
    s.cursor = { x: 9, y: 5 };
    s.log = [
      'Mission 1 — Ember Ford. Hold the bridge!',
      'Ghor lumbers onto the bridge planks.',
      'Lyra hits Cindrel for 7 from the hill.',
      'The horde bunches up east of the river…',
      'Ember raises her staff. "Stand clear."',
    ];
    return { state: s, screen: 'battle' };
  }

  if (name === 'boss') {
    const s = createState(1, seed);
    s.turn = 5;
    place(s, 'Ser Aldric', 6, 4, 13);
    place(s, 'Lyra', 4, 3);
    place(s, 'Ember', 4, 6, 15);
    const mira = place(s, 'Mira', 5, 5, 20);
    place(s, 'Rowan', 6, 6, 19);
    place(s, 'Gorath', 8, 4, 41);
    // Remaining seven foes keep their deployment: shaman, warlock,
    // two bone archers, two brutes and a stalker — eight in all.
    s.selected = mira;
    s.hover = { x: 6, y: 4 };
    s.cursor = { x: 6, y: 4 };
    s.log = [
      'Mission 2 — Ruins of Vhal.',
      'Gorath smashes Ser Aldric for 9.',
      'Ember scorches Thokk for 8. He burns!',
      'Old Yaga mends Gorath for 10 HP.',
      'Mira steps up — Aldric needs her light.',
    ];
    return { state: s, screen: 'battle' };
  }

  if (name === 'victory') {
    const s = createState(1, seed);
    s.turn = 7;
    s.kills = 8;
    s.waveDone = true;
    place(s, 'Ser Aldric', 6, 6, 21);
    place(s, 'Lyra', 1, 6, 17);
    place(s, 'Ember', 7, 6, 14);
    place(s, 'Mira', 4, 8, 20);
    place(s, 'Rowan', 9, 8, 24);
    for (const foe of s.units.filter((u) => u.side === 'foe')) remove(s, foe.name);
    s.over = 'victory';
    s.selected = null;
    s.hover = null;
    s.log = [
      'Rowan charges Gorath for 11!',
      'Lyra looses — Gorath takes 6.',
      'Ember hurls a Fireball. The warlord burns!',
      'Ser Aldric hits Gorath for 8.',
      'Gorath falls! The ruins of Vhal are free.',
    ];
    return { state: s, screen: 'over' };
  }

  // Default: the cover. Knight selected on the bridge approach, blue move
  // tiles, red attack tile, forecast strip — tactics at a glance.
  const s = createState(0, seed);
  s.turn = 3;
  const aldric = place(s, 'Ser Aldric', 6, 4, 29);
  place(s, 'Lyra', 4, 5);
  place(s, 'Ember', 5, 6, 17);
  place(s, 'Mira', 4, 3);
  place(s, 'Rowan', 5, 2, 24);
  place(s, 'Ghor', 7, 4, 18);
  place(s, 'Makk', 9, 5);
  place(s, 'Skrit', 8, 1, 12);
  place(s, 'Venn', 9, 7);
  place(s, 'Pale Bow', 10, 3);
  place(s, 'Cindrel', 9, 4, 14);
  s.selected = aldric;
  s.hover = { x: 7, y: 4 };
  s.cursor = { x: 7, y: 4 };
  s.log = [
    'Mission 1 — Ember Ford. Hold the bridge!',
    'Lyra hits Skrit for 6 from the trees.',
    'Cindrel burns Ember for 7. She is alight!',
    'Rowan charges Venn for 9!',
    'Ghor stomps onto the bridge, axe raised.',
    'Ser Aldric holds the ford. Your move, commander.',
  ];
  return { state: s, screen: 'battle' };
}
