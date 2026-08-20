/**
 * Expo only inlines env vars prefixed EXPO_PUBLIC_ into the client bundle.
 * Centralizing the read (and the fallback) here means the rest of the app
 * never has to know that convention exists.
 */
export const RELAY_URL: string = process.env.EXPO_PUBLIC_RELAY_URL ?? 'ws://localhost:4444';
