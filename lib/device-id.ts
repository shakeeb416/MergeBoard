import * as Crypto from 'expo-crypto';
import * as SecureStore from 'expo-secure-store';

const DEVICE_ID_KEY = 'mergeboard.deviceAuthorId';

let cachedAuthorId: string | null = null;

/**
 * A stable per-install identifier used to tag notes, strokes, and presence
 * with "who made this edit." It is intentionally not a user account — the
 * whole point of the demo is that it works with zero auth/backend.
 */
export async function getOrCreateAuthorId(): Promise<string> {
  if (cachedAuthorId) return cachedAuthorId;

  const existing = await SecureStore.getItemAsync(DEVICE_ID_KEY);
  if (existing) {
    cachedAuthorId = existing;
    return existing;
  }

  const generated = Crypto.randomUUID();
  await SecureStore.setItemAsync(DEVICE_ID_KEY, generated);
  cachedAuthorId = generated;
  return generated;
}

/** Synchronous accessor for code that runs after app start, once the
 * author id has already been resolved via getOrCreateAuthorId(). */
export function getCachedAuthorId(): string | null {
  return cachedAuthorId;
}
