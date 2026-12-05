# CLAUDE.md

An unofficial browser table for **Arkham Horror: The Card Game**, the whole campaign *The Innsmouth Conspiracy*
(eight scenarios, interludes and epilogue). Sibling of Kris's LotR LCG (kbiben29-hue/lotr), Earthborne Rangers and
Card Champions; same tooling (Vite + React + TypeScript, GitHub Pages). The look recreates the official digital
Arkham game from Kris's screenshots: starry green-black sky, dark panels with thin gold frames, parchment windows.

## Commands

```bash
npm run dev     # Vite app on :5173
npm test        # tsx --test src/**/*.test.ts (node:test); the bot plays 1–3 player games to the end
npm run build   # vite build (base './')
npm run data    # scripts/build-data.mjs ../arkhamdb-json-data ../arkham-cards-data → src/data/*.json
npx tsx tools/sim.ts <scenario> [games]   # bot games: resolutions reached and cards left to "do by hand"
npx tsx tools/camp.ts [seed] [players]    # the bot plays a whole campaign through the Campaign Guide
```

Play link (give it after every update): https://kbiben29-hue.github.io/Arklcg-/

## Layout

- `src/data/` — `player.json` (every player card + investigators with ArkhamDB deck_options), `tic.json`
  (Innsmouth encounter cards, scenario story text), `guide.json` (the Campaign Guide as a step graph from
  arkham-cards-data). `data.ts` typed access + `img()`, and registers the campaign story assets (Elina Harper,
  Teachings of the Order, the relics, Diving Suit…) as player cards; `decks.ts` deckbuilding rules and `starterDeck()`.
- `src/engine/` — DOM-free rules. `engine.ts`: `newGame({ scenario, … })`, `apply(game, intent)` returns the next state
  (structuredClone). Work waits in `g.steps` (plain data); decisions are `g.prompt`; reveal windows queue in
  `g.notices`. Maps: grid adjacency (`g.grid`), printed connections (`g.links`), barriers, vehicles, attachments.
  Generic rules: floods and keys, struggle for air, spawn instructions, Hunter/Aloof/Retaliate/Alert/Massive/Prey,
  bless and curse tokens, extra token reveals, doom, act/agenda decks with "(→R1)" backs. `scenario.ts` lists the
  hooks a scenario can use; `scenarios/*.ts` hold each scenario (pit, elina, deep, reef, gear, fog, lair, maelstrom)
  and add their own step kinds with `defineStep` (`registry.ts`). `encounter.ts` runs the encounter sets shared by
  several scenarios. When a scenario ends, `g.over` carries the resolution, answers to Campaign Guide questions the
  engine already knows, and campaign log effects. `cards.ts` reads player card text; unknown text becomes a `manual`
  prompt ("Do this by hand"). `bot.ts` answers every prompt for tests.
- `src/campaign/guide.ts` — runs the Campaign Guide: story, branches on the campaign log, choices, XP (held back as
  "unspent" until the guide says to spend it), trauma, chaos bag, story cards, interludes, resolutions and the epilogue.
  `finishScenario(c, game)` takes a finished game back into the campaign.
- `src/ui/` — `Stage.tsx` (1280×720 design height, wider on wide phones, inside the safe area), `Select.tsx` (home,
  investigator selection), `Builder.tsx` (deck builder; upgrade mode spends XP), `Campaign.tsx` (Campaign Guide
  screens and the campaign log), `Intro.tsx` (scenario title + rules), `Table.tsx` (the table; big maps scroll),
  `Card.tsx` (`CardView`, `Art` crops via `CROP`, hold-to-read zoom).
- `src/store.ts` — decks, party, the campaign and the game in progress in localStorage (with undo history).

## Hard rules

- Engine determinism: no `Math.random`/`Date.now` in `src/engine/**`; use the seeded rng.
- The engine never imports from `src/ui`.
- Kris plays on iPhone and iPad: nothing under the notch/status bar (the stage sits inside the safe area),
  card choices shown as the cards themselves, tap to act, hold to read.
- Every rules change gets a test; run `npm test` before committing.

## Next steps

1. Physical iPhone testing of the new scenarios' screens (vehicles, the road, the scrolling Devil Reef map).
2. More player card text automated (reactions with triggers, "instead" effects, investigator abilities).
3. Replacing a killed or insane investigator mid-campaign (they are currently left out of later scenarios).
