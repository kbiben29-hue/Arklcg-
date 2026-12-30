# The Feast of Hemlock Vale: to do

Goal: Hemlock Vale looks, feels and plays like *The Innsmouth Conspiracy* and *Traces to Nowhere*.

**Kris:** start a new chat and say **"Do the next step in HEMLOCK-TODO.md"**. One step per chat.

**Claude:** do only the first unticked step (or the one Kris names), then stop.

1. Read the step, `docs/hemlock.md` and the "Checklist for a new scenario" in CLAUDE.md. Devil Reef and Traces to Nowhere are the models to match.
2. Look at it before and after at 932×430 and 430×932, early and late in the scenario, next to Devil Reef or Traces.
3. Games already saved must still load. Rules changes get a test. Run `npx tsc --noEmit -p .`, `npm test`, `npm run build`.
4. In the same commit: change `[ ]` to `[x]` here with the date, and update the notes (`docs/`, CLAUDE.md) and README.md if they changed.
   If part of the step is left over, don't tick it: write what is left under it.
5. Push to main (it publishes), then give Kris the play link and the name of the next step.

## First: experience

(Moved to the front on 2026-12-30; it keeps its number.)

- [ ] **7. Spend experience between scenarios.** Innsmouth has an Upgrade decks screen (`ui/Upgrade.tsx`, `data/upgrade.ts`) before the next
  scenario; Hemlock Vale saves `xp` but never lets you spend it. Same flow here, for every scenario that starts with
  whole decks, respecting `xpLocked` (a prelude's bonus waits until after the next scenario), keeping the campaign's
  story cards in the deck, and covering reinforcements' experience.
  Build it for The Drowned City's log (`ark.tdc`) in the same step or right after it, as 7b: `Upgrade` already takes a `book` (Innsmouth and Children of
  Blood). Waiting for it in both campaigns: the place Flare leaves when it is exiled (`ticShort`) and Lily Chen's further Disciplines.

## Part 1: Make the locations and table match

- [x] (2026-12-17) **1. The Vale's locations as art tiles.** The biggest difference. The four Vale preludes (Welcome to Hemlock
  Vale!, Dawn of the Second Day, Dawn of the Final Day, The Final Evening) still show shrunken full cards; Innsmouth and
  Traces show art tiles with the name underneath. Turn on `tiles` for them in `Map` (Table.tsx), and spread
  `VALE_LAYOUT` out to suit the new shape. Check that residents, clues, investigators and enemies don't cover the names,
  and that Morning / Evening sides show the right art. A hold still reads the full card.
- [ ] **2. Art tiles in Written in Rock and The Twisted Hollow from the start.** The mine's first act (five cards in a
  row) and the early woods (until the map has more than 3 rows) use full cards, then switch to tiles mid-game. Use tiles
  the whole way. Scraps, the lantern's glow, Dark tiles and the peek eye must still read well.
- [ ] **3. Room on the small maps.** The Silent Heath and The Longest Night already have tiles, but held upright they
  are small: names are cut off ("Pearl Estate…", "Atwood Farm…"), enemy chips cover the neighbouring name, and the
  farm's west Outer Fields starts off the edge. Fix names, chips and spacing in both modes. Include Hemlock House's and
  the rail maze's enemy stacks.
- [ ] **4. Check every connection against the cards.** Read the symbols at the bottom of the Vale's 8 locations (and
  their Morning / Evening sides) and Pearl Ridge's 3 off the pictures, and compare with `VALE_LINKS` and
  `heathConnected`. The campaign guide says surveys use adjacency *in addition to* connection icons, so check the icons
  in the mine, woods, house and farm too. Add the `PRINTED` and no-crossing tests that Elina Harper, Devil Reef and
  Traces have.
- [ ] **5. Atmosphere and markers.** Welcome to Hemlock Vale! and Written in Rock are the only scenarios with nothing
  moving behind the table: add a layer for each (sunlight and drifting pollen; mine dust and crystal glints), off under
  `prefers-reduced-motion`. Their day markers, and both Dawns', do nothing when tapped: tap should open something useful, as
  in Innsmouth (residents and relationships in the Vale, the scenario reference card in the mine).
- [ ] **6. The story screens, upright and sideways.** Go through The First Evening, The Second Evening, Reinforcements,
  every Hemlock intro and every Hemlock end screen in both modes. Known: upright, The Second Evening's lamps hang over
  its title and the Title Screen button. Match the windows, buttons and spacing of Innsmouth's interludes.

## Part 2: Finish the campaign

- [ ] **8. Fate of the Vale, act 1: The Abyss.** Replace the guide viewer + manual table with a real game (`isFate`,
  `g.fate`): setup from the log, the Mirror Nests and The Abyss, the Shattered Selves and Old Memories, the Cosmic
  Emissary, agenda 1, the encounter cards, chaos tokens. Until step 10 is done, keep the manual version as the one the
  title screen opens.
- [ ] **9. Fate of the Vale, acts 2 and 3: back in the Vale.** Lost Self, agendas 2–3, all four versions of act 3 chosen
  by the campaign log, and the codex (2–8, Σ, Ω) in both acts.
- [ ] **10. Fate of the Vale, the ending.** Every resolution, the campaign log, winning and losing. Connect it to The
  Final Evening and the title screen in place of the manual version; a finale in progress on the manual table must still
  open.
- [ ] **11. Fate of the Vale, look and sound.** Intro picture, its own ambience, atmosphere layer, marker, the Cosmic
  Emissary looming in, effects. It is the finale: it should be the most dramatic table in the game.
- [ ] **12. The Epilogue**, as parchment pages like Innsmouth's Beneath the Waves, with a summary of the whole campaign
  at the end.

## Part 3: The surveys that say "still being built"

- [ ] **13. The Lost Sister by day, rules.** Akwan, the Caverns deck and Dark locations, Helen, Theo, Gideon and William,
  the codex, three acts, every encounter card, the resolutions, any of the three days.
- [ ] **14. The Lost Sister, look and sound**, and start it from the "where will you survey" choices.
- [ ] **15. The Thing in the Depths by day, rules.** The 3×3 bog, sinkholes and locations flipping to Open Water, the
  Thing and its Tendrils, Judith and River, the codex, the resolutions, any of the three days.
- [ ] **16. The Thing in the Depths, look and sound**, and start it from the "where will you survey" choices.
- [ ] **17. Written in Rock on Days 2 and 3**: its setup, residents and codex changes by day, started with carried supplies.
- [ ] **18. Hemlock House on Days 1 and 3**: the other agenda, Gideon, Little Sylvie, Theo, Judith remodelling.
- [ ] **19. The Silent Heath on Days 1 and 2**: the other agenda, Leah's codex 2, Dr. Marquez.
- [ ] **20. Night surveys, part 1**: what The First and Second Evening hand over, then Written in Rock by night
  (Subterranean Beast, codex 2 and Θ) and Hemlock House by night (Bedroom start).
- [ ] **21. Night surveys, part 2**: The Silent Heath, The Lost Sister and The Thing in the Depths by night.

## Part 4: Rules still done by hand

- [ ] **22. Residents as real allies.** Residents you control can't soak damage or horror yet, and losing one should
  lower their Relationship where their card says so. Include Gideon's accessory slot and Helen's evade reaction.
- [ ] **23. The Silent Heath's guesses.** Check the cave positions against the campaign guide's diagram, let the player
  choose where a Lair goes, and check the Day Three cards in the encounter deck. *Kris: a photo of that page of the
  guide helps here.*
- [ ] **24. Small leftovers.** Day 1's act can't be flipped (The Brilliance), River's surge text in The Final Evening,
  and choosing the "empty location" there instead of a random one.

## Part 5: Last look

- [ ] **25. Play the whole campaign through**, prologue to epilogue, in both modes: every hand-off between scenarios, the
  log, the decks and the sounds, next to Innsmouth. Fix what is small, add a step here for anything big, and remove
  whatever the old guide viewers left behind.
