import { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import type { SyncState } from '@/lib/types';

interface SyncStatusBadgeProps {
  syncState: SyncState;
}

/**
 * The "last synced" / "pending changes: N" indicator called for in the
 * build guide's Phase 3 — the whole point of it is to make an otherwise
 * invisible background merge legible to someone watching the demo.
 */
export function SyncStatusBadge({ syncState }: SyncStatusBadgeProps) {
  const [, forceTick] = useState(0);

  // Re-render once a minute so "synced Xm ago" stays fresh even with no
  // other state changes.
  useEffect(() => {
    const id = setInterval(() => forceTick((n) => n + 1), 60_000);
    return () => clearInterval(id);
  }, []);

  const { status, pendingChanges, lastSyncedAt, peerCount } = syncState;

  const dotColor =
    status === 'online' ? '#059669' : status === 'connecting' ? '#D97706' : '#9CA3AF';

  const statusLabel =
    status === 'online'
      ? peerCount > 0
        ? `Online · ${peerCount} peer${peerCount === 1 ? '' : 's'}`
        : 'Online · alone in room'
      : status === 'connecting'
        ? 'Reconnecting…'
        : 'Offline';

  const detailLabel =
    pendingChanges > 0
      ? `Pending changes: ${pendingChanges}`
      : lastSyncedAt
        ? `Last synced ${formatRelativeTime(lastSyncedAt)}`
        : 'Not yet synced';

  return (
    <View style={styles.container}>
      <View style={[styles.dot, { backgroundColor: dotColor }]} />
      <View>
        <Text style={styles.statusText}>{statusLabel}</Text>
        <Text style={styles.detailText}>{detailLabel}</Text>
      </View>
    </View>
  );
}

function formatRelativeTime(timestamp: number): string {
  const seconds = Math.max(0, Math.floor((Date.now() - timestamp) / 1000));
  if (seconds < 5) return 'just now';
  if (seconds < 60) return `${seconds}s ago`;
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  return `${hours}h ago`;
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 6,
    backgroundColor: '#FFFFFFEE',
    borderRadius: 999,
    alignSelf: 'flex-start',
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  statusText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#111827',
  },
  detailText: {
    fontSize: 11,
    color: '#6B7280',
  },
});
