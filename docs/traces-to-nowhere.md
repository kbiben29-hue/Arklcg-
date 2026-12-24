# Traces to Nowhere

Moved from CLAUDE.md, word for word. "The very last section" of engine.ts was true when each note was written: search for the function named.

## In the engine (`isTraces`)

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

## Rules checked, and our readings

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
