import type {
  GameDataBundle,
  GeneratedScenario,
  ItemDef,
  PackedItem,
  RunState,
  TimelineEntry
} from './types';

export function createInitialRunState(
  data: GameDataBundle,
  scenario: GeneratedScenario,
  startStage: 'home' | 'bus_stop' | 'on_bus' | 'event' | 'arrival' = 'home',
  backpackOverride?: string[]
): RunState {
  const initialPack = backpackOverride ? [...backpackOverride] : [];
  return {
    scenario,
    data,
    timeRemainingSec: startStage === 'home' ? scenario.difficulty.homeTimerSec : scenario.deadlineSec,
    elapsedSec: 0,
    energy: scenario.difficulty.startingEnergy,
    money: scenario.difficulty.startingMoney,
    bagCondition: scenario.difficulty.startingBagCondition,
    wetness: 0,
    backpack: initialPack,
    backpackGrid: [],
    foundItems: [],
    searchedSpots: [],
    currentStage: startStage,
    leftHomeAtSec: 0,
    walkedFromStop: false,
    onBusOutcome: null,
    eventOutcome: null,
    arrivalOutcome: null,
    usedVisitorRegister: false,
    wrongDoorsChecked: 0,
    mudHits: 0,
    gateDelayMinutes: 0,
    finalScore: 0,
    boughtBusTicket: false,
    busFalls: 0,
    powerRestored: !scenario.situations.home.includes('power_cut'),
    phoneCharged: !scenario.situations.home.includes('phone_dead'),
    hasKeys: !scenario.situations.home.includes('hidden_keys'),
    helpedPassenger: false,
    bagUnsnagged: !scenario.situations.onBus.includes('bag_snagged'),
    clearedExitBlock: !scenario.situations.onBus.includes('blocked_exit'),
    umbrellaOpen: false,
    paused: false,
    checkedTimetable: false,
    boardedRoute: startStage === 'on_bus' || startStage === 'event' || startStage === 'arrival' ? scenario.targetRoute : null,
    statusMessage: '',
    statusTone: 'neutral',
    statusTimer: 0,
    timeline: [
      {
        atSec: 0,
        stage: startStage,
        kind: 'info',
        message:
          startStage === 'home'
            ? `Morning at home (${scenario.difficulty.label}).`
            : startStage === 'on_bus'
              ? `Boarded Route ${scenario.targetRoute} toward ${scenario.destination.name}.`
              : startStage === 'event'
                ? `${scenario.unexpectedEvent.label} halted Route ${scenario.targetRoute}.`
                : startStage === 'arrival'
                  ? `Reached ${scenario.destination.name} entrance gate.`
                  : `Reached ${data.scenarios.busStop.stopName} (${scenario.weather.label}).`
      }
    ]
  };
}

export function getBackpackWeight(state: RunState): number {
  let w = 0;
  for (const id of state.backpack) {
    const def = state.data.items.items.find((it) => it.id === id);
    if (def) w += def.weight;
  }
  return Math.round(w * 10) / 10;
}

export function getBackpackSlots(state: RunState): number {
  let s = 0;
  for (const id of state.backpack) {
    const def = state.data.items.items.find((it) => it.id === id);
    if (def) s += def.slots;
  }
  return s;
}

export function getItemDef(state: RunState, id: string): ItemDef | undefined {
  return state.data.items.items.find((it) => it.id === id);
}

export function getItemSize(def: ItemDef, rotated: boolean): { w: number; h: number } {
  return rotated ? { w: def.gridH, h: def.gridW } : { w: def.gridW, h: def.gridH };
}

export function canPlaceInGrid(
  state: RunState,
  itemId: string,
  col: number,
  row: number,
  rotated: boolean,
  ignoreId?: string
): boolean {
  const def = getItemDef(state, itemId);
  if (!def) return false;
  const { w, h } = getItemSize(def, rotated);
  const cols = state.data.items.gridCols;
  const rows = state.data.items.gridRows;
  if (col < 0 || row < 0 || col + w > cols || row + h > rows) return false;

  for (const p of state.backpackGrid) {
    if (p.id === ignoreId || p.id === itemId) continue;
    const pDef = getItemDef(state, p.id);
    if (!pDef) continue;
    const ps = getItemSize(pDef, p.rotated);
    const overlap =
      col < p.col + ps.w && col + w > p.col && row < p.row + ps.h && row + h > p.row;
    if (overlap) return false;
  }
  return true;
}

export function placeInGrid(
  state: RunState,
  itemId: string,
  col: number,
  row: number,
  rotated: boolean
): boolean {
  if (!canPlaceInGrid(state, itemId, col, row, rotated, itemId)) return false;
  state.backpackGrid = state.backpackGrid.filter((p) => p.id !== itemId);
  state.backpackGrid.push({ id: itemId, col, row, rotated });
  syncBackpackIds(state);
  return true;
}

export function removeFromGrid(state: RunState, itemId: string): void {
  state.backpackGrid = state.backpackGrid.filter((p) => p.id !== itemId);
  syncBackpackIds(state);
}

export function syncBackpackIds(state: RunState): void {
  state.backpack = state.backpackGrid.map((p) => p.id);
}

export function getPackedEntry(state: RunState, itemId: string): PackedItem | undefined {
  return state.backpackGrid.find((p) => p.id === itemId);
}

export function hasItem(state: RunState, id: string): boolean {
  return state.backpack.includes(id);
}

export function logTimeline(
  state: RunState,
  kind: TimelineEntry['kind'],
  message: string,
  stage: TimelineEntry['stage'] = state.currentStage
): void {
  const last = state.timeline[state.timeline.length - 1];
  if (last && last.message === message && Math.abs(state.elapsedSec - last.atSec) < 4) return;
  state.timeline.push({
    atSec: Math.round(state.elapsedSec),
    stage,
    kind,
    message
  });
}

export function showStatus(
  state: RunState,
  message: string,
  tone: RunState['statusTone'] = 'neutral',
  duration = 3.2
): void {
  state.statusMessage = message;
  state.statusTone = tone;
  state.statusTimer = duration;
}

/** Walking speed scales down smoothly as backpack weight climbs. */
export function getMoveSpeedFactor(state: RunState): number {
  const weight = getBackpackWeight(state);
  const weightPenaltyRaw = Math.max(0, weight * 0.042);
  const weightPenalty =
    state.scenario.character.abilityId === 'light_pack'
      ? weightPenaltyRaw * 0.75
      : weightPenaltyRaw;
  const energyFactor = state.energy < 25 ? 0.84 : 1.0;
  const charBonus = state.scenario.character.abilityId === 'quick_step' ? 1.12 : 1.0;
  return Math.max(0.62, (1.0 - weightPenalty) * energyFactor * charBonus);
}

/** Jump height scales down smoothly as backpack weight climbs (heavier bag = lower jumps!). */
export function getJumpVelocityFactor(state: RunState): number {
  const weight = getBackpackWeight(state);
  const raw = weight * 0.036;
  const penalty =
    state.scenario.character.abilityId === 'light_pack' ? raw * 0.75 : raw;
  return Math.max(0.7, 1.0 - penalty);
}

/**
 * Computes how long it takes to dig out the ID card from the 4x4 backpack at the gate.
 * A cluttered, heavy, or badly packed (buried) bag slows the search while the clock keeps running!
 */
export function getIdSearchInfo(state: RunState): { durationSec: number; isBuried: boolean } {
  const cfg = state.data.scenarios.arrival;
  const mult = state.scenario.difficulty.arrival.searchTimeMultiplier;
  const weight = getBackpackWeight(state);
  const itemCount = state.backpack.length;
  const entry = state.backpackGrid.find((p) => p.id === 'student_id');
  const isBuried = entry
    ? entry.row >= 2 ||
      state.backpackGrid.some((p) => p.id !== 'student_id' && p.row < entry.row)
    : itemCount >= 4;

  const raw =
    cfg.baseBagSearchSec +
    Math.max(0, itemCount - 1) * cfg.searchSecPerItem +
    weight * cfg.searchSecPerKg +
    (isBuried ? cfg.buriedItemBonusSec : 0);

  return {
    durationSec: Math.round(Math.min(6.0, Math.max(0.6, raw * mult)) * 10) / 10,
    isBuried
  };
}

/** Computes final run score from time left, energy, money (if wallet packed) and bag condition. */
export function computeFinalScore(state: RunState): number {
  const outcome = state.arrivalOutcome;
  if (outcome === 'gave_up') return 0;
  const base =
    Math.max(0, state.timeRemainingSec) * 10 +
    Math.max(0, state.energy) * 4 +
    (hasItem(state, 'wallet') ? Math.max(0, state.money) * 5 : 0) +
    Math.max(0, state.bagCondition) * 5;
  const outcomeBonus =
    outcome === 'early'
      ? 600
      : outcome === 'on_time'
        ? 400
        : outcome === 'just_in_time'
          ? 240
          : outcome === 'late'
            ? 120
            : 0;
  const penalty =
    (state.usedVisitorRegister ? 90 : 0) + state.wrongDoorsChecked * 35;
  return Math.max(
    0,
    Math.round((base + outcomeBonus - penalty) * state.scenario.difficulty.scoreMultiplier)
  );
}
