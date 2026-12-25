# Playing with a friend on another device

Built December 24, 2026. Two people, two devices, one table. PeerJS (WebRTC): its public broker introduces the two
browsers, then the game goes straight between them. No server of ours, no accounts.

## How it works

- **The inviting device runs the game.** After every change it sends the whole game (`packGame`: without `undoAction`,
  only that there is one). The friend's device shows it with the same `Table` and sends intents back; the host checks them
  (`mayAct`, and `seq`: a move made on a table that has changed since is dropped, so two taps on Continue count once).
- Whose move: `src/net/seats.ts` (`moveOwner`). A prompt belongs to its `inv`; a card is committed by its holder; notices,
  `pickInv`, undo and the by-hand tools belong to both. A new kind of prompt or intent that isn't its `inv`'s goes here.
- `src/net/transport.ts`: `host` / `join`, heartbeat (4 s, silent for 14 s = gone), reconnecting for as long as the page is
  open (phones cut the line in the background; sending the invite does it too). `src/net/useFriend.ts`: the host's hook,
  the messages, `NET_VERSION` (raise it when they change), screen wake lock.
- `src/ui/Friend.tsx`: the window (QR, link, code, who plays whom), the pill on the table (`SeatChip`), the friend's end
  screen. `src/ui/Guest.tsx`: everything on the friend's device; `main.tsx` shows it for `?join=CODE`.
- Saved: `ark.net` (host: open or not, code, the friend's investigators by code), `ark.guest` and `ark.who` (friend). The
  friend's device never writes a campaign log: `EndScreen` records it, so it is only on the host (`GuestEnd` there).
- The friend brings investigators with decks (`bring`): saved on the host as decks `friend-<code>` and party members with
  `friend: true`, so the next new campaign has them in its log. In a game already going the host picks who is the friend's.
- `g.seed` moves on with every shuffle: it doesn't tell one game from another. `table` in the message does.
- While the friend is away the host may play for them.

## Trying it out

`npx peerjs --port 9000 --host 127.0.0.1 --path /` and `npm run dev`, then `http://localhost:5173/?broker=9000` in two browsers (development
builds only). Tests: `src/net/seats.test.ts`.

## Known gaps

- Stories and choices between scenarios, reinforcements and spending experience are on the host's device only; the friend waits.
- One friend. A strict network (some offices, hotels) can block direct connections.
