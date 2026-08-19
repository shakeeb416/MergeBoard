/**
 * A small, fixed palette. Sticky notes get one of these; each connected
 * author is also assigned one (deterministically, from their authorId) so
 * their cursor/strokes are recognizable without a profile picture or name.
 */
export const NOTE_COLORS = [
  '#FFE08A', // amber
  '#FFB4B4', // coral
  '#B4E4FF', // sky
  '#C6F2C0', // mint
  '#E4C7FF', // lavender
  '#FFD1EC', // pink
] as const;

export const AUTHOR_COLORS = [
  '#2563EB', // blue
  '#DC2626', // red
  '#059669', // green
  '#D97706', // amber
  '#7C3AED', // violet
  '#DB2777', // pink
  '#0891B2', // cyan
  '#65A30D', // lime
] as const;

function hashString(value: string): number {
  let hash = 0;
  for (let i = 0; i < value.length; i += 1) {
    hash = (hash << 5) - hash + value.charCodeAt(i);
    hash |= 0; // force 32-bit int
  }
  return Math.abs(hash);
}

export function colorForAuthor(authorId: string): string {
  const list = AUTHOR_COLORS;
  return list[hashString(authorId) % list.length] as string;
}

export function randomNoteColor(): string {
  return NOTE_COLORS[Math.floor(Math.random() * NOTE_COLORS.length)] as string;
}
