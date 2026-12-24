# The Feast of Hemlock Vale: campaign notes

Moved from CLAUDE.md, word for word. "The very last section" of engine.ts was true when each note was written: search for the function named.
Each scenario's rules in the engine: `hemlock-scenarios.md`. What to do next: `HEMLOCK-TODO.md`.

## Campaign log and the way from scenario to scenario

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

## Story assets, card art, tables and sound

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


## Known gaps and guesses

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
