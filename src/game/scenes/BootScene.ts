import Phaser from 'phaser';
import { generateScenario } from '../scenario';
import { createInitialRunState } from '../state';
import type {
  CharactersData,
  DestinationId,
  DifficultiesData,
  DifficultyId,
  GameDataBundle,
  ItemsData,
  ScenariosData,
  WeatherId
} from '../types';

export class BootScene extends Phaser.Scene {
  constructor() {
    super('BootScene');
  }

  preload(): void {
    this.load.json('scenarios', './data/scenarios.json');
    this.load.json('items', './data/items.json');
    this.load.json('difficulties', './data/difficulties.json');
    this.load.json('characters', './data/characters.json');
  }

  create(): void {
    const data: GameDataBundle = {
      scenarios: this.cache.json.get('scenarios') as ScenariosData,
      items: this.cache.json.get('items') as ItemsData,
      difficulties: this.cache.json.get('difficulties') as DifficultiesData,
      characters: this.cache.json.get('characters') as CharactersData
    };

    const params = new URLSearchParams(window.location.search);
    const journeyCode = params.get('code') ?? undefined;
    const seedParam = params.get('seed');
    const diffParam = params.get('diff') as DifficultyId | null;
    const destParam = params.get('dest') as DestinationId | null;
    const weatherParam = params.get('weather') as WeatherId | null;
    const charParam = params.get('char') ?? undefined;

    // Default showcase seed gives cozy light drizzle so shelter, puddles, rain, lamps & bus shine!
    const seed = seedParam ? Number(seedParam) : 0x42b719;
    const validDiff =
      diffParam && diffParam in data.difficulties.difficulties ? diffParam : 'normal';
    const validDest: DestinationId = 'college';
    void destParam;
    const validWeather =
      weatherParam && data.scenarios.weathers.some((w) => w.id === weatherParam)
        ? weatherParam
        : 'drizzle';

    const eventParam = params.get('event') as 'breakdown' | 'traffic' | 'diversion' | null;
    const validEvent =
      eventParam === 'breakdown' || eventParam === 'traffic' || eventParam === 'diversion'
        ? eventParam
        : undefined;

    const keysParam = params.get('keys');
    const validKeySpots = new Set([
      'drawers',
      'desk',
      'sofa',
      'wardrobe',
      'bed',
      'shelf',
      'kitchen_counter',
      'umbrella_stand'
    ]);
    const validKeysSpot = keysParam && validKeySpots.has(keysParam) ? keysParam : undefined;

    const scenario = generateScenario(data, {
      seed: Number.isFinite(seed) ? seed : 0x42b719,
      journeyCode,
      difficulty: validDiff,
      destination: validDest,
      characterId: charParam ?? 'maya',
      weatherOverride: journeyCode ? undefined : validWeather,
      eventOverride: validEvent,
      keysSpotOverride: validKeysSpot as import('../types').HomeSpotId | undefined,
      forceHiddenKeys: Boolean(validKeysSpot)
    });

    const stageParam = params.get('stage');
    if (!stageParam && !journeyCode) {
      // Launch straight into the Main Menu by default!
      this.registry.set('gameData', data);
      this.registry.set('runState', createInitialRunState(data, scenario, 'home'));
      this.scene.start('MenuScene');
      return;
    }

    const startStage: 'home' | 'bus_stop' | 'on_bus' | 'event' | 'arrival' =
      stageParam === 'arrival'
        ? 'arrival'
        : stageParam === 'event'
          ? 'event'
          : stageParam === 'on_bus'
            ? 'on_bus'
            : stageParam === 'bus_stop'
              ? 'bus_stop'
              : 'home';
    const packParam = params.get('pack');
    const overridePack =
      startStage === 'home'
        ? undefined
        : packParam === 'empty'
          ? []
          : packParam === 'noid'
            ? ['wallet', 'umbrella', 'phone', 'books']
            : packParam === 'heavy'
              ? ['student_id', 'wallet', 'umbrella', 'books', 'lunch_box', 'water_bottle']
              : packParam === 'nowallet'
                ? ['student_id', 'umbrella']
                : packParam === 'noumbrella'
                  ? ['student_id', 'wallet']
                  : ['student_id', 'wallet', 'umbrella'];
    const runState = createInitialRunState(data, scenario, startStage, overridePack);
    const moneyParam = params.get('money');
    if (moneyParam !== null && Number.isFinite(Number(moneyParam))) {
      runState.money = Math.max(0, Number(moneyParam));
    }
    const timeParam = params.get('time');
    if (timeParam !== null && Number.isFinite(Number(timeParam))) {
      runState.timeRemainingSec = Math.max(0, Number(timeParam));
    }
    const energyParam = params.get('energy');
    if (energyParam !== null && Number.isFinite(Number(energyParam))) {
      runState.energy = Math.max(0, Number(energyParam));
    }
    this.registry.set('gameData', data);
    this.registry.set('runState', runState);

    const targetScene =
      startStage === 'arrival'
        ? 'ArrivalScene'
        : startStage === 'event'
          ? 'EventScene'
          : startStage === 'on_bus'
            ? 'OnBusScene'
            : startStage === 'bus_stop'
              ? 'BusStopScene'
              : 'HomeScene';
    this.scene.start(targetScene);
  }
}
