# CLAUDE.md

An unofficial browser table for **Arkham Horror: The Card Game**: *The Innsmouth Conspiracy* (Scenario I, The Pit
of Despair, so far) and *The Feast of Hemlock Vale* (the prelude, Welcome to Hemlock Vale!, and the Day 1 survey Written in Rock, so far). The home screen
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
  Written in Rock is the last section (`isRock(g)`, `ROCK` codes, `g.rock`): act 1 is four caves + the Control
  Station in a row (scraps on locations, the agenda's ➤ survey ability, the station's clue cost); act 2 (`actTwo`)
  lays out the rail maze from `RAIL_FIXED`/`RAIL_RANDOM` (rail icons per copy, read from the card pictures — the
  guide's diagram doesn't match every copy, so the turn b-sides carry its ES/NW corners), `railConnected` (aligned
  icons), `canShift`/`rockShift*` (slide/swap, picked on the map), the Mine Cart (`cartMoves` → switch prompt,
  `cartStep`, `faceCart`, `crash`), resident allies (`g.rock.allies`, codex 3 Simeon / 5 River), Prismatic Shard,
  every encounter card (`rockTreachery`), `rockHunters` (Dangerous Ride: grid adjacency, twice), `rockEnding` (Day 1
  log: R1 Simeon survived / R3, River, bonus XP). Steps named `rock*` go to `rockStep`. Day 1 only for now.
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
  Hemlock Vale campaign log (relationships, tokens added, the survey chosen next, each investigator's whole deck and
  what they kept from the prelude — hand, one asset, resources, clues — areas surveyed, XP, notes). The prelude's end
  screen picks the kept asset and starts Written in Rock; the home screen offers it too.
- Card art: ArkhamDB first, then arkham.build's bucket (`imgBuild`); Written in Rock's locations use arkham.build only
  (ArkhamDB has their sides swapped). The rail maze is drawn as compact art tiles with SVG track stubs.

## Hard rules

- Engine determinism: no `Math.random`/`Date.now` in `src/engine/**`; use the seeded rng.
- The engine never imports from `src/ui`.
- Kris plays on iPhone and iPad: nothing under the notch/status bar (the stage sits inside the safe area),
  card choices shown as the cards themselves, tap to act, hold to read.
- Every rules change gets a test; run `npm test` before committing.

## Next steps

0. Hemlock Vale: the other surveys (Hemlock House, The Silent Heath, The Lost Sister, The Thing in the Depths), The
   First Evening, nights (Written in Rock by night: Subterranean Beast, Leah, codex 2/Θ), Fate of the Vale.
1. Scenario II, The Vanishing of Elina Harper (suspects/hideouts), then the rest of the campaign with the campaign
   log carried between scenarios (memories, removed tokens, XP to spend, trauma).
2. More player card text automated (reactions with triggers, "instead" effects, investigator abilities).
3. Spending XP / upgrading decks between scenarios in the deck builder.
