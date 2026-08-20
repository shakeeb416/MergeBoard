import { Pressable, StyleSheet, Text, View } from 'react-native';

import { PEN_COLORS } from '@/lib/store';
import type { Tool } from '@/lib/store';

interface ToolbarProps {
  tool: Tool;
  onToolChange: (tool: Tool) => void;
  penColor: string;
  onPenColorChange: (color: string) => void;
}

const TOOLS: { id: Tool; label: string }[] = [
  { id: 'draw', label: '✏️ Draw' },
  { id: 'note', label: '🗒️ Note' },
  { id: 'select', label: '↖ Select' },
];

export function Toolbar({ tool, onToolChange, penColor, onPenColorChange }: ToolbarProps) {
  return (
    <View style={styles.container}>
      <View style={styles.group}>
        {TOOLS.map((t) => (
          <Pressable
            key={t.id}
            onPress={() => onToolChange(t.id)}
            style={[styles.toolButton, tool === t.id && styles.toolButtonActive]}
          >
            <Text style={[styles.toolLabel, tool === t.id && styles.toolLabelActive]}>
              {t.label}
            </Text>
          </Pressable>
        ))}
      </View>

      {tool === 'draw' && (
        <View style={styles.group}>
          {PEN_COLORS.map((c) => (
            <Pressable
              key={c}
              onPress={() => onPenColorChange(c)}
              style={[styles.swatch, { backgroundColor: c }, penColor === c && styles.swatchActive]}
            />
          ))}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    paddingVertical: 8,
    backgroundColor: '#FFFFFFEE',
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: '#00000022',
  },
  group: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  toolButton: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
  },
  toolButtonActive: {
    backgroundColor: '#1F293315',
  },
  toolLabel: {
    fontSize: 13,
    color: '#4B5563',
    fontWeight: '500',
  },
  toolLabelActive: {
    color: '#111827',
    fontWeight: '700',
  },
  swatch: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 2,
    borderColor: 'transparent',
  },
  swatchActive: {
    borderColor: '#111827',
  },
});
