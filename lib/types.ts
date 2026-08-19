/**
 * Shared types for the board's CRDT data model.
 *
 * These mirror the shape of data stored inside the Yjs `Doc` (see doc.ts).
 * They exist purely for the TypeScript-facing side of the app — reading a
 * `Y.Map` still requires `.get('field')` calls, these types just describe
 * what keys/values to expect.
 */

/** A single sticky note. Stored as a `Y.Map` so each field merges
 * independently — see doc.ts for why that matters. */
export interface StickyNoteFields {
  x: number;
  y: number;
  text: string;
  color: string;
  rotation: number;
  authorId: string;
  updatedAt: number;
}

export type StickyNoteFieldKey = keyof StickyNoteFields;

/** A plain (non-CRDT) snapshot of a note, used for rendering. */
export interface StickyNote extends StickyNoteFields {
  id: string;
}

export interface StrokePoint {
  x: number;
  y: number;
  /** 0-1. Not all input devices report pressure; defaults to 1. */
  pressure: number;
}

/** A single freehand stroke. Strokes are append-only and never mutated
 * after creation, so they're stored as plain objects inside a `Y.Array`
 * rather than as nested `Y.Map`s — there's no concurrent-edit case to
 * protect against once a stroke exists. */
export interface Stroke {
  id: string;
  points: StrokePoint[];
  color: string;
  width: number;
  authorId: string;
}

export type ConnectionStatus = 'offline' | 'connecting' | 'online';

export interface SyncState {
  status: ConnectionStatus;
  /** Local changes made since we last successfully handed our state to a
   * peer. Drives the "pending changes: N" indicator from the build guide. */
  pendingChanges: number;
  lastSyncedAt: number | null;
  peerCount: number;
}

export interface PeerPresence {
  peerId: string;
  authorId: string;
  color: string;
  name: string;
}
