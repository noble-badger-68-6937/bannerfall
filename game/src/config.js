// Bannerfall: Ashes of the Vale — static data: layout, terrain, unit
// classes and the three campaign missions. No logic lives here.

export const VIEW = { w: 1280, h: 720 };
export const BOARD = { cols: 12, rows: 9, tile: 64, x: 24, y: 100 };
export const PANEL = { x: 816, w: 440 };

// Terrain codes used in mission maps.
// cost: movement points to enter (99 = impassable), def: damage soaked,
// evade: hit-chance penalty for attackers shooting into the tile.
export const TERRAIN = {
  '.': { name: 'Plain', cost: 1, def: 0, evade: 0 },
  'F': { name: 'Forest', cost: 2, def: 2, evade: 15 },
  'H': { name: 'Hill', cost: 2, def: 1, evade: 5 },
  'R': { name: 'Ruins', cost: 1, def: 3, evade: 10 },
  '~': { name: 'River', cost: 99, def: 0, evade: 0 },
  '=': { name: 'Bridge', cost: 1, def: 0, evade: 0 },
  '^': { name: 'Crag', cost: 99, def: 0, evade: 0 },
  '*': { name: 'Ember crack', cost: 1, def: 0, evade: 0, burn: true },
};

// Unit classes. rng is [min, max] attack range in tiles (Manhattan).
// skill: the Q ability, usable once every `cd` turns.
export const CLASSES = {
  knight: { name: 'Knight', hp: 38, atk: 12, def: 5, mov: 3, spd: 5, rng: [1, 1],
    skill: { id: 'cleave', name: 'Cleave', cd: 3, text: 'hit all adjacent foes, 70% dmg' },
    blurb: 'Armoured wall of the Vale. Holds bridges, breaks charges.' },
  archer: { name: 'Archer', hp: 23, atk: 10, def: 2, mov: 3, spd: 8, rng: [2, 3],
    skill: { id: 'volley', name: 'Arrow Volley', cd: 3, text: 'shoot all foes in range, 70% dmg' },
    blurb: 'Longbow of the pine watch. Hills stretch her range.' },
  mage: { name: 'Pyromancer', hp: 20, atk: 12, def: 1, mov: 3, spd: 6, rng: [1, 2],
    skill: { id: 'fireball', name: 'Fireball', cd: 3, text: '3x3 blast, range 3, sets burning' },
    blurb: 'Ember-touched. Fragile, and the reason forests fear her.' },
  cleric: { name: 'Cleric', hp: 24, atk: 6, def: 3, mov: 3, spd: 7, rng: [1, 1],
    skill: { id: 'radiance', name: 'Radiance', cd: 4, text: 'heal every ally 7 HP' },
    blurb: 'Dawn-priest. Click a wounded ally within 2 tiles to heal 12.' },
  lancer: { name: 'Lancer', hp: 31, atk: 11, def: 3, mov: 5, spd: 9, rng: [1, 1],
    skill: { id: 'dash', name: 'Wind Dash', cd: 3, text: '+3 movement this turn' },
    blurb: 'Vale cavalry. +4 damage when he charges 3+ tiles.' },
  brute: { name: 'Brute', hp: 26, atk: 9, def: 3, mov: 3, spd: 4, rng: [1, 1],
    blurb: 'Horned raider of the Ashen Horde.' },
  stalker: { name: 'Stalker', hp: 18, atk: 8, def: 1, mov: 5, spd: 10, rng: [1, 1],
    blurb: 'Fast and cruel. Hunts your wounded.' },
  bonearcher: { name: 'Bone Archer', hp: 18, atk: 8, def: 1, mov: 3, spd: 7, rng: [2, 3],
    blurb: 'It remembers the bow. It remembers nothing else.' },
  warlock: { name: 'Warlock', hp: 20, atk: 10, def: 1, mov: 3, spd: 6, rng: [1, 2],
    blurb: 'Ash-magic that leaves wounds burning.' },
  shaman: { name: 'Shaman', hp: 20, atk: 6, def: 2, mov: 3, spd: 6, rng: [1, 1],
    blurb: 'Mends the Horde. Kill it first.' },
  ogre: { name: 'Ogre Warlord', hp: 54, atk: 12, def: 4, mov: 2, spd: 3, rng: [1, 1],
    boss: true, blurb: 'Gorath, who broke the Vale gate with his hands.' },
  dreadlord: { name: 'Dreadlord', hp: 44, atk: 12, def: 4, mov: 3, spd: 7, rng: [1, 2],
    boss: true, blurb: 'Vexal, voice of the Ashen Gate.' },
};

// Each mission: map rows (12x9), palette, deployment and the enemy force.
// `wave` reinforcements arrive at the start of that enemy turn.
export const MISSIONS = [
  {
    name: 'Mission 1 — Ember Ford',
    objective: 'Rout the raiding party. Hold the bridge!',
    palette: { sky: ['#2b4a67', '#16283c'], plain: ['#7fae56', '#6f9c4a'], forest: '#3e6b34',
      hill: '#9a8a5a', ruins: '#8d8578', water: '#3d7ea6', accent: '#ffd97a' },
    map: [
      '..F....~~..F',
      '.F..H..~~...',
      '....F..~~.R.',
      '..R....==...',
      '.....F.==.F.',
      '.H.....~~...',
      '...F.R.~~.H.',
      '..F....~~...',
      '....H..~~.F.',
    ],
    heroes: [
      ['knight', 'Ser Aldric', 2, 4], ['archer', 'Lyra', 1, 2],
      ['mage', 'Ember', 1, 6], ['cleric', 'Mira', 0, 4],
      ['lancer', 'Rowan', 2, 7],
    ],
    foes: [
      ['brute', 'Ghor', 8, 3], ['brute', 'Makk', 9, 5],
      ['stalker', 'Skrit', 10, 1], ['stalker', 'Venn', 10, 7],
      ['bonearcher', 'Pale Bow', 11, 4], ['warlock', 'Cindrel', 10, 4],
    ],
    wave: null,
  },
  {
    name: 'Mission 2 — Ruins of Vhal',
    objective: 'Defeat Gorath, the Ogre Warlord!',
    palette: { sky: ['#4a3358', '#241a33'], plain: ['#8a7a5c', '#77684e'], forest: '#4c5a3a',
      hill: '#a08b62', ruins: '#9a8fa3', water: '#4a5f8a', accent: '#ffb37a' },
    map: [
      '.R..F....R..',
      '..R....F..R.',
      '.F..RR...F..',
      '....R..H....',
      '..H....R..F.',
      '....F....R..',
      '.R....RR....',
      '..F..H...F..',
      '....R....R..',
    ],
    heroes: [
      ['knight', 'Ser Aldric', 1, 4], ['archer', 'Lyra', 0, 2],
      ['mage', 'Ember', 0, 6], ['cleric', 'Mira', 1, 5],
      ['lancer', 'Rowan', 1, 7],
    ],
    foes: [
      ['ogre', 'Gorath', 9, 4], ['shaman', 'Old Yaga', 10, 3],
      ['brute', 'Thokk', 8, 2], ['brute', 'Rug', 8, 6],
      ['bonearcher', 'Pale Bow', 11, 1], ['bonearcher', 'Hollow', 11, 7],
      ['stalker', 'Skrit', 9, 7], ['warlock', 'Cindrel', 10, 5],
    ],
    wave: { turn: 5, foes: [['stalker', 'Venn', 11, 4]] },
  },
  {
    name: 'Mission 3 — The Ashen Gate',
    objective: 'Slay Vexal and close the Ashen Gate!',
    palette: { sky: ['#3a1f2e', '#180f1a'], plain: ['#6b5a52', '#584a44'], forest: '#3f4a3c',
      hill: '#8a6f5a', ruins: '#7d7285', water: '#7a3b2e', accent: '#ff9a5c' },
    map: [
      '..^..*....^.',
      '.F...**..F..',
      '....R..*....',
      '..*...RR..H.',
      '.H..*....*..',
      '....RR...*..',
      '..F..*..R...',
      '.*....**..F.',
      '..^..*....^.',
    ],
    heroes: [
      ['knight', 'Ser Aldric', 1, 4], ['archer', 'Lyra', 0, 2],
      ['mage', 'Ember', 0, 6], ['cleric', 'Mira', 1, 5],
      ['lancer', 'Rowan', 1, 7],
    ],
    foes: [
      ['dreadlord', 'Vexal', 10, 4], ['warlock', 'Cindrel', 9, 2],
      ['stalker', 'Ashmother', 9, 6], ['brute', 'Thokk', 8, 4], ['stalker', 'Skrit', 9, 7],
      ['stalker', 'Venn', 9, 1], ['bonearcher', 'Hollow', 11, 2],
      ['shaman', 'Old Yaga', 11, 6],
    ],
    wave: { turn: 4, foes: [['stalker', 'Fang', 11, 4]] },
  },
];

export const HINTS = [
  'Click a hero, then a blue tile to move. Red tiles are attack range.',
  'Forest and ruins soak damage. Hills extend bow range. Q = skill.',
  'Hover an enemy for the damage forecast. Tab cycles heroes, E ends turn.',
];
