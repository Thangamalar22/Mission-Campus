import Phaser from 'phaser';
import { SoundEngine } from './game/audio';
import { createGameConfig } from './game/config';
import { generateScenario } from './game/scenario';
import { createInitialRunState } from './game/state';
import { loadSettings, saveSettings } from './game/storage';
import type { BusStopHooks } from './game/scenes/BusStopScene';
import type {
  DifficultyId,
  GameDataBundle,
  SettingsState,
  WeatherId
} from './game/types';

const container = document.getElementById('game-container')!;
let settings: SettingsState = loadSettings();
const sound = new SoundEngine();
sound.setEnabled(settings.soundEnabled);

const game = new Phaser.Game(createGameConfig(container));

function stopAllPlayScenes(): void {
  ['MenuScene', 'HomeScene', 'BusStopScene', 'OnBusScene', 'EventScene', 'ArrivalScene'].forEach(
    (key) => {
      if (game.scene.isActive(key)) game.scene.stop(key);
    }
  );
}

const hooks: BusStopHooks = {
  getSettings: () => settings,
  updateSettings: (patch) => {
    settings = { ...settings, ...patch };
    saveSettings(settings);
    if (patch.soundEnabled !== undefined) {
      sound.setEnabled(patch.soundEnabled);
    }
  },
  sound,
  onStartNew: ({ characterId, difficulty }) => {
    const data = game.registry.get('gameData') as GameDataBundle | undefined;
    if (!data) return;
    const scenario = generateScenario(data, {
      seed: Math.floor(Math.random() * 0xffffff),
      difficulty: difficulty as DifficultyId,
      destination: 'college',
      characterId
    });
    game.registry.set('runState', createInitialRunState(data, scenario, 'home'));
    stopAllPlayScenes();
    game.scene.start('HomeScene');
  },
  onStartCode: ({ code, characterId }) => {
    const data = game.registry.get('gameData') as GameDataBundle | undefined;
    if (!data) return;
    const scenario = generateScenario(data, {
      journeyCode: code,
      destination: 'college',
      characterId
    });
    game.registry.set('runState', createInitialRunState(data, scenario, 'home'));
    stopAllPlayScenes();
    game.scene.start('HomeScene');
  },
  onMainMenu: () => {
    stopAllPlayScenes();
    sound.setRainAmbience(0);
    game.scene.start('MenuScene');
  },
  onRestart: (opts) => {
    const data = game.registry.get('gameData') as GameDataBundle | undefined;
    if (!data) return;
    const prev = game.registry.get('runState');
    const scenario = generateScenario(data, {
      seed: opts.newSeed ? Math.floor(Math.random() * 0xffffff) : prev?.scenario.seed,
      journeyCode: opts.code,
      difficulty: (opts.difficulty as DifficultyId | undefined) ?? prev?.scenario.difficulty.id,
      destination: 'college',
      weatherOverride: opts.weather as WeatherId | undefined,
      characterId: prev?.scenario.character.id
    });
    game.registry.set('runState', createInitialRunState(data, scenario, 'home'));
    stopAllPlayScenes();
    game.scene.start('HomeScene');
  }
};

game.registry.set('busStopHooks', hooks);
