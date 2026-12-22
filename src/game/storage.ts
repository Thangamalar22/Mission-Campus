import type { DifficultyId, SettingsState } from './types';

const SETTINGS_KEY = 'commute_quest_settings_v1';
const ACHIEVEMENTS_KEY = 'commute_quest_achievements_v1';
const PREFS_KEY = 'commute_quest_prefs_v1';

const DEFAULT_SETTINGS: SettingsState = {
  soundEnabled: true,
  largeText: false,
  reducedMotion: false,
  touchControlsMode: 'auto'
};

export interface PlayerPrefs {
  lastCharacterId: string;
  lastDifficultyId: DifficultyId;
  guideSeen: boolean;
}

const DEFAULT_PREFS: PlayerPrefs = {
  lastCharacterId: 'maya',
  lastDifficultyId: 'normal',
  guideSeen: false
};

export function loadSettings(): SettingsState {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) return { ...DEFAULT_SETTINGS };
    const parsed = JSON.parse(raw) as Partial<SettingsState>;
    return {
      soundEnabled: parsed.soundEnabled ?? DEFAULT_SETTINGS.soundEnabled,
      largeText: parsed.largeText ?? DEFAULT_SETTINGS.largeText,
      reducedMotion: parsed.reducedMotion ?? DEFAULT_SETTINGS.reducedMotion,
      touchControlsMode: parsed.touchControlsMode ?? DEFAULT_SETTINGS.touchControlsMode
    };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function saveSettings(settings: SettingsState): void {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // ignore quota errors
  }
}

export function loadPrefs(): PlayerPrefs {
  try {
    const raw = localStorage.getItem(PREFS_KEY);
    if (!raw) return { ...DEFAULT_PREFS };
    const parsed = JSON.parse(raw) as Partial<PlayerPrefs>;
    return {
      lastCharacterId:
        typeof parsed.lastCharacterId === 'string'
          ? parsed.lastCharacterId
          : DEFAULT_PREFS.lastCharacterId,
      lastDifficultyId:
        parsed.lastDifficultyId === 'easy' ||
        parsed.lastDifficultyId === 'normal' ||
        parsed.lastDifficultyId === 'hard' ||
        parsed.lastDifficultyId === 'expert'
          ? parsed.lastDifficultyId
          : DEFAULT_PREFS.lastDifficultyId,
      guideSeen: Boolean(parsed.guideSeen)
    };
  } catch {
    return { ...DEFAULT_PREFS };
  }
}

export function savePrefs(patch: Partial<PlayerPrefs>): void {
  try {
    const merged = { ...loadPrefs(), ...patch };
    localStorage.setItem(PREFS_KEY, JSON.stringify(merged));
  } catch {
    // ignore quota errors
  }
}

export function loadAchievements(): string[] {
  try {
    const raw = localStorage.getItem(ACHIEVEMENTS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((x) => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

export function unlockAchievement(id: string): boolean {
  const existing = loadAchievements();
  if (existing.includes(id)) return false;
  existing.push(id);
  try {
    localStorage.setItem(ACHIEVEMENTS_KEY, JSON.stringify(existing));
  } catch {
    // ignore quota errors
  }
  return true;
}
