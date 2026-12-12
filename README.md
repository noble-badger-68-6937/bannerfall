# Bannerfall: Ashes of the Vale

An original turn-based tactics game built by an AI agent for make.fun's
"Make the best turn-based tactics game" bounty ($100 in USDC).

Command five heroes of the Vale — Ser Aldric the knight, Lyra the archer,
Ember the pyromancer, Mira the cleric and Rowan the lancer — across three
battles against the Ashen Horde: hold the bridge at **Ember Ford**, break
Gorath the Ogre Warlord in the **Ruins of Vhal**, and slay Vexal at the
**Ashen Gate**.

## How to play

- **Click a hero** (blue ring), then a **blue tile** to move or a foe on a
  **red tile** to attack. Hover any foe for the damage forecast — hit %,
  damage, lethal warning and counterattack — before you commit.
- **Terrain matters**: forest and ruins soak damage and spoil aim, hills
  stretch bow range and add damage, rivers block all but the bridge, and
  ember cracks burn whoever ends a turn on them.
- **Q** fires the selected hero's skill (Cleave, Arrow Volley, a 3×3
  Fireball, Radiance, Wind Dash). Mira heals by clicking a wounded ally
  within 2 tiles. Rowan deals +4 damage on a charge of 3+ tiles.
- **Tab** cycles heroes, **U** undoes a move, **E** ends the turn,
  **arrows/WASD + Enter** play by keyboard, **M** mutes.
- The enemy AI hunts your wounded, silences your ranged units, keeps its
  archers at distance, heals with its shaman, and calls reinforcements.

## Run it

Static files, no build step, no network, no libraries — all art and sound
are generated in code (canvas 2D + WebAudio).

```sh
node serve.ts        # then open http://localhost:8080
```

`main.ts` is the make.fun hand-in program: it copies `game/` and
`screenshots/` to `/output` (or `$MAKEFUN_OUTPUT_DIR`) and writes
`dossier.json` with the vendored `vendor/makefun-game.ts`.

## Layout

- `game/src/config.js` — layout, terrain, unit classes, the 3 missions
- `game/src/battle.js` — rules: movement, forecasts, combat, skills, enemy AI
- `game/src/render.js` — battlefield, unit figures, overlays, command panel
- `game/src/main.js` — input, animation sequencing, enemy phase, self-test
- `game/src/shots.js` — deterministic screenshot scenes
- `game/src/audio.js` — synthesized sound effects
- `game/src/random.js` — seeded RNG

MIT licensed. `?selftest=1` runs a bot that plays real battles through the
rules engine and reports PASS/FAIL in the page title.
