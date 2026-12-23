# Arklcg: to do (everything except Hemlock Vale)

Hemlock Vale has its own list: `HEMLOCK-TODO.md`, and so does The Drowned City: `DROWNED-TODO.md`. This one is for *The Innsmouth Conspiracy*, *Traces to Nowhere*,
*Children of Blood* and the player cards.

**Kris:** start a new chat and say **"Do the next step in ARKHAM-TODO.md"** (or "the next Hemlock step" for the other
list). One step per chat.

**Claude:** do only the first unticked step (or the one Kris names), then stop.

1. Read the step, "Next steps" and the "Checklist for a new scenario" in CLAUDE.md. Devil Reef, Horror in High Gear and
   Traces to Nowhere are the models to match.
2. Look at it before and after at 932×430 and 430×932, early and late in the scenario.
3. Games already saved must still load. Rules changes get a test. Run `npx tsc --noEmit -p .`, `npm test`, `npm run build`.
4. In the same commit: change `[ ]` to `[x]` here with the date, and update CLAUDE.md and README.md if they changed.
   If part of the step is left over, don't tick it: write what is left under it.
5. Push to main (it publishes), then give Kris the play link and the name of the next step.

## Part 1: Finish The Innsmouth Conspiracy

- [x] (2026-12-21) **1. Replacement investigators.** When an investigator is killed or driven insane, let the player pick a new one
  and build their deck, as Hemlock Vale does (`needsReinforcements` / `reinforce` in store.ts, `ui/Reinforce.tsx`).
  `ark.tic` needs to track it. Include the trauma and experience the campaign guide gives a replacement. The Innsmouth
  guide gives none, so the standard rule: no trauma, no experience, none of the old investigator's story assets.
- [x] (2026-12-21) **2. A Light in the Fog, rules.** Scenario VI: setup from the log (`*_brought_to_the_lighthouse`,
  `reached_falcon_point_before_sunrise` / `_after_sunrise`), the lighthouse and its locations, floods, keys, every
  encounter card, acts, agendas and resolutions written to `ark.tic`.
- [x] (2026-12-21) **3. A Light in the Fog, look and sound.** Intro picture, ambience (foghorn, waves, the lighthouse beam sweeping
  over the table), atmosphere layer, marker, effects. Both modes.
- [x] (2026-12-21) **4. The Lair of Dagon, rules.** Scenario VII: setup from the log, the lair's locations, the Order's cultists and
  Dagon's servants, every encounter card, acts, agendas and resolutions.
- [x] (2026-12-21) **5. The Lair of Dagon, look and sound.** Chanting, dripping stone, a slow zoom on the big monsters. Both modes.
- [x] (2026-12-22) **6. Interlude IV and Into the Maelstrom, rules.** First Interlude IV, Hidden Truths (the log's step after The Lair
  of Dagon is `hidden_truths`; its branches are in arkham-cards-data's `campaigns/tic/hidden_truths.json`): the guardian,
  the story assets, Thomas Dawson leaves, all unspent experience becomes spendable. Then Scenario VIII, the finale: setup from the whole campaign log (memories,
  teachings, story assets, flags), Y'ha-nthlei's locations, Dagon and Hydra, every encounter card, acts, agendas,
  every resolution.
- [x] (2026-12-22) **7. Into the Maelstrom, look and sound, and the ending.** The whirlpool about the Gateway, the drowned city with Hydra
  and Dagon's eyes, the sun and moon closing as the agenda advances, its own ambiences and effects. The Epilogue
  (Flashback XV when all 14 memories are recovered), a summary of the whole campaign for every ending, then the title screen.
- [x] (2026-12-22) **8. Check Innsmouth's guesses against the real cards.** Looked up on the card pictures, in the campaign guide, the
  rules and the FAQ. Corrected: the Waveworn Idol outside your own turn, giving keys away in every scenario that has them, Thomas
  Dawson's ally slot in Devil Reef, card moves and the swim cost, Joe Sargent leaving play, "any empty location" in Elina Harper,
  hunters and the Holding Cells, a Hatchling's lost action after your turn. The rulings, and the few points nobody has ruled on,
  are in CLAUDE.md "Next steps".
- [x] (2026-12-22) **9. Play Innsmouth through**, start to finish, in both modes: every hand-off between scenarios, the log, the
  decks, experience and the sounds. Two whole campaigns in the browser (sideways and won, upright and lost with a replacement
  investigator). Fixed: The Syzygy crashed when opened from Elina Harper's end screen; tapping a card to choose who takes Elina
  Harper opened the card instead; the way on was hidden below long end screens held sideways; "Play again" on a lost scenario began a new
  campaign; falling to an attack while giving keys away froze the game; The Pit's experience was locked until The Syzygy; starter decks held other investigators' own cards; weakness enemies still in play went missing
  from the decks in the log (or moved to whoever defeated them); the Fishing Vessel covered the act's name. Not played by
  hand: the relics of Devil Reef on their way through Interlude III, A Light in the Fog and Interlude IV (rules tests only).
- [ ] **9b. Spending experience.** The log counts it (`spendable`) but the deck builder can't spend it: it always says "0 XP
  remaining" and refuses cards above level 0. An "Upgrade decks" way in from the title screen and from each end screen / interlude that
  frees experience: buy and swap cards (upgrading costs the difference, at least 1 per card), take it off `spendable`, and save
  the deck in `ark.tic` itself. Until then the start functions in App.tsx use whatever deck the current party has for an
  investigator of the same code, even one built for another campaign, and a replacement's deck can't be edited.

## Part 2: Traces to Nowhere

- [ ] **10. Check Traces to Nowhere's guesses.** The codex conditions, the culprit order, story assets as real allies
  that soak damage, the locked-unique UI, the bonus XP split, cab abilities, Heavy Rain's clue cap, when the Abductor
  comes out. Check the card art too (it was built while ArkhamDB and arkham.build were blocked). List in CLAUDE.md.

## Part 3: Children of Blood

- [ ] **11. Children of Blood, plan.** Gather the card data and the campaign guide (`npm run data` sources, or a brief
  from Kris), add it to `CAMPAIGNS` on the home screen, and write its own steps here, one scenario's rules and one
  scenario's look and sound per step, like Part 1.

## Part 4: Player cards

- [ ] **12. More player cards working on their own, part 1: investigator abilities.** Go through every investigator's
  reaction and ⚡ ability and automate the ones still done by hand.
- [ ] **13. Part 2: reactions with triggers** ("after you…", "when…") on assets and events.
- [ ] **14. Part 3: "instead" effects** (cancel, replace, redirect damage and horror).
