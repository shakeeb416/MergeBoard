import * as SQLite from 'expo-sqlite';

/**
 * Local persistence for Yjs documents.
 *
 * There is no `y-indexeddb`-equivalent on React Native — that adapter is
 * browser-only. Instead we do what it does under the hood ourselves:
 * serialize the whole document to a binary blob with
 * `Y.encodeStateAsUpdate(doc)` and store the latest blob per room in
 * SQLite. On load, `Y.applyUpdate(doc, blob)` replays it back in.
 *
 * A snapshot-per-room table (rather than an ever-growing update log) keeps
 * this simple and correct for a single-board-per-room app: Yjs updates are
 * idempotent, so re-applying the same snapshot is always safe, and we never
 * need to worry about compacting a log that grows without bound.
 */

const DB_NAME = 'mergeboard.db';

let dbPromise: Promise<SQLite.SQLiteDatabase> | null = null;

function getDb(): Promise<SQLite.SQLiteDatabase> {
  if (!dbPromise) {
    dbPromise = SQLite.openDatabaseAsync(DB_NAME).then(async (db) => {
      await db.execAsync(`
        PRAGMA journal_mode = WAL;
        CREATE TABLE IF NOT EXISTS board_snapshots (
          room_id TEXT PRIMARY KEY NOT NULL,
          state BLOB NOT NULL,
          updated_at INTEGER NOT NULL
        );
        CREATE TABLE IF NOT EXISTS room_history (
          room_id TEXT PRIMARY KEY NOT NULL,
          display_name TEXT,
          last_opened_at INTEGER NOT NULL
        );
      `);
      return db;
    });
  }
  return dbPromise;
}

export async function loadBoardState(roomId: string): Promise<Uint8Array | null> {
  const db = await getDb();
  const row = await db.getFirstAsync<{ state: Uint8Array }>(
    'SELECT state FROM board_snapshots WHERE room_id = ?',
    [roomId],
  );
  return row?.state ?? null;
}

export async function saveBoardState(roomId: string, state: Uint8Array): Promise<void> {
  const db = await getDb();
  await db.runAsync(
    `INSERT INTO board_snapshots (room_id, state, updated_at)
     VALUES (?, ?, ?)
     ON CONFLICT(room_id) DO UPDATE SET state = excluded.state, updated_at = excluded.updated_at`,
    [roomId, state, Date.now()],
  );
}

export async function touchRoomHistory(roomId: string, displayName?: string): Promise<void> {
  const db = await getDb();
  await db.runAsync(
    `INSERT INTO room_history (room_id, display_name, last_opened_at)
     VALUES (?, ?, ?)
     ON CONFLICT(room_id) DO UPDATE SET
       display_name = COALESCE(excluded.display_name, room_history.display_name),
       last_opened_at = excluded.last_opened_at`,
    [roomId, displayName ?? null, Date.now()],
  );
}

export interface RoomHistoryEntry {
  room_id: string;
  display_name: string | null;
  last_opened_at: number;
}

export async function listRecentRooms(limit = 10): Promise<RoomHistoryEntry[]> {
  const db = await getDb();
  return db.getAllAsync<RoomHistoryEntry>(
    'SELECT room_id, display_name, last_opened_at FROM room_history ORDER BY last_opened_at DESC LIMIT ?',
    [limit],
  );
}

/** Debounces snapshot writes so a burst of drawing points doesn't turn into
 * a write-per-frame. `flush()` forces an immediate write — call it when the
 * app backgrounds so an in-flight debounce isn't lost. */
export function createDebouncedSaver(roomId: string, delayMs = 800) {
  let timer: ReturnType<typeof setTimeout> | null = null;
  let latest: Uint8Array | null = null;

  const flush = async () => {
    if (timer) {
      clearTimeout(timer);
      timer = null;
    }
    if (latest) {
      const toSave = latest;
      latest = null;
      await saveBoardState(roomId, toSave);
    }
  };

  const schedule = (state: Uint8Array) => {
    latest = state;
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => {
      void flush();
    }, delayMs);
  };

  const cancel = () => {
    if (timer) clearTimeout(timer);
    timer = null;
    latest = null;
  };

  return { schedule, flush, cancel };
}
