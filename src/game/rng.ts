import type { DestinationId, DifficultyId } from './types';

/** Mulberry32 deterministic PRNG */
export function createRng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function rngRange(rng: () => number, min: number, max: number): number {
  return min + rng() * (max - min);
}

export function rngInt(rng: () => number, min: number, max: number): number {
  return Math.floor(rngRange(rng, min, max + 1));
}

export function rngPick<T>(rng: () => number, items: T[]): T {
  return items[Math.floor(rng() * items.length)];
}

export function rngWeighted<T extends { weight: number }>(rng: () => number, items: T[]): T {
  const total = items.reduce((acc, it) => acc + it.weight, 0);
  let roll = rng() * total;
  for (const item of items) {
    roll -= item.weight;
    if (roll <= 0) return item;
  }
  return items[items.length - 1];
}

const DIFF_TO_CHAR: Record<DifficultyId, string> = {
  easy: 'E',
  normal: 'N',
  hard: 'H',
  expert: 'X'
};

const CHAR_TO_DIFF: Record<string, DifficultyId> = {
  E: 'easy',
  N: 'normal',
  H: 'hard',
  X: 'expert'
};

const DEST_TO_CHAR: Record<DestinationId, string> = {
  college: 'C',
  office: 'O',
  hospital: 'H',
  airport: 'A'
};

const CHAR_TO_DEST: Record<string, DestinationId> = {
  C: 'college',
  O: 'office',
  H: 'hospital',
  A: 'airport'
};

export function encodeJourneyCode(
  seed: number,
  difficulty: DifficultyId,
  destination: DestinationId
): string {
  const hex = (seed >>> 0).toString(16).toUpperCase().padStart(6, '0').slice(-6);
  return `CQ-${DIFF_TO_CHAR[difficulty]}-${hex}-${DEST_TO_CHAR[destination]}`;
}

export function decodeJourneyCode(
  code: string
): { seed: number; difficulty: DifficultyId; destination: DestinationId } | null {
  const cleaned = code.trim().toUpperCase();
  const match = /^CQ-([ENHX])-([0-9A-F]{4,8})-([COHA])$/.exec(cleaned);
  if (!match) return null;
  const difficulty = CHAR_TO_DIFF[match[1]];
  const seed = parseInt(match[2], 16) >>> 0;
  const destination = CHAR_TO_DEST[match[3]];
  if (!difficulty || !destination || Number.isNaN(seed)) return null;
  return { seed, difficulty, destination };
}

export function hashString(input: string): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}
