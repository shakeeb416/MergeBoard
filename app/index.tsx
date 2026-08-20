import { useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import {
  FlatList,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

import { listRecentRooms, type RoomHistoryEntry } from '@/lib/persistence';
import { generateRoomCode, isValidRoomCode, normalizeRoomCode } from '@/lib/room-code';

export default function HomeScreen() {
  const router = useRouter();
  const [joinCode, setJoinCode] = useState('');
  const [recentRooms, setRecentRooms] = useState<RoomHistoryEntry[]>([]);

  const refreshRecentRooms = useCallback(() => {
    void listRecentRooms().then(setRecentRooms);
  }, []);

  useEffect(() => {
    refreshRecentRooms();
  }, [refreshRecentRooms]);

  const openRoom = useCallback(
    (roomId: string) => {
      router.push(`/board/${roomId}`);
    },
    [router],
  );

  const createBoard = useCallback(() => {
    openRoom(generateRoomCode());
  }, [openRoom]);

  const joinBoard = useCallback(() => {
    if (!isValidRoomCode(joinCode)) return;
    openRoom(normalizeRoomCode(joinCode));
  }, [joinCode, openRoom]);

  return (
    <KeyboardAvoidingView
      style={styles.flex}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <View style={styles.container}>
        <View style={styles.hero}>
          <Text style={styles.title}>MergeBoard</Text>
          <Text style={styles.subtitle}>
            Draw offline, on any device. Reconnect and everyone&apos;s edits merge — no conflicts,
            no lost work.
          </Text>
        </View>

        <Pressable style={styles.primaryButton} onPress={createBoard}>
          <Text style={styles.primaryButtonText}>Start a new board</Text>
        </Pressable>

        <View style={styles.divider}>
          <View style={styles.dividerLine} />
          <Text style={styles.dividerText}>or join with a code</Text>
          <View style={styles.dividerLine} />
        </View>

        <View style={styles.joinRow}>
          <TextInput
            value={joinCode}
            onChangeText={(text) => setJoinCode(normalizeRoomCode(text))}
            placeholder="ABC123"
            placeholderTextColor="#9CA3AF"
            autoCapitalize="characters"
            autoCorrect={false}
            maxLength={6}
            style={styles.codeInput}
          />
          <Pressable
            style={[styles.joinButton, !isValidRoomCode(joinCode) && styles.joinButtonDisabled]}
            disabled={!isValidRoomCode(joinCode)}
            onPress={joinBoard}
          >
            <Text style={styles.joinButtonText}>Join</Text>
          </Pressable>
        </View>

        <Pressable style={styles.scanButton} onPress={() => router.push('/scan')}>
          <Text style={styles.scanButtonText}>Scan a QR invite instead</Text>
        </Pressable>

        {recentRooms.length > 0 && (
          <View style={styles.recentSection}>
            <Text style={styles.recentTitle}>Recent boards</Text>
            <FlatList
              data={recentRooms}
              keyExtractor={(item) => item.room_id}
              renderItem={({ item }) => (
                <Pressable style={styles.recentRow} onPress={() => openRoom(item.room_id)}>
                  <Text style={styles.recentCode}>{item.room_id}</Text>
                  <Text style={styles.recentTime}>
                    {new Date(item.last_opened_at).toLocaleDateString()}
                  </Text>
                </Pressable>
              )}
            />
          </View>
        )}
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  container: {
    flex: 1,
    padding: 24,
    paddingTop: 48,
  },
  hero: {
    marginBottom: 32,
  },
  title: {
    fontSize: 32,
    fontWeight: '800',
    color: '#111827',
  },
  subtitle: {
    marginTop: 8,
    fontSize: 15,
    lineHeight: 21,
    color: '#6B7280',
  },
  primaryButton: {
    backgroundColor: '#111827',
    paddingVertical: 16,
    borderRadius: 12,
    alignItems: 'center',
  },
  primaryButtonText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '700',
  },
  divider: {
    flexDirection: 'row',
    alignItems: 'center',
    marginVertical: 24,
    gap: 12,
  },
  dividerLine: {
    flex: 1,
    height: StyleSheet.hairlineWidth,
    backgroundColor: '#D1D5DB',
  },
  dividerText: {
    fontSize: 12,
    color: '#9CA3AF',
  },
  joinRow: {
    flexDirection: 'row',
    gap: 12,
  },
  codeInput: {
    flex: 1,
    borderWidth: 1,
    borderColor: '#D1D5DB',
    borderRadius: 12,
    paddingHorizontal: 16,
    paddingVertical: 14,
    fontSize: 18,
    letterSpacing: 4,
    fontWeight: '700',
    color: '#111827',
    backgroundColor: '#FFFFFF',
  },
  joinButton: {
    paddingHorizontal: 24,
    justifyContent: 'center',
    borderRadius: 12,
    backgroundColor: '#111827',
  },
  joinButtonDisabled: {
    backgroundColor: '#D1D5DB',
  },
  joinButtonText: {
    color: '#FFFFFF',
    fontWeight: '700',
  },
  scanButton: {
    marginTop: 16,
    alignItems: 'center',
    paddingVertical: 8,
  },
  scanButtonText: {
    color: '#4B5563',
    fontSize: 13,
    fontWeight: '600',
    textDecorationLine: 'underline',
  },
  recentSection: {
    marginTop: 40,
    flex: 1,
  },
  recentTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: '#6B7280',
    marginBottom: 8,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  recentRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: '#E5E7EB',
  },
  recentCode: {
    fontSize: 15,
    fontWeight: '700',
    color: '#111827',
    letterSpacing: 2,
  },
  recentTime: {
    fontSize: 13,
    color: '#9CA3AF',
  },
});
