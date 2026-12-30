# The Drowned City: to do

Goal: *The Drowned City* plays from start to finish, and looks, feels and sounds like *The Innsmouth Conspiracy* and
*Traces to Nowhere*.

**Kris:** start a new chat and say **"Do the next step in DROWNED-TODO.md"**. One step per chat.

**Claude:** do only the first unticked step (or the one Kris names), then stop.

1. Read the step, `docs/drowned-city.md` and the "Checklist for a new scenario" in CLAUDE.md. Devil Reef,
   Horror in High Gear and Traces to Nowhere are the models to match.
2. Look at it before and after at 932×430 and 430×932, early and late in the scenario.
3. Games already saved must still load. Rules changes get a test. Run `npx tsc --noEmit -p .`, `npm test`, `npm run build`.
4. In the same commit: change `[ ]` to `[x]` here with the date, and update the notes (`docs/`, CLAUDE.md) and README.md if they changed.
   If part of the step is left over, don't tick it: write what is left under it.
5. Push to main (it publishes), then give Kris the play link and the name of the next step.

## Done so far

- [x] (2026-12-20) **0. The essentials.** The whole campaign's data is in `src/data/tdc.json` (`npm run data`; every
  scenario's encounter cards, every guide step with text, the four chaos bags, the `$` rules). `GUIDE`, `ENC`, `TDC`
  and `TDC_CHAPTERS` in data.ts. The home screen has a fourth card, The Drowned City, that opens the campaign guide
  (`ui/Drowned.tsx`: prologue, every chapter, tap one to read how it opens) instead of starting a game
  (`CAMPAIGNS.tdc.soon`). Its six investigators were already in the deck builder.

## Part 1: The start of the campaign

- [x] (2026-12-20) **1. The campaign log and the Prologue.** `ark.tdc` (`TdcLog` in store.ts, like `ark.tic`): investigators,
  decks, experience, trauma, notes, `flags`, `step`, and this campaign's own sections — Tasks with their progress,
  Artifacts earned, Alien Glyphs, the Locations of R'lyeh (crossed out as you go), Flooded Neighborhoods. The Prologue
  as parchment pages. Drop `soon` so the home card says "Begin this campaign" and starts the campaign (the guide window
  stays reachable from the card). Replacement investigators for the killed or insane (as `reinforce` does for Hemlock
  Vale).
- [x] (2026-12-20) **2. One Last Job, rules.** Setup, Arkham's locations and how they connect (read off the cards), every encounter
  card (the scenario's set plus Arkham, Chilling Cold, Dreams, Locked Doors, Rats, Striking Fear), acts, agendas, both
  resolutions written to `ark.tdc`. Done with step 3 in one go (Kris asked to carry on to the end of the scenario).
  Guesses to check against the real game: the hideouts' places (Hibb's Roadhouse below Easttown, La Bella Luna above
  Downtown — the guide's diagram doesn't show them); "nearest empty location" ties and End of Negotiations' nearest
  Criminal are picked automatically; act 2's back moves the boss's clues to the Enforcers first, automatically; the
  Gang Enforcer's reaction attacks after the attack's test instead of before it; Easttown's Ally discount is in, the
  other Arkham location abilities too. The bot reaches act 2 but not act 3 (tests force the rest).
- [x] (2026-12-20) **3. One Last Job, look and sound.** Intro picture, a 1920s Arkham-at-night ambience (gang gunfire far off, a
  streetcar, rain on cobbles), atmosphere layer, marker, effects. Both modes.
- [x] (2026-12-21) **4. Interlude I: An Offer You Can't Refuse.** Tillinghast's offer (refusing loses the campaign), the detective
  branch, each investigator choosing a different Task, its permanent story asset added to their deck. Story pages and
  choices as cards, like Hemlock Vale's evenings. The eight Task cards are in every investigator's `story` but their
  Forced and completed-side effects aren't automated yet: do that with step 6, the first scenario where they are played.
- [ ] **5. Interlude II: Expedition to R'lyeh, and the R'lyeh map.** West with Andy or east with Ruby (story asset,
  chaos tokens), and a map screen of R'lyeh that shows where you've been and picks the next scenario the way the guide
  branches. Experience is spent before each scenario on the
  Upgrade decks screen, built for this log in HEMLOCK-TODO.md, step 7: check that it is there, and connect it.

## Part 2: R'lyeh

Each scenario: setup by west/east and the log, its locations and connections, every encounter card, its Task scenes,
flood tokens / Seal / Relentless / Patrol / Alert, artifacts and Alien Glyphs, acts, agendas, resolutions → `ark.tdc`
and back to the R'lyeh map. Then a step for its look and sound (both modes).

- [ ] **6. The Western Wall, rules.**
- [ ] **7. The Western Wall, look and sound.** The black-sand beach on the ring wall, surf far below.
- [ ] **8. The Drowned Quarter, rules.**
- [ ] **9. The Drowned Quarter, look and sound.** Water to the knees, alien machinery humming.
- [ ] **10. The Apiary, rules.**
- [ ] **11. The Apiary, look and sound.** A drone that never stops; pilgrims chanting.
- [ ] **12. The Grand Vault, rules.**
- [ ] **13. The Grand Vault, look and sound.** Echoing stone, machinery, the flood rising.
- [ ] **14. Court of the Ancients, rules.**
- [ ] **15. Court of the Ancients, look and sound.** Whispers of domination, dreams bleeding in.
- [ ] **16. Obsidian Canyons, rules.**
- [ ] **17. Obsidian Canyons, look and sound.** Cold wind through glass-black rock, nightgaunt wings.
- [ ] **18. Sepulchre of the Sleeper, rules.**
- [ ] **19. Sepulchre of the Sleeper, look and sound.** The slow breathing of something vast; a slow zoom on Cthulhu.

## Part 3: The Doom of Arkham

- [ ] **20. Interlude III: The Awakening and Interlude IV: Return to Arkham.** The chaos-bag change by artifacts, the
  flight from R'lyeh, the return home and everything the finale reads from the log.
- [ ] **21. The Doom of Arkham: Part I, rules.** Flooded Neighborhoods from the log.
- [ ] **22. The Doom of Arkham: Part I, look and sound.** Arkham drowning: rain, sirens of the era, the river over its
  banks.
- [ ] **23. The Doom of Arkham: Part II, rules,** every resolution.
- [ ] **24. The Doom of Arkham: Part II, look and sound, and the Epilogue.** The most dramatic table in the game; the
  Epilogue as parchment pages with a summary of the whole campaign, then back to the title screen.
- [ ] **25. Play The Drowned City through**, start to finish, in both modes, west and east. Fix what is small, add a
  step here for anything big.
