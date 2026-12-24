# Children of Blood

Moved from CLAUDE.md, word for word. "The very last section" of engine.ts was true when each note was written: search for the function named.
What to do next: `ARKHAM-TODO.md`, Part 3.

## Read off the cards and the guide: links, diagrams, codes, rulings (all scenarios)

   **Children of Blood** (steps 11a–11h): what `cob.json` doesn't hold, read off the cards and the guide on 2026-12-23. Pictures are on arkham.build only
   (`buildOnly`). The raw guide with its branches: arkham-cards-data `campaigns/cob/*.json` (cob.json has the texts, not conditions, effects or diagrams).
   - A connection is what the location you leave prints, so some are one way. Diagrams: `·` is an empty space.
   - River of Blood (even codes 13008–13022 = Dawn, Easy/Standard; odd = Dusk, Hard/Expert; same symbols). Links: Water Street – Garrison
     Street – Waterfront Warehouse (all three with each other), River Docks – Main Street – Back Alley (likewise), Erwin Bridge with Water, Garrison,
     Docks and Main. Unvisited Isle → River Docks (revealed side; unrevealed prints none); Docks → Isle only once the captain is hired, but both ways for
     moving enemies while the Isle is unrevealed. Three columns, half rows: · Warehouse · / Garrison · Water / (empty) / Isle Bridge · / (empty) / Docks · Main
     (the data has River Docks twice in that row, a slip) / · Alley ·. Start: Water Street.
   - New Horizons, links: Factory Floor West – East, Loading Dock, Manager's Office; East – Dock, Storage; Office – Dock; Dock – Storage. Storage → Cavern
     Entrance and Cavern Entrance → Loading Dock are one way. Entrance – every Side Chamber (unrevealed), Hidden Laboratory, Locked Chamber, Secret Chamber; Secret
     Chamber – Descending Tunnel (its revealed side is Zburamoarte's Lair). Diagram: · West · East · / Office · Dock · Storage; the caves go below. Day 13039–13043,
     night 13044–13048; caves 13049 + 13052–13054 (Easy/Standard), 13050 + 13055–13057 (Hard/Expert), 13051 always.
   - Blood Money, links: Foyer – Dining Hall, Study; Dining Hall – Study, Master Bedroom, Kitchen; Study – Master Bedroom, Office; Master Bedroom – Balcony.
     Diagram: Office Study · Dining Kitchen / · · Foyer · ·. The Foyer has two revealed sides (13076, 13076b).
   - Bosses by difficulty (Easy / Standard / Hard and Expert): Julia Stern 13024–13026, Zburamoarte 13058–13060, Howard Wilkes 13084–13086, Julia Stern again 13087–13089.
   - Doomed (printed on the 2026 core's cards): when this enemy is defeated, place 1 doom on the current agenda; it can advance. Predator: `COB.rules`.
   - A cultist token joins the bag at the setup of New Horizons and once more at Blood Money. Experience is spent before the Prologue ends (Hard/Expert), after River of Blood
     and after the interlude; New Horizons itself doesn't offer it.
   - No official ruling, our reading: tokens sealed on someone who is defeated or resigns go back into the bag, but still count "at the end of the scenario";
     the snare goes on Julia even if the attack of opportunity it provoked made her slip away; Julia engaged when a card moves her disengages; Reinforcements
     follow the standard rules (no trauma, experience or story cards).
   - The guide's New Horizons no-resolution text goes on to R5, and records no note about the search or Zburamoarte.

## Shared rules in the engine (`isCob`)

  **Children of Blood** has three sections at the very end of engine.ts. The first is what all its scenarios share: `isCob(g)`, `COBC` codes, `g.cob`
  (`sealed` blood tokens per investigator, `ended` = how many when they left the game, `attached`, `used` (limits, and what the investigators remember:
  'dagger'…), `flags` from the log, `notes`, `massive`). Blood: `addBlood` / `sealBlood` / `releaseBlood` (3 per investigator, `MAX_BLOOD` 12 in
  all, `bloodTotal`); `cobReveal` replaces `revealToken` (tokens wait outside the bag until the test ends; blood chains; `t.twice` and `t.perBlood` for the
  Fang and Sanguine Song, `t.sealAll` for Bloodthirst; `autoFailOn: 'blood'` for Feeding Grounds). Enemies move by `foeConnected` / `foeSteps`
  (directed ways) one step at a time: `cobHunters` → `cobMove` (Hunter, Patrol, prey) → `cobPredators` → `cobPredate`; `foeTo` / `foeToward` for card
  effects (the lead picks for Julia); `cobElusive`, `cobFed` ("heal 1"), `cobAttacked` after every attack, `cobDefeated` (Doomed → `cobDoomed`, which may
  advance the agenda; any printed Victory, 0 too, goes to the victory display). Every encounter set of the first two scenarios is in `cobTreachery` /
  `cobEnemyDrawn`; parleys are the table `COB_PARLEY`. Story cards (`COB_STORY` in data.ts, registered in PCARDS, never saved into a deck): `cobAbility` /
  `cobAbilityOk`; Detective Reynolds asks by himself (`cobReynoldsAsk`); The Blood Blight (`BLOOD_BLIGHT`) is a permanent weakness in `i.play`. Prompts go
  through `cobAsk` / `cobPick` (one answer: made at once) so that windows come first. `cobOver` builds `g.over` (`chain`, `adds` = who gets the Blight,
  `blood` = the campaign's tokens afterwards).

## Scenario I: River of Blood (`isRiver`)

  River of Blood (Scenario I) is the second (`isRiver(g)`, `RIVER` codes as [Dawn, Dusk] pairs, `riverBase`, `g.river`: `beneath` each Lair, `hired`, `wounds`
  on the scenario card, `julia`). `RIVER_LINKS` + Isle → Docks one way (both once the captain is hired). Agendas 1 and 3 are days (`riverEnemyEnds`: Julia
  hides), 2 and 4 nights; `riverDusk`, `riverDawn`, `riverCivilians`, `riverPounce`. `riverAct` turns both acts: Julia in play → act 2, out of play → act 1 again,
  in the victory display → `riverFate` (R1 / R2). `Enemy.snares`; `cobSoak` = no snare, no damage. A gone Lair can't hide her: with none left she stays out.

## Scenario II: New Horizons (`isHorizon`)

  New Horizons (Scenario II) is the third (`isHorizon(g)`, `PLANT` codes, `plantKey(code)` = the place whatever its version, `g.horizon`: `night`, `door` forced,
  `chambers` still to find (Hard and Expert), `beast` = the Zburamoarte of this difficulty). `Setup.cob.time` picks day or night (`BloodChoice`, screen 'cobChoice').
  `PLANT_LINKS` ('one' = one way: Storage → Cavern Entrance → Loading Dock), `CHAMBER_AT` = the Side Chambers' three places, dealt at random; the Lair goes next to the
  Secret Chamber, and an unseen chamber never shows the way to it. `horizonOpen` / `cobMoveCost` (99 = shut: the Manager's Office without the keys, a chamber
  without the clues). What the investigators remember is in `g.cob.used`: 'keys', 'permits', 'symbols'. `horizonRoundEnds` = acts 1 and 2 (the act's own clues are
  `g.act.clues`); `horizonAct`, `horizonAgenda`, `horizonResign` (R1, R2 in act 3), agenda 2 → R4, the beast slain → R3, `horizonEnding`. The Blight goes to whoever ends with 2 or
  more sealed tokens (3 in River of Blood). Its experience waits in `CobLog.xp` until the interlude; step → `friends_in_low_places` (`NEXT_BUILT` in Blood.tsx,
  `cobNext`). The tests of both scenarios share `cobtest.ts` (fresh, step, settle, bring, playOut). The bot alone rarely gets past act 1; `horizon.test.ts` also plays from the open hatch.
  Marker `HorizonMarker`, `horizonHint`. Behind the table (and, bare, in the intro) `PlantScene` (ui/PlantScene.tsx, `.plant-scene` / `.plant-below` in styles.css): `plantPlace(g)` =
  where most of the investigators are: `floor` (by day the line runs, butchers, steam; `.over` once the hatch is open and the shift is gone; by night a flashlight, eyes between
  the sides, the watchman's lantern while he is in play), `tunnels` (`Tunnels`: props, bulbs, veins; its own drawing in vertical mode), `brood` (wings once the beast is there; `--beat` = its pulse,
  faster with blood tokens and damage). It shares `Caves` with LairScene.tsx. Ambiences `packing` / `afterhours` / `closing` (day, after the hatch) / `burrow` / `brood`, picked in App.tsx by the
  same `plantPlace`. Sounds `cleaver`, `hooks`, `machine`, `steam`, `shift`, `keys`, `throb`, `gorge` (it heals), `zburamoarte`; flashes `lightsout` (the hatch), `gorge`; tiles `.torchlit`, `.watch-glow`,
  `.brood-breath`; `.creep.colossus.brood` = the slow zoom on its teeth.

## The interlude, Friends in Low Places

  `BloodInterlude` (Blood.tsx, screen 'cobInterlude'): `cobMeeting(log, choice)` = 'flees' (exactly 12 blood tokens: 1 mental trauma each) / 'thank' (2 experience each) /
  'comes' (Julia spared or killed + `completed_their_search` + nobody carries the Blight → Charlie Kane, 13105, to whoever you pick) / 'refuses'. `cobInterludeDone` saves it once:
  the waiting `xp` becomes `spendable`, step → `blood_money`. Charlie in play: `slotLimit` (3 ally slots), `cobCharlie` (an Ally from hand for 2 less), `cobCharlieGone`.

## Scenario III: Blood Money (`isMoney`)

  The last section of engine.ts, steps `money*` (`isMoney(g)`, `MONEY` codes, `g.money`: `howard` / `julia` of this difficulty (null = she was killed), `slain` = Zburamoarte is dead
  (agenda 2 v. II, Howard arrives exhausted), `sealed` = chaos tokens by enemy uid, `horror` = Priscilla's doubts, `beneath` = Civilians who got out). `MONEY_LINKS`, `MONEY_AT`. The Foyer's
  Bloody Night side is a card of its own, `13076b` (made in data.ts from 13076's back); the tile's `code` changes. Codex A = `chat`, Codex B = `moneyDeal` → `moneyConvince` → `moneyLeaves`.
  Blood sealed on an enemy counts in `bloodTotal`. `moneyDefeated` = where a defeated enemy goes (Victory 0 under agendas 1–2; `moneyRise` when a predator kills under agenda 3); defeated Ally
  assets go to the victory display in `discardInPlay`. `moneyOpen` / `moneyEnter` = the Master Bedroom's price; Arcane Locks are `cob.attached` with a `loc`, paid in `leaveCost`. `officeAsk` sits in
  `discover` and `clueFrom`. `moneyWrath` = Howard's Forced, `moneyEnemyEnds` = Julia and Howard. `moneyEnding`: defeated investigators are killed (`#killed:`), flags `won_the_campaign` /
  `lost_the_campaign`, `earned_chosen_of_zburamoarte`; step → `cob_epilogue` (`cobEnded`: no replacements or upgrades any more).
  Our readings, no ruling known: "spend clues: Parley" without "as a group" = your own clues; act 3's parley sends every Civilian to the same place; the lead picks where Elusive enemies go and which
  Civilian agenda 1 kills (Priscilla too); if everybody left is defeated in act 3 but somebody resigned, it is Resolution 2; a guest discarded by Codex A isn't defeated (no doom, no Victory).
  Table: `MoneyMarker`, `moneyHint`, `.enemy-sealed`, `.lock-tag`; `PartyScene` (ui/PartyScene.tsx, `.party-scene`, `on` / `over`). `partyOver(g)` (agenda 2 or act 3, whichever comes first) is
  when the music stops: it switches the scene, the tiles (`.moonlit`) and the ambience (`penthouse` → `bloodmoon`). Sounds `swing` (the band), `bandstops`; flash `bloodrise`; `.hunt-glow` where Howard is. Tests: `money.test.ts`
  (the bot alone never wins; R1 and R2 are tested by hand).

## The Epilogue

  `engine/cobepilogue.ts` (`cobEpiloguePages`, `cobOutcome`, `cobChapters`, test beside it) and `ui/BloodEpilogue.tsx` (screen 'cobEpilogue'). The step stays `cob_epilogue`; the flag `cob_epilogue` =
  read, and the home screen then opens the summary ("How it ended"). Pages: failed → intro_1; stopped → intro_2 if Zburamoarte is dead, else intro_3. **A guess:** the data leaves out when intro_4 (Julia
  on Water Street) is read; we show it after intro_2 if she was spared. Check it against the printed guide.

## The reward: Chosen of Zburamoarte in the other campaigns

  `CHOSEN` / `CHOSEN_FED` (data.ts: 13093a Fighting the Hunger, 13093b Compelled to Feed) are hidden permanent player cards, limit 1. `loadRewards(campaign)` (store.ts) = the
  reward cards the builder and Upgrade decks offer: Aziza Steer and, except in Children of Blood, this one. `ark.rewards` keeps it when a new campaign overwrites `ark.cob`; a log with
  `earned_chosen_of_zburamoarte` counts by itself. `pool` adds rewards that aren't in player.json (Aziza never showed up before this).
  Engine: the section "Chosen of Zburamoarte" before the Children of Blood ones, steps `chosen*`, `g.chosen` (`owner`, `sealed`; absent in every other game, `g.cob` stays Children of Blood's own).
  `newGame` = `setUp` + `chosenBegins` (5 blood tokens). In `revealToken` a game with `g.chosen` draws without putting back, and every token of the chain has its scenario effect (`all`).
  Our readings, no ruling known: no limit of 3 sealed tokens (that rule is the campaign's); only one copy per game (the first investigator who has it); in Children of Blood itself it stays in the box;
  the owner heals; when the owner is out, sealed tokens go back into the bag and later ones are only −1 and reveal another; outside a test a blood token does nothing. Fate of the Vale (manual table) knows nothing of it.
  Tests: `chosen.test.ts` (the bot plays 17 scenarios with it), `cobcampaign.test.ts` (the whole campaign through the log, won and as the bot plays it).

## Campaign log, screens, tables and sound

- `ark.cob` (`CobLog` in store.ts, a `DeckLog` like Innsmouth's, so `Upgrade` (prop `book`), `ticUpgrade`, `ticReinforce` and `ticDecks` work on both):
  decks, `story` (the story cards and The Blood Blight), `blood` (every blood token of the campaign), added / removed tokens, xp, spendable, trauma,
  notes, flags, step. `newCobLog` → `cobPrologueDone` (5 experience on Hard and Expert) → `cobApply(log, g, decks, {bearers, pay})` after each scenario
  (`COB_REWARDS` = story cards handed out, `cobMayPay` = 2 experience per investigator to remove a blood token, `COB_NEXT` = the next step).
  UI in `ui/Blood.tsx`: `BloodPrologue`, `BloodLog`, `Sealed` (tokens on the portrait), `RiverMarker`, `riverHint` (the act's line), `BloodEnd` (every
  scenario's end screen: nothing is saved before "Record it in the log"). App.tsx: `startBlood(scenario)`, `cobNext`. `BloodToken` in icons.tsx is drawn.
  One-way connections show an arrow (`OneWay` in Table.tsx).
  River of Blood's table: `RiverScene` (ui/RiverScene.tsx, `.waterfront` in styles.css): `day` / `night` / `last` classes fade the sky, `--t` (doom so far)
  moves the sun and the moon, the skyline's windows and lamps come on after dark, `.watcher` = Julia's eyes while she hunts. Tiles: `.moonlit`, `.hunt-glow`.
  Ambiences `waterfront` / `bloodmoon` (also the Prologue and Upgrade decks); sounds `hooves`, `scream`, `hiss` (Julia), `feed`, `blood` (the token);
  flashes `bloodseal`, `dusk`, `dawn`, `blaze`.
