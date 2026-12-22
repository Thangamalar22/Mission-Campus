export type DifficultyId = 'easy' | 'normal' | 'hard' | 'expert';
export type DestinationId = 'college' | 'office' | 'hospital' | 'airport';
export type WeatherId = 'sunny' | 'drizzle' | 'downpour' | 'windy';

export interface WeatherConfig {
  id: WeatherId;
  label: string;
  rainIntensity: number;
  puddleCount: number;
  skyTint: 'sunny' | 'overcast' | 'stormy';
  wetnessRate: number;
  weight: number;
}

export interface DestinationConfig {
  id: DestinationId;
  name: string;
  shortName: string;
  routes: string[];
  requiredItems: string[];
  helpfulItems: string[];
  entranceHint: string;
  deadlineMinutes: number;
}

export interface DistractorRoute {
  code: string;
  label: string;
  color: string;
}

export interface UnexpectedEventConfig {
  id: 'breakdown' | 'traffic' | 'diversion';
  label: string;
  delayMinutes: number;
  autoFare: number;
}

export type BusMotionEventType = 'brake' | 'turn_left' | 'turn_right' | 'pothole';

export interface OnBusEventDef {
  id: BusMotionEventType;
  label: string;
  force: number;
  direction: number; // -1 left, +1 right, 0 alternating pothole jolt
  shake: number;
}

export interface OnBusConfig {
  seatCount: number;
  stopsBeforeDestination: number;
  bellWindowBeforeStopSec: number;
  bellWindowAfterStopSec: number;
  missedStopTimePenaltySec: number;
  missedStopEnergyPenalty: number;
  noWalletTimePenaltySec: number;
  noWalletEnergyPenalty: number;
  standingEnergyDrainPerSec: number;
  sittingEnergyDrainPerSec: number;
  fallEnergyPenalty: number;
  fallBagPenalty: number;
  poleHoldStabilityBonus: number;
  strapHoldStabilityBonus: number;
  counterLeanPower: number;
  balanceRecoveryRate: number;
  weightInstabilityPerKg: number;
  conductorArriveAtSec: number;
  conductorWalkSpeed: number;
  eventDurationSec: number;
  eventTypes: OnBusEventDef[];
  intermediateStops: string[];
  seatReleaseWindowSec: [number, number];
}

export interface OnBusDifficultyConfig {
  showStopNames: boolean;
  warningLeadSec: number;
  eventCount: number;
  eventForceMultiplier: number;
  aisleCrowdCount: number;
  occupiedSeatCount: number;
  seatFreeChance: number;
  rideDurationSec: number;
}

export interface ScheduledBusEvent {
  type: BusMotionEventType;
  label: string;
  atSec: number;
  durationSec: number;
  force: number;
  direction: number;
  shake: number;
}

export interface BusRouteStop {
  index: number;
  name: string;
  atSec: number;
  isDestination: boolean;
}

export interface EventObstaclePenalty {
  energy: number;
  bagCondition: number;
  timeSec: number;
  slowSec: number;
}

export interface EventStageConfig {
  streetLengthPx: number;
  busZoneMaxX: number;
  autoStandX: number;
  autoStandRadius: number;
  footStartX: number;
  footFinishX: number;
  autoRideEnergyCost: number;
  autoRideTimeCostSec: number;
  waitBaseSec: Record<'breakdown' | 'traffic' | 'diversion', number>;
  waitJitterSec: number;
  waitEnergyDrainPerSec: number;
  footBaseSpeed: number;
  footJumpVelocity: number;
  footObstaclePenalties: {
    puddle: EventObstaclePenalty;
    barrier: EventObstaclePenalty;
    vehicle: EventObstaclePenalty;
  };
  rainExposurePenaltyPerSec: {
    energy: number;
    bagCondition: number;
  };
  conductorClues: Record<'breakdown' | 'traffic' | 'diversion', { short: string[]; long: string[] }>;
}

export interface EventStageDifficultyConfig {
  waitMultiplier: number;
  obstacleCount: number;
  vehicleSpeed: number;
  rainMultiplier: number;
}

export interface EventObstacleSeed {
  kind: 'puddle' | 'barrier' | 'vehicle';
  x: number;
  y: number;
  speed?: number;
  color?: string;
}

export interface ArrivalDoorDef {
  id: string;
  sign: string;
  name: string;
  x: number;
  wing: string;
}

export interface ArrivalConfig {
  gateX: number;
  registerDurationSec: number;
  noIdMinutesLost: number;
  noIdTimePenaltySec: number;
  wrongDoorTimePenaltySec: number;
  wrongDoorEnergyPenalty: number;
  mudPenalty: {
    energy: number;
    bagCondition: number;
    slowSec: number;
  };
  baseBagSearchSec: number;
  searchSecPerItem: number;
  searchSecPerKg: number;
  buriedItemBonusSec: number;
  lateThresholdSec: number;
  earlyThresholdSec?: number;
  onTimeThresholdSec?: number;
  gracePeriodSec: number;
  closingHourLabel: string;
  doors: ArrivalDoorDef[];
}

export interface ArrivalDifficultyConfig {
  mudCount: number;
  searchTimeMultiplier: number;
  noIdTimeMultiplier: number;
}

export type EndingId =
  | 'early'
  | 'on_time'
  | 'just_in_time'
  | 'late'
  | 'missed_attendance'
  | 'gave_up';

export type HomeSituationId = 'power_cut' | 'phone_dead' | 'hidden_keys' | 'water_cut';
export type BusStopSituationId = 'delayed_bus' | 'overcrowded_bus' | 'wrong_route_sign' | 'sudden_rain';
export type OnBusSituationId = 'fare_change' | 'bag_snagged' | 'blocked_exit' | 'help_passenger';
export type RoadSituationId =
  | 'waterlogging'
  | 'road_work'
  | 'flat_tyre'
  | 'procession'
  | 'signal_failure';
export type CampusSituationId = 'closed_main_gate' | 'classroom_changed' | 'security_queue';

export interface ActiveSituations {
  home: HomeSituationId[];
  busStop: BusStopSituationId[];
  onBus: OnBusSituationId[];
  road: RoadSituationId[];
  campus: CampusSituationId[];
}

export interface ArrivalMudSeed {
  x: number;
  y: number;
  rx: number;
  ry: number;
}

export interface ScenariosData {
  version: number;
  weathers: WeatherConfig[];
  destinations: DestinationConfig[];
  distractorRoutes: DistractorRoute[];
  unexpectedEvents: UnexpectedEventConfig[];
  busStop: {
    stopName: string;
    busIntervalSec: number;
    boardingWindowSec: number;
    puddleSplashPenalty: {
      energy: number;
      bagCondition: number;
      timeSeconds: number;
    };
    rainExposurePenaltyPerSec: {
      energy: number;
      bagCondition: number;
    };
  };
  homeItemSpots: string[];
  onBus: OnBusConfig;
  eventStage: EventStageConfig;
  arrival: ArrivalConfig;
}

export interface ItemDef {
  id: string;
  name: string;
  weight: number;
  slots: number;
  gridW: number;
  gridH: number;
  useful: boolean;
  tags: string[];
  icon: string;
  description: string;
}

export interface PackedItem {
  id: string;
  col: number;
  row: number;
  rotated: boolean;
}

export interface ItemsData {
  version: number;
  gridCols: number;
  gridRows: number;
  maxSlots: number;
  maxWeight: number;
  items: ItemDef[];
}

export interface DifficultyConfig {
  id: DifficultyId;
  label: string;
  showWorldHints: boolean;
  homeTimerSec: number;
  timeMultiplier: number;
  startingMoney: number;
  startingEnergy: number;
  startingBagCondition: number;
  puddleMultiplier: number;
  rainPenaltyMultiplier: number;
  busDelaySec: number;
  boardingWindowBonusSec: number;
  distractorCount: number;
  scoreMultiplier: number;
  onBus: OnBusDifficultyConfig;
  eventStage: EventStageDifficultyConfig;
  arrival: ArrivalDifficultyConfig;
}

export interface DifficultiesData {
  version: number;
  defaultDifficulty: DifficultyId;
  difficulties: Record<DifficultyId, DifficultyConfig>;
}

export interface CharacterPalette {
  hair: string;
  skin: string;
  coat: string;
  scarf: string;
  pants: string;
  bag: string;
  shoes: string;
}

export interface CharacterConfig {
  id: string;
  name: string;
  role: string;
  abilityId: 'quick_step' | 'weather_sense' | 'light_pack' | 'discount_pass';
  abilityLabel: string;
  palette: CharacterPalette;
}

export interface CharactersData {
  version: number;
  characters: CharacterConfig[];
}

export interface GameDataBundle {
  scenarios: ScenariosData;
  items: ItemsData;
  difficulties: DifficultiesData;
  characters: CharactersData;
}

export interface BusScheduleEntry {
  routeCode: string;
  destinationLabel: string;
  isCorrect: boolean;
  arriveAtSec: number;
  accentColor: string;
}

export type HomeSpotId =
  | 'bed'
  | 'desk'
  | 'drawers'
  | 'shelf'
  | 'sofa'
  | 'kitchen_counter'
  | 'wardrobe'
  | 'umbrella_stand';

export interface GeneratedScenario {
  seed: number;
  journeyCode: string;
  difficulty: DifficultyConfig;
  character: CharacterConfig;
  destination: DestinationConfig;
  weather: WeatherConfig;
  targetRoute: string;
  homeLoot: Record<HomeSpotId, string[]>;
  puddleSeeds: Array<{ u: number; v: number; size: 'small' | 'med' | 'large' }>;
  busSchedule: BusScheduleEntry[];
  unexpectedEvent: UnexpectedEventConfig;
  busFare: number;
  deadlineSec: number;
  busMotionEvents: ScheduledBusEvent[];
  busStops: BusRouteStop[];
  busSeatReleaseAtSec: number | null;
  busSeatReleaseIndex: number;
  eventWaitSec: number;
  eventWaitIsShort: boolean;
  eventAutoFare: number;
  eventObstacles: EventObstacleSeed[];
  eventConductorClue: string;
  arrivalCorrectDoorIndex: number;
  arrivalMudPatches: ArrivalMudSeed[];
  arrivalSignClue: string;
  arrivalStudentClue: string;
  arrivalHelperClue: string;
  situations: ActiveSituations;
  keysSpot: HomeSpotId;
  roadSituationLabel: string;
  roadClue: string;
}

export interface TimelineEntry {
  atSec: number;
  stage: 'home' | 'bus_stop' | 'on_bus' | 'event' | 'arrival';
  kind: 'info' | 'delay' | 'damage' | 'good';
  message: string;
}

export interface SettingsState {
  soundEnabled: boolean;
  largeText: boolean;
  reducedMotion: boolean;
  touchControlsMode: 'auto' | 'on' | 'off';
}

export interface RunState {
  scenario: GeneratedScenario;
  data: GameDataBundle;
  timeRemainingSec: number;
  elapsedSec: number;
  energy: number;
  money: number;
  bagCondition: number;
  wetness: number;
  backpack: string[]; // ItemDef ids
  backpackGrid: PackedItem[]; // 4x4 spatial layout
  foundItems: string[]; // Items discovered in Home (ready to pack)
  searchedSpots: HomeSpotId[];
  currentStage: 'home' | 'bus_stop' | 'on_bus' | 'event' | 'arrival';
  leftHomeAtSec: number;
  walkedFromStop: boolean;
  onBusOutcome: 'arrived' | 'missed_stop' | 'no_wallet' | null;
  eventOutcome: 'wait' | 'auto' | 'foot' | null;
  arrivalOutcome: EndingId | null;
  usedVisitorRegister: boolean;
  wrongDoorsChecked: number;
  mudHits: number;
  gateDelayMinutes: number;
  finalScore: number;
  boughtBusTicket: boolean;
  busFalls: number;
  powerRestored: boolean;
  phoneCharged: boolean;
  hasKeys: boolean;
  helpedPassenger: boolean;
  bagUnsnagged: boolean;
  clearedExitBlock: boolean;
  umbrellaOpen: boolean;
  paused: boolean;
  checkedTimetable: boolean;
  boardedRoute: string | null;
  statusMessage: string;
  statusTone: 'neutral' | 'good' | 'warn' | 'bad';
  statusTimer: number;
  timeline: TimelineEntry[];
}
