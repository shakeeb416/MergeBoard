import { StyleSheet, Text, View } from 'react-native';

import type { PeerPresence } from '@/lib/types';

interface PresenceStackProps {
  peers: PeerPresence[];
}

/** A small overlapping-dot stack showing who else is connected right now. */
export function PresenceStack({ peers }: PresenceStackProps) {
  if (peers.length === 0) return null;

  return (
    <View style={styles.container}>
      {peers.slice(0, 5).map((peer, index) => (
        <View
          key={peer.peerId}
          style={[styles.avatar, { backgroundColor: peer.color, marginLeft: index === 0 ? 0 : -8 }]}
        >
          <Text style={styles.avatarLabel}>{peer.authorId.slice(0, 2).toUpperCase()}</Text>
        </View>
      ))}
      {peers.length > 5 && (
        <View style={[styles.avatar, styles.overflowAvatar]}>
          <Text style={styles.avatarLabel}>+{peers.length - 5}</Text>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  avatar: {
    width: 26,
    height: 26,
    borderRadius: 13,
    borderWidth: 2,
    borderColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  overflowAvatar: {
    backgroundColor: '#374151',
    marginLeft: -8,
  },
  avatarLabel: {
    fontSize: 9,
    fontWeight: '700',
    color: '#FFFFFF',
  },
});
