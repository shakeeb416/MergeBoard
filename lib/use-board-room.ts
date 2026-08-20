import { useEffect, useRef, useState } from 'react';

import { getOrCreateAuthorId } from '@/lib/device-id';
import { BoardRoom } from '@/lib/doc';
import type { StickyNote, Stroke, SyncState } from '@/lib/types';

const EMPTY_SYNC_STATE: SyncState = {
  status: 'offline',
  pendingChanges: 0,
  lastSyncedAt: null,
  peerCount: 0,
};

export interface UseBoardRoomResult {
  /** null until the room has finished loading its persisted snapshot and
   * connecting the relay client. Board mutations are only safe once this
   * is set — components should render a loading state until then. */
  room: BoardRoom | null;
  notes: StickyNote[];
  strokes: Stroke[];
  syncState: SyncState;
}

/**
 * Opens a BoardRoom for the lifetime of the calling component, and
 * re-renders whenever its notes, strokes, or sync status change — whether
 * the change came from this device or a peer.
 *
 * Note this hook does not reset its state if `roomId` changes under an
 * already-mounted caller — the intended usage is to remount the component
 * that calls it with `key={roomId}` (see app/board/[roomId].tsx), which
 * gives a clean loading state for free instead of juggling manual resets
 * inside an effect.
 */
export function useBoardRoom(roomId: string): UseBoardRoomResult {
  const roomRef = useRef<BoardRoom | null>(null);
  const [room, setRoom] = useState<BoardRoom | null>(null);
  const [notes, setNotes] = useState<StickyNote[]>([]);
  const [strokes, setStrokes] = useState<Stroke[]>([]);
  const [syncState, setSyncState] = useState<SyncState>(EMPTY_SYNC_STATE);

  useEffect(() => {
    let cancelled = false;
    let unsubscribeBoard: (() => void) | undefined;
    let unsubscribeSync: (() => void) | undefined;

    (async () => {
      const authorId = await getOrCreateAuthorId();
      if (cancelled) return;

      const opened = await BoardRoom.open(roomId, authorId);
      if (cancelled) {
        void opened.close();
        return;
      }

      roomRef.current = opened;

      const refreshBoard = () => {
        setNotes(opened.getNotes());
        setStrokes(opened.getStrokes());
      };
      refreshBoard();

      unsubscribeBoard = opened.subscribe(refreshBoard);
      unsubscribeSync = opened.subscribeSyncState(setSyncState);
      setRoom(opened);
    })();

    return () => {
      cancelled = true;
      unsubscribeBoard?.();
      unsubscribeSync?.();
      void roomRef.current?.close();
      roomRef.current = null;
    };
  }, [roomId]);

  return { room, notes, strokes, syncState };
}
