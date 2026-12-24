# The Drowned City

Moved from CLAUDE.md, word for word. "The very last section" of engine.ts was true when each note was written: search for the function named.
What to do next: `DROWNED-TODO.md`.

## Campaign: what is built, the log, shared parts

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

## Scenario I: One Last Job (`isJob`)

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
