import { useLocalSearchParams, useNavigation } from 'expo-router';
import { useEffect, useLayoutEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { DrawingCanvas } from '@/components/board/Canvas';
import { PresenceStack } from '@/components/board/PresenceStack';
import { ShareSheet } from '@/components/board/ShareSheet';
import { StickyNote } from '@/components/board/StickyNote';
import { SyncStatusBadge } from '@/components/board/SyncStatusBadge';
import { Toolbar } from '@/components/board/Toolbar';
import { normalizeRoomCode } from '@/lib/room-code';
import { useBoardUiStore } from '@/lib/store';
import { useBoardRoom } from '@/lib/use-board-room';

export default function BoardScreen() {
  const { roomId: rawRoomId } = useLocalSearchParams<{ roomId: string }>();
  const roomId = normalizeRoomCode(rawRoomId ?? '');

  // Keying on roomId gives us a clean unmount/remount (and therefore a
  // clean loading state) if the user ever navigates from one board
  // straight to another, instead of juggling manual state resets inside
  // an effect — see the note on useBoardRoom.
  return <BoardScreenInner key={roomId} roomId={roomId} />;
}

function BoardScreenInner({ roomId }: { roomId: string }) {
  const navigation = useNavigation();
  const insets = useSafeAreaInsets();

  const { room, notes, strokes, syncState } = useBoardRoom(roomId);
  const { tool, penColor, selectedNoteId, setTool, setPenColor, setSelectedNoteId } =
    useBoardUiStore();
  const [shareVisible, setShareVisible] = useState(false);

  useLayoutEffect(() => {
    navigation.setOptions({
      title: roomId,
      headerRight: () => (
        <Pressable onPress={() => setShareVisible(true)} hitSlop={12}>
          <Text style={styles.shareLink}>Share</Text>
        </Pressable>
      ),
    });
  }, [navigation, roomId]);

  // Deselect whatever note was selected when switching away from the
  // select tool, so a stray "Delete" button doesn't linger on screen.
  useEffect(() => {
    if (tool !== 'select') setSelectedNoteId(null);
  }, [tool, setSelectedNoteId]);

  if (!room) {
    return (
      <View style={styles.loadingContainer}>
        <Text style={styles.loadingText}>Opening board…</Text>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <View style={[styles.topBar, { top: insets.top + 8 }]}>
        <SyncStatusBadge syncState={syncState} />
        <PresenceStack peers={room.getPeers()} />
      </View>

      <DrawingCanvas
        strokes={strokes}
        drawingActive={tool === 'draw'}
        tapToPlaceActive={tool === 'note'}
        color={penColor}
        strokeWidth={4}
        onStrokeComplete={({ points, color, width }) => room.addStroke({ points, color, width })}
        onCanvasTap={({ x, y }) => {
          const id = room.createNote({ x: x - 70, y: y - 70 });
          setSelectedNoteId(id);
          setTool('select');
        }}
      />

      {notes.map((note) => (
        <StickyNote
          key={note.id}
          note={note}
          draggable={tool === 'select'}
          selected={selectedNoteId === note.id}
          onSelect={setSelectedNoteId}
          onMoveEnd={(id, x, y) => {
            room.updateNoteField(id, 'x', x);
            room.updateNoteField(id, 'y', y);
          }}
          onTextChange={(id, text) => room.updateNoteField(id, 'text', text)}
          onDelete={(id) => {
            room.deleteNote(id);
            setSelectedNoteId(null);
          }}
        />
      ))}

      <Toolbar
        tool={tool}
        onToolChange={setTool}
        penColor={penColor}
        onPenColorChange={setPenColor}
      />

      <ShareSheet roomId={roomId} visible={shareVisible} onClose={() => setShareVisible(false)} />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F3F4F6',
  },
  loadingContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#F3F4F6',
  },
  loadingText: {
    color: '#6B7280',
    fontSize: 14,
  },
  shareLink: {
    color: '#F9FAFB',
    fontSize: 15,
    fontWeight: '700',
  },
  topBar: {
    position: 'absolute',
    left: 12,
    right: 12,
    zIndex: 10,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
  },
});
