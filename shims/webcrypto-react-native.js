/**
 * Replaces `isomorphic-webcrypto` (the package lib0 — a Yjs dependency —
 * normally pulls in for its React Native "webcrypto" implementation) with
 * a couple of lines that use the crypto polyfill this app already
 * installs at entry (react-native-get-random-values, see index.ts).
 *
 * Why this exists at all: lib0/random.js (used by Yjs for CRDT client ids)
 * imports `getRandomValues` from `lib0/webcrypto`, whose React Native
 * build (dist/webcrypto.react-native.cjs) hard-requires
 * `isomorphic-webcrypto/src/react-native`. That package pulls in
 * `expo-random` and the old `@unimodules/*` native-module infrastructure
 * — both deprecated, and neither compatible with Expo's New Architecture
 * (this app has newArchEnabled: true in app.json). Pulling that whole
 * legacy chain in just to get a `getRandomValues` call is unnecessary
 * weight and a real New Architecture risk for something react-native-
 * get-random-values already solves.
 *
 * See metro.config.js for the resolver override that routes
 * `isomorphic-webcrypto/src/react-native` to this file instead of the
 * real package, so lib0's own source is never patched.
 */

function getRandomValues(typedArray) {
  return globalThis.crypto.getRandomValues(typedArray);
}

const webcrypto = {
  // lib0's shim calls this before first use; our polyfill is already
  // installed at app entry, so there's nothing further to do here.
  ensureSecure: () => {},
  getRandomValues,
  // lib0/webcrypto also re-exports `subtle`, but neither Yjs nor
  // y-protocols (as used in this app) call into SubtleCrypto — only
  // getRandomValues is on the hot path for generating CRDT client ids.
  subtle: globalThis.crypto ? globalThis.crypto.subtle : undefined,
};

module.exports = webcrypto;
module.exports.default = webcrypto;
