# MergeBoard

An offline-first collaborative whiteboard. Two or more people can draw sticky notes and freehand
strokes on **separate devices, completely offline, at the same time** — and when both come back
online, their boards merge automatically. No conflicts, no lost work, no server deciding whose
edit "wins."

## The problem this solves

Most apps that advertise offline support just delay a server call — you're editing a local cache,
and the moment two people's caches disagree, something has to lose. The typical answer is
**last-write-wins**: whichever device's sync request reaches the server second silently overwrites
the other's changes. If you moved a sticky note and I retyped its text while we were both offline,
one of us loses that edit and never finds out.

MergeBoard doesn't do that. Every edit — move a note, retype its text, draw a stroke — is stored as
a small, independent operation rather than "here's the new document." Two boards that diverged
completely offline can always be recombined by merging their operation histories, and that merge is
guaranteed to produce the _same_ result on every device, regardless of the order operations arrive
in. That guarantee comes from the data structure the board is built on: a
**CRDT** (Conflict-free Replicated Data Type), specifically [Yjs](https://github.com/yjs/yjs).

The clearest way to see it is the demo this project is built around: put two phones in airplane
mode, move a note on one and rename it on the other, then reconnect both. Watch the board on each
phone end up with _both_ edits present — not one overwriting the other.

## Architecture

```
Device A (offline)                    Device B (offline)
  local Yjs doc                          local Yjs doc
  edits -> binary update log             edits -> binary update log
  persisted to SQLite                    persisted to SQLite
        |                                       |
        |         both come online              |
        v                                       v
        -----------> WebSocket relay <-----------
                  (forwards binary frames
                   to every peer in the
                   room — nothing else)
        |                                       |
        v                                       v
  Y.applyUpdate() merges                Y.applyUpdate() merges
  incoming ops into local doc           incoming ops into local doc
        |                                       |
        v                                       v
     Both boards now identical — no manual conflict resolution, no server-side merge
```

The relay (`server/relay.ts`) is deliberately dumb: a room is just a `Set<WebSocket>`, and its only
job is forwarding a binary frame to every other socket in that room. It never inspects, stores, or
reacts to what's inside a frame. All the merge intelligence — deciding what a peer is missing,
reconciling concurrent edits, resolving field-level conflicts — happens client-side
(`lib/relay-client.ts`), using Yjs and the same `y-protocols` sync handshake
(`SyncStep1` / `SyncStep2` / `Update`) that `y-websocket` popularized. The moment a relay starts
understanding _what_ it's forwarding, it's stopped being a relay and become a fragile, stateful
conflict resolver — exactly the failure mode this architecture exists to avoid.

### Data model

The whole board is one Yjs `Doc`, containing:

- **`notes`** — a `Y.Map` of sticky notes keyed by UUID. Each note is _itself_ a `Y.Map`, with
  `x`, `y`, `text`, `color`, `rotation`, `authorId`, and `updatedAt` as separate keys.
- **`strokes`** — a `Y.Array` of freehand strokes: `{ id, points, color, width, authorId }`. Strokes
  are append-only and never mutated after creation, so they don't need the same per-field nesting.

The per-field nesting on notes is the mechanism that makes the whole demo work. If a note were
stored as one JSON blob, two people editing _different_ fields of the same note (one moves it, one
renames it) would still conflict at the string level — whoever's write lands second would silently
clobber the other's field. Structuring it as a `Y.Map` with separate keys lets Yjs merge `x`/`y` and
`text` independently. See the comment on `BoardRoom.updateNoteField` in `lib/doc.ts` for the exact
mechanics.

## Tech stack

| Layer             | Choice                                                                                     | Why                                                                                                                                         |
| ----------------- | ------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------- |
| Framework         | Expo SDK 57, React Native 0.86, New Architecture                                           | Current Expo baseline; New Architecture is mandatory as of SDK 55+                                                                          |
| Navigation        | Expo Router                                                                                | File-based routing, typed routes                                                                                                            |
| Canvas            | `@shopify/react-native-skia`                                                               | High-performance drawing surface; freehand strokes rendered as smoothed quadratic-bezier paths                                              |
| Gestures          | `react-native-gesture-handler` + `react-native-reanimated`                                 | UI-thread pan gestures for drawing and dragging notes at 60fps                                                                              |
| CRDT engine       | `yjs` + `y-protocols`                                                                      | Pure JavaScript — no WASM — so it runs on Hermes with two small polyfills (see Gotchas)                                                     |
| Local persistence | `expo-sqlite`                                                                              | There's no browser-only `y-indexeddb` equivalent on RN; the app serializes the Yjs doc's binary state itself and stores it as a SQLite blob |
| Relay             | Standalone Node.js + `ws` (`server/relay.ts`)                                              | Deployed separately from the app; understands nothing about Yjs                                                                             |
| Local UI state    | Zustand                                                                                    | Kept deliberately separate from the CRDT doc — selected tool, pen color, etc. are device-local and never synced                             |
| Connectivity      | `@react-native-community/netinfo`                                                          | Drives connect/disconnect against the relay                                                                                                 |
| Board sharing     | 6-character room code, QR code (`react-native-qrcode-svg`), camera scanner (`expo-camera`) | No account system needed                                                                                                                    |

## Repo structure

```
mergeboard/
  app/                        Expo Router screens
    index.tsx                   Home — create / join / recent boards
    scan.tsx                    QR scanner
    board/[roomId].tsx          The whiteboard
  lib/
    doc.ts                      BoardRoom: owns the Y.Doc, wires persistence + relay + presence
    relay-client.ts             Client-side sync protocol (y-protocols over the relay's broadcast)
    persistence.ts              SQLite <-> Yjs binary state
    use-board-room.ts           React hook wrapping BoardRoom's observers
    store.ts                    Ephemeral UI state (Zustand)
    types.ts, colors.ts, room-code.ts, device-id.ts, deep-link.ts, env.ts
  components/board/
    Canvas.tsx, StrokeLayer.tsx, stroke-path.ts    Skia drawing surface
    StickyNote.tsx                                 Draggable, editable notes
    Toolbar.tsx, SyncStatusBadge.tsx, PresenceStack.tsx, ShareSheet.tsx
  server/
    relay.ts                    The relay (deployed separately — see server/Dockerfile, server/fly.toml)
  tests/
    sync.test.ts                 End-to-end proof of convergence over a real relay + WebSocket
  shims/
    webcrypto-react-native.js   See "Gotchas" below
```

## Getting started

Prerequisites: Node 22 (see `.nvmrc`), and either a physical device with Expo Go or a
simulator/emulator — Skia and gesture handling don't render meaningfully in a web browser preview.

```bash
npm install
cp .env.example .env      # defaults to the local relay below; edit if deploying the relay elsewhere

# terminal 1 — the relay
npm run relay

# terminal 2 — the app
npm start
```

Open the app on two devices (or a device + simulator), start a board on one, and join it with the
room code (or QR scan) on the other.

### Testing the offline-merge demo for real

Simulator/emulator network toggling doesn't reliably behave like a real disconnect — test with
actual airplane mode on physical devices:

1. Join the same board on two devices.
2. Turn on airplane mode on both.
3. Move a note on device A. Retype its text on device B. Draw a stroke on each.
4. Turn Wi-Fi back on. Watch the "pending changes" badge clear and both edits appear on both
   devices within a second or two.

### Automated verification

```bash
npm test          # boots a real relay + two real WebSocket-connected Yjs docs, proves convergence
npm run typecheck
npm run typecheck:server
npm run lint
```

`tests/sync.test.ts` is deliberately not mocked — it starts an actual `server/relay.ts` instance on
an ephemeral port and drives two real `RelayClient`s (the same class the app uses) against it,
because "concurrent offline edits don't clobber each other" only means something if it holds over
the real wire protocol, not a stubbed-out one.

## Deploying the relay

The relay has no dependency on the Expo app and is meant to run somewhere small and always-on —
Fly.io, Railway, or a $5 VPS all work.

```bash
docker build -f server/Dockerfile -t mergeboard-relay .
docker run -p 4444:4444 mergeboard-relay
```

`server/fly.toml` is a ready-to-edit Fly.io config (`fly launch --config server/fly.toml --dockerfile server/Dockerfile`).
Once deployed, point `EXPO_PUBLIC_RELAY_URL` (see `.env.example`) at `wss://<your-app>.fly.dev`
instead of `ws://localhost:4444`.

## Gotchas worth knowing

- **Yjs on Hermes** needs `react-native-get-random-values` and `fast-text-encoding` polyfilled
  before Yjs is imported anywhere — `index.ts` imports them first, before `expo-router/entry`.
- **`y-indexeddb` doesn't exist on React Native** — it's a browser-only persistence adapter. This
  app persists `Y.encodeStateAsUpdate(doc)`'s binary output to SQLite itself
  (`lib/persistence.ts`) and reloads it with `Y.applyUpdate()` on open.
- **lib0 (a Yjs dependency) pulls in `isomorphic-webcrypto` for its React Native random-number
  source**, which drags in deprecated `expo-random` and old `@unimodules/*` native-module
  infrastructure — none of it compatible with the New Architecture this app requires.
  `metro.config.js` redirects that one import to `shims/webcrypto-react-native.js`, which reuses
  the `react-native-get-random-values` polyfill already installed at entry instead.
- **The relay must stay dumb.** If it ever starts inspecting frame contents to be "smart" about
  merging, it's become a fragile, stateful conflict resolver and the whole point of the
  architecture is gone.
- **Skia strokes get expensive to store at native pointer resolution** — point capture is throttled
  to ~4px of movement before a point is written (see `components/board/Canvas.tsx`).
- **`y-protocols`' `Awareness` runs its own `setInterval`** to expire stale peers and isn't owned by
  the `Y.Doc` — `doc.destroy()` alone won't clear it. `BoardRoom.close()` calls
  `awareness.destroy()` explicitly; forgetting this leaks a timer per board close (this is exactly
  what made `tests/sync.test.ts` hang before it was fixed).

## Possible next steps

Deliberately out of scope for now, in rough order of how much they'd add:

- **Live cursor/pointer positions** for connected peers (currently presence is "who's online," not
  "where's their cursor") — would ride on the same Awareness channel already wired up for peer
  colors.
- **Per-room password**, using `expo-secure-store` for the key, for boards that shouldn't be
  joinable by anyone with the code.
- **An activity log** panel showing which device contributed which note/stroke — a nice visual
  proof of the merge for a demo video, on top of data the doc already has via `authorId`.
- **Update-log compaction.** Persistence currently stores one full-state snapshot per room
  (`Y.encodeStateAsUpdate(doc)`, debounced) rather than an append-only op log — correct and simple
  for a single board per room, but a compaction strategy would matter for very long-lived boards
  with thousands of operations.

## License

MIT — see [LICENSE](./LICENSE).
