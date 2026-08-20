import NetInfo from '@react-native-community/netinfo';
import * as Crypto from 'expo-crypto';
import { Awareness } from 'y-protocols/awareness';
import * as Y from 'yjs';

import { colorForAuthor } from '@/lib/colors';
import { RELAY_URL } from '@/lib/env';
import { createDebouncedSaver, loadBoardState, touchRoomHistory } from '@/lib/persistence';
import { RelayClient } from '@/lib/relay-client';
import type {
  PeerPresence,
  Stroke,
  StickyNote,
  StickyNoteFieldKey,
  StickyNoteFields,
  SyncState,
} from '@/lib/types';

const PERSISTENCE_ORIGIN = 'persistence';

type SyncListener = (state: SyncState) => void;
type BoardListener = () => void;

/**
 * One open board (a Yjs document plus everything wired around it: local
 * persistence, the relay connection, and presence). This is the piece the
 * rest of the app talks to — see use-board-room.ts for the React-facing
 * wrapper that turns its observers into re-renders.
 *
 * Data model: `notes` is a Y.Map keyed by note id, where each note is
 * *itself* a Y.Map (x/y/text/color/rotation/authorId/updatedAt as separate
 * keys). That nesting is deliberate — see the field-level comment on
 * updateNoteField for why a flat JSON blob per note would silently lose
 * edits during a merge.
 */
export class BoardRoom {
  readonly doc: Y.Doc;
  readonly notes: Y.Map<Y.Map<unknown>>;
  readonly strokes: Y.Array<Stroke>;
  readonly awareness: Awareness;

  private relay!: RelayClient;
  private saver: ReturnType<typeof createDebouncedSaver>;
  private netInfoUnsubscribe: (() => void) | null = null;
  private syncListeners = new Set<SyncListener>();
  private boardListeners = new Set<BoardListener>();
  private closed = false;

  private syncState: SyncState = {
    status: 'offline',
    pendingChanges: 0,
    lastSyncedAt: null,
    peerCount: 0,
  };

  private constructor(
    private readonly roomId: string,
    private readonly authorId: string,
  ) {
    this.doc = new Y.Doc();
    this.notes = this.doc.getMap('notes');
    this.strokes = this.doc.getArray('strokes');
    this.awareness = new Awareness(this.doc);
    this.saver = createDebouncedSaver(roomId);
  }

  static async open(roomId: string, authorId: string): Promise<BoardRoom> {
    const room = new BoardRoom(roomId, authorId);

    const snapshot = await loadBoardState(roomId);
    if (snapshot) {
      Y.applyUpdate(room.doc, snapshot, PERSISTENCE_ORIGIN);
    }

    room.doc.on('update', (_update: Uint8Array, origin: unknown) => {
      if (origin === PERSISTENCE_ORIGIN) return;
      room.saver.schedule(Y.encodeStateAsUpdate(room.doc));
    });
    room.notes.observeDeep(() => room.notifyBoardListeners());
    room.strokes.observe(() => room.notifyBoardListeners());

    room.awareness.setLocalState({
      authorId,
      color: colorForAuthor(authorId),
      name: `Peer ${authorId.slice(0, 4).toUpperCase()}`,
    } satisfies Omit<PeerPresence, 'peerId'>);

    room.relay = new RelayClient({
      url: RELAY_URL,
      roomId,
      doc: room.doc,
      awareness: room.awareness,
      onStatusChange: (status) =>
        room.patchSyncState({
          status,
          ...(status === 'online' ? { lastSyncedAt: Date.now() } : {}),
        }),
      onPendingChange: (pendingChanges) => room.patchSyncState({ pendingChanges }),
      onPeerCountChange: (peerCount) => room.patchSyncState({ peerCount }),
    });

    room.netInfoUnsubscribe = NetInfo.addEventListener((state) => {
      const reachable = Boolean(state.isConnected) && state.isInternetReachable !== false;
      if (reachable) {
        room.relay.connect();
      } else {
        room.relay.disconnect();
      }
    });

    void touchRoomHistory(roomId);

    return room;
  }

  // ---- Notes -------------------------------------------------------------

  createNote(initial: Partial<StickyNoteFields> = {}): string {
    const id = Crypto.randomUUID();
    const note = new Y.Map<unknown>();
    const fields: StickyNoteFields = {
      x: initial.x ?? 24,
      y: initial.y ?? 24,
      text: initial.text ?? '',
      color: initial.color ?? colorForAuthor(this.authorId),
      rotation: initial.rotation ?? 0,
      authorId: this.authorId,
      updatedAt: Date.now(),
    };
    this.doc.transact(() => {
      (
        Object.entries(fields) as [StickyNoteFieldKey, StickyNoteFields[StickyNoteFieldKey]][]
      ).forEach(([key, value]) => note.set(key, value));
      this.notes.set(id, note);
    });
    return id;
  }

  /**
   * Updates ONE field of ONE note. This is the mechanism that makes the
   * "move on device A, rename on device B, both survive" demo actually
   * work: because x/y and text live on separate keys of the note's Y.Map,
   * Yjs merges each key independently. Two offline edits to different
   * fields of the same note never conflict — only concurrent edits to the
   * *same* field do, and Yjs resolves those deterministically (last-writer
   * wins per field, using each op's Lamport-clock-like id) so every device
   * converges on the same result without a central authority.
   */
  updateNoteField<K extends StickyNoteFieldKey>(
    noteId: string,
    field: K,
    value: StickyNoteFields[K],
  ): void {
    const note = this.notes.get(noteId);
    if (!note) return;
    this.doc.transact(() => {
      note.set(field, value);
      note.set('updatedAt', Date.now());
    });
  }

  deleteNote(noteId: string): void {
    this.notes.delete(noteId);
  }

  getNotes(): StickyNote[] {
    const result: StickyNote[] = [];
    this.notes.forEach((note, id) => {
      result.push({ id, ...(note.toJSON() as StickyNoteFields) });
    });
    return result;
  }

  // ---- Strokes -------------------------------------------------------------

  addStroke(stroke: Omit<Stroke, 'id' | 'authorId'>): string {
    const id = Crypto.randomUUID();
    this.strokes.push([{ ...stroke, id, authorId: this.authorId }]);
    return id;
  }

  getStrokes(): Stroke[] {
    return this.strokes.toArray();
  }

  // ---- Presence -------------------------------------------------------------

  getPeers(): PeerPresence[] {
    const peers: PeerPresence[] = [];
    this.awareness.getStates().forEach((state, clientId) => {
      if (clientId === this.doc.clientID) return;
      const s = state as Omit<PeerPresence, 'peerId'> | undefined;
      if (s?.authorId) {
        peers.push({
          peerId: String(clientId),
          authorId: s.authorId,
          color: s.color,
          name: s.name,
        });
      }
    });
    return peers;
  }

  // ---- Subscriptions -------------------------------------------------------------

  /** Fires whenever notes or strokes change (local or remote). */
  subscribe(listener: BoardListener): () => void {
    this.boardListeners.add(listener);
    return () => this.boardListeners.delete(listener);
  }

  subscribeSyncState(listener: SyncListener): () => void {
    this.syncListeners.add(listener);
    listener(this.syncState);
    return () => this.syncListeners.delete(listener);
  }

  getSyncState(): SyncState {
    return this.syncState;
  }

  // ---- Lifecycle -------------------------------------------------------------

  async close(): Promise<void> {
    if (this.closed) return;
    this.closed = true;
    await this.saver.flush();
    this.saver.cancel();
    this.netInfoUnsubscribe?.();
    this.relay.destroy();
    // Awareness runs its own setInterval to expire stale peers and is not
    // owned by the Y.Doc, so doc.destroy() alone won't clear it — leaving
    // this out silently leaks a timer (and the doc/awareness listeners
    // attached to it) every time a board is closed.
    this.awareness.destroy();
    this.doc.destroy();
    this.syncListeners.clear();
    this.boardListeners.clear();
  }

  private notifyBoardListeners(): void {
    this.boardListeners.forEach((listener) => listener());
  }

  private patchSyncState(patch: Partial<SyncState>): void {
    this.syncState = { ...this.syncState, ...patch };
    this.syncListeners.forEach((listener) => listener(this.syncState));
  }
}
