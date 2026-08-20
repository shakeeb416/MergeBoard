/**
 * End-to-end proof of the whole pitch: two Yjs docs, edited independently
 * while "offline" (never connected to anything), converge to an identical,
 * complete state once both connect to a real relay server instance —
 * through the exact same RelayClient the app uses, talking to the exact
 * same relay implementation `npm run relay` deploys.
 *
 * This is intentionally not a mocked unit test. It boots a real
 * server/relay.ts on an ephemeral port and drives two real `ws`
 * WebSocket connections against it, because the property being tested —
 * "concurrent offline edits don't clobber each other" — only means
 * something if it holds over the actual wire protocol.
 *
 * Run with `npm test`.
 */
import assert from 'node:assert/strict';
import { after, before, describe, test } from 'node:test';

import { WebSocket } from 'ws';
import { Awareness } from 'y-protocols/awareness';
import * as Y from 'yjs';

import { RelayClient } from '../lib/relay-client';
import { createRelayServer, type RelayServer } from '../server/relay';

// The app relies on a global WebSocket (react-native provides one; here we
// stand in with `ws`, same as the relay server itself uses).
(globalThis as { WebSocket?: unknown }).WebSocket = WebSocket;

function waitFor(predicate: () => boolean, timeoutMs = 3000): Promise<void> {
  return new Promise((resolve, reject) => {
    const start = Date.now();
    const tick = () => {
      if (predicate()) return resolve();
      if (Date.now() - start > timeoutMs) return reject(new Error('waitFor timed out'));
      setTimeout(tick, 20);
    };
    tick();
  });
}

interface Peer {
  doc: Y.Doc;
  awareness: Awareness;
  client: RelayClient;
}

function makePeer(relayUrl: string, roomId: string): Peer {
  const doc = new Y.Doc();
  const awareness = new Awareness(doc);
  const client = new RelayClient({ url: relayUrl, roomId, doc, awareness });
  return { doc, awareness, client };
}

/** Mirrors BoardRoom.close() in lib/doc.ts: Awareness runs its own
 * setInterval and isn't owned by the Y.Doc, so it needs an explicit
 * destroy() or it leaks a timer — which, left unfixed, is exactly what
 * kept this test file from letting the process exit. */
function destroyPeer(peer: Peer): void {
  peer.client.destroy();
  peer.awareness.destroy();
  peer.doc.destroy();
}

describe('offline-first CRDT merge (build guide, Phase 3)', () => {
  let relay: RelayServer;
  let relayUrl: string;

  before(async () => {
    relay = await createRelayServer(0);
    relayUrl = `ws://localhost:${relay.port}`;
  });

  after(async () => {
    await relay.close();
  });

  test('two devices editing the same note offline converge with both edits present', async () => {
    const roomId = `TEST-${Math.random().toString(36).slice(2, 8)}`;

    // --- Both "devices" start fully offline: create a shared note id,
    // then each edits a DIFFERENT field of the SAME note, never talking
    // to each other or the relay yet. This is Phase 3 from the build
    // guide: "move it on one device, rename it on the other."
    const deviceA = makePeer(relayUrl, roomId);
    const deviceB = makePeer(relayUrl, roomId);

    const notesA = deviceA.doc.getMap<Y.Map<unknown>>('notes');
    const note = new Y.Map<unknown>();
    note.set('x', 10);
    note.set('y', 10);
    note.set('text', '');
    notesA.set('note-1', note);

    // Device B needs to know about the note before it can edit a field of
    // it — simulate that by replaying A's pre-offline state (equivalent to
    // A and B having synced once before going their separate offline
    // ways).
    Y.applyUpdate(deviceB.doc, Y.encodeStateAsUpdate(deviceA.doc));

    // Device A: moves the note.
    notesA.get('note-1')!.set('x', 250);
    notesA.get('note-1')!.set('y', 400);

    // Device B: renames the note. Independently, still offline.
    const notesB = deviceB.doc.getMap<Y.Map<unknown>>('notes');
    notesB.get('note-1')!.set('text', 'renamed on device B');

    // --- Now both come online and connect to the relay.
    deviceA.client.connect();
    deviceB.client.connect();

    await waitFor(() => {
      const merged = deviceA.doc.getMap<Y.Map<unknown>>('notes').get('note-1');
      return merged?.get('text') === 'renamed on device B' && merged?.get('x') === 250;
    });
    await waitFor(() => {
      const merged = deviceB.doc.getMap<Y.Map<unknown>>('notes').get('note-1');
      return merged?.get('text') === 'renamed on device B' && merged?.get('x') === 250;
    });

    const finalA = notesA.get('note-1')!.toJSON();
    const finalB = notesB.get('note-1')!.toJSON();

    // Both devices converged to the SAME state...
    assert.deepEqual(finalA, finalB);
    // ...and it contains BOTH concurrent edits — the move AND the rename —
    // which is the entire claim this project makes over last-write-wins.
    assert.equal(finalA.x, 250);
    assert.equal(finalA.y, 400);
    assert.equal(finalA.text, 'renamed on device B');

    destroyPeer(deviceA);
    destroyPeer(deviceB);
  });

  test('a stroke drawn offline on each device is preserved on both after sync', async () => {
    const roomId = `TEST-${Math.random().toString(36).slice(2, 8)}`;

    const deviceA = makePeer(relayUrl, roomId);
    const deviceB = makePeer(relayUrl, roomId);

    deviceA.doc
      .getArray('strokes')
      .push([{ id: 'stroke-a', points: [{ x: 0, y: 0, pressure: 1 }], color: '#000', width: 4 }]);
    deviceB.doc
      .getArray('strokes')
      .push([{ id: 'stroke-b', points: [{ x: 9, y: 9, pressure: 1 }], color: '#fff', width: 2 }]);

    deviceA.client.connect();
    deviceB.client.connect();

    await waitFor(() => deviceA.doc.getArray('strokes').length === 2);
    await waitFor(() => deviceB.doc.getArray('strokes').length === 2);

    const idsOnA = deviceA.doc
      .getArray<{ id: string }>('strokes')
      .toArray()
      .map((s) => s.id)
      .sort();
    const idsOnB = deviceB.doc
      .getArray<{ id: string }>('strokes')
      .toArray()
      .map((s) => s.id)
      .sort();

    assert.deepEqual(idsOnA, ['stroke-a', 'stroke-b']);
    assert.deepEqual(idsOnB, ['stroke-a', 'stroke-b']);

    destroyPeer(deviceA);
    destroyPeer(deviceB);
  });
});
