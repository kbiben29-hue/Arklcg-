# CLAUDE.md

An unofficial browser table for **Arkham Horror: The Card Game**: *The Innsmouth Conspiracy* (Scenario I, The Pit
of Despair, Interlude I, Puzzle Pieces, Scenario II, The Vanishing of Elina Harper, Interlude II, The Syzygy, and
Scenario III, In Too Deep, Scenario IV, Devil Reef, Interlude III, Beneath the Waves, Scenario V, Horror in High Gear, Scenario VI, A Light in the Fog, Scenario VII, The Lair of Dagon, Interlude IV, Hidden Truths, Scenario VIII, Into the Maelstrom, and the Epilogue) and *The Feast of Hemlock Vale* (the prelude, Welcome to Hemlock Vale!, the Day 1 survey Written in Rock, the prelude The First Evening, Night 1, The Twisted Hollow, the prelude Dawn of the Second Day, and the Day 2 survey Hemlock House, the prelude The Second Evening, Night 2, The Longest Night, the prelude Dawn of the Final Day, the Day 3 survey The Silent Heath, and the prelude The Final Evening, so far), and the standalone side story *Traces to Nowhere*. *The Drowned City* has its data, its campaign log, the
Prologue, Scenario I, One Last Job, and Interlude I (`DROWNED-TODO.md`). *Children of Blood* has its campaign log, the Prologue, Scenario I, River of Blood, and Scenario II, New Horizons (`ARKHAM-TODO.md`, Part 3). The home screen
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
  The Twisted Hollow (Night 1) is the very last section (`isHollow(g)`, `HOLLOW` codes, `g.hollow`: `dark` level,
  `woods` deck, `pursuit` enemies (out of play, keep their tokens), `lantern` {boon, lit, owner, loc, exhausted},
  resident `allies` (Rosa, Bertie, Judith, Theo) with `hurt`, Wall of Thorns `attached`, Poisonblossom `growth`,
  `peeked` locations, Judith/Theo `extra` actions, `massive` attackers). Setup asks truth/lie (`hollowIntro`: Boon
  lantern + cultist + Meadow start, or faint lantern + elder thing + random start, Meadow in the deck), then
  `woodsAround` places 4. `isDark` (unrevealed always Dark; the lit lantern lights its location, with the Boon also
  connecting ones), `hollowRevealed` (Deepening Dark places woods around every reveal; location forced effects,
  which the Boon lantern may cancel), `gather` (Gathering Darkness), `hollowAct` (act 1 → codex Σ steps
  `hollowBear*`, `hollowRemake` puts the Twisted Hollow in the bottom 4; act 2 → `relayout` by `HOLLOW_DIAGRAM`,
  12 / 13 woods), Back to the Vale! is act 3 + agenda 2 at once. `keyText` drops the other time of day's keywords;
  `massive`/`engagedWith` (Black Amanita), Elusive/Alert/Retaliate in `hollowTestDone`/`hollowAfterAttack`,
  `compact` slides a lonely location next to the others. Prompts that must follow a story window go through `ask`
  (a queued `hollowAsk` step). `hollowEnding` writes the log (`#flag` lines are campaign keys).
  Dawn of the Second Day (Day 2 prelude) is the very last section (`isDawn(g)`, `DAWN` codes, `g.dawn`): `isVale` is true
  for it too, so it reuses the Vale (layout, links, parley, location codex, tokens with day 2); `readCodex` →
  `dawnCodex` (codex 1, 3–17 from GUIDE.dawn_of_the_second_day: Notes in `dawn.log` = the campaign log's flags, new
  ones in `dawn.flags`, bonus XP per investigator in `dawn.xp`), `dawnStep` for steps named `dawn*` (`dawnFatigue`,
  `dawnMeal`, `dawnSetup`, `dawnBoarding` codex 9 — repeatable, extra options cost actions —, `dawnGift` codex 16,
  `dawnFlip` → codex 17). `crossedOut`/`inLog` read the log (Judith at The Crossroads only if her section exists).
  Codex 14 (`dawn.store`): no errand → spend 3 for an Item, open again once "running an errand" (codex 10). The act has
  no objective: `canFlipAct` lets the active investigator tap it (A Mistake → codex 17). `dawnAgendaEnds` → R1
  (bertie_was_rescued) / R2. Gnawing Hunger is `i.physical` (trauma at the end). The Hemlock Curse (`HEMLOCK_CURSE` in
  data.ts, a hidden skill weakness in PCARDS) is rules everywhere: `iconsFor` negative, `curseFailed` (hand discarded),
  `curseTurnEnd` (random discard). In the Vale preludes every drawn weakness is cancelled (`drawPlayer`).
  Hemlock House (Day 2 survey) is the very last section (`isHouse(g)`, `HOUSE` codes, `g.house`). Rooms are a grid:
  x = column (0–2), y = 4 − floor (`floorOf`; the Cellar is y 4 / floor 0); `houseConnected` = adjacency + Library
  secret passages (`passages`). Seals are `l.seal`. An enemy-location is the location with its code + 'b' (`isLiving`)
  plus an Enemy with `site` = the location id (`siteEnemy`): Massive (`massive` covers g.house), no attacks of
  opportunity (`spendAction` skips "Cannot make attacks of opportunity"), never moves with you; `LIVING_HP` adds the per
  investigator health. `flipToEnemy` runs the "when revealed" effects; `houseRemoveLoc` (defeated → victory display,
  `h.defeated`++, the column slides down, everything there moves to the room that slid in or a chosen neighbour, an
  empty middle column pulls the left one over). `predation` (bag made by agenda 1b: cultist ×2, tablet, elder thing;
  `pred`/`predAside`), `nearestToMost`/`flipOne`, `houseAgenda` (The Living House, Dark and Stormy — Fire! on the
  leftmost top room —, The Walls Close In), `houseAct` (→ `act2` 'heart' with the Shapeless Cellar, or 'against'; a
  tie asks), `houseLocAbilities` (seal, the agenda's ⚡ wake-your-room, Washroom, Parlor, Foyer move/resign, Fire!,
  Locked Door), `houseTreachery`, `houseToken`/`houseTokenAfter`/`houseFailed` (Retaliate, the Cellar), the residents
  (`allies`, `houseParleyOpen`, `reunited`, `houseCodex` 4/7 → Σ, Θ with Rosa), `houseEnding` (seal / victory bonus XP).
  Fungal Rot blanks an asset (`blanked`), Desiccation is a damage cost on `play`, Downpour outside your turn is `h.lose`.
  Steps named `house*` go to `houseStep`.
  `evening.ts` is The First Evening (no table, no engine Game): `eveStart(log)`/`eveAnswer(e, id)` step through pages
  (`story` = a guide story id, `choose` = options, residents' cards as `code`), each investigator decides to eat,
  then picks a different seat (codex Θ Δ Σ Ω Γ Π; a lone investigator picks two, Π not first); the branches read
  `EveLog.flags` (simeon_disappeared, the_peters_family_was_reunited, leah_searched_the_pearl_ruins). `eveApply`
  writes the result into the campaign log: relationships, notes, flags, decks (Worry Rock / Helen Peters),
  `xpLocked` (prelude bonus XP — spendable only after the next scenario), `step` (the_twisted_hollow or a night survey).
  `secondevening.ts` is The Second Evening (same pattern: `secStart(log)`/`secAnswer(s, id)`, `secApply`): intro_1 →
  intro_2 if simeon_survived, else intro_3 + leah_is_searching_for_simeon + `simeon_crossed_out` → intro_4 → each
  investigator picks a different `DANCES` codex (1–8 residents, 9 alone, Ω Helen, Θ Marquez; a lone investigator picks
  two). A resident's codex needs `inLog` and not `crossedOut` (tonight's flags count); 3–8 dance only at Relationship
  3+ (`<key>_shared_a_dance`, `out.dances` = the hidden dance_count), else `<key>_refused`. Codex 2: leah_busy while
  she searches. Ω: helen_joined → helen_shared_a_dance; the_peters_family_was_reunited → helen_peters_joined_the_survey
  + Helen (10703) to a chosen deck (or no one); else theo_rejected_his_family. Θ: `out.resources` 2. Resolutions:
  R1 → (madame_pearls_diary_was_recovered: R2 + The Pearl Diary 10715) → R3 → R4 (bertie_was_rescued) or R5
  (bertie_had_an_epiphany) → R6 → earn_xp → next: the_longest_night, or a night survey (+tablet, skull, elder thing).
  `secApply` writes flags (+ 'the_second_evening'), notes, decks, `xpLocked` (+bonus), `counts.dance_count`,
  `startResources` (for the next scenario's setup, not read yet), `step`/`nextSurvey`.
  The Longest Night (Night 2) is the very last section of engine.ts (`isNight(g)`, `NIGHT` codes, `g.night`). A cross
  of locations (`NIGHT_FARM_AT`/`NIGHT_OUTER_AT`: The Farmhouse at x 3, y 2; `n.spots` names each arm, `spotName`):
  plain grid adjacency. Setup (`setupNight`): Helen from a deck into play if she shared a dance, `startResources`,
  trauma, the Ursine Hybrid at the west Outer Fields (wounded), the Enemy deck (`n.enemyDeck`/`enemyDiscard`, 14
  cards), Fire! ×5 and Ajax set aside. Steps: `nightAskConfront` → `nightConfront` (tokens by `dance_count` — Setup
  `counts`, else the `_shared_a_dance` flags; faced_the_night_alone) → `nightStartAt` per investigator → `nightDefenses`
  (decoy, trap, 1 barrier each, clues 2/3) → `nightResidents` (Rosa + dancers, evenly; the others' codex closed).
  Barriers are `n.barriers[edgeKey(a, b)]`, decoys/traps `n.decoys`/`n.traps` (location ids; not The Farmhouse);
  `placePrompt`/`nightPlace` (at a location or anywhere; Milkhouse redirect). The enemy phase: `nightMoves` →
  `keywordStep`/`keywordMove` (Hunter: nearest investigator, lead on ties; Patrol: The Farmhouse; the Ursine Hybrid's
  Fields all connect; barriers cancel the move, `enters` springs traps/decoys — `ignores()` — and the Vineyard heals;
  Pasture moves again), `nightCaptives` (ready unengaged enemies at The Farmhouse `maul`: damage + horror), Massive.
  `n.stalled` (decoys) re-exhaust in upkeep. The Onslaught: `totalDoom` subtracts other doom (`doomInPlay`), each
  mythos `nightEnemyDraw` (spawn by direction / fewest / most; `cancelDraw` = codex 6). `nightAgenda` (A Final
  Sacrifice: trauma or a dancer crossed out) → `nightAct` (R1 ≤ 4 damage / R2). `rush` = "readies, moves, engages
  and attacks" (Incursion, tablet). Codex 2–8 (`nightCodex`, `STOOD`), Θ (`nightTheta`), Ω (`nightOmega`, Barn).
  `nightEnding`: devoured (`#killed:<code>`), bonus XP by damage (`CAPTIVE_XP`), Madness weakness on R3, `adds`
  (Ajax, Rosa — both in `STORY_DECK`). Shared with Hemlock House: Downpour, Fungal Rot, Desiccation, Fire! test
  (`houseUnattach`), via `g.house ?? g.night`. Frozen in Fear (`frozen`/`frozenPay`), Dissonant Voices (`playable`).
  Dawn of the Final Day (Day 3 prelude) is placed right after Dawn of the Second Day (`isFinal(g)`, `FINAL` codes,
  `g.final`; `isVale` is true, and the codex's bonus XP / notes / flags live in `g.dawn` like Day 2 — `relChange`,
  `xpAll`, `dawnNote`, `hasFlag`, `dawnGift`, `dawnBoarding` (codex 9: William → Mill, Theo → Store, River → Boarding
  House), `dawnFatigue` are shared). `setupFinal`: the Morning Crossroads / Old Mill (`10690a`/`10691a`, mapped to the
  Day codes by `valeCode`/`valeLoc` for links and residents), Rachel + Judith at The Crossroads, `gone` = crossed out
  or never in the log (their codex closed via `FINAL_CLOSED`), doom = players. `finalCodex` (1, 2, 4–11, 13–16) reads
  the log (`area:<area>` flags come from App's `startFinal`; `<name>_stood_by_you`, `william_took_heart`,
  `scheme_is_in_motion`, `thing_in_the_depths_was_defeated`, `simeon_plan_is_underway`/`plan_is_underway`).
  `finalCodexOpen` (9 always; 14 without the plan once per investigator; plan codexes stay open until
  `finalFirework`). `FIREWORKS` (skills/difficulty per codex), `f.fireworks` tally. Codex 7 spawns `FINAL.shadow`
  (the House's Miasmatic Shadow rules: `hitEnemy`, `shadowWakes` also run when `g.final`) and Judith goes to
  `f.allies` (extra fight via `bonusAction`). The Old Mill: `millClue` loc ability with `cost: 2` (loc abilities may
  cost more than 1 action). Act flip → `finalFlip`/`finalBliss` (2 XP, mental trauma or random basic Madness).
  `finalAgendaEnds` → R2 if bertie_had_an_epiphany else R1; defeat → no_resolution. `finalEnding`: doom_on_lead,
  dr_marquez_has_a_hunch (+ dr_marquez_ready_for_fate_of_vale), the_vale_is_full_of_fireworks,
  `plan_is_underway_count:<n>`. `killedIn(flags)`; reinforced investigators carry `reinforced:<code>`.
  The Silent Heath (Day 3 survey) is the very last section of engine.ts (`isHeath(g)`, `HEATH` codes, `g.heath`):
  `HEATH_AT` (Ruins 2,0 · Grove 3,1 · Slope 4,0, linked by their icons; everything else by grid adjacency,
  `heathConnected`), Mother Rachel at the Slope (codex 1: `heathCodex`), `codex` closed: c2 always, theta1/theta2
  unless a deck holds Dr. Marquez (10702; `heathDiscovered` → `heathTheta`, act 1 draw 3 / act 2 clear treacheries
  beneath a location). The cards beneath locations are `heath.beneath[locId]` (top first; `seen` = a top card looked
  at): act 1b (`heathAct`) puts the 3 set-aside Horrors in the Rock caves (`heath.horrors`) at `HEATH_CAVES_AT` and
  deals the 3 Lairs + top 3 encounter cards, one beneath each location. `drawBeneath` → Crystal Remains (into
  `i.play` as an InPlay with an ENC code — `soakOf` gives health/sanity for soaking, assign and the UI) / `lairOut`
  (`emptyNextTo`, codex Ψ Ω Φ: 1 remains + top 2 encounter cards shuffled beneath it; Larval Tunnel spawns a Colorless
  Larva) / anything else `revealEnc`. `remainsLost` (defeated, or the investigator is) → beneath the nearest Lair;
  `toVictory` (Crystal Grove, resigning at the Ruins). `isAloof` (Insects lose aloof in agenda 2 or with the Brood
  Queen at their location; used by `engageAll`/`fightTargets`), `heathMoves` (Hunter; Patrol to the nearest Cave with
  clues), `heathShroud` (Brood Soldier +2, Mineral Tunnel), `heathHp`/queen fight in `enemyStat`, `silence` (agenda
  forced tokens → `broodQueen`, codex Σ), Larva dies after attacking (`heathAfterAttack`), Retaliate/Alert/Iridescent
  in `heathFailed`, `heathToken`/`heathTokenAfter`, `heathTreachery` (shares the House's Whispers/Mutations/Enervation/
  Fungal Rot steps and Rock's Chroma/Calcification/Gleam via `(g.rock ?? g.heath)` / `(g.house ?? g.night ?? g.heath)`),
  `heathAgenda` (Strange Creatures, Swarmed!), `heathRoundEnds` (act 1 objective at the Ruins), `heathOutcome`
  (remains in the victory display → R1 3 / R2 1–2 / no resolution), `heathEnding` (`over.chain` = the resolutions in
  order: [no_resolution,] R1|R2 → R3 → R4, or no_resolution → R4; `#` log lines are flags). `Investigator.doom`
  (doom_on_lead) counts in `totalDoom`. The Day Three set's Otherworldly Visions (10680) is in the encounter deck.
  Steps named `heath*` go to `heathStep`. Day 3 only for now.
  The Final Evening (Day 3 prelude) is the very last section of engine.ts (`isEve(g)`, `EVE` codes, `g.eve`; `isVale` is
  true, codex bonus XP / notes / flags live in `g.dawn` like the other preludes — `hasFlag`, `dawnNote`, `xpAll`,
  `relChange` are shared; `g.dawn.log` = the campaign log flags + `area:<area>` from App's `startEve`). `setupEve` lays
  the Vale (Crossroads/Old Mill on their Evening sides `10690b`/`10691b`, mapped by `FINAL_BASE`), then `eveIntro`
  asks believed / lied / interrupted (`g.eve.choice`; no `dr_marquez_has_a_plan` → interrupted; believe/lie need
  Rachel at 3) and adds the tokens to `v.added`; `eveSetup`: Leah crossed out if `area:north_point_mine` is missing,
  `d.gone` removed (codex closed), start at the Boarding House (interrupted) or The Crossroads, Rachel (asset) at The
  Crossroads, Bertie (`10701b`) there if bertie_had_an_epiphany (else codex `omega` closed), `EVE_SPAWN` residents on
  their asset side above the threshold, else enemy side (`<code>b`, codex closed), William/River in `e.aside`,
  Frenzied Revelers (Commons, + Chapel at 3–4 players), Dr. Marquez into `e.allies` (interrupted; taken out of her
  deck, put back by `over.adds`; +1 i/a in `skillValue`; codex `theta` when you discover your location's last clue).
  Parleys: `eveParleyOptions`/`eveParley` (asset side → `PARLEY`/codex; enemy side `e<uid>` → `EVE_PARLEY` →
  `eveParleyWon`: set aside into `e.aside`, a Reveler is removed). `eveLocAbilities` (Old Mill → codex 12, Crossroads
  Parley `exhort` → `eveExhortTo` moves 1 damage via `hitEnemy(…, 'move')`, the Day codex/abilities elsewhere).
  `eveCodex` (1 lied/plain/believed: Rachel → enemy `10693b` with +2/inv health, or flip every resident + spawn the
  aside ones + `e.lambs` / agenda stage 2; 2–8 by the log's notes, `eveTakeControl`; 4/5 set the other heir to 0 and
  spawn them as an enemy; 13 → `eveHashing` / `e.hashing` → truce; 9–16 Evening effects; omega/theta). Lambs: no
  codex (`eveCodexClosed`), evade a Resident by 2 → `eveLambAsk` → victory display, `eveLambsCheck` (1 + players →
  R3). `eveTestDone` (Retaliate, Alert, Elusive), Elusive after attacks (`attack`), `eveRedirect` (Bertie soaks
  Resident damage while ready), `eveRachelHits` (after you hurt her, a different Resident enemy there attacks),
  `eveDefeated` (Reveler → 1 doom; Bertie → codex Ω; Rachel → R1; residents → victory display), `eveBertie` (Patrol
  toward Rachel), `eveAgendaEnds` (The Sleep: `eveSleep` trauma choice, defeated → no_resolution; Lambs: resign).
  `eveEnding`: `over.chain` R1→R4 / no_resolution→R4 / (believed) no_resolution→R2→R3 / R3; `#devoured`. Steps named
  `eve[A-Z]*` go to `eveStep` (not `evaded`).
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
  `engine/epilogue.ts` is the Epilogue (pure data): `MEMORIES` (the 14 the guide checks, the engine's very words), `epiloguePages`,
  `epilogueApply` (step `tic_epilogue` → `campaign_ended`), and the summary: `outcomeOf` (won / cost / flood / drowned), `chapters` (a line per
  scenario, from the log's flags), `fateOf`. `TicEpilogue` (ui/Epilogue.tsx, screen 'ticEpilogue') shows it over `Homeward` (the drive home; the
  sea chart for Flashback XV); a log already at `campaign_ended` opens at the summary ("Your last campaign" on the home card). Leaving it
  puts the finished table away (`endTic` in App.tsx).
  `engine/truths.ts` is Interlude IV (pure data, like beneath.ts): `truthsPages` (guardian → green key, keeper → yellow), `elinaEarned`,
  `truthsApply` (xp → spendable, Dawson out, step `into_the_maelstrom`); `Truths` in Table.tsx, screen 'truths'.
  Traces to Nowhere (a standalone side story, campaign `'ttn'`, `src/data/ttn.json`, `TTN_STORY`/`TTN_GUIDE` in
  data.ts) is the very last section of engine.ts (`isTraces(g)`, `TRACES` codes (alias `T_`), `g.traces`).
  `TRACES_LINKS` are the real connections (Kris read them off the symbols on the cards: 13 in Arkham, 2 in the
  Otherworld — Portal and Pit only meet through the Perch); `TRACES_AT` lays them out with no line crossing, the
  Otherworld in its own row below. A game saved on the old map (Steer's Office at y 1) keeps its tiles, and
  `tracesSpot` gives later locations their `TRACES_AT_OLD` places. `tracesConnected`, `tracesShroud` (Heavy Rain +1).
  Abducted cards wait facedown in `t.abducted` (`abduct`: a story asset, a card in play, a deck top; a unique card
  abducted locks its copies in hand — `tracesLocked`, the hand shows them greyed with a note), `rescue` (story asset
  → victory display, Aziza Steer → a chosen investigator's play area). The Leads deck at the office (`canDrawLead` →
  `tracesLeadOut`: Witnesses/Suspects as story assets at a location, `t.story`, with damage/horror; Cops, the Cleaner,
  the Abductor). Parley (`tracesParleyOptions`/`tracesParley`, `tracesWitnessTest`) reads codex A–J
  (`tracesCodex`, `TRACES_CODEX`); a seal (`seal`, `SEAL_OF`: cultist/tablet/skull) advances act 1 and 2
  (`tracesAct1`/`tracesAct2`). Act 3 → `tracesWhy` → `tracesInterlude` (The Culprit: culprit parley
  `tracesCulpritParley`, `CULPRITS` albrecht/lina/eugene → act 4 + R3/R1/R2) drops everyone into the Otherworld with
  the Dimensional Shambler (`tracesHit`: when damaged, a random attached card is lost and it heals 2 first;
  `tracesStat` fight +attached; patrols to the most cards beneath). `tracesAgenda` (1b Dimensional Madness set; 2b
  abducts deck tops, removes Mystery Deepens/Back to Square One; 3b/4b everyone killed), `tracesRoundEnds` (Heavy
  Rain, Perch clues, acts 1–2 "gone cold" → no_resolution, act 4 objective → the culprit's resolution),
  `tracesLocAbilities` (lead, Aziza's notes, Church, Society, Headlines, the cab only on your turn, Door/Portal/Pit),
  `tracesToken`/`tracesTokenAfter`, `tracesTreachery`, `blackjackTotal`. `tracesEnding`: `over.chain` ([res, R5] or
  [no_resolution]), `#saved_lina_husserl`/`#stopped_eugene_peel`/`#stopped_albrecht_husserl`/
  `#the_culprit_is_still_at_large`/`#failed_to_solve_the_case`, `over.bonusPool` = story assets in the victory
  display, `#aziza_reward` when Aziza Steer is under control. `TracesEnd` (Table.tsx) splits the bonus XP evenly, a
  tap gives one more to an investigator, and saves `ark.ttn` (`saveTtnPlay`: plays, rewards — Aziza Steer
  (Hardboiled) then joins the builder's pool via `pool(inv, {}, rewards)`). The `arkham` ambience (rain, streetcar,
  a far jazz record, clicks) / `otherworld` when most investigators are there; fx: abduct, rescue, seal, screech.
  Steps named `traces*` go to `tracesStep`.
  One Last Job (The Drowned City, Scenario I; campaign `'tdc'`, bag `TDC.bags`, Setup `tdc: { flags, added }`) is the very
  last section of engine.ts (`isJob(g)`, `JOB` codes, `GANG` (hideout, boss, the other boss, the boss parley's skills),
  `g.job`: `gang` = which copy of act 1 was picked at random (11504 → the Sheldons / Hibb's Roadhouse, 11505 → the
  O'Bannions / La Bella Luna), `attached` (Obscuring Fog / Locked Door by `loc`, End of Negotiations by `enemy`), `used`,
  `notes`). `JOB_AT` is the guide's two rows (one random Downtown; both copies share a place, `jBase`), the hideouts
  below Easttown / above Downtown; `JOB_LINKS` are read off the cards (+ Tillinghast → the location to its right, and the
  hideouts' text); `jobConnected` uses only them. Act 1's threshold is `jobThreshold` (2 + players; `actClues` returns it).
  Parleys (`jobParleyOptions`/`jobParley`, codes `e<uid>`): act 1 ⚡ discard an engaged Criminal for its remaining health
  in clues → `g.act.clues`++; act 2 the boss (`jobBossPay` → `jobBossTest` → `jobGive`: clues per point succeeded by);
  act 3 an enemy with clues hits another (`jobAllyHit`); each ends with `jobNegotiations`. `jobAct` (1 → hideout + boss,
  2 → the other boss, the set-aside Enforcers, a Gang Soldier; with clues on the boss: 2 damage on the other one and up to
  2 clues to her crew, Enforcers first; enemies with clues disengage — `isAloof` is true for any enemy with clues —; 3 →
  R1). Act 2's objectives: `jobDamaged` (from `hitEnemy`) and 3 clues; acts 1 and 3 check at `jobRoundEnds` (an Elite in
  the victory display). Sadie / Naomi never move (`jobFixed`: `moveTo` leaves them and disengages), +1 health per
  investigator (`jobHp`), Sadie +fight per damage (`jobStat`); Retaliate / Alert / the Gang Enforcer's reaction in
  `jobTestDone`, Naomi's evade reaction `jobNaomi`, Prey — Most clues in `prey()`, `jobHunters`. `jobDiscovered`: the Gang
  Informant (`jobInformant`) and the agenda's reaction (`jobNightAsk` → `jobNightlife`: `jobMill` 3, Criminals to
  `nearestEmpty`). `jobCrossfire` holds the damage for its test (`jobHit` with src 'xf'). `jobTreachery` (Tortured
  Visions, Drawn to Darkness — `maxHand`, used by the generic `handSize` and `endTurn` —, Rotting Remains via
  `nightByHorror`, Crypt Chill via `rockCryptChill`), `jobToken`/`jobTokenAfter` (`jobElder`), `costOf` (Easttown: Allies
  −2), `jobLocAbilities` (the alien language, Bank, Asylum, Miskatonic's library, Northside, Locked Door, End of
  Negotiations), `jobAgenda`, `jobEnding` (`#ruby_won_the_bet` / `#ruby_lost_the_bet`, `#discovered_an_alien_language`).
  Steps named `job*` go to `jobStep`. The table: compact tiles (crowded enemy chips wrap into columns to the right), the
  `JobMarker` (the gangs, Criminals in play, on your side), `Gangland` (rain, a flickering street lamp, muzzle flashes),
  the `gangland` ambience (`gunfire`, `tommy`, `whistle`, streetcar, jazz, horn) and fx; `JobEnd` saves through
  `tdcJobApply` (store.ts: XP spendable at once, trauma + `killed:`/`insane:`, glyph a "Depths", step
  `an_offer_you_cant_refuse`).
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
  River of Blood (Scenario I) is the second (`isRiver(g)`, `RIVER` codes as [Dawn, Dusk] pairs, `riverBase`, `g.river`: `beneath` each Lair, `hired`, `wounds`
  on the scenario card, `julia`). `RIVER_LINKS` + Isle → Docks one way (both once the captain is hired). Agendas 1 and 3 are days (`riverEnemyEnds`: Julia
  hides), 2 and 4 nights; `riverDusk`, `riverDawn`, `riverCivilians`, `riverPounce`. `riverAct` turns both acts: Julia in play → act 2, out of play → act 1 again,
  in the victory display → `riverFate` (R1 / R2). `Enemy.snares`; `cobSoak` = no snare, no damage. A gone Lair can't hide her: with none left she stays out.
  New Horizons (Scenario II) is the third (`isHorizon(g)`, `PLANT` codes, `plantKey(code)` = the place whatever its version, `g.horizon`: `night`, `door` forced,
  `chambers` still to find (Hard and Expert), `beast` = the Zburamoarte of this difficulty). `Setup.cob.time` picks day or night (`BloodChoice`, screen 'cobChoice').
  `PLANT_LINKS` ('one' = one way: Storage → Cavern Entrance → Loading Dock), `CHAMBER_AT` = the Side Chambers' three places, dealt at random; the Lair goes next to the
  Secret Chamber, and an unseen chamber never shows the way to it. `horizonOpen` / `cobMoveCost` (99 = shut: the Manager's Office without the keys, a chamber
  without the clues). What the investigators remember is in `g.cob.used`: 'keys', 'permits', 'symbols'. `horizonRoundEnds` = acts 1 and 2 (the act's own clues are
  `g.act.clues`); `horizonAct`, `horizonAgenda`, `horizonResign` (R1, R2 in act 3), agenda 2 → R4, the beast slain → R3, `horizonEnding`. The Blight goes to whoever ends with 2 or
  more sealed tokens (3 in River of Blood). Its experience waits in `CobLog.xp` until the interlude; step → `friends_in_low_places` (not built: `NEXT_BUILT` in Blood.tsx,
  `cobNext`). The tests of both scenarios share `cobtest.ts` (fresh, step, settle, bring, playOut). The bot alone rarely gets past act 1; `horizon.test.ts` also plays from the open hatch.
  Marker `HorizonMarker`, `horizonHint`. Behind the table (and, bare, in the intro) `PlantScene` (ui/PlantScene.tsx, `.plant-scene` / `.plant-below` in styles.css): `plantPlace(g)` =
  where most of the investigators are: `floor` (by day the line runs, butchers, steam; `.over` once the hatch is open and the shift is gone; by night a flashlight, eyes between
  the sides, the watchman's lantern while he is in play), `tunnels` (`Tunnels`: props, bulbs, veins; its own drawing in vertical mode), `brood` (wings once the beast is there; `--beat` = its pulse,
  faster with blood tokens and damage). It shares `Caves` with LairScene.tsx. Ambiences `packing` / `afterhours` / `closing` (day, after the hatch) / `burrow` / `brood`, picked in App.tsx by the
  same `plantPlace`. Sounds `cleaver`, `hooks`, `machine`, `steam`, `shift`, `keys`, `throb`, `gorge` (it heals), `zburamoarte`; flashes `lightsout` (the hatch), `gorge`; tiles `.torchlit`, `.watch-glow`,
  `.brood-breath`; `.creep.colossus.brood` = the slow zoom on its teeth.
  `cards.ts` reads player card text (`abilities`, `boosts`, `eventEffects`, `skillBonus`, `usesOf`, `slotsOf`);
  unknown text becomes a `manual` prompt ("Do this by hand"). `bot.ts` answers every prompt for tests.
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
- `src/store.ts` — decks, party and the game in progress in localStorage (with undo history); `ark.fhv` holds the
  Hemlock Vale campaign log (relationships, tokens added, the survey chosen next, each investigator's whole deck and
  what they kept from the prelude — hand, one asset, resources, clues — areas surveyed, XP, notes, `flags` for the
  guide's branches, `xpLocked`, and `step`, the next campaign step). The prelude's end screen picks the kept asset and
  starts Written in Rock; Written in Rock's end screen saves the Day 1 log (step `the_first_evening`, the prelude XP
  unlocked, `trauma` per investigator) and starts The First Evening; The First Evening's end screen starts The Twisted
  Hollow (step `the_twisted_hollow`); its end screen saves trauma, XP (the evening's locked XP unlocked), flags and
  step `dawn_of_the_second_day` (and offers to start it); Dawn's end screen (`DawnEnd`) saves rel, the bag (`added`,
  `removed` — fatigue), whole decks (curse, doll, gifts gone), carry, `xpLocked` (+ the prelude's bonus XP), flags,
  notes, trauma, `day: 2`, and `nextSurvey`/`step` = the day survey picked; it keeps the log as it was before in
  `before`, so a reload doesn't count the prelude twice. Picking Hemlock House offers "Hemlock House →"
  (`startHouse` in App.tsx: carry, decks, flags, trauma, removed). Hemlock House's end screen (`HouseEnd`) saves rel,
  the bag, areas + `hemlock_house`, xp (+ xpLocked unlocked), notes, trauma, and step `the_second_evening`, and offers
  "The Second Evening →" (screen 'second'); its end saves step `the_longest_night` or a night survey, and offers "The
  Longest Night →" (`startNight` in App.tsx: decks, flags, `counts`, `startResources`, trauma, removed). Its end screen
  (`NightEnd`) saves rel, the bag, decks (+ `over.adds`), areas + southern_fields, xp (+ xpLocked unlocked), notes,
  flags (`#` lines), trauma, `day: 3`, step `dawn_of_the_final_day`, and offers "Dawn of the Final Day →"
  (`startFinal` in App.tsx: if a `killed:<code>` investigator is still in the log, the 'reinforce' screen first —
  `ui/Reinforce.tsx`, `reinforce()`/`needsReinforcements()` in store.ts: new investigator + deck (saved or starter),
  no trauma, half the old XP rounded up). Its end screen (`FinalEnd`) saves rel, the bag, decks, carry, `xpLocked`
  (codex XP + the ask_bonus_xp counter, 0–2 each, pre-filled with The Bliss), notes, flags (+
  'dawn_of_the_final_day'), trauma, `before`, and `nextSurvey`/`step` = the Day 3 survey (only The Silent Heath, The
  Lost Sister, The Thing in the Depths); picking The Silent Heath offers "The Silent Heath →" (`startHeath` in
  App.tsx: carry, decks, flags incl. doom_on_lead, trauma, removed). Its end screen (`HeathEnd`) saves rel, the bag,
  decks, areas + pearl_ridge, xp (+ xpLocked unlocked: transfer_xp), notes, flags (`#` lines + 'the_silent_heath',
  doom_on_lead dropped), trauma, and step `the_final_evening`; HeathEnd and the home screen start The Final Evening (`startEve`). Its end screen (`EveEnd`) saves rel, the bag, decks (+ `over.adds`: Dr. Marquez), xp (+ victory, + this prelude's `d.xp`, + xpLocked: all spendable), notes, flags (+ 'the_final_evening'), trauma, step `fate_of_the_vale`; devoured (R3) offers replay (flag `believed_crossed_out`, nothing else saved) or lose (step `campaign_ended`, `lost_the_campaign`). The home screen offers whichever is next. `loadValeLog` fills in flags/step
  for logs saved before they existed (from the notes).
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
- `PCARDS` also holds Hemlock Vale story assets that the campaign adds to decks (`STORY_DECK` in data.ts: Worry Rock,
  Helen Peters, the heirlooms) with `story: 'deck'` and `hidden` — playable, never in the deckbuilding pool.
- Card art: ArkhamDB first, then arkham.build's bucket (`imgBuild`); Written in Rock's and The Twisted Hollow's
  locations use arkham.build only (ArkhamDB has their sides swapped), as do 10607b, 10610b and 10611b. In the woods
  Dark tiles are dimmed (`.loc.dark`), the lantern casts `.lantern-glow`, fireflies drift, and the `forest` ambience
  plays (crickets, owl, twigs, rustles, wolves, the bear's `wheeze`). The four Vale preludes (`isVale`) draw their
  locations as art tiles too: `Map` spaces them wider (`vale`: 1.6 × W) instead of changing `VALE_LAYOUT` (saved games
  keep their x/y), residents and enemies hang in the gap to the right (`right: -0.52 W`), and investigators stand on the
  top of the picture so the name stays clear. Day Two rains (`.rain` streaks, the `rain`
  ambience: hiss and roof drumming, `patter`, `drip`, far `thunder`, the children's `lilt`, the effigy's `mirrors`);
  flipping the act thunders. The rail maze is drawn as compact art tiles with SVG track stubs. Hemlock House is drawn as
  art tiles in its fixed 3×4 shape with floor labels; Living rooms breathe with a red glow and a health badge (tap your
  room to fight/evade it), seals are red wax tokens, fire flickers on the tile, passages are violet dotted lines; the
  Day Two marker opens the predation bag; `house` ambience (storm on the roof, the house breathing, creaks, scratching,
  slithering, groans) and `groan`/`hammer`/`collapse`/`scratch`/`slither` effects; a `Storm` vignette with lightning.
  Dawn of the Final Day: `Morning` overlay (pale light shafts, crows crossing), the ☼ Day Three marker, the act shows
  codex count and ✶ fireworks hidden. The Longest Night: compact art tiles named by `spotName(…, true)` (arrows), barricades drawn on the gaps between
  locations (`.barrier`), decoy ◎ / trap ✴ tokens, The Captives chip with health at The Farmhouse, the Night Two
  marker (Enemy deck, counts; tap = the token reference card); location / gap choices are made on the map
  (`nightPick` → map banner, glowing tiles and ghost barricades); `Chaff` (blowing chaff, a pale moon); `farm`
  ambience (wind gusts, howls, `bleat`, `hammer`, `captives` behind the barn door, the bear's wheeze) and `snap`
  (trap), `gust`. Its locations, agenda and act use arkham.build only (ArkhamDB swaps the sides).
  The Silent Heath: compact art tiles with a count of the cards beneath (`.beneath`) and 👁 the top card seen; `Ash`
  (white ash blowing, a prismatic band in the sky); the ☼ Day Three marker counts Insects in play / in the victory
  display; the act shows Crystal Remains laid; aloof enemies are tagged; remains glow in your play area; doom on an
  investigator card / enemy shows as ◉. `heath` ambience (wind over the ash, long silences, `ashwind`, `skitter`,
  `swarm` — a hundred beating wings —, the nursery's subsonic `hum`, crystals). the_silent_heath's non-enemy cards use
  arkham.build only.

- The Pit of Despair's table has what the later scenarios have: compact tiles, `PitMarker` (keys, flashbacks, the
  Amalgam), `SeaCave` + `FloodTide`. On every compact tile the flood level is a small line at the top (`.flood-status.slim`)
  and the name is drawn again above the water (`.rail-name.wet`).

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
  Continue); `npx tsc --noEmit -p .`, `npm test`, `npm run build`; update this file and README.md; a push to main publishes.

Fate of the Vale is still a guide viewer + manual table (`src/ui/ValeManualScenario.tsx`, `ManualTable.tsx`, saved in
`ark.fhv.fateTable`); the old Final Evening viewer (`finaleveningguide.ts`) is no longer reachable from the home screen.

## Next steps

0. Hemlock Vale: **`HEMLOCK-TODO.md` is the list**, in order, one step per chat. When Kris asks for the next Hemlock step, do
   only the first unticked one, following the instructions at its top, and tick it off in the same commit. Background for it:
   The Final Evening by hand: controlled residents don't
   soak damage (and their "after defeated, decrease Relationship" isn't used), Gideon's accessory slot, River's surge
   text (no encounter deck), "empty location" for the believed spawn is picked at random.
   The Silent Heath's guesses to check against the real game: the guide's cave diagram isn't in the
   data, so `HEATH_CAVES_AT` puts the caves left of the Ruins, below the Grove and right of the Slope; a Lair goes in
   the first free space below/left/right/above the location it was drawn from (`emptyNextTo`, no choice); the Day Three
   set's Otherworldly Visions ×3 is in the encounter deck (the guide's day encounter set; Kris's list left it out); the
   Larval Tunnel / Crystal Nursery draws ask every time. Then the other Day 3 surveys picked at the Final
   Day's end (`nextSurvey`: the_lost_sister or the_thing_in_the_depths; the log has carry, `doom_on_lead`, fireworks
   flags); The Silent Heath by Day 1/2 (Leah / Dr. Marquez, agenda v.II) and by night; spending the reinforcements' XP in the deck builder; The Longest Night by hand: Helen's evade reaction,
   Gideon's accessory slot, residents soaking damage; the other Day 2 surveys chosen at
   Dawn's end (the_silent_heath, the_lost_sister, the_thing_in_the_depths — use `carry`, `removed`, `curse_opening:<code>`
   like `setupHouse`); Hemlock House by Day 1/3 and by night (Gideon, Little Sylvie, Theo, Judith remodeling, v.I
   agenda, Bedroom start) isn't built; and a Spend XP step between scenarios (the log has `xp`, spendable, and `xpLocked`).
   Day 1's act (The Brilliance) can't be flipped yet. Residents under control don't
   soak damage yet (only card effects hurt them). Then the other surveys (Hemlock House, The Silent Heath, The Lost
   Sister, The Thing in the Depths), the other nights (Written in Rock by night: Subterranean Beast, Leah, codex
   2/Θ), Fate of the Vale. The First Evening's night-survey choice records the area but those aren't built.
The Drowned City: **`DROWNED-TODO.md` is the list**, same rules. So far: the data, the campaign log, the Prologue,
   One Last Job and Interlude I (`engine/offer.ts` pages, `ui/Offer.tsx`, `tdcOfferApply`; Task cards `TDC_STORY` in
   data.ts go into `TdcLog.story`, effects not automated; accept → step `expedition_to_ryleh`, refuse → `campaign_ended`).
   One Last Job (the Prologue's last page and the home card start it: `startJob` in App.tsx, decks from the builder).
   `ark.tdc` is `TdcLog` in store.ts (`newTdcLog`, `settleTdc` fills in older logs, `loadTdcLog`/`saveTdcLog`): decks,
   xp/spendable, trauma, notes, flags, step, removed/added, story, `tasks` (`TDC_TASKS` keys, null before Interlude I) with
   `progress` (`tdcProgress`), `artifacts`/`artifactsLost` (`tdcArtifact`), `glyphs` (letter → translation, `GLYPHS`,
   `tdcGlyph`), `rlyeh` (crossed-out `RLYEH` keys, `tdcCrossOut`), `flooded`. Picking the campaign → investigators → the
   builder's "Begin the Prologue" (`start` in App.tsx) writes a new log and opens screen 'prologue' (`DrownedPrologue` in
   ui/Drowned.tsx: epigraph, April 15, the log's sections, One Last Job; the last page runs `tdcPrologueDone` → step
   `one_last_job`; the page is saved as `ark.tdcpage`). The home card then reads "Continue the Prologue" /
   "Reinforcements" / "Campaign log" (`tdcNext`), with links to the guide (`CampaignGuide`, shared with Children of Blood), the log (`DrownedLog`) and a
   two-tap "New campaign". Reinforcements are shared with Hemlock Vale (`RosterLog`, `lostIn`: `killed:`/`insane:` flags,
   `Reinforce` takes `save` and `words`; screen 'tdcReinforce'); the new investigator keeps the slot's Task and progress
   and gets half the old earned XP (both guesses: the guide says nothing). Campaign log sections still to fill in as the
   scenarios come: Tasks (Interlude I), Artifacts, Alien Glyphs, R'lyeh map, Flooded Neighborhoods; rules: flood tokens,
   Seal, Relentless, Patrol, Alert (`TDC.rules`). After Interlude II the guide branches west/east and through the R'lyeh map.
Everything else (Innsmouth, Traces to Nowhere, Children of Blood, player cards): **`ARKHAM-TODO.md` is the list**, same rules
   as HEMLOCK-TODO.md. The notes below are background for its steps.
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
2. Traces to Nowhere, checked against the card pictures (arkham.build has all of them; ArkhamDB has none: `buildOnly` in Card.tsx), the guide
   (arkham-cards-data `campaigns/side/ttn.json`) and the rules (step 10, December 2026). Right as they were: every number and connection, the
   codex letters and conditions, the culprit order Albrecht → Lina → Eugene (only one can ever be true), the bonus XP (1 per story asset, to whomever you
   like), the cab only on your turn (its action does provoke attacks of opportunity: FAQ 1.1), Heavy Rain, the Abductor on the agenda's token, the locked
   uniques. Witnesses and Suspects can't soak: only assets you control can, and nobody controls them (Charles Tamm has an ally slot but isn't an
   Ally). Corrected: ties are the lead's choice (`tracesAdeleAt`, `tracesAbductorAt`, `tracesMost`, `tracesRainAt`); you choose The Cleaner's spawn, the
   Syndicate enemy of a search (`tracesSyndicate`), the Ally a Bruiser hurts, each clue of The Mystery Deepens; The Cleaner's doom only counts in the
   mythos phase; the Abductor has no health, only a successful fight or evade sends it away; the interlude clears all doom; Historical Society needs a
   treachery in the discard ("Then"); blackjack tokens stay out of the bag until you stop; Aziza Steer's reaction (`tracesAzizaAsk`; `atk` on the damage step
   marks an enemy attack) and she never enters a discard pile; Aziza Steer (Hardboiled) is a player card (`isStoryAsset`); act 4 is checked before Ethereal
   Perch refills; abducted cards may be looked at (`AbductedPile`), those on the Shambler not.
   No official ruling, our reading: the Witness goes to the victory display before act 1b looks for the farthest one; an automatic evasion doesn't send the
   Abductor away; Aziza heals you or herself; a unique card attached to the Shambler no longer locks its copies. The bot is rarely alive at
   the interlude, so act 4 is covered by forced-state tests.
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
3. More player card text automated (reactions with triggers, "instead" effects, investigator abilities).
4. Spending XP in Hemlock Vale and The Drowned City (Innsmouth has it: `data/upgrade.ts`, `ui/Upgrade.tsx`).
