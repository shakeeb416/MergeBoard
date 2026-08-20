/**
 * mergeboard:// deep links — used both for the QR code a board's "Share"
 * sheet displays (see components/board/ShareSheet.tsx) and for parsing
 * whatever a QR scan or an incoming Linking URL turns out to contain.
 * app.json's `scheme` is "mergeboard", and Expo Router wires this up to
 * app/board/[roomId].tsx automatically — no extra linking config needed.
 */
import { normalizeRoomCode } from '@/lib/room-code';

export function roomDeepLink(roomId: string): string {
  return `mergeboard://board/${roomId}`;
}

/** Extracts a room code from a scanned/opened URL, or returns null if the
 * URL isn't one of ours. Accepts both the custom scheme and a plain
 * 6-character code (so scanning a QR that just contains "ABC123" — e.g.
 * one a user made themselves — still works). */
export function roomIdFromScannedValue(value: string): string | null {
  const trimmed = value.trim();

  const schemeMatch = trimmed.match(/^mergeboard:\/\/board\/([A-Za-z0-9]{4,8})\/?$/);
  if (schemeMatch?.[1]) return normalizeRoomCode(schemeMatch[1]);

  if (/^[A-Za-z0-9]{6}$/.test(trimmed)) return normalizeRoomCode(trimmed);

  return null;
}
