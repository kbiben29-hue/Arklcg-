# CLAUDE.md

An unofficial browser table for **Arkham Horror: The Card Game**: *The Innsmouth Conspiracy* (Scenario I, The Pit
of Despair, so far) and *The Feast of Hemlock Vale* (the prelude, Welcome to Hemlock Vale!, so far). The home screen
picks the campaign (`Party.campaign`; `CAMPAIGNS` in data.ts). Sibling of Kris's LotR LCG (kbiben29-hue/lotr), Earthborne Rangers and
Card Champions; same tooling (Vite + React + TypeScript, GitHub Pages). The look recreates the official digital
Arkham game from Kris's screenshots: starry green-black sky, dark panels with thin gold frames, parchment windows.

## Commands

```bash
npm run dev     # Vite app on :5173
npm test        # tsx --test src/**/*.test.ts (node:test); the bot plays 1–3 player games to the end
npm run build   # vite build (base './')
npm run data    # scripts/build-data.mjs ../arkhamdb-json-data ../arkham-cards-data → src/data/*.json
```

Play link (give it after every update): https://kbiben29-hue.github.io/Arklcg-/

## Layout

- `src/data/` — `player.json` (every player card + investigators with ArkhamDB deck_options), `tic.json`
  (Innsmouth encounter cards, campaign guide steps/story/resolutions, chaos bags, flood/key rules), `fhv.json`
  (Hemlock Vale: every scenario's encounter cards, every guide step with text — codex entries too — bags, `$` rules).
  `data.ts` typed access + `img()`; `decks.ts` deckbuilding rules (`allowedBy`, `check`) and `starterDeck()`.
- `src/engine/` — DOM-free rules. `engine.ts`: `newGame()` sets up the Pit; `apply(game, intent)` returns the next
  state (structuredClone). Work waits in `g.steps` (plain data); decisions are `g.prompt`; reveal windows queue in
  `g.notices`. Scenario: grid adjacency (`connected`), `revealLocation`, `placeAround` (Tidal Tunnel deck),
  floods (`raiseFlood`/`setFlood`, `floodMode`), keys, depths/Amalgam (`toDepths`, `amalgamOut`), struggle for air
  (`gasping`/`breathed`), act/agenda, `tokenValue`. Encounter cards are scripted in `revealEncounter`.
  Hemlock Vale lives in the `The Feast of Hemlock Vale` section at the end of engine.ts: `isVale(g)`, `VALE` codes,
  `VALE_LINKS` (prelude locations connect only by their icons), `g.vale` (day, codex read, residents at locations,
  relationship levels, tokens added), `parleyOptions`/`parley` (resident Parley costs), `valeLocAbilities`,
  `readCodex` (story + effects + relationship/resident), `valeToken` (skull = day; cultist wins a parley; elder thing
  reveals another), `valeAgendaEnds` (everyone resigns → R1, auto-fail added). Steps named `vale*` go to `valeStep`.
  `cards.ts` reads player card text (`abilities`, `boosts`, `eventEffects`, `skillBonus`, `usesOf`, `slotsOf`);
  unknown text becomes a `manual` prompt ("Do this by hand"). `bot.ts` answers every prompt for tests.
- `src/ui/` — `Stage.tsx` (1280×720 stage scaled into the safe area), `Select.tsx` (home, investigator selection),
  `Builder.tsx` (deck builder), `Intro.tsx` (scenario tableau + story), `Table.tsx` (the table, skill test panel,
  prompts, pop menus, tools, end screen), `Card.tsx` (`CardView`, `Art` crops via `CROP`, hold-to-read zoom).
- `src/ui/sound.ts` — all audio synthesized with Web Audio (no files): ambience beds (`menu` wind/wolves, `caves` surf/drips,
  `vale` breeze, birdsong and the chapel bell),
  `play(sfx)`, heartbeat. Starts on the first tap; on/off saved as `ark.sound`. `src/ui/fx.tsx` — `useGameFx` diffs
  the previous and next game and fires sounds + screen effects (shake, red hit flash, horror ink flicker, rising tide,
  dread vignette); revealed enemies loom in (`.creep.enemy`) before their text appears.
  Tactile sounds: App.tsx plays `tap`/`dull`/`flick` on every button or card press; `useGameFx` adds card draws
  (`swish`), plays (`slap`), commits (`slide`), resources (`coin`), moves (`steps`, splashing when flooded), evades,
  hits, keys, page turns and the SUCCESS/FAILURE `stamp` (the CSS stamp lands 0.7 s after the token, with the sound).
- `src/store.ts` — decks, party and the game in progress in localStorage (with undo history); `ark.fhv` holds the
  Hemlock Vale campaign log from the prelude (relationships, tokens added, the survey chosen next).

## Hard rules

- Engine determinism: no `Math.random`/`Date.now` in `src/engine/**`; use the seeded rng.
- The engine never imports from `src/ui`.
- Kris plays on iPhone and iPad: nothing under the notch/status bar (the stage sits inside the safe area),
  card choices shown as the cards themselves, tap to act, hold to read.
- Every rules change gets a test; run `npm test` before committing.

## Next steps

0. Hemlock Vale: the first survey (Written in Rock, Hemlock House, The Silent Heath, The Lost Sister or The Thing in
   the Depths), started from `ark.fhv` with the prelude's kept hand/asset/resources/clues; then evenings, nights and
   Fate of the Vale.
1. Scenario II, The Vanishing of Elina Harper (suspects/hideouts), then the rest of the campaign with the campaign
   log carried between scenarios (memories, removed tokens, XP to spend, trauma).
2. More player card text automated (reactions with triggers, "instead" effects, investigator abilities).
3. Spending XP / upgrading decks between scenarios in the deck builder.
