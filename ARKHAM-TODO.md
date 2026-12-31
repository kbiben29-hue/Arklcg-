# Arklcg: to do (everything except Hemlock Vale)

Hemlock Vale has its own list: `HEMLOCK-TODO.md`, and so does The Drowned City: `DROWNED-TODO.md`. This one is for *The Innsmouth Conspiracy*, *Traces to Nowhere*,
*Children of Blood* and the player cards.

**Kris:** start a new chat and say **"Do the next step in ARKHAM-TODO.md"** (or "the next Hemlock step" for the other
list). One step per chat.

**Order over all lists** (Kris, 2026-12-30): Part 4 here (13a to 13f), then step 16 (Part 5), then `HEMLOCK-TODO.md`, then `DROWNED-TODO.md`.

**Claude:** do only the first unticked step (or the one Kris names), then stop.

1. Read the step, "Next steps" and the "Checklist for a new scenario" in CLAUDE.md, and the campaign's file in `docs/`. Devil Reef, Horror in High Gear and
   Traces to Nowhere are the models to match.
2. Look at it before and after at 932×430 and 430×932, early and late in the scenario.
3. Games already saved must still load. Rules changes get a test. Run `npx tsc --noEmit -p .`, `npm test`, `npm run build`.
4. In the same commit: change `[ ]` to `[x]` here with the date, and update the notes (`docs/`, CLAUDE.md) and README.md if they changed.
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
  are in `docs/innsmouth.md`.
- [x] (2026-12-22) **9. Play Innsmouth through**, start to finish, in both modes: every hand-off between scenarios, the log, the
  decks, experience and the sounds. Two whole campaigns in the browser (sideways and won, upright and lost with a replacement
  investigator). Fixed: The Syzygy crashed when opened from Elina Harper's end screen; tapping a card to choose who takes Elina
  Harper opened the card instead; the way on was hidden below long end screens held sideways; "Play again" on a lost scenario began a new
  campaign; falling to an attack while giving keys away froze the game; The Pit's experience was locked until The Syzygy; starter decks held other investigators' own cards; weakness enemies still in play went missing
  from the decks in the log (or moved to whoever defeated them); the Fishing Vessel covered the act's name. Not played by
  hand: the relics of Devil Reef on their way through Interlude III, A Light in the Fog and Interlude IV (rules tests only).
- [x] (2026-12-23) **9b. Spending experience.** The "Upgrade decks" screen (`ui/Upgrade.tsx`, rules in `data/upgrade.ts`), from the title
  screen, The Pit's end, The Syzygy, Beneath the Waves, Horror in High Gear's end and Hidden Truths. Decks are saved in `ark.tic` and every
  Innsmouth scenario starts from them; a replacement's deck can be changed for free until its first scenario. Not built: cards
  that change prices (Arcane Research, Down the Rabbit Hole, Adaptable…), Myriad and customizable cards (not in the pool at all).

## Part 2: Traces to Nowhere

- [x] (2026-12-23) **10. Check Traces to Nowhere's guesses.** Every card picture, the campaign guide and the rules read against the
  code. The codex, culprit order, connections, bonus XP, cab, Heavy Rain and the Abductor's arrival were right; Witnesses and Suspects
  rightly don't soak damage. Corrected: ties and searches are now your choice, The Cleaner's doom, the Abductor (only a successful
  fight or evade sends it away), doom at the interlude, Historical Society, blackjack, Bruiser, The Mystery Deepens, Aziza Steer's healing,
  Ethereal Perch's victory point, abducted cards can be looked at. The list, and the points nobody has ruled on, are in `docs/traces-to-nowhere.md`.

## Part 3: Children of Blood

- [x] (2026-12-23) **11. Children of Blood, plan.** Every card and the whole guide are in `src/data/cob.json` (`npm run data`), the home
  screen has a fifth card that opens the campaign guide (`CAMPAIGNS.cob.soon`), and the steps are below. What was read off the
  cards and what the data file leaves out (map diagrams, connections, difficulty versions) is in `docs/children-of-blood.md`.

The campaign: Prologue → I River of Blood → II New Horizons → Interlude, Friends in Low Places → III Blood Money → Epilogue.

- [x] (2026-12-23) **11a. Blood tokens, the campaign log and the Prologue.** The parts every scenario needs, with tests: the `blood` token (−1, reveal
  another; on a failed test one is sealed on you; 3 on an investigator, 12 in all; its picture, shown on the investigator),
  sealing and releasing, the keywords Predator and Doomed, The Blood Blight (13118) in a deck. `ark.cob` (`CobLog`, like
  `ark.tic`): investigators, decks, story assets, experience, trauma, notes, `flags`, `step`, added and removed tokens. The
  Prologue as parchment pages, 5 experience each on Hard and Expert, Upgrade decks, replacement investigators. Drop `soon`.
- [x] (2026-12-23) **11b. River of Blood, rules.** The dawn or dusk map by difficulty, the three Julia Sterns, cards facedown beneath the Lairs, day and night
  agendas (she hides and heals by day, hunts civilians by night), snares, burning the warehouse and cleansing the alley, the sacrificial
  dagger, every encounter card, all resolutions (spare or kill her, experience for removing a blood token, Detective Reynolds).
- [x] (2026-12-23) **11c. River of Blood, look and sound.** The Waterfront turning from daylight to night and back with the agenda: river water, gulls and
  carts by day; by night footsteps, a scream far off, the moon on the Miskatonic. Both modes.
- [x] (2026-12-23) **11d. New Horizons, rules.** By day or after dark (the players choose): two maps, two agenda decks, Javier Rivera or the Night
  Watchman. The caverns below, the chambers, Zburamoarte in three versions, every encounter card, all resolutions.
- [x] (2026-12-23) **11e. New Horizons, look and sound.** The meat packing plant: hooks and chains, machines by day, a flashlight in the dark at night; then
  the caves and a slow zoom on Zburamoarte, feeding. Both modes.
- [x] (2026-12-23) **11f. Friends in Low Places and Blood Money, rules.** The interlude as story pages (Charlie Kane's choice; what 12 blood tokens
  do). The party: talking to the guests (Codex A by chaos token, tokens sealed on enemies) and Priscilla Thomas (Codex B), Howard Wilkes
  and Julia Stern by difficulty and by the log, civilians and cultists turning, the balcony, every encounter card, all resolutions.
- [x] (2026-12-23) **11g. Blood Money, look and sound, and the Epilogue.** The penthouse: a jazz band, glasses, laughter; then the blood moon, and the music
  stops. The Epilogue as parchment pages with a summary of the campaign, then the title screen.
- [x] (2026-12-24) **11h. The reward, and playing it through.** Chosen of Zburamoarte as a reward for decks in the other campaigns (its blood tokens
  work there too). Then the whole campaign start to finish, in both modes, by day and by night. Fix what is small, add a step here for anything big.

## Part 4: Player cards

Background: `docs/player-cards.md` (search it, don't read it all). Planned again on 2026-12-30: about 990 of 1,170 different cards then still
had a part done by hand (a rough count from the card text), so each step below covers a **kind of card**, common cards first. Teach
`cards.ts` the wording, so that one rule runs many cards, before scripting a single card. A step is finished when the common cards named in it and the
wordings that many cards share work; rare one-off cards stay by hand and don't hold it up. At most three chats per step.

- [x] (2026-12-30) **12. Investigator abilities.** 72 investigators, many of their signature cards, and the cards that search or look at a deck. What
  was left over is under "Someday" in `docs/player-cards.md`; it is not part of the order any more.
- [x] (2026-12-30) **13a, first part. The wordings most fight, investigate and evade cards share.** Another skill, less shroud or evade, +damage (also "by 2 or
  more"), additional clues, "Fight ([combat])", a revealed symbol that costs damage or horror, "you may exhaust / discard it to deal +1 damage". Shrivelling,
  Flashlight, Machete, Broken Bottle and Roland's .38 Special run whole. Notes at the end of "Done" in `docs/player-cards.md`.
- [x] (2026-12-30) **13a, second part. More fight, investigate and evade wordings.** "This attack deals +1 damage" after a sentence the engine can't read, "if the
  targeted enemy is exhausted, …", "add your [willpower] value to your skill value", "+X", a choice of skills ("[combat] or [agility]", "Fight/Evade"),
  "you may move to a connecting location", "return it to your hand at the end of your turn", symbols that end your turn or make you discard (Rite of Seeking, Mists of R'lyeh).
  Rarer wordings of single cards stay by hand (list at the end of "Done" in `docs/player-cards.md`).
- [ ] **13b. Staple events.** Offered with the card at the right moment: "Play when you would fail" (Lucky!), "Play after you defeat an enemy" (Evidence!),
  "Play only during your turn" (Elusive), and plain ones like Drawn to the Flame, Sneak Attack, Dynamite Blast, Working a Hunch.
- [ ] **13c. Cancel, ignore and "instead"** (about 90): attacks (Dodge), treacheries (both Wards of Protection), chaos tokens, damage and horror. One
  general way to ask with the card before the thing happens.
- [ ] **13d. Reactions on assets** ("after you…", "when…"): Guard Dog and the other Allies, "after you succeed by 2 or more", "after you defeat an
  enemy", and ⚡ abilities like Beat Cop's.
- [ ] **13e. Skill cards** (about 95 by hand): "if this test is successful…" and "by 2 or more" in all the common wordings.
- [ ] **13f. Starter decks without hand work.** About 29% of the cards in a starter deck had a part done by hand. Count again over all investigators
  (`starterDeck`, `autoScore` in decks.ts) and do the most frequent ones left. `autoScore` must know the cards engine.ts scripts.

## Part 5: Playing with a friend

Background: `docs/friend.md`.

- [x] (2026-12-24) **15. Play with a friend on another device.** Invite by link, QR code or code; they bring an investigator and a deck; each plays
  their own investigators; both sides reconnect by themselves.
- [ ] **16. The friend between scenarios.** They read the interludes and epilogues along with the host, and spend their own
  investigator's experience and build their own replacement on their device.
