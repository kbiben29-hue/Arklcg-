# The Innsmouth Conspiracy: campaign notes

Moved from CLAUDE.md, word for word. "The very last section" of engine.ts was true when each note was written: search for the function named.
Each scenario's rules in the engine: `innsmouth-scenarios.md`.

## Campaign log, Upgrade decks, tables and sound

- `ark.tic` (`TicLog` in store.ts) is the Innsmouth campaign log: investigators, decks, Unspent Experience (`xp`),
  memories, removed tokens, trauma, notes, `flags`, `step`. The Pit's end screen (`PitEnd`) saves it once per game
  (`pit:<seed>` flag), reads Interlude I: Puzzle Pieces (+1 XP per memory) and offers Scenario II (`startElina` in
  App.tsx; every Innsmouth start function plays `ticDecks(log)`, the log's decks + story assets, never the deck builder's).
  **Upgrade decks** (`ui/Upgrade.tsx`, screen 'upgrade'): `data/upgrade.ts` compares the old deck with the new one (`changes`: upgrades by
  title cost the difference, new cards their level, at least 1 each, Exceptional double, permanents replace nothing, a short deck
  fills with level 0 cards for free, Researched cards only as upgrades), `offers`/`upgradeOffers` list what is legal, `upgradeErrors` = only what
  wasn't already wrong. `ticUpgrade` saves decks and takes the cost off `spendable`, all or nothing. `ticCanUpgrade(log, onTable)`: never while the
  log's next scenario is on the table (its end screen writes back the decks it was played with). `newdeck:<code>:<scenario>` flag → `ticFresh`: a
  replacement's level 0 cards are free until that scenario. `mendDeck` (in `loadTicLog`) restores weaknesses lost by older logs. The
  `spent` (in the log) + `spendable` + `xp` = `ticEarned`, which allows Lily Chen's further Disciplines (free, each with its Burden: `swap`, `disciplineRoom`).
  rules take any deck, so Hemlock Vale and The Drowned City can reuse them. `check` counts copies by title and leaves permanents out of the size.
  `ElinaEnd` adds the XP, trauma, notes and flags and sets step `the_syzygy`, then offers `Syzygy` (Interlude II, also
  the home screen's 'syzygy' screen): the story by mission_failed/succeeded, Elina Harper (07083) into `story[k]`,
  `spendable` += xp (xp → 0), step `in_too_deep`. `startDeep` (App.tsx): the log's decks + `story`
  assets, trauma, `removed`/`added`, flags. `DeepEnd` saves decks, XP, memories, removed/added, story (+ Teachings),
  trauma, notes, flags, step `devil_reef`, and offers "Scenario IV: Devil Reef →" (`startReef` in App.tsx: the same decks +
  story assets — Elina Harper is taken out in setup —, memories, flags, added tokens). `ReefEnd` saves decks, XP,
  memories, trauma, notes, flags (+ 'devil_reef', `reef:<seed>`), step `beneath_the_waves`, and offers "Interlude III: Beneath the Waves →" (also the home screen's 'beneath' screen). `engine/beneath.ts` is the interlude (pure data): `beneathPages(flags)` (intro, a page per `#<key>_key_kept` — purple/white/black — or no_keys_story, outro), `beneathApply(log, names, dropElina)`: +2 XP per kept key, its token into `added` (`KEY_REWARD`: cultist / tablet / elder_thing), `idol|mantle|headdress_brought_to_the_lighthouse`, Elina Harper stays in `story` unless left out, then `spendable` += xp (xp → 0), flag `beneath_the_waves`, step `horror_in_high_gear`. `Beneath` in Table.tsx shows it and offers Scenario V (`startGear` in App.tsx, also on the home
  screen: decks + story assets, trauma, flags, tokens). `GearEnd` saves through `gearApply` (store.ts): its XP is spendable at
  once ($upgrade_decks), flags + 'horror_in_high_gear', `gear:<seed>`, step `a_light_in_the_fog` (`startLight` in App.tsx). Horror in High
  Gear's table: `Road` draws each column's lanes into one stretch of road (no crossings), left to right, or bottom to top in
  vertical mode (`flat` in `Map`); horizontally its map is its own scrolling box (`.road-map`) that follows you; `CarChip`
  above its location (tap → pop `car`), `gearPick` (choices on the map), `GearMarker`, `NightRoad` (moon, trees that pass
  while an engine runs, headlights, lights in the mirror when a Vehicle is within a column); the `road` ambience and the
  `drive`, `stall`, `skid`, `horn` sounds. Its locations use arkham.build first (`buildFirst`: ArkhamDB shows one copy's scan
  for all). Devil Reef's
  table: compact tiles, the `VesselChip` bobbing above its location (crew portraits on it, not on the tile), the
  `ReefMarker` (keys, relics, ambush, engine), relic chips next to your keys, `SeaSwell`; the `reef` ambience
  (swell, wind, gulls, surf, `hull`, bell buoy, `splash`, croaks) and fx (`engine` when it sails, `splash`, `terror`). In Too Deep's table: compact tiles with barriers drawn on the
  gaps (shared with The Longest Night), flood shown on unrevealed streets, `DeepMarker` (barriers, keys, flashbacks),
  `FloodTide` rising with the agenda; fx for barriers, floods, flashbacks, the Shoggoth. The table: `TownFog`,
  `HarperMarker` (tap: `HarperNotebook`, the crossed-off Possible Suspects / Hideouts), suspects' clue badges and
  parley buttons on the enemy pop, Elina Harper's chip at the hideout; the `innsmouth` ambience (wharf water, gulls,
  the bell buoy, `croak`, `surf`, steps, chanting) and fx (page, croak, stamp on the accusation, wings at agenda 1b).

## The Pit of Despair's table

- The Pit of Despair's table has what the later scenarios have: compact tiles, `PitMarker` (keys, flashbacks, the
  Amalgam), `SeaCave` + `FloodTide`. On every compact tile the flood level is a small line at the top (`.flood-status.slim`)
  and the name is drawn again above the water (`.rail-name.wet`).

## Rules checked, rulings for all scenarios and per scenario, our readings

1. Innsmouth replaces the killed or insane: `ticSettle` (store.ts, run on every `ark.tic` load and save) flags
   `killed:`/`insane:` when trauma reaches health/sanity, `ticReinforce` (no trauma, experience or story assets) and
   `TicReinforce` (ui/Reinforce.tsx) come before the next scenario or interlude. Next up: Children of Blood, step 11f. (Step 9: The Pit's experience goes straight to `spendable`, as Elina Harper's setup says; "Play again" on a scenario that isn't in the log yet replays it through `ticNext`. An end screen that opens an interlude is a wrapper around its log screen, `ElinaEnd` / `ElinaEndLog`: never return early above hooks. A choice made of cards needs `onClick` on the `CardView` itself, or the tap zooms.) What goes back into the log is the deck an
   investigator came with (`Investigator.start`, `deckCodes` in store.ts), never a count of the table: weakness enemies in play used to go missing. A weakness
   enemy keeps its `owner` and goes to that discard pile. The log, `ark.tic`, has (memories, flags such as
   `made_it_safely_to_their_vehicles`, `innsmouth_was_consumed_by_the_rising_tide`, `teachings:<id>`, story assets,
   added/removed tokens, trauma, XP, `spendable`). Checked against the cards, the guide, the
   rules and the FAQ (step 8, December 2026). All scenarios: an empty location has no enemies and no investigators (`emptyLocs`), and
   whoever draws the enemy picks it; `giveKeys` (➤ give keys to an investigator at your location) is the campaign guide's own rule, so
   it is in every scenario with keys; an action lost in the enemy phase, or once your turn is over, costs nothing (`loseAction`,
   `turnOver`), one lost in the mythos phase comes off the turn ahead. The Waveworn Idol outside your turn: `idolWakes` →
   `idolAsk` → `idolAct` → `actOutOfTurn` puts the waiting steps and test in `g.outOfTurn` and gives 1 action with the ordinary
   'turn' prompt; `backToTurn` (in `run`) restores them when it is spent or skipped. Reuse it for any "immediately take an action as if
   it were your turn". `assetSlots(g, code)`: Thomas Dawson takes the ally slot except where an agenda says he doesn't (Elina
   Harper; The Lair of Dagon when he returns). In Too Deep: Undertow's ⚡ was already built; Joe Sargent is removed from the game when he leaves play.
   Devil Reef: the 2 actions for swimming are an additional cost, so card moves and the Mantle pay them too (`swims`), and a card
   can't move you out of the vessel; Salt Marshes' printed card does say "increase its flood level". Elina Harper: Suspects are printed
   Victory 0. Horror in High Gear: three locations at setup (the fourth in the diagram is the first one's Road X). A Light in the
   Fog: the nearest investigator counts even when the way is blocked, so hunters come for a captive and wait outside the bars; Totality
   does not trigger at a cave that floods only on being revealed; the nearest enemy may already be with you, and then nothing moves.
   The Lair of Dagon: keys on locations removed by act 1b are lost (tokens leave with their card); doom is only counted in the
   mythos phase.
   No official ruling, our reading: Full Tide "cannot" only when nothing at all can flood; Heralds of the Deep surges once if any of
   its curses doesn't fit; Dagon doesn't also attack on the failure that wakes him; Desolate Road takes nothing if you can't pay in
   full. Shortcuts: whose clues pay on the road is automatic (driver first); ties between hunted investigators go to the lead.
   Into the Maelstrom, checked against the official rules:
   direct damage never goes on the Diving Suit; a sleeper can't be chosen to attack ("must": the option has to do something); a key
   placed in the city can be taken back once its location has no clues. No official ruling: spawning at Sunken Halls counts as entering
   it (how players read it). A reinforced investigator gets no diving suit. The bot nearly always loses to the flood (tests force the endings).
