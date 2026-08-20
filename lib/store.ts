import { create } from 'zustand';

import { NOTE_COLORS } from '@/lib/colors';

export type Tool = 'draw' | 'note' | 'select';

/**
 * Ephemeral, device-local UI state: which tool is selected, current pen
 * color/width. None of this is shared data, so it stays out of the Yjs
 * doc entirely and lives in a plain Zustand store instead — see the build
 * guide's note on keeping CRDT state and UI state separate.
 */
interface BoardUiState {
  tool: Tool;
  penColor: string;
  penWidth: number;
  selectedNoteId: string | null;
  setTool: (tool: Tool) => void;
  setPenColor: (color: string) => void;
  setPenWidth: (width: number) => void;
  setSelectedNoteId: (id: string | null) => void;
}

export const useBoardUiStore = create<BoardUiState>((set) => ({
  tool: 'draw',
  penColor: '#1F2933',
  penWidth: 4,
  selectedNoteId: null,
  setTool: (tool) => set({ tool }),
  setPenColor: (penColor) => set({ penColor }),
  setPenWidth: (penWidth) => set({ penWidth }),
  setSelectedNoteId: (selectedNoteId) => set({ selectedNoteId }),
}));

export const PEN_COLORS = ['#1F2933', '#DC2626', '#2563EB', '#059669', '#D97706'] as const;
export const NOTE_PALETTE = NOTE_COLORS;
