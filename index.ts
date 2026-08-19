// Polyfills MUST be imported before anything that touches Yjs (crypto RNG,
// TextEncoder/TextDecoder) and before expo-router mounts the app. Hermes
// does not ship these natively, so Yjs would throw at import time otherwise.
import 'react-native-get-random-values';
import 'fast-text-encoding';

// Hands control to Expo Router, which takes over file-based routing from
// the app/ directory.
import 'expo-router/entry';
