# Arklcg: to do (everything except Hemlock Vale)

Hemlock Vale has its own list: `HEMLOCK-TODO.md`, and so does The Drowned City: `DROWNED-TODO.md`. This one is for *The Innsmouth Conspiracy*, *Traces to Nowhere*,
*Children of Blood* and the player cards.

**Kris:** start a new chat and say **"Do the next step in ARKHAM-TODO.md"** (or "the next Hemlock step" for the other
list). One step per chat.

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

- [ ] **12. More player cards working on their own, part 1: investigator abilities.** Go through every investigator's
  reaction and ⚡ ability and automate the ones still done by hand.
  - Done 2026-12-24 (`HERO` in engine.ts, `hero.test.ts`), 28 investigator cards: Roland, "Skids", Agnes, Joe (12004), both Dexters, Daniela (08001), Zoey, Rex,
    Pete, Mark, Yorick, Leo, Ursula, both Carolyns, Rita, Tommy (06001), Trish (07003), Kymani's ⚡, Charlie Kane, Lucius, Harvey, Winifred, André,
    Marie (60451), Stella, Jenny (90084, the reaction). Tap your portrait for a ⚡ ability; one not automated opens "Do this by hand".
  - Done 2026-12-24 (12b, first half; `heroTests` in engine.ts), 7 more, 35 in all: Wendy (01505), Father Mateo (04004, with his own elder sign), Silas, Isabelle, Minh, Jim (90049),
    "Skids" (90008). Their card shows in the skill test window when it can be used ("Skids": tap the portrait). When several tokens came up, Wendy cancels the last one. Isabelle
    cannot pay with her last sanity. Wendy and Mateo answer skill tests only, not tokens revealed outside a test.
  - Done 2026-12-24 (12b, second half), 8 more, 43 in all: Sister Mary, Kōhaku, Father Mateo (90081), Zoey (90059), Wendy (90037), Jacqueline, both Agathas; and the elder sign of
    Rex (90078). Bless and curse tokens work in every scenario (in the bag, sealed on an enemy or investigator: `Game.seals`); for cards done by hand, "Bless / Curse in bag" in the tools.
    Guesses: a sealed bless token Mateo resolves goes back into the bag, not out of it; a cancelled token goes back into the bag after the test. Agatha knows only of her own elder
    sign and of cards done by hand whose text seals, cancels or ignores a token.
  - Left from 12b, for later steps: Rex (90078)'s own reaction (his clue or 2 curse tokens, the other instead) is an "instead" effect: do it with step 14. Darrell needs evidence on his
    Kodak, and the Kodak in play from the start: do him with step 13.
  - Done 2026-12-24 (12c, first half; `HERO_EXTRA` in engine.ts), 15 more, 58 in all. An additional action for one thing only: Daisy (01502, Tomes), Finn and Trish (12007, evade),
    Alessandra (parley), Miguel (events), Marie (05006, Spells while she has doom), Carson (gives an action to somebody at his location). Reactions: Daniela (12001), both Montereys, Kymani,
    Amina, Nathaniel, Michael, Marion (and her 1 hand slot fewer). Charlie Kane (09018) has his 3 more ally slots.
    Guesses (ArkhamDB's rulings could not be opened): an event with "Evade." or "Parley." can be played with that additional action; the additional action is used before the other three;
    Kymani always adds their intellect, and may then discard the enemy or not.
  - Done 2026-12-24 (12d, first half; `heroOwn` / `heroOwnStep` in engine.ts), 6 more, 64 in all: Vincent, Sefina, both Lolas (with Improvisation, Crisis of Identity, Leading Lady and the
    like, Samuel Blake), Tommy (60151), Daisy (90001); and Jenny's ⚡ (90084). Their elder signs too. `Investigator.beneath` (Sefina) and `.role` (Lola) are missing in older saved
    games: then Sefina is done by hand as before and Lola chooses a role at her next turn. Healing done by hand: tap Vincent's portrait to hand out On the Mend.
    Guesses: Vincent has one On the Mend for each investigator, and a copy committed to a test is not set aside until the test is over; Daisy may stop reading before every Tome is done.
    By hand still: The Painted World, the bonus of Leading Lady and the like. Sefina with a hand kept from a Hemlock Vale prelude has nothing beneath her (by hand).
  - Done 2026-12-24 (12e, George Barnaby), 65 in all: his setup (opening hand cards beneath him), hand size, a discarded card beneath him for a card, committing from beneath (the cards join
    the hand in the skill test window), his elder sign. An older saved game keeps a hand size of 8 until he chooses at his next turn. Guesses: 5 cards beneath him at most, and none discarded
    goes there when full; cards discarded together are one choice; with a hand kept from a prelude he sets up at his first turn.
  - Done 2026-12-24 (12f, Tony Morgan; `heroBounty`, `bountyWatch`, `bountyPaid` in engine.ts), 66 in all: Bounty Contracts (asked with the enemy's card for every enemy that enters play, not during
    setup: official ruling), his additional action to fight or engage an enemy with a bounty, bounties collected when he defeats it, both .38 Long Colts, Tony's Quarry, his elder sign. `Enemy.bounties` and
    `Game.met` are missing in older saved games: enemies already in play then get no bounties. Guesses: bounties are lost when somebody else defeats the enemy, and Bounty Contracts can hold more than 6;
    a weapon or event uses the additional action only if every enemy he could attack has a bounty, or he has no actions left (then only those can be chosen).
  - Done 2026-12-24 (12g, Bob Jenkins; `bobItems`, `heroDeal`, `heroShrewd` in engine.ts), 67 in all: his additional action plays an Item from his own hand (used first, by itself) or from another hand
    at his location (tap his portrait; the cost shared any way), his elder sign, Shrewd Dealings (1 less, anybody there may control the Item). An asset that leaves play goes to its owner's discard pile.
    Guesses: fast Items in other hands are not offered; Bob's cost reductions count for every Item he plays; the other player is not asked first (also not a friend on another device).
  - Done 2026-12-24 (12h, Kate Winthrop; `kateRoom`, `heroClue`, `heroFlux`, `heroAether` in engine.ts), 68 in all: her ⚡ (tap her portrait, in her turn), Flux Stabilizer (both sides), both Aetheric
    Currents, Failed Experiment, her elder sign, clues shown on assets. Older saved games: nothing changes until she places a clue. Guesses: Aetheric Current uses intellect whenever it is at
    least as high as the other skill; Yoth leaves an evaded weakness enemy in its owner's discard pile; Yuggoth cannot send an enemy to a place nothing connects to; clues on her assets also fall when she
    is defeated. Not offered: her ⚡ during a skill test or another investigator's turn.
  - Done 2026-12-24 (12i, elder signs; `SIGN_COUNT`, `signWins`, `signPlain` in engine.ts). "+1 for each": Roland (01501), Agnes (01504), Mark, Finn, Lucius, Jenny (98001), and Norman's X. Automatic
    success: Wendy (01505) with her Amulet in play, Kymani, Daniela (08001). Done by themselves after the test: Daisy (01502), "Skids" (01503), Joe (12004), Isabelle, Marie (60451), Harvey, André, Carson
    (his own test), Monterey (90062), Agnes (90017), Pete (Duke), and Zoey (02001, +1 damage). Guesses: an enemy-location (Hemlock House) counts as an enemy at its location; Agnes (90017) always
    takes her "may"; Daniela counts attacks of opportunity.
  - Done 2026-12-24 (12j, first part: Subject 5U-21; `devour`, `edible`, `realityAcid`, `heroFeed`, `heroHunger`, `heroSpit` in engine.ts), 69 in all: her ⚡ (tap her portrait, in her turn), the extra card
    and the devoured one in upkeep, Ravenous (both sides, +1 to each skill, the flips), Regurgitation, Reality Acid (its reference card, 89005, read on ArkhamDB), her elder sign. `Investigator.beneath` (beneath
    Ravenous) and `.eaten` (set aside); missing in older saved games, where she starts counting from nothing. Official FAQ: no permanents, only cards in play. Guesses: Regurgitation heals her, not
    others; a devoured treachery or enemy weakness that returns to a hand is resolved as if drawn. By hand: the enemy or treachery Reality Acid devours on an elder sign (it asks). Not modelled: -3
    (attached player cards), which reveals another token. Not offered: her ⚡ during a skill test or another investigator's turn.
  - Done 2026-12-24 (12j, second part: Roland, The Fed, 90024; `DIRECTIVE`, `regulated`, `count` in engine.ts, `isDirective` in decks.ts), 70 in all: decks take 3 different Directives (before, a second one made the
    deck illegal), his ⚡ (tap his portrait, in his turn or his skill test: `InPlay.down`), all five Directives with their regulations (counted in `used`), his elder sign. Tapping a Directive says how much of it is used up.
    A deck or saved game with fewer than 3 still works; Upgrade decks does not offer them. Guesses: being moved by the scenario or an enemy is never stopped but counts as a move, as does every move a card makes; an
    Ally cannot take damage or horror at all while Consult Experts binds him. By hand: the bonuses of his advanced .38 Special. Not offered: his ⚡ on another investigator's turn or test.
  - Done 2026-12-25 (12j, third part: Gloria Goldberg; `gloriaStep`, `sense`, `heroOrder` in engine.ts), 71 in all: her reaction, elder sign, cards beneath her (`Investigator.beneath`, encounter cards), Psychic Sensitivity
    (asked when a copy is drawn), Prophecy of the End (`ENC['11016']`, shuffled into the encounter deck at the start; three copies of both even if the deck lists one), who draws first in the mythos phase. Scrying (both levels)
    works by itself for everyone: `heroLook` is the step for any card that looks at the encounter deck. Older saved games: a Prophecy drawn from her own deck moves to the encounter deck. Guesses: only "look at" sets her off,
    not "search" or "reveal"; Scrying (3) counts only its own three cards for the horror; the order is hers for encounter cards only, not for the Enemy deck of The Longest Night.
  - Done 2026-12-25 (12j, fourth part: cards that look at a deck; `LOOKERS`, `heroAlyssa`, `heroFates`, `heroFatesToken` in engine.ts): Alyssa Graham and Parallel Fates (08066 and 60415), for everyone; Gloria answers them.
    `Look.next` names the step that follows the look. Doom on an asset now shows on the table. Guesses: when Gloria looked at 1 more, Alyssa may put either card on the bottom; Parallel Fates then counts the extra card as looked at too.
  - Done 2026-12-25 (12j, fifth part; `heroUnroll`, `heroScroll`, `heroDrawStep`, `heroWatch`, `heroWatchDeal`, `heroWatchDraw` in engine.ts): all three Scrolls of Secrets and First Watch, for everyone; Gloria answers them.
    `Look.bottom` looks at the bottom of the deck, `Look.with` is data for the step that follows. First Watch is offered (with the card) when encounter cards are about to be drawn, and only then. Guesses: an encounter card has
    no owner, so the Scroll cannot put it in a hand; a weakness put in a hand is resolved as if drawn; Scroll (05188) puts all the rest on the same end; with First Watch Gloria's extra card is never dealt on top of the
    others (one per investigator still in the game), and cards dealt are drawn in investigator order (hers if she is there).
  - Done 2026-12-25 (12j, sixth part: Gloria's replacements; `testCard`, `ruthCards`, `liber` in engine.ts), Gloria is finished: Ruth Westmacott (98020; her card in the skill test window, before the token, on anybody's
    test) and Liber Omnium Finium (98021). They get into a deck by importing it from ArkhamDB; the deck builder does not swap required cards. Guesses (no rulings on ArkhamDB): an investigation is not a test "on an encounter
    card"; Ruth may discard a Prophecy; an enemy Liber draws attacks its drawer wherever it spawned; surge ends the -2. Ruth finds the tested card by the test's name: a test named otherwise is not offered. Not modelled: the peril Liber gives.
  - Done 2026-12-25 (12j, starter decks; `COPIES` in decks.ts, `decks.test.ts`): new starter decks hold every copy of the signature cards that come in 2 or 3, and signature cards no longer take up places in the
    deck itself (both Lolas and Subject 5U-21 came out too small, and illegal). Vincent keeps none (the engine sets On the Mend aside), Mandy 1 (a deck of 30). Lily starts with a Discipline, Prescience of Fate (a guess: any
    of the four is allowed; swap it in the deck builder) and its one Burden of Destiny. Decks made before stay as they are and stay legal: a new starter deck has the new copies. More
    Disciplines: below.
  - Done 2026-12-26 (12j, seventh part: Lily Chen; `UNBROKEN`, `lilyWatch`, `heroDiscipline`, `heroBurden`, `heroUnbroken`, `heroRoundOver` in engine.ts), 72 in all: her Disciplines flip, the ➤ of Alignment of Spirit, Quiescence
    of Thought and Prescience of Fate, all four Broken sides after the round ends, Burden of Destiny, her elder sign. What happened this round is in `used` as `lily:…`, cleared at the very end of the round. Guesses: damage or horror
    put on her assets is not taken by her; Prescience of Fate is wasted, and stays Unbroken, with no test that turn; a Broken one flips back without asking.
  - Done 2026-12-26 (12j, eighth part: Lily's Balance of Body; `balanceActs`, `heroBalance` in engine.ts): up to 3 different fight or evade actions, chosen from the cards (the enemy for a basic action, her weapon, Spell or
    event for the rest), then it flips; Skip stops early. ArkhamDB's FAQ: each is an action she gains and spends, so an ability of 2 actions takes 1 of her own; the same ability on two copies of a card is not "different". It needs
    an enemy to fight or evade. A game saved with it in use by hand still flips it when her turn ends. Guess: events with "Fight" or "Evade" count. Not offered: fight or evade abilities printed on locations, acts and enemies.
  - Done 2026-12-27 (12j, ninth part: Lily's further Disciplines; `disciplineRoom`, `isDiscipline` in decks.ts, `ticEarned` in store.ts), Lily is finished: one more for every 15 experience earned, chosen as a card on Upgrade decks (Innsmouth,
    Children of Blood), free, with its Burden of Destiny. The log now keeps experience spent (`spent`); an older log counts at least what the deck is worth. In the deck builder tapping another Discipline swaps it, and each is named.
    Guesses: experience recorded for later counts as earned; experience paid for a blood token too. Not in Hemlock Vale and The Drowned City: they have no Upgrade decks yet.
  - Done 2026-12-27 (12j, tenth part: searches, and Mandy's reaction; `FINDS`, `findStep` = `heroFind` in engine.ts), for everyone: Research Librarian, University Archivist, "Viola" Case, Protective Vest (both), Prepared for the Worst,
    Right Tool for the Job, Arcane Initiate (both; its doom or horror on entering play is still by hand). A search card with the same wording is one line in `FINDS`. Mandy is asked first (3 more cards or 1 more target; the limit is shared with using her by hand).
    Among the searched cards: Occult Evidence, Astounding Revelation, Shocking Discovery (which also goes back into the deck when drawn) and Dead Ends work by themselves; Surprising Find waits in the hand, its must-commit and extra card by
    hand. Guesses: a secret goes only on an asset with secrets; the investigator who searches decides about Mandy; Shocking Discovery comes before Dead Ends.
  - Done 2026-12-27 (12j, eleventh part: Mandy's elder sign; `SIGN_FIND`, `afterTest`, `heroSigned` in engine.ts, `SkillTest.open`): the top 3 cards as soon as the token is known, one drawn or (with an icon for this test)
    committed, then the result. Her reaction and the Research cards count for it too. Guesses (no rulings looked up): a weakness she takes, and the encounter card of Shocking Discovery, wait until the test is over; taking
    nothing is allowed.
  - Done 2026-12-27 (12j, twelfth part: reactions that search; `after` in `FINDS`, `findReacts` in engine.ts), for everyone: Rabbit's Foot, Lucky Cigarette Case (as many cards as the test was failed or passed by), both Boxing
    Gloves. Asked with the card itself; Mandy counts. Also read by themselves now (`skillBonus` in cards.ts): the newer Guts, Perception, Overpower and Manual Dexterity (12090-12093, and those of the investigator decks, 2 cards
    by 2 or more) and both newer Deductions (60267, 60275). Guesses: these searches come once the test is quite over; the newest four draw for whoever takes the test, the others for their owner, as the old ones do.
  - Done 2026-12-27 (12j, thirteenth part: searches for any card; `near`, `sizes`, `weak` in `FINDS`, `findStart`, `heroFindWho`, `heroBook` in engine.ts), for everyone: Old Book of Lore (both; level 3 offers to play the card found),
    No Stone Unturned (both), Mr. "Rook", Mysterious Grimoire. Who searches is chosen by investigator card; Mandy counts. Guesses (no rulings looked up): with Rook and the Grimoire a weakness cannot be the card you choose, it only comes
    along, also when you take no card; Shocking Discovery and Dead Ends cancel that too; the one who searches decides about the book's secret; Rook and the Grimoire are not offered during a skill test.
  - Done 2026-12-28 (12j, fourteenth part: Eureka! and Calling in Favors; `wins`, `plays` in `FINDS`, `favorAllies`, `heroFavor` in engine.ts), for everyone; Mandy counts. Eureka! searches once the test is over, for whoever took it.
    Calling in Favors: the Ally to return, then an Ally played for its printed cost less; one you cannot pay for cannot be chosen. Guesses (no rulings looked up): it cannot be played without an Ally to return; you may play nothing;
    with Mandy's second card both Allies get the reduction; Allies that belong to a scenario cannot be returned.
  - Done 2026-12-28 (12j, fifteenth part: Captivating Discovery and "For my next trick..."; `clues`, `less` in `FINDS`, `TRICK` in engine.ts), for everyone; Mandy counts. Captivating Discovery: the first card taken places 1 clue, the
    second comes with it, 3 clues at most; with no clue the cards are only seen. "For my next trick..." plays the asset found for 2 less, and does not provoke. Guesses (no rulings looked up): you see the cards before you decide
    about clues; with Mandy's 1 more target you get 1 more card in all, only once a clue is placed; an asset you cannot pay for cannot be chosen, and you may play nothing.
  - Done 2026-12-28 (12j, sixteenth part: Word of Command and Lucid Dreaming; `NAMERS`, `namable`, `heroName`, `Find.only` in engine.ts), for everyone; Mandy counts (a second copy). The Spells of your deck, or the cards in your hand
    and play area, are shown first; then a copy of the one chosen comes from the whole deck. Guesses (no rulings looked up): cards with the same name are copies whatever their level; only Spells still in the deck can be named; cards in
    your threat area cannot be chosen.
  - Done 2026-12-28 (12j, seventeenth part: searches that are not a card of your own; `Place`, `placeFind`, `Find.place` in engine.ts): `valeSearch` (Hemlock Chapel, Vale Schoolhouse, the codex entries, Tad's General Store), Elina Harper's
    First National Grocery, Miskatonic University (One Last Job), Water Street (River of Blood) and Monterey (90062) now run in `heroFind`: every card seen is shown, and Mandy and the Research cards count. Choices left open in older saved
    games still end the old way. Guesses (no rulings looked up): with Mandy's 1 more target at Tad's or with Monterey both cards are played for the same reduction; with her 3 more cards Monterey's reduction stays the shroud; a
    weakness with a fitting Trait may be taken, but not played.
  - Done 2026-12-29 (12j, eighteenth part: Whitton Greene, both; `after: 'reveal'` in `FINDS`, `findRevealed`, `whittonSkill` in engine.ts), for everyone; Mandy counts. Asked with her card after her owner reveals a location (moving there, codex Theta)
    or draws a card that puts one into play (a Hideout, a Lair, a Traces Witness); her skills count while a Tome or Relic asset is in play. By hand, with her own button (it runs the search): locations revealed or put into play by an act or agenda, or
    by the Mine Cart, where it is not known who did it. Guesses (no rulings looked up): what the location itself does comes first; a location put into play by a card you draw counts as put into play by you.
  - Done 2026-12-29 (12j, nineteenth part: Backpack, both; `packs` in `FINDS`, `Investigator.packs`, `packed`, `inReach`, `packWatch` in engine.ts), for everyone; Mandy counts (a fourth card). What is in it lies at the end of your hand, marked
    "Backpack", and is played from there; it cannot be committed and does not count for the hand size. One that is empty is discarded, also when you do not search; one that leaves play takes its cards to the discard pile. One already in play in an older
    saved game stays as it was. Guesses (no rulings looked up): the cards stay yours when somebody else gets the Backpack; reactions that play a card from your hand offer only the hand (the Forged Permit offers both).
  - Done 2026-12-29 (12j, twentieth part: Flare; `heroFlare`, `heroPut`, `exile`, `puts` in `FINDS`, `Find.deck`, `assetEnters` in engine.ts, `ticShort` in store.ts), for everyone; Mandy counts (a second Ally). One choice: the enemy to fight, or the investigator whose
    deck is searched, anywhere. The Ally found is put into play at no cost and stays its owner's card. `exile` takes the card out of `Investigator.start`, so out of the deck in every campaign log; Upgrade decks then opens also without experience, and a
    level 0 card fills the place for free. Guesses (no rulings looked up): the search provokes attacks of opportunity, the fight does not; Flare is exiled also when its player is defeated on the way or takes nothing; in another investigator's
    deck Research cards, Shocking Discovery and Dead Ends do nothing. Not in Hemlock Vale and The Drowned City: with no Upgrade decks there, the deck stays a card short. Other cards that say "exile" are still by hand (use `exile`).
  - Done 2026-12-30 (12j, twenty-first part: searches of the encounter deck; `HUNTS`, `huntStep`, `huntSpawn` in engine.ts), for everyone; Mandy counts (3 more cards, or 1 more enemy): Stalk Prey, Paint the Town Red, Kicking the Hornet's Nest and
    "Where's the party?". The first two draw the enemy (it spawns where its card and the scenario say), the others put it engaged with you. Events that begin with "Parley." no longer provoke attacks of opportunity. Guesses (no rulings looked up): you may take
    no enemy, and then nothing after it happens; the deck is shuffled before the enemy comes; with Mandy's second enemy both count for resources and cards, the clue, card and move come once; Gloria does not answer these searches. In The Longest Night the
    encounter deck holds no enemies (they have their own deck), so nothing is found there.
  - Done 2026-12-30 (12j, twenty-second part: On the Hunt, both; `ON_HUNT`, `drawOrHunt`, `heroHuntPlay`, `huntsFall` in engine.ts, `must` in `HUNTS`), for everyone; Mandy counts. Asked with the card whenever an investigator is about to draw an encounter card
    in the mythos phase, a surge too, and only then. Elite enemies count. Level 0 without an enemy: the top card is drawn. Level 3 stays on the enemy (`Game.hunts`, "Hunt" on its picture; missing in older saved games): 3 resources by themselves when its owner
    defeats it. ArkhamDB's FAQ: a card dealt by First Watch cannot be avoided with it, so there it is not offered. Guesses: an enemy that is found has to be taken; with Mandy's second enemy level 3 goes on the first one chosen. In The Longest Night
    the encounter deck holds no enemies: level 0 then draws the top card, level 3 finds nothing.
  - Left, 12j (the rest, one or two per chat), in this order: Mandy, third part, what is left (Otherworld Codex, 06158; then the Research cards for searches of your deck still by hand), Pete (90046: cards attached to locations and enemies are not modelled yet; do that first), Hank and his two Resolute sides
    and Diana (both better with step 14). Also: Ursula and Daniela (12001) offer only the basic action, not an
    Investigate or Fight ability on a card; the two Carolyns see healing done by card effects the engine runs, not healing done by hand.
  - Left, 12k: elder signs with a choice, still by hand (only their number counts): Daniela (12001), Trish (both), Dexter (both), Rex (02002), Minh, Akachi, Yorick, Leo, Ursula, Finn's clue, Calvin, both Carolyns,
    Joe (05002), Preston, Diana, Rita, Marie (05006), Tommy (06001), Luke, Patrice, Amanda, Silas, Norman's swap, Monterey (08007), Carson on another's test, Amina, Darrell, Charlie, Wilson,
    Alessandra, Hank, Marion, Michael, Nathaniel, Winifred, Stella, Miguel, "Skids" (90008), Pete (90046), Jim (90049). Several per chat.
- [ ] **13. Part 2: reactions with triggers** ("after you…", "when…") on assets and events.
- [ ] **14. Part 3: "instead" effects** (cancel, replace, redirect damage and horror).

## Part 5: Playing with a friend

Background: `docs/friend.md`.

- [x] (2026-12-24) **15. Play with a friend on another device.** Invite by link, QR code or code; they bring an investigator and a deck; each plays
  their own investigators; both sides reconnect by themselves.
- [ ] **16. The friend between scenarios.** They read the interludes and epilogues along with the host, and spend their own
  investigator's experience and build their own replacement on their device.
