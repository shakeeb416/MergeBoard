/**
 * Short room codes so two people can join the same board by voice
 * ("it's board KX9P2R") without typing a UUID. Deliberately excludes
 * visually ambiguous characters (0/O, 1/I/L).
 */
const ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const CODE_LENGTH = 6;

export function generateRoomCode(): string {
  let code = '';
  for (let i = 0; i < CODE_LENGTH; i += 1) {
    code += ALPHABET.charAt(Math.floor(Math.random() * ALPHABET.length));
  }
  return code;
}

export function normalizeRoomCode(input: string): string {
  return input
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, CODE_LENGTH);
}

export function isValidRoomCode(input: string): boolean {
  const normalized = normalizeRoomCode(input);
  return normalized.length === CODE_LENGTH;
}
