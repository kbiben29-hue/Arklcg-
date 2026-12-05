# Arkham Horror LCG — The Innsmouth Conspiracy

An unofficial browser table for **Arkham Horror: The Card Game**: the whole *Innsmouth Conspiracy* campaign.
Play it at **https://kbiben29-hue.github.io/Arklcg-/** (iPhone, iPad or computer; turn your phone sideways).

## What's in it

- **Investigator Selection**: every investigator (parallel versions too), 1–4 on one device, a lead, and a difficulty.
- **Deck builder**: class, level and cost filters, the legal card pool, your deck as cards with type tabs, the
  investigator's deckbuilding rules (other-class limits, restrictions), XP, deck size and weaknesses, save/load,
  history, deck stats and **import from ArkhamDB**. Every investigator starts with a legal starter deck.
- **The whole campaign**: the prologue, all eight scenarios, the four interludes and the epilogue, run from the
  Campaign Guide. The campaign log (memories, suspects and hideouts, campaign notes), the chaos bag, experience held
  back and spent, trauma, story cards earned and every branch of the story carry from one scenario to the next.
  - I. The Pit of Despair — the cave grid, Tidal Tunnels, floods, keys, the depths and The Amalgam, flashbacks.
  - II. The Vanishing of Elina Harper — the Leads deck, parleying with the six suspects, hideouts, the accusation.
  - III. In Too Deep — flooded Innsmouth with 24 barriers between the streets, parleys that remove them.
  - IV. Devil Reef — the Fishing Vessel, the islands and their Tidal Tunnels, the Unfathomable Depths and the relics.
  - V. Horror in High Gear — two cars, running or stopped, the Road deck, forks and the long way around.
  - VI. A Light in the Fog — the lighthouse rows, Oceiros Marsh, being captured, the Holding Cells.
  - VII. The Lair of Dagon — curse and bless tokens, spending keys, the ritual and Dagon stirring.
  - VIII. Into the Maelstrom — the city of Y'ha-nthlei, the sanctums, Dagon and Hydra, three ways to win.
- **Play a single scenario** from the title screen, too.
- **Spending experience** between scenarios in the deck builder (a card costs its level, at least 1; upgrades cost the
  difference).
- **The table**: investigator panel, actions, hand (tap a card to play it, hold any card to read it), your assets and
  threat area, enemies on locations, deck and discard piles, chaos bag, phase track and log.
- **Skill tests**: commit cards from your hand, use boost abilities, tap the chaos bag, then see the token, the final
  skill against the difficulty, and SUCCESS or FAILURE.
- Player cards: common text (fights, investigates, evades, resources, draws, clues, healing, skill boosts, uses,
  allies soaking damage) runs by itself; anything else opens a "Do this by hand" window with tools.
- Menu: undo, tools, scenario rules, save and quit. The game saves itself in the browser.

## Running it

```bash
npm install
npm run dev     # http://localhost:5173
npm test        # rules tests (the bot plays whole games)
npm run build
```

## Card data

`src/data/player.json`, `src/data/tic.json` and `src/data/guide.json` (the Campaign Guide's step graph) are built from
[arkhamdb-json-data](https://github.com/Kamalisk/arkhamdb-json-data) and
[arkham-cards-data](https://github.com/zzorba/arkham-cards-data) (campaign guide text):

```bash
git clone --depth 1 https://github.com/Kamalisk/arkhamdb-json-data ../arkhamdb-json-data
git clone --depth 1 https://github.com/zzorba/arkham-cards-data ../arkham-cards-data
npm run data
```

The *Fetch cards* workflow does this every Monday. Card pictures load from ArkhamDB. Icons and token faces are cropped from Fantasy Flight Games' [Learn to Play guide](https://hallofheroeslcg.com/wp-content/uploads/2020/07/arkhamhorrorlcglearntoplay.pdf#page=16), the [Innsmouth campaign guide](https://hallofarkham.com/wp-content/uploads/2021/02/innsmouthtolightinthefog-compressed.pdf#page=2), and the [Gamegenic chaos token product photo](https://cdn1.philibertnet.com/845647/arkham-horror-the-card-game-chaos-tokens-and-token-bag-4251715421345.jpg).

Arkham Horror: The Card Game is © Fantasy Flight Games. This is a fan project for people who own the game.
