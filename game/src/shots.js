// Deterministic screenshot scenes (?shot=cover|fireball|boss|victory).
// Each arranges a real mid-battle state — damaged units, a selected hero,
// range overlays and a damage forecast — so the screenshots show the
// tactics essentials at a glance. No fake UI: everything drawn is the game.
import { beginPhase, checkOver, newBattle } from './battle.js';

const byName = (b, name) => b.units.find((u) => u.name === name);
function place(b, name, x, y, hp = null) {
  const u = byName(b, name);
  u.x = x; u.y = y; u.px = x; u.py = y;
  if (hp !== null) u.hp = hp;
  return u;
}

export function setupShot(name, rng) {
  if (name === 'cover') {
    // Mission 1, turn 3: the knight stands on the bridge approach with a
    // brute in sword reach — blue move tiles, red attack tiles, forecast.
    const b = newBattle(0, rng);
    b.turn = 3;
    place(b, 'Ser Aldric', 6, 4, 29);
    place(b, 'Lyra', 4, 5, 22);            // on the forest edge, bow ready
    place(b, 'Ember', 5, 6, 17);
    place(b, 'Mira', 4, 3, 24);
    place(b, 'Rowan', 5, 2, 24);
    place(b, 'Ghor', 7, 4, 18);            // brute on the bridge, in reach
    place(b, 'Makk', 9, 5, 30);
    place(b, 'Skrit', 8, 1, 12);
    place(b, 'Venn', 9, 7, 18);
    place(b, 'Pale Bow', 10, 3, 18);
    place(b, 'Cindrel', 9, 4, 14);
    b.log = [
      'Lyra hits Skrit for 6 from the pines.',
      'Rowan charges Makk for 9!',
      'Ghor lumbers onto the bridge.',
      'Ser Aldric holds the ford. Your move, commander.',
    ];
    b.selected = byName(b, 'Ser Aldric');
    b.hover = { x: 7, y: 4 };
    b.cursor = { x: 7, y: 4 };
    return b;
  }
  if (name === 'fireball') {
    // Ember targets a 3x3 fireball into a clustered Horde on the far bank.
    const b = newBattle(0, rng);
    b.turn = 4;
    place(b, 'Ser Aldric', 6, 3, 22);
    place(b, 'Lyra', 4, 2, 19);
    place(b, 'Ember', 6, 5, 20);
    place(b, 'Mira', 5, 4, 24);
    place(b, 'Rowan', 6, 7, 16);
    place(b, 'Ghor', 8, 4, 24);
    place(b, 'Makk', 9, 5, 21);
    place(b, 'Cindrel', 9, 4, 20);
    place(b, 'Skrit', 9, 6, 18);
    place(b, 'Venn', 10, 7, 11);
    place(b, 'Pale Bow', 10, 2, 18);
    b.log = [
      'The Horde bunches up east of the river.',
      'Ember raises her staff — the air smells of sparks.',
      'One fireball could break them. Pick the tile!',
    ];
    b.selected = byName(b, 'Ember');
    b.targeting = 'fireball';
    b.hover = { x: 9, y: 5 };
    b.cursor = { x: 9, y: 5 };
    return b;
  }
  if (name === 'boss') {
    // Mission 2: Mira's heal range (green) over the wounded knight while
    // Gorath the Ogre Warlord looms in the ruins.
    const b = newBattle(1, rng);
    b.turn = 5;
    place(b, 'Ser Aldric', 6, 4, 13);
    place(b, 'Lyra', 4, 3, 22);            // ruins cover
    place(b, 'Ember', 4, 6, 15);
    place(b, 'Mira', 5, 5, 20);
    place(b, 'Rowan', 6, 6, 19);
    place(b, 'Gorath', 8, 4, 41);
    place(b, 'Old Yaga', 10, 3, 20);
    place(b, 'Thokk', 7, 2, 17);
    place(b, 'Rug', 8, 6, 30);
    place(b, 'Pale Bow', 10, 1, 18);
    place(b, 'Hollow', 10, 7, 9);
    place(b, 'Skrit', 7, 7, 18);
    place(b, 'Cindrel', 9, 5, 20);
    b.log = [
      'Gorath smashes Ser Aldric for 9!',
      'Lyra picks Hollow apart from the ruins.',
      'Mira: "Hold on, Aldric — dawn is coming."',
    ];
    b.selected = byName(b, 'Mira');
    b.hover = { x: 6, y: 4 };
    b.cursor = { x: 6, y: 4 };
    return b;
  }
  if (name === 'victory') {
    // Mission 2 won: Gorath fallen, three stars, squad standing in ruins.
    const b = newBattle(1, rng);
    b.turn = 7;
    b.kills = 8;
    place(b, 'Ser Aldric', 7, 4, 18);
    place(b, 'Lyra', 5, 3, 22);
    place(b, 'Ember', 5, 6, 12);
    place(b, 'Mira', 6, 5, 20);
    place(b, 'Rowan', 7, 6, 24);
    for (const foe of b.units.filter((u) => u.side === 'foe')) {
      foe.alive = false; foe.hp = 0;
    }
    b.log = [
      'Rowan\'s lance finds the ogre\'s heart!',
      'Gorath falls. The ruins go quiet.',
    ];
    checkOver(b);
    return b;
  }
  return null;
}

export { beginPhase };
