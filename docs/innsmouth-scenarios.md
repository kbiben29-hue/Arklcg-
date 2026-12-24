# The Innsmouth Conspiracy: scenarios in the engine

Moved from CLAUDE.md, word for word. "The very last section" of engine.ts was true when each note was written: search for the function named.
Read only the section you need. The Pit is in CLAUDE.md, "Layout"; the log, tables and rulings: `innsmouth.md`.

## II. The Vanishing of Elina Harper (`isElina`)

  The Vanishing of Elina Harper (Innsmouth Scenario II) is the very last section of engine.ts (`isElina(g)`, `ELINA`
  codes, `g.elina`). `ELINA_AT` lays the town out as the guide's diamond (rows half a card apart); `HIDEOUT_AT` gives
  each Hideout a fixed dotted space (the guide doesn't say which), chosen so no line crosses another. `ELINA_LINKS` are
  the real connections, read off the symbols on the card pictures (24: 10 in the town, 14 to the Hideouts; every one
  matches from both sides, and the b sides show the same); `elinaConnected` uses only them, never x/y. A game saved with
  the Hideouts' old places is moved to the new ones by `settleHideouts` (`loadSaved`, undo history too, and `hideoutOut`). Setup hides a random Suspect (`kidnapper`) and Hideout (`hideout`); the other ten are
  `leads` (top first). The act's Parley (`canSearchLeads`/`leadsMax`, tap the act or the `leads` loc ability; group
  limit `leads@round`; Furtive Locals blocks it) → `elinaLeads` → `elinaLeadDrawn` → `drawLead`: `suspectOut` (aloof,
  `Enemy.clues` = 1 per investigator, at `SUSPECT_HOME`) / `hideoutOut` / `revealEnc`. `seen` = Suspects/Hideouts
  looked at (`ruledOut` also counts in play / victory display). Suspect parleys (`elinaParleyOptions`/`elinaParley`,
  codes `e<uid>`, also the Troublemaker from a connecting location → `stalled`), `parleyClue` (none left → victory
  display). `elinaDefeated`: a Suspect goes to the victory display (Victory 0); not the kidnapper → its clues to you,
  `#<key>_out_for_blood`; Innsmouth Jail shuffles other enemies into the Leads deck. Locations: `elinaLocAbilities`,
  Harbour/Water Street/Bookshop/Slums in `elinaTestDone`, Esoteric Order in `elinaDiscovered`. `elinaRoundEnds`:
  Priest/Initiate doom, Fog/Furtive discard, then the lead may accuse (`elinaAccuseNow` → `elinaAccuse` → suspect →
  hideout → `elinaReveal`: 0 right → everyone resigns → no_resolution → R1; 1 → Angry Mob at the Square (Massive,
  `g.elina.massive`, Retaliate); act 2 / agenda 3, the hideout with +1 clue per investigator (`elinaAt`), the
  kidnapper there (not aloof, +1 health per investigator), Leads removed). `elinaCheckAct`/`rescueProgress` → R2–R7
  by kidnapper (`KIDNAPPER_RES`). `elinaAgenda`: 1b shuffles in Winged One + 2 Nightgaunts and, with the memory "a
  decision to stick together", Thomas Dawson (07082, registered in PCARDS by `TIC_STORY` with no slot; `dawsonReacts`
  after attacks); agendas 2/3 → R1. `elinaToken`/`elinaTokenAfter`, Nightgaunt doubles negative tokens when evading,
  `wingedSoak`, `priestRises`, `elinaStat` (Winged One evade = shroud, Initiate, Sawbone), `elinaShroud`,
  `elinaTreachery` (reuses Rock's `rockCryptChill` and Night's `nightHunting`). `elinaEnding`: `over.chain`
  ([no_resolution,] R1…R7), `#mission_failed`/`#mission_succeeded`, `#kidnapper:<key>`, `#hideout:<key>`.
  Steps named `elina*` go to `elinaStep`.

## III. In Too Deep (`isDeep`)

  In Too Deep (Innsmouth Scenario III) is the very last section of engine.ts (`isDeep(g)`, `DEEP` codes, `g.deep`).
  `DEEP_AT` is the guide's 5×3 grid (x west → east), plain grid adjacency; `DEEP_BARRIERS` the guide's 24 barriers
  (from arkham-cards-data's `resource_dividers`) in `deep.barriers[edgeKey]`. `deepOpen`/`barriersBetween` block
  investigator moves (the 'move' intent, card moves, Joe, the Refinery; the UI's move targets), `addBarrier` never at
  Desolate Coastline, `removeBarrier`. `setupDeep`: Coastline start, floods (Water Street, Harbour, Coastline), the
  black key on the `#hideout:` from Elina's log (else it is in the facedown pool of 7), suspects
  `*_out_for_blood` spawn at `DEEP_SUSPECT_HOME` without clues, `tic.added` tokens into the bag. `deepRevealed`: keys
  on `KEYED` streets, the Shoggoth at the Square. `deepLocAbilities` (every street's Parley to clear a barrier →
  `deepPick` → `deepClear`; the act's `actClear` for players + 1 clues; Square moves a barrier; Refinery/Joe moves;
  Station resign; `fb5`–`fb8` flashbacks by keys held → `deepFlashback`: Joe Sargent 3 tickets, Teachings of the Order
  (into play + `d.adds`), +1 token (`d.added`), remove a token (`d.removed`); Teachings' once-per-campaign effects in
  `d.teachings` → `#teachings:<id>`). `deepEntered` (Grocery barrier behind you, Station flooded test, Harbour → Water
  Street), `deepHunters` (shortest open path, else ignore barriers; the Shoggoth tears through), `deepTurnEnds` (the
  agenda's fully-flooded damage), `deepToken`/`deepTokenAfter` (`deepPushEast`, `deepTabletBarrier`), curse tokens
  (-2, leave the bag) in `tokenValue`. `deepTreachery`: Deep One Invasion, Pulled Back, Inundated, Tidal Alignment,
  Syzygy, the Locals (`d.furtive`); Rising Tides/Undertow/Riptide/Assault/Bull/Lurking/Young/Dreams are the Pit's.
  `deepAgenda` (1b Coastal floods + Ravagers/Young Deep Ones; 2b Midtown + Angry Mob with a key; 3b everything +
  encounter draws; 4b consumed: everyone left defeated, 1 physical trauma). `deepEnding`: anyone resigned → R1 +
  `#made_it_safely_to_their_vehicles` (+2 XP), else no_resolution_defeated → R1. The struggle for air (`gasping`) is
  the Pit's rule only. Steps named `deep*` go to `deepStep`.

## IV. Devil Reef (`isReef`)

  Devil Reef (Innsmouth Scenario IV) is the very last section of engine.ts (`isReef(g)`, `REEF` codes, `g.reef`).
  Churning Waters at `REEF_CHURNING`; each island has its own place (`REEF_AT`), chosen with the cave sides in `REEF_GROW`
  so that no line crosses another or runs over a tile and caves of different islands never touch (a test tries all 120
  reveal orders: change places and sides together). Facedown islands are dealt into the five places at random and
  `settleReef` swaps an island into its own place when it is revealed (so the map leaks nothing); it also moves a game
  saved on the older map (`loadSaved`, caves found by `REEF_GROW_OLD`). `reefConnected`: Churning Waters ↔ every island; revealed islands link in
  a ring by their icons (`ISLAND_LINKS`, read off the card pictures: Lonely–Black–Waveworn–Cove–Salt–Lonely); caves
  connect to orthogonal neighbours (adjacency, never Ocean–Ocean). `reefRevealed` grows each island's caves from
  `REEF_GROW` (Tidal Tunnels from `g.tidal`, Unfathomable Depths from `reef.depthsAside` — one of each a/b removed at
  setup), floods, facedown keys on Tidal Pool / Bootlegger's, faceup purple/white/black on the depths. The Fishing
  Vessel: `reef.vessel` (location id, null once it resigned), `reef.aboard`; `aboard`, `floodFor` (aboard = unflooded);
  loc abilities `board`/`leave` (free, `board@round`; `canBoard`: Stowaway `noBoard`, Dragged Under, Hunting Deep One),
  `sail` → `reefSail` (everyone aboard `moveTo`s), `fix` (Malfunction), `resign` at Churning Waters (`reefResign`:
  purple/white/black → `reef.actKeys`). `reefMoveCost`: no move action aboard; Ocean → Ocean costs 3. Struggle for air
  in `turnStart` also when `floodFor` is 2. `REEF_CLAIM` / `claim` (both keys at the location, clues per investigator
  as a group) → `reefFlashback` (IX–XI, `REEF_FB`: memory + relic in `reef.relics`; a relic follows its key —
  `holdsRelic`: Headdress +1 in `skillValue`, Mantle loc ability, Idol `idolWakes`).
  `reefCheckAct` (all three keys held → R1). `reefAgenda`: 1 → The Terror (`terrorV1` +3/inv health, victory 1, or
  `terrorV2`, `terrorSurvives`) at the vessel; 2 → `reef.tide` → R1. `reefHunters` (the Terror never enters a Cave),
  `reefAfterEngage` (Predator steals a clue/key — `predatorLoot` on defeat/evade; Hunting Deep One), Lloigor (aloof
  in `isAloof`, `prey` fewest cards, `reefEnemyEnds` discards), `reefToken`/`reefTokenAfter` (`reefReengage`),
  `ambushes` (Aquatic Ambush: a second token, `tv.again`), `reefFailed` (Retaliate), `reefTreachery`, `reefThreat`
  (Dragged Under), `reef.lose` (Psychic Pull). Thomas Dawson: `reefDawsonHand`/`reefDawsonDeck` by mission_succeeded;
  `dawsonReacts` runs here too. `reefEnding`: chain [no_resolution,] R1, `#tide_has_grown_stronger`,
  `#terror_of_devil_reef_is_dead|still_alive`, `#<purple|white|black>_key_kept` (on the act or held by an investigator
  not defeated — Interlude III reads these). Steps named `reef*` go to `reefStep`.

## V. Horror in High Gear (`isGear`)

  Horror in High Gear (Innsmouth Scenario V) is the very last section of engine.ts (`isGear(g)`, `GEAR` codes, `g.gear`).
  `x` is the column (rear → front), `y` is centred on the road (±0.5 / ±1). `gearConnected` = every location of the columns
  before and after, never its own (the guide's rule; the cards print no symbols). `gear.road` is the Road deck (15: Falcon
  Point Approach in the bottom three), `gear.longWay` the set-aside Long Ways Around; `gearRevealed` = Road X (`gearColumn`).
  `gear.cars` (`Car`: code = its running a side, `carCode` = the side now; crew, driver, malfunction, `stuck` = the last
  round it can't leave Long Way Around, `paid` = locations whose leaving cost was resolved). Setup steps `gearChoose` →
  `gearBoard` → `gearDrivers` → `gearBegin` (reveals the front location, pursuers at the rear). Loc abilities `drive` (draws,
  then `gearMove`), `stop`/`start`, `leave`/`board:<car>` (`board@round`), `fix:<car>`, `look` (Fork / Intersection →
  `peeked`). A move is `gearMove` (the driver picks on the map) → `gearTo` → `gearLeaving` (`GEAR_LEAVE`: clues spent
  automatically, driver first; `gearHurt`, `gearCliff` → `gearCrash`, Desolate Road) → `gearArrive` → `gearEntered`.
  `gearInvEnds` = running cars must move. On foot `gearMoveCost` is 3. `gearHunt` (every enemy has hunter; returns how many
  moved; `chased` → `vanHeld`: Hit Van can't attack in that phase; Assassin twice), Pursuing Motorcar in `attack`
  (`gearMotorcar` for the rest of the car), `gearTerror`, `gearSpawnRear`, `gearUntil` (discard until…). `gearAgenda`
  (v. I → the Terror, v. II → Just Our Luck; 2 → Out of Gas), `gearRoadFades` (the agenda's end of round), `gearCheckAct`
  (after every move and defeat) → R1. `gearEnding`: `#reached_falcon_point_before_sunrise` / `_after_sunrise`. Steps named
  `gear*` go to `gearStep`. `enemyAttacksFor` carries `done` (all scenarios): a Massive enemy no longer attacks the same
  investigator twice when other enemies attack too.

## VI. A Light in the Fog (`isLight`)

  A Light in the Fog (Innsmouth Scenario VI) comes just before The Lair of Dagon at the end of engine.ts (`isLight(g)`, `LIGHT` codes, `g.light`).
  `y` is the row: 0 Lantern Room, 1 the lighthouse, 2–4 the depths; `lightConnected` = everything on the same row + `LIGHT_LINKS`
  (the printed symbols). `LIGHT_AT`: the Stairwell/Grotto column is the last one, so the Holding Cells (x 4.2, no row) link
  without crossing a tunnel; the map draws a row as one line. `floodMax(l)` (all scenarios) is a location's highest flood
  level. `lightOpen(g, i, to)`: captives can't move, the unrevealed basement (`LIGHT.upper`) needs the blue key (checked in the
  'move' intent, card moves, `moveTo`, the UI). Stages: act 1 `lightAct` / agenda 1 → `lightTwo` (Oceiros + blue key, Worth
  His Salt, basement); entering it (`lightEntered` → `lightPath`) / agenda 2 or anyone captured (`captureCheck`) → `lightThree`
  (Grottos + the 9 `tunnels`, Taken Captive); act and agenda move together and agendas 1–2 keep their doom; agenda 3 removes
  the lighthouse and brings Oceiros back; agenda 4 repeats. `lightTide` = the 4 bottommost floodable locations (the lead picks
  within a row; none left → R3). `capture` (hand-slot assets back to hand, `f.captured`), `lightSeized` (Oceiros's attack in the
  enemy phase), `lightFree*`; enemies never enter or spawn at the cells (`spawnByCells`, `stepToward`, `moveTo`). `f.salt` = each
  attached Worth His Salt (the round its second hunt was used), `f.held` = can't attack this phase (`vanHeld`). `f.noSurge`
  (Nursemaid), `lure` (Hatchling, elder thing), `brined` (Kiss of Brine), `shed` discards timed threats. Skulls at a flooded
  location chain tokens in `revealToken`. The relics are real cards here (`TIC_STORY`, `RELICS`, `f.aside`/`f.relics`), with
  `lightIdol` and the 'mantle' loc ability. `lightOutcome` → R1–R4, `lightEnding`: `#possesses_a_diving_suit:<code>`,
  `#possess_a_map_of_yhanthlei` (black key), `#possess_the_key_to_yhanthlei` (red), `#lost_the_campaign`. `LightEnd` (Table.tsx)
  lets the players pass the relics around, then `lightApply` (store.ts): xp stays unspent, step `the_lair_of_dagon` or
  `campaign_ended`. Its cards use arkham.build only (ArkhamDB swaps the sides). Steps named `light*` go to `lightStep`.
  The table: `FalconPoint` (Table.tsx; `.falcon-point` in styles.css) draws the lighthouse, `.lamp` and `.beam` (one long strip turning
  about the lantern: keep it a strip, a full-screen square would cost a phone too much memory), the sea rising with the agenda; `lightBelow(g)`
  (most of the investigators under the lighthouse) or no `lampLit(g)` (agenda 3 took it away) → `.below`: dark, `.caustics`. The same
  `lightBelow` picks the ambience: `lighthouse` / `grotto`. `LightMarker` (Oceiros's face and keys, flooded count, captives behind bars),
  `.cell-bars`, `.lamp-glow`; the intro's beam turns about the lamp in the cliff's picture (`lamp` in Intro.tsx). Sounds `foghorn`, `gate`,
  `chains`, `lullaby`, `lamp`; the `sweep` flash each mythos phase while the lamp is lit.

## VII. The Lair of Dagon (`isLair`)

  The Lair of Dagon (Innsmouth Scenario VII) is the very last section of engine.ts (`isLair(g)`, `LAIR` codes, `g.lair`; it shares
  A Light in the Fog's helpers: `keyOut`, `dropKeys`, `lightNotice`, `clearDoom`, `locOpt`, `lightName`, `caverns`, `leader`,
  `lightIdol`, and `lightOpen` → `lairOpen`). The memories decide the setup: bless/curse tokens by their number, `agenda1` (an
  encounter with a secret cult), `agenda2` and Dawson with the ally slot (`dawsonAlly`: a decision to stick together), `guard` (a
  jailbreak: the Suspect of `kidnapper:<key>`, spawned by agenda 1b). `lairConnected` = `LAIR_LINKS` + Grand Entryway ↔ each Cave;
  the caves (`LAIR_CAVES`) stand in a ring around the Entryway and never touch each other, and the Lair goes beyond the Doorway.
  `f.spent` = keys on the scenario card (skulls); `lairPay` asks which key → `lairPaid` → `lairThen`; `f.unlocked` third / caves /
  depths; `lairReady`/`lairAct`: acts advance by themselves (`lairCheck` after moves, defeats, resigning). `f.attached` = Locked Doors
  and Stone Barriers (an exhausted barrier lets you out; it readies in upkeep). Dagon is one Enemy whose code turns from `LAIR.dagon` to
  `LAIR.awake`; `slumbering(e)`, `f.dagon` = resources, `lairFailed` = what a failed test sets off where you stand. `addTokens`/
  `dropTokens` (10 of a kind at most). The Statue is an InPlay with an ENC code (its two sides are two codes); Teachings of the
  Order starts in play; `give` hands keys over (`giveKeys`). `lairEnding` always ends in R1 (`f.how`: act / agenda / null),
  flags `orders_ritual_was_disrupted`, `dagon_still_slumbers` / `dagon_has_awakened`, `gatekeeper_has_been_defeated`; `LairEnd` asks what
  to tell Oceiros (`OCEIROS`: R2 elder thing, R3 tablet, R4 cultist) → `lairApply` (store.ts): xp stays unspent, step `hidden_truths`. `LairMarker`: spent keys, curses and blesses, Dagon. Its table is `LairScene` (ui/LairScene.tsx, `.lair-scene` in styles.css; the intro uses its hall too),
  one place per act: `hall` (arches, the hooded Order with candles), `caves` (stalactites, drips), `depths` (Dagon's eyes on either side of the
  map, below it in vertical mode: `dagonStirs(g)` = how far open, wider with each resource, 1 once awake). The ambience follows the act:
  `order` / `undertow` / `dagon`. Sounds `litany`, `gong`, `stone`, `slumber`, `awaken`; flashes `stir`, `wrath`; `.creep.colossus` is Dagon's
  slow zoom; `.door-glow`, `.lair-breath` on the tiles.
  Steps named `lair*` go to `lairStep`. Curse and bless tokens (`revealToken`, In Too Deep and The Lair of Dagon): each reveals another
  token, drawn without putting any back; `t.seen` lists every token of the test, and curses and blesses leave the bag.

## VIII. Into the Maelstrom (`isMael`)

  Into the Maelstrom (Innsmouth Scenario VIII) is the very last section of engine.ts (`isMael(g)`, `MAEL` codes, `g.mael`; it shares the
  helpers of A Light in the Fog and The Lair of Dagon, and `delveAbility`: give keys, Teachings, caverns, Mantle). Plain grid adjacency
  (the guide's rule). Setup: `MAEL_KEYS` (log flag → key you start with, `maelKeyAsk` picks who), the rest facedown with enough of
  purple/white/black to make four; `possesses_a_diving_suit:<code>` → a Diving Suit in play (`suitOf`: no struggle for air, takes 1 of any
  damage but direct damage, `p.suited`; it is in `TIC_STORY`, so never saved into a deck). `maelWatch` runs in the engine loop after every step and
  compares with `f.where` / `f.floods`: enemies entering Sunken Halls, water rising (Syzygy Chamber), The Flood waking the sleepers, act 2's
  objectives (`maelProgress`), and the offer to enter the city (`maelReady`, `maelGateAsk`; also the `gate` loc ability). `maelAct`
  lays out `MAEL_CITY` by number of investigators. `SANCTUMS` = location → key; a drained one has `l.dry` (`floodMax` 0). `f.acts` /
  `f.done`: v1 drain (`drain:`/`bleed:` abilities → `maelDrain`), v2/v3 from Flashback XIV (`xiv` → `maelHarper`); each done asks to
  stay or leave (→ R1). Dagon and Hydra: `slumbering` covers them, awake they have `NO_HEALTH`; `maelEcho` does the same to a Brood;
  `onyxReach` in the enemy phase. The sleepers' doom comes at the end of the investigation phase (the errata; the printed card says round).
  `maelEnding`: chain R1 → R2|R3 → R4–R7, or [no_resolution →] R8. `maelApply` (store.ts): XP spendable, step `tic_epilogue` (the
  plot thwarted) or `campaign_ended`. Table: `MaelMarker` (tap: `MaelWindow`, the objectives), `MaelEnd`; behind it `MaelScene`
  (ui/MaelScene.tsx, `.mael-scene`; it shares `Caves`, `Eye` and `SceneDefs` with LairScene.tsx): `tunnels` (the `Vortex` about the Gateway) or
  `yhanthlei` (the skyline, swimmers), `.flood` at agenda 3. `Alignment` = the sun and moon by agenda stage, `broken` once act v1 is done;
  `ancientStirs(g, who)` = how far open Hydra's (left) and Dagon's (right) eyes are: doom widens them, damage narrows them; the water
  stands at `drowned(g)`. `.gate-glow`, `.key-glow` (a Sanctum with its key), `.lair-breath.hydra` on the tiles. Ambiences `maelstrom` / `yhanthlei` /
  `cataclysm` (agenda 3); sounds `whirl`, `choir`, `gurgle`, `hydraSleeps`, `hydraWakes`, `drowned` (the campaign is lost); flashes `eclipse`, `drain`. Steps named `mael*` go to `maelStep`.

## Epilogue (`epilogue.ts`)

  `engine/epilogue.ts` is the Epilogue (pure data): `MEMORIES` (the 14 the guide checks, the engine's very words), `epiloguePages`,
  `epilogueApply` (step `tic_epilogue` → `campaign_ended`), and the summary: `outcomeOf` (won / cost / flood / drowned), `chapters` (a line per
  scenario, from the log's flags), `fateOf`. `TicEpilogue` (ui/Epilogue.tsx, screen 'ticEpilogue') shows it over `Homeward` (the drive home; the
  sea chart for Flashback XV); a log already at `campaign_ended` opens at the summary ("Your last campaign" on the home card). Leaving it
  puts the finished table away (`endTic` in App.tsx).

## Interlude IV: Hidden Truths (`truths.ts`)

  `engine/truths.ts` is Interlude IV (pure data, like beneath.ts): `truthsPages` (guardian → green key, keeper → yellow), `elinaEarned`,
  `truthsApply` (xp → spendable, Dawson out, step `into_the_maelstrom`); `Truths` in Table.tsx, screen 'truths'.
