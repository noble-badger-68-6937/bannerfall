// Bannerfall: Ashes of the Vale — all static game data.
// Maps, classes, terrain and missions live here so battle.js stays pure logic
// and render.js only has to ask "what does this tile / class look like?".

export const VIEW = { w: 1280, h: 720 };
export const BOARD = { cols: 12, rows: 9, tile: 64, x: 24, y: 100 };
export const PANEL = { x: 816, w: 440 };

// Terrain keyed by the single character used in mission maps.
// cost: movement points to enter (Infinity = impassable)
// def: flat damage reduction for a defender standing here
// evade: hit-chance penalty for attackers shooting into this tile
export const TERRAIN = {
  '.': { name: 'Plain', cost: 1, def: 0, evade: 0 },
  F: { name: 'Forest', cost: 2, def: 2, evade: 15 },
  H: { name: 'Hill', cost: 2, def: 1, evade: 5 },
  R: { name: 'Ruins', cost: 1, def: 3, evade: 10 },
  '~': { name: 'River', cost: Infinity, def: 0, evade: 0 },
  '=': { name: 'Bridge', cost: 1, def: 0, evade: 0 },
  '^': { name: 'Crag', cost: Infinity, def: 0, evade: 0 },
  '*': { name: 'Ember crack', cost: 1, def: 0, evade: 0, ember: 2 },
};

// hp / atk / def / mov / spd, range [min,max], Q skill, one-line blurb.
export const CLASSES = {
  knight: {
    label: 'Knight', hp: 38, atk: 12, def: 5, mov: 3, spd: 5, range: [1, 1],
    skill: { name: 'Cleave', cd: 3, text: 'hit all adjacent foes, 70% dmg' },
    blurb: 'Shield of the Vale. Holds any bridge alone.',
  },
  archer: {
    label: 'Archer', hp: 23, atk: 10, def: 2, mov: 3, spd: 8, range: [2, 3],
    skill: { name: 'Arrow Volley', cd: 3, text: 'shoot all foes in range, 70% dmg' },
    blurb: 'Deadeye of the ford. Hills extend her reach.',
  },
  mage: {
    label: 'Pyromancer', hp: 20, atk: 12, def: 1, mov: 3, spd: 6, range: [1, 2],
    skill: { name: 'Fireball', cd: 3, text: '3x3 blast, range 3, sets burning' },
    blurb: 'Ember, who answers ashes with fire.',
  },
  cleric: {
    label: 'Cleric', hp: 24, atk: 6, def: 3, mov: 3, spd: 7, range: [1, 1],
    skill: { name: 'Radiance', cd: 4, text: 'heal every ally 7 HP' },
    blurb: 'Click a wounded ally within 2 to heal 12.',
  },
  lancer: {
    label: 'Lancer', hp: 31, atk: 11, def: 3, mov: 5, spd: 9, range: [1, 1],
    skill: { name: 'Wind Dash', cd: 3, text: '+3 movement this turn' },
    blurb: '+4 dmg when his charge covers 3+ tiles.',
  },
  brute: {
    label: 'Brute', hp: 26, atk: 9, def: 3, mov: 3, spd: 4, range: [1, 1],
    blurb: 'Ashen muscle. Slow, thick, angry.',
  },
  stalker: {
    label: 'Stalker', hp: 18, atk: 8, def: 1, mov: 5, spd: 10, range: [1, 1],
    blurb: 'Fast beast of the ash wastes.',
  },
  bonearcher: {
    label: 'Bone Archer', hp: 18, atk: 8, def: 1, mov: 3, spd: 7, range: [2, 3],
    blurb: 'It remembers aiming. Nothing else.',
  },
  warlock: {
    label: 'Warlock', hp: 20, atk: 10, def: 1, mov: 3, spd: 6, range: [1, 2],
    blurb: 'His bolts set heroes burning.',
  },
  shaman: {
    label: 'Shaman', hp: 20, atk: 6, def: 2, mov: 3, spd: 6, range: [1, 1],
    blurb: 'Heals allies for 10. Kill her first.',
  },
  ogre: {
    label: 'Ogre Warlord', hp: 54, atk: 12, def: 4, mov: 2, spd: 3, range: [1, 1],
    boss: true, blurb: 'Gorath. The ruins shake when he walks.',
  },
  dreadlord: {
    label: 'Dreadlord', hp: 44, atk: 12, def: 4, mov: 3, spd: 7, range: [1, 2],
    boss: true, blurb: 'Vexal, keeper of the Ashen Gate. Burns.',
  },
};

const HEROES_M1 = [
  ['knight', 'Ser Aldric', 2, 4],
  ['archer', 'Lyra', 1, 2],
  ['mage', 'Ember', 1, 6],
  ['cleric', 'Mira', 0, 4],
  ['lancer', 'Rowan', 2, 7],
];
const HEROES_M23 = [
  ['knight', 'Ser Aldric', 1, 4],
  ['archer', 'Lyra', 0, 2],
  ['mage', 'Ember', 0, 6],
  ['cleric', 'Mira', 1, 5],
  ['lancer', 'Rowan', 1, 7],
];

export const MISSIONS = [
  {
    name: 'Mission 1 — Ember Ford',
    objective: 'Rout the raiding party. Hold the bridge!',
    palette: {
      sky: ['#1b3a5c', '#0d1b2e'], plain: ['#4d7c3a', '#446f33'],
      forest: '#2e5d2a', hill: '#7a8a4a', ruins: '#8d8574',
      water: '#1d5f8a', accent: '#ffd97a',
    },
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
    heroes: HEROES_M1,
    foes: [
      ['brute', 'Ghor', 8, 3],
      ['brute', 'Makk', 9, 5],
      ['stalker', 'Skrit', 10, 1],
      ['stalker', 'Venn', 10, 7],
      ['bonearcher', 'Pale Bow', 11, 4],
      ['warlock', 'Cindrel', 10, 4],
    ],
    wave: null,
  },
  {
    name: 'Mission 2 — Ruins of Vhal',
    objective: 'Defeat Gorath, the Ogre Warlord!',
    palette: {
      sky: ['#3a2350', '#160f26'], plain: ['#6b5a3e', '#5f4f36'],
      forest: '#3d4a2a', hill: '#8a744a', ruins: '#9a8d78',
      water: '#2a3a6a', accent: '#ffb36b',
    },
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
    heroes: HEROES_M23,
    foes: [
      ['ogre', 'Gorath', 9, 4],
      ['shaman', 'Old Yaga', 10, 3],
      ['brute', 'Thokk', 8, 2],
      ['brute', 'Rug', 8, 6],
      ['bonearcher', 'Pale Bow', 11, 1],
      ['bonearcher', 'Hollow', 11, 7],
      ['stalker', 'Skrit', 9, 7],
      ['warlock', 'Cindrel', 10, 5],
    ],
    wave: { turn: 5, units: [['stalker', 'Venn', 11, 4]] },
  },
  {
    name: 'Mission 3 — The Ashen Gate',
    objective: 'Slay Vexal and close the Ashen Gate!',
    palette: {
      sky: ['#4a1616', '#180808'], plain: ['#4a3a34', '#40322c'],
      forest: '#2e2a22', hill: '#6a5040', ruins: '#7d7268',
      water: '#5a1a0a', accent: '#ff8a4a',
    },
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
    heroes: HEROES_M23,
    foes: [
      ['dreadlord', 'Vexal', 10, 4],
      ['warlock', 'Cindrel', 9, 2],
      ['stalker', 'Ashmother', 9, 6],
      ['brute', 'Thokk', 8, 4],
      ['stalker', 'Skrit', 9, 7],
      ['stalker', 'Venn', 9, 1],
      ['bonearcher', 'Hollow', 11, 2],
      ['shaman', 'Old Yaga', 11, 6],
    ],
    wave: { turn: 4, units: [['stalker', 'Fang', 11, 4]] },
  },
];

export const HINTS = [
  'Click a hero, blue tiles move, red tiles strike — check the forecast first.',
  'Forest, ruins and hills grant cover. Hills give archers +1 range.',
  'Q unleashes a skill. Tab cycles ready heroes, E ends the turn, U undoes a move.',
];
