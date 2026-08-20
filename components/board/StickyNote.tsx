/* eslint-disable react-hooks/immutability --
 * Mutating a Reanimated shared value's `.value` inside a gesture worklet
 * (onBegin/onUpdate/onEnd/onFinalize below) is the library's documented
 * API for driving UI-thread animation from a gesture — it is not the kind
 * of render-time mutation this rule exists to catch. The React Compiler
 * lint rules don't yet special-case Reanimated worklets, so this is a
 * known false positive; see the same note in components/board/Canvas.tsx. */
import { useCallback, useEffect, useState } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, { runOnJS, useAnimatedStyle, useSharedValue } from 'react-native-reanimated';

import { colorForAuthor } from '@/lib/colors';
import type { StickyNote as StickyNoteData } from '@/lib/types';

const NOTE_SIZE = 140;

interface StickyNoteProps {
  note: StickyNoteData;
  draggable: boolean;
  selected: boolean;
  onSelect: (id: string) => void;
  onMoveEnd: (id: string, x: number, y: number) => void;
  onTextChange: (id: string, text: string) => void;
  onDelete: (id: string) => void;
}

export function StickyNote({
  note,
  draggable,
  selected,
  onSelect,
  onMoveEnd,
  onTextChange,
  onDelete,
}: StickyNoteProps) {
  const [editing, setEditing] = useState(false);
  const [draftText, setDraftText] = useState(note.text);

  const translateX = useSharedValue(note.x);
  const translateY = useSharedValue(note.y);
  const dragStartX = useSharedValue(note.x);
  const dragStartY = useSharedValue(note.y);
  const isDragging = useSharedValue(false);

  // Remote moves (from a peer, or our own after a reconnect merge) should
  // snap the note to its new authoritative position — but only when we're
  // not mid-drag ourselves, or we'd fight the user's finger.
  useEffect(() => {
    if (!isDragging.value) {
      translateX.value = note.x;
      translateY.value = note.y;
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [note.x, note.y]);

  const commitMove = useCallback(
    (x: number, y: number) => {
      onMoveEnd(note.id, x, y);
    },
    [note.id, onMoveEnd],
  );

  const selectNote = useCallback(() => onSelect(note.id), [note.id, onSelect]);

  const panGesture = Gesture.Pan()
    .enabled(draggable)
    .onBegin(() => {
      isDragging.value = true;
      dragStartX.value = translateX.value;
      dragStartY.value = translateY.value;
      runOnJS(selectNote)();
    })
    .onUpdate((e) => {
      translateX.value = dragStartX.value + e.translationX;
      translateY.value = dragStartY.value + e.translationY;
    })
    .onEnd(() => {
      isDragging.value = false;
      runOnJS(commitMove)(translateX.value, translateY.value);
    })
    .onFinalize(() => {
      isDragging.value = false;
    });

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [
      { translateX: translateX.value },
      { translateY: translateY.value },
      { rotate: `${note.rotation}deg` },
    ],
  }));

  const beginEditing = () => {
    setDraftText(note.text);
    setEditing(true);
    onSelect(note.id);
  };

  const commitEditing = () => {
    setEditing(false);
    if (draftText !== note.text) onTextChange(note.id, draftText);
  };

  const authorColor = colorForAuthor(note.authorId);

  return (
    <Animated.View
      style={[
        styles.note,
        animatedStyle,
        { backgroundColor: note.color, borderColor: selected ? authorColor : 'transparent' },
      ]}
    >
      <GestureDetector gesture={panGesture}>
        <View style={styles.dragHandle}>
          <View style={[styles.authorDot, { backgroundColor: authorColor }]} />
        </View>
      </GestureDetector>

      {editing ? (
        <TextInput
          autoFocus
          multiline
          value={draftText}
          onChangeText={setDraftText}
          onBlur={commitEditing}
          onSubmitEditing={commitEditing}
          style={styles.textInput}
          placeholder="Type a note…"
          placeholderTextColor="#00000066"
        />
      ) : (
        <Text style={styles.text} onPress={beginEditing} numberOfLines={6}>
          {note.text || 'Tap to edit…'}
        </Text>
      )}

      {selected && !editing && (
        <Text style={styles.deleteButton} onPress={() => onDelete(note.id)}>
          Delete
        </Text>
      )}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  note: {
    position: 'absolute',
    width: NOTE_SIZE,
    minHeight: NOTE_SIZE,
    borderRadius: 10,
    borderWidth: 2,
    padding: 10,
    shadowColor: '#000',
    shadowOpacity: 0.18,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 3 },
    elevation: 4,
  },
  dragHandle: {
    height: 16,
    marginBottom: 4,
    flexDirection: 'row',
    justifyContent: 'flex-end',
  },
  authorDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
  },
  text: {
    fontSize: 14,
    color: '#1F2933',
    flexGrow: 1,
  },
  textInput: {
    fontSize: 14,
    color: '#1F2933',
    minHeight: 80,
    textAlignVertical: 'top',
    padding: 0,
  },
  deleteButton: {
    marginTop: 8,
    fontSize: 12,
    fontWeight: '600',
    color: '#B91C1C',
    alignSelf: 'flex-end',
  },
});
