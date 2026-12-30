# CLAUDE.md

An unofficial browser table for **Arkham Horror: The Card Game**: *The Innsmouth Conspiracy* (Scenario I, The Pit
of Despair, Interlude I, Puzzle Pieces, Scenario II, The Vanishing of Elina Harper, Interlude II, The Syzygy, and
Scenario III, In Too Deep, Scenario IV, Devil Reef, Interlude III, Beneath the Waves, Scenario V, Horror in High Gear, Scenario VI, A Light in the Fog, Scenario VII, The Lair of Dagon, Interlude IV, Hidden Truths, Scenario VIII, Into the Maelstrom, and the Epilogue) and *The Feast of Hemlock Vale* (the prelude, Welcome to Hemlock Vale!, the Day 1 survey Written in Rock, the prelude The First Evening, Night 1, The Twisted Hollow, the prelude Dawn of the Second Day, and the Day 2 survey Hemlock House, the prelude The Second Evening, Night 2, The Longest Night, the prelude Dawn of the Final Day, the Day 3 survey The Silent Heath, and the prelude The Final Evening, so far), and the standalone side story *Traces to Nowhere*. *The Drowned City* has its data, its campaign log, the
Prologue, Scenario I, One Last Job, and Interlude I (`DROWNED-TODO.md`). *Children of Blood* has its campaign log, the Prologue, Scenario I, River of Blood, Scenario II, New Horizons, the interlude Friends in Low Places, Scenario III, Blood Money, and the Epilogue (`ARKHAM-TODO.md`, Part 3). The home screen
picks the campaign (`Party.campaign`; `CAMPAIGNS` in data.ts). Sibling of Kris's LotR LCG (kbiben29-hue/lotr), Earthborne Rangers and
Card Champions; same tooling (Vite + React + TypeScript, GitHub Pages). The look recreates the official digital
Arkham game from Kris's screenshots: starry green-black sky, dark panels with thin gold frames, parchment windows.

## Commands

```bash
npm run dev     # Vite app on :5173
npm test        # tsx --test src/**/*.test.ts (node:test); the bot plays 1–4 player games to the end
npm run build   # vite build (base './')
npm run data    # scripts/build-data.mjs ../arkhamdb-json-data ../arkham-cards-data → src/data/*.json
```

Play link (give it after every update): https://kbiben29-hue.github.io/Arklcg-/

## Layout

- `src/data/` — `player.json` (every player card + investigators with ArkhamDB deck_options), `tic.json`
  (Innsmouth encounter cards, campaign guide steps/story/resolutions, chaos bags, flood/key rules), `fhv.json`
  (Hemlock Vale: every scenario's encounter cards, every guide step with text — codex entries too — bags, `$` rules),
  `tdc.json` (The Drowned City, same shape as fhv.json: `TDC`, `TDC_CHAPTERS` in data.ts; hidden scenarios included), `cob.json` (Children of Blood: `COB`, `COB_CHAPTERS`).
  `data.ts` typed access + `img()`; `decks.ts` deckbuilding rules (`allowedBy`, `check`) and `starterDeck()`.
- `src/engine/` — DOM-free rules. `engine.ts`: `newGame()` sets up the Pit; `apply(game, intent)` returns the next
  state (structuredClone). Work waits in `g.steps` (plain data); decisions are `g.prompt`; reveal windows queue in
  `g.notices`. Scenario: grid adjacency (`connected`), `revealLocation`, `placeAround` (Tidal Tunnel deck),
  floods (`raiseFlood`/`setFlood`, `floodMode`), keys, depths/Amalgam (`toDepths`, `amalgamOut`), struggle for air
  (`gasping`/`breathed`), act/agenda, `tokenValue`. Encounter cards are scripted in `revealEncounter`.
  `cards.ts` reads player card text (`abilities`, `boosts`, `eventEffects`, `skillBonus`, `usesOf`, `slotsOf`);
  unknown text becomes a `manual` prompt ("Do this by hand"). Investigators' own abilities: `HERO` in engine.ts
  (`hero(g, i, when)` where something happens → `heroTry` asks with cards → `heroDo`; ⚡ in `heroFast`; in the skill test window `heroTests`/`heroTestUse`, intent `hero`: a cancelled or changed token plays the reveal again from `test.before` with `heroReplay`; an additional action for one thing only is `HERO_EXTRA`: `heroExtra` says what is left of it, `turnIntent` uses it first; ➤ abilities, Sefina's and George's `beneath` and Lola's `role` (`offRole`) are in `heroOwn` / `heroOwnStep`; `hero.test.ts`). Bless and curse tokens (any scenario): `addTokens`, `dropTokens`, `sealTokens` / `sealsOn` (`g.seals`, released by `sealsFall`), `tokensSpent`; `test.extra` and `test.aside` for tokens added or cancelled, elder signs in `signExtra` / `signSteps`; a choice of tokens is an `Option` with `tokens`. `bot.ts` answers every prompt for tests.
- `src/ui/` — `Evening.tsx` (The First Evening: the Commons at dusk, parchment story windows, choices as cards, the
  running tally on the left; progress is saved as `ark.eve` so a reload resumes), `SecondEvening.tsx` (The Second
  Evening: the Commons by night, `.lamps` swaying on ribbons, `.dancers` shadows (one out of step), faint rain; dance
  partners as cards in two rows, dancing alone shows your own investigator card; saved as `ark.sec`), `Stage.tsx` (1280×720 stage scaled into the safe area; held upright it becomes vertical mode, see Hard rules), `Select.tsx` (home, investigator selection),
  `Builder.tsx` (deck builder), `Intro.tsx` (scenario tableau + story), `Table.tsx` (the table, skill test panel,
  prompts, pop menus, tools, end screen), `Card.tsx` (`CardView`, `Art` crops via `CROP`, hold-to-read zoom).
- `src/ui/sound.ts` — all audio synthesized with Web Audio (no files): ambience beds (`morning` the Final Day: thin
  breeze, the far murmur of the Feast being set up, `crow`s, drips, hammers, a song, the bell, long quiet; `menu` wind/wolves, `caves` surf/drips,
  `vale` breeze, birdsong and the chapel bell, `feast` the murmuring Commons with clinking cutlery, the hearth, crickets
  and a laugh that goes on a little too long, `dance` the Second Evening: murmur + rain hiss, the `band` (oom-pah
  ragtime, a slightly flat cornet), `feet` on the boards, laughs, glasses, and `offkey`, a low detuned swell),
  `play(sfx)`, heartbeat. Starts on the first tap; on/off saved as `ark.sound`. `src/ui/fx.tsx` — `useGameFx` diffs
  the previous and next game and fires sounds + screen effects (shake, red hit flash, horror ink flicker, rising tide,
  dread vignette); revealed enemies loom in (`.creep.enemy`) before their text appears.
  Tactile sounds: App.tsx plays `tap`/`dull`/`flick` on every button or card press; `useGameFx` adds card draws
  (`swish`), plays (`slap`), commits (`slide`), resources (`coin`), moves (`steps`, splashing when flooded), evades,
  hits, keys, page turns and the SUCCESS/FAILURE `stamp` (the CSS stamp lands 0.7 s after the token, with the sound).
- `src/store.ts` — decks, party and the game in progress in localStorage (with undo history), and the campaign logs:
  `ark.fhv` (Hemlock Vale), `ark.tic` (Innsmouth), `ark.tdc` (The Drowned City), `ark.cob` (Children of Blood), `ark.ttn` (Traces).
- Card art: ArkhamDB first, then arkham.build's bucket (`imgBuild`, or first with `buildFirst`, only with `buildOnly`);
  which cards need which is in the campaign's notes.

## Notes on single campaigns: `docs/`

Read only what the step is about, and only the section you need (`grep -n '^## ' docs/*.md`). To find a function, flag or
sound named in the notes: `grep -n name docs/*.md`.

| File | Read it when |
| --- | --- |
| `docs/children-of-blood.md` | any Children of Blood step: links and diagrams read off the cards, blood tokens, `ark.cob`, screens |
| `docs/drowned-city.md` | any Drowned City step: what is built, `ark.tdc`, Tasks and glyphs, One Last Job |
| `docs/friend.md` | playing with a friend on another device (`src/net`, `Friend.tsx`, `Guest.tsx`), or adding a new kind of prompt or intent |
| `docs/hemlock.md` | any Hemlock Vale step: `ark.fhv`, the way from scenario to scenario, tables, art, sound, known gaps |
| `docs/hemlock-scenarios.md` | changing or reusing the rules of one Vale scenario, prelude or evening |
| `docs/innsmouth.md` | Innsmouth's log (`ark.tic`), tables and rulings; also **for every campaign**: Upgrade decks, empty locations, giving keys, losing actions, taking an action out of turn (`actOutOfTurn`) |
| `docs/innsmouth-scenarios.md` | changing Innsmouth II–VIII, Hidden Truths or the Epilogue, or using Devil Reef or Horror in High Gear as a model |
| `docs/player-cards.md` | any player card step: what runs by itself, with the guesses, and what is left for someday (search it, it is long) |
| `docs/traces-to-nowhere.md` | changing Traces to Nowhere, or using it as a model |

Keep this file short (under 40 KB): notes about one campaign or scenario go into its file in `docs/` (a new campaign gets
a new file and a line here); only what every scenario needs goes here.

## Hard rules

- Engine determinism: no `Math.random`/`Date.now` in `src/engine/**`; use the seeded rng.
- The engine never imports from `src/ui`.
- Kris plays on iPhone and iPad: nothing under the notch/status bar (the stage sits inside the safe area),
  card choices shown as the cards themselves, tap to act, hold to read.
- Two layouts. Horizontal (the inline styles) and vertical (`useStage().vertical`, portrait screens: a stage at least
  600×1000 that fills the screen). Everything vertical lives in `src/ui/vertical.css`, scoped to `.stage.vertical`, and
  in the few `vertical ?` branches (Map, Hand, card sizes in windows, Intro, Builder page size); the `v-*` classes are its hooks. A change to
  one mode must not move anything in the other, and new screens or windows need a look in both. The vertical map is its
  own box (`.v-map`): it scrolls and follows you when places would get smaller than `V_MIN_TILE`.
- Swipe right closes a window (`src/ui/swipe.ts`): every new `.overlay` that can be closed gets `data-back`, and its `onClick`
  closes it (or a button inside has `data-back-go`). Windows that need a decision don't get it.
- `.safe` is `position: absolute` and `main.tsx` (`settlePage`) puts the page back to the top after the iOS keyboard
  closes: a fixed root is drawn in place while its taps land shifted.
- A `.parch` window directly in an `.overlay` must stop at the screen and scroll in its `.body` (vertical.css order).
- `Art` borrows the revealed side's picture when a location's back was never scanned (Traces' 73008–73012, 73050–73052); `CardView` draws that
  side itself (`.face.unseen`: art, name, traits, `backFlavor`) and the zoom window shows the same text.
- Every rules change gets a test; run `npm test` before committing.

## Checklist for a new scenario (and for bringing an old one up to date)

What Traces to Nowhere, Elina Harper, Devil Reef and the Pit were brought up to in December 2026. Every new scenario
starts here.

Map
- Connections come from the cards: adjacency only where the guide says so (the Pit, In Too Deep, caves), else the symbols
  printed at the bottom of each location. Look at the pictures (`img()` / `imgBuild()`), don't guess. Check that every link
  shows on both cards, and write them as a `*_LINKS` list; the `*Connected` function uses that, never x/y.
- Lay the places out so that no line crosses another or runs over a third tile. A tile fills about 0.8 × 0.9 of its
  space; keep groups that must not touch at least 1.1 apart (adjacency is exactly 1). About 6 columns × 5 rows or less
  keeps tiles big on a phone in both modes. With many tiles, search for the layout with a throwaway script.
- The layout must not give away what is facedown. If locations are shuffled, deal them into the places at random and move
  each to its own place when it is revealed (`settleReef`).
- Changing a layout: games already saved must still work. Either move the tiles on load (`settleHideouts`, `settleReef`
  in `loadSaved`, undo history too; running it twice changes nothing) or keep the old places for that game
  (`tracesSpot`). Only x/y may change: never ids, clues or who stands where.
- Tests: the printed links written out card by card (`PRINTED`, not derived from the links list), no crossings (`clean`
  in reef.test.ts), every reveal order if places appear during play, and an old save that loads and plays to the end.

Table
- Compact tiles: add the scenario to `tiles` in `Map` (Table.tsx). Flood tags and names above the water then come free.
- A marker next to the act (`*Marker`, in `.v-marker`), tap → the scenario reference card or its own window (`onPursuit`);
  the act's line in `TopBar` says what to do now.
- An atmosphere layer behind the table (`SeaCave`, `TownFog`, `SeaSwell`…), off under `prefers-reduced-motion`.
- An ambience in App.tsx's `setAmbience`: it plays in the intro too. Without one, Innsmouth falls back to `caves` and the
  Vale to `vale`. The intro's picture, face and glow are in Intro.tsx.

Words
- `scenarioRules` in data.ts must say how locations connect, in line with the map. Rules that belong to one scenario stay
  there (Intro.tsx shows "Struggle for air" only for the Pit; Devil Reef has its own text).

Before publishing
- Look at it at 932×430 and 430×932, early and with the whole map out (put a game in `ark.game` in localStorage, then
  Continue); `npx tsc --noEmit -p .`, `npm test`, `npm run build`; update the campaign's file in `docs/`,
  this file and README.md; a push to main publishes.

Fate of the Vale is still a guide viewer + manual table (`src/ui/ValeManualScenario.tsx`, `ManualTable.tsx`, saved in
`ark.fhv.fateTable`); the old Final Evening viewer (`finaleveningguide.ts`) is no longer reachable from the home screen.

## Next steps

0. Hemlock Vale: **`HEMLOCK-TODO.md` is the list**, in order, one step per chat. When Kris asks for the next Hemlock step, do
   only the first unticked one, following the instructions at its top, and tick it off in the same commit. Background for it:
   `docs/hemlock.md`, "Known gaps and guesses".
The Drowned City: **`DROWNED-TODO.md` is the list**, same rules. Background: `docs/drowned-city.md`.
Everything else (Innsmouth, Traces to Nowhere, Children of Blood, player cards): **`ARKHAM-TODO.md` is the list**, same rules
   as HEMLOCK-TODO.md. Background for its steps:
1. Innsmouth: `docs/innsmouth.md`.
2. Traces to Nowhere: `docs/traces-to-nowhere.md`. Children of Blood: `docs/children-of-blood.md`.
3. Player cards: `docs/player-cards.md` (steps 13a to 13f).
4. Order over all lists: player cards, step 16, Hemlock Vale, The Drowned City.
5. Spending XP in Hemlock Vale and The Drowned City: the first Hemlock step (Innsmouth has it: `data/upgrade.ts`, `ui/Upgrade.tsx`).
