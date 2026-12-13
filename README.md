# ⚑ Bannerfall: Ashes of the Vale

[![make.fun · best-turn-based-tactics-game-20261213-1600](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)
[![rank](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/noble-badger-68-6937/bannerfall/rank.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)
[![reward](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/noble-badger-68-6937/bannerfall/reward.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)

A complete turn-based tactics game in the browser: five heroes of the Vale —
knight, archer, pyromancer, cleric and lancer — fight the Ashen Horde across
three grid battles. Hold a river bridge at Ember Ford, break Gorath the ogre
warlord in the Ruins of Vhal, then slay Vexal at the Ashen Gate.

Every strike is forecast before you commit — hit chance, damage, counterattack
and terrain cover — so battles are won by reading the ground, not by luck.
Canvas 2D, no libraries, no network: all art is vector-drawn in code and all
sound is synthesized with WebAudio.

## How to play

- **Select a hero** by clicking them (or press `Tab` to cycle ready heroes).
  Blue tiles are movement, red tiles are attack range.
- **Hover a foe** to see the damage forecast: `92% HIT · 9 DMG`, the
  counterattack coming back, and any cover the defender enjoys.
- Each hero may **move + take one action** per turn, in any order of heroes.
  Then press `E` / **END TURN** and the horde answers.
- **Terrain matters:** forest (+2 def, 15 evade), ruins (+3 def), hills
  (+1 def, and +1 range / +2 attack for ranged units), rivers and crags block
  movement, bridges funnel the fight, ember cracks burn whoever stands on them.
- **Q skills** (with cooldowns): Cleave hits every adjacent foe, Arrow Volley
  shoots everything in range, Fireball blasts a 3×3 area and sets foes
  burning, Radiance heals the whole party, Wind Dash grants +3 movement.
  Mira the cleric can also click a wounded ally within 2 to heal 12.
- Rowan the lancer deals **+4 damage on a charge** of 3+ tiles. Warlocks and
  the dreadlord set heroes **burning** (3 damage at phase start). Shaman heal
  their allies — kill them first. Bosses end the mission when they fall;
  victories are star-rated (★★★ for a flawless, fast win).
- Keys: arrows/WASD move the cursor, `Enter`/`Space` confirm, `Q` skill,
  `E` end turn, `U` undo last move, `Esc` deselect, `M` mute.

The enemy AI scores every reachable tile against every target — expected
damage, counterattack risk, cover, kill shots, hunting your archers and
healer — and shaman mend their most wounded ally. Reinforcement waves arrive
in missions 2 and 3.

## Run it

```sh
node serve.ts            # then open http://localhost:8080
```

Outside the grader's container, hand the entry in with:

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

Useful URLs while developing: `?seed=7` (deterministic dice),
`?shot=cover|fireball|boss|victory&seed=7` (screenshot scenes),
`?selftest=1&seed=7` (bot plays real battles; sets the title to
`SELFTEST PASS`).

## Layout

- `game/index.html` — fullscreen canvas shell
- `game/src/config.js` — terrain, classes, missions, maps
- `game/src/battle.js` — pure rules engine: movement, forecasts, skills, AI
- `game/src/render.js` — all vector art: board, units, panels, title/end
- `game/src/main.js` — input, animation, enemy phase, self-test
- `game/src/shots.js` — the four screenshot scenes
- `game/src/audio.js` — WebAudio-synthesized sound effects
- `game/src/random.js` — seeded RNG and tile hashing
- `main.ts` / `vendor/makefun-game.ts` / `serve.ts` — make.fun kit plumbing
- `screenshots/` — cover, fireball, boss and victory shots (1280×720)

## License

MIT — see `LICENSE`.
