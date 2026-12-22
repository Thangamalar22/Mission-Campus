import {
  createRng,
  decodeJourneyCode,
  encodeJourneyCode,
  hashString,
  rngPick,
  rngRange,
  rngWeighted
} from './rng';
import type {
  ActiveSituations,
  ArrivalMudSeed,
  BusRouteStop,
  BusScheduleEntry,
  BusStopSituationId,
  CampusSituationId,
  DestinationId,
  DifficultyId,
  EventObstacleSeed,
  GameDataBundle,
  GeneratedScenario,
  HomeSituationId,
  HomeSpotId,
  OnBusSituationId,
  RoadSituationId,
  ScheduledBusEvent,
  WeatherId
} from './types';

export interface GenerateOptions {
  seed?: number;
  journeyCode?: string;
  difficulty?: DifficultyId;
  destination?: DestinationId;
  characterId?: string;
  weatherOverride?: WeatherId;
  eventOverride?: 'breakdown' | 'traffic' | 'diversion';
  keysSpotOverride?: HomeSpotId;
  forceHiddenKeys?: boolean;
}

export function generateScenario(
  data: GameDataBundle,
  opts: GenerateOptions = {}
): GeneratedScenario {
  let seed = opts.seed ?? hashString(`CQ-${Math.floor(Date.now() / 1000)}`);
  let difficultyId: DifficultyId = opts.difficulty ?? data.difficulties.defaultDifficulty;
  let destinationId: DestinationId | undefined = opts.destination;

  if (opts.journeyCode) {
    const parsed = decodeJourneyCode(opts.journeyCode);
    if (parsed) {
      seed = parsed.seed;
      difficultyId = parsed.difficulty;
      destinationId = parsed.destination;
    }
  }

  const rng = createRng(seed);
  const difficulty = data.difficulties.difficulties[difficultyId];

  // College is the only destination in this release.
  const destination =
    data.scenarios.destinations.find((d) => d.id === 'college') ??
    data.scenarios.destinations[0];
  void destinationId;

  const weather = opts.weatherOverride
    ? data.scenarios.weathers.find((w) => w.id === opts.weatherOverride) ??
      data.scenarios.weathers[1]
    : rngWeighted(rng, data.scenarios.weathers);

  const character = opts.characterId
    ? data.characters.characters.find((c) => c.id === opts.characterId) ??
      data.characters.characters[0]
    : rngPick(rng, data.characters.characters);

  const targetRoute = rngPick(rng, destination.routes);
  const unexpectedEvent = opts.eventOverride
    ? data.scenarios.unexpectedEvents.find((e) => e.id === opts.eventOverride) ??
      data.scenarios.unexpectedEvents[0]
    : rngPick(rng, data.scenarios.unexpectedEvents);

  // Build deterministic puddle layout along the sidewalk/curb (iso coordinates u: -200..220, v: 2..56)
  const puddleCount = Math.max(
    1,
    Math.round(weather.puddleCount * (0.85 + (difficulty.puddleMultiplier - 0.7) * 0.4))
  );
  const puddleSeeds: Array<{ u: number; v: number; size: 'small' | 'med' | 'large' }> = [];
  const sizes: Array<'small' | 'med' | 'large'> = ['small', 'med', 'large'];

  let tries = 0;
  while (puddleSeeds.length < puddleCount && tries < 80) {
    tries++;
    const u = Math.round(rngRange(rng, -185, 200));
    const v = Math.round(rngRange(rng, 4, 52));
    // Keep right under the bus shelter canopy dry (u: -44..44, v: -6..34)
    if (u > -50 && u < 50 && v < 34) continue;
    // Avoid overlapping existing puddles tightly
    const tooClose = puddleSeeds.some((p) => Math.hypot(p.u - u, (p.v - v) * 1.4) < 52);
    if (tooClose) continue;
    puddleSeeds.push({ u, v, size: rngPick(rng, sizes) });
  }

  // Build bus arrival schedule: 1-3 distractors mixed with the target route, looping cleanly
  const distractors = [...data.scenarios.distractorRoutes];
  for (let i = distractors.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [distractors[i], distractors[j]] = [distractors[j], distractors[i]];
  }
  const pickedDistractors = distractors.slice(0, Math.min(difficulty.distractorCount, 3));

  const busInterval = data.scenarios.busStop.busIntervalSec + difficulty.busDelaySec;
  const sequence: Array<{ code: string; label: string; isCorrect: boolean; accent: string }> = [
    ...pickedDistractors.map((d) => ({
      code: d.code,
      label: d.label,
      isCorrect: false,
      accent: d.color
    }))
  ];
  // Put the first correct bus at slot 1 or 2 so player sees a real choice without long waiting
  const insertAt = Math.min(sequence.length, 1 + Math.floor(rng() * 1.5));
  sequence.splice(insertAt, 0, {
    code: targetRoute,
    label: destination.shortName,
    isCorrect: true,
    accent: '#2d7d7d'
  });

  const busSchedule: BusScheduleEntry[] = [];
  for (let cycle = 0; cycle < 4; cycle++) {
    for (let i = 0; i < sequence.length; i++) {
      const s = sequence[i];
      busSchedule.push({
        routeCode: s.code,
        destinationLabel: s.label,
        isCorrect: s.isCorrect,
        arriveAtSec: 3.5 + (cycle * sequence.length + i) * busInterval,
        accentColor: s.accent
      });
    }
  }

  const baseFare = 12;
  const busFare =
    character.abilityId === 'discount_pass' ? Math.round(baseFare * 0.8) : baseFare;

  // Distribute all Home items deterministically across the 3-room layout (8 searchable spots).
  // Natural item placement keeps the kitchen & entrance intuitive while shuffling ID & wallet!
  const spots: HomeSpotId[] = [
    'bed',
    'desk',
    'drawers',
    'shelf',
    'sofa',
    'kitchen_counter',
    'wardrobe',
    'umbrella_stand'
  ];
  const homeLoot: Record<HomeSpotId, string[]> = {
    bed: [],
    desk: [],
    drawers: [],
    shelf: [],
    sofa: [],
    kitchen_counter: [],
    wardrobe: [],
    umbrella_stand: []
  };
  const keySpots: HomeSpotId[] = ['bed', 'desk', 'drawers', 'shelf', 'sofa', 'wardrobe'];
  const shuffledSpots = [...keySpots];
  for (let i = shuffledSpots.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [shuffledSpots[i], shuffledSpots[j]] = [shuffledSpots[j], shuffledSpots[i]];
  }
  // Place ID card and wallet in distinct seeded bedroom/living spots
  homeLoot[shuffledSpots[0]].push('student_id');
  homeLoot[shuffledSpots[1]].push('wallet');

  // Natural thematic spots for kitchen & entrance essentials
  const placed = new Set<string>(['student_id', 'wallet']);
  if (data.items.items.some((it) => it.id === 'umbrella')) {
    homeLoot.umbrella_stand.push('umbrella');
    placed.add('umbrella');
  }
  if (data.items.items.some((it) => it.id === 'lunch_box')) {
    homeLoot.kitchen_counter.push('lunch_box');
    placed.add('lunch_box');
  }
  if (data.items.items.some((it) => it.id === 'water_bottle')) {
    homeLoot.kitchen_counter.push('water_bottle');
    placed.add('water_bottle');
  }

  // Spread remaining items evenly across the other searchable spots
  const restIds = data.items.items.map((it) => it.id).filter((id) => !placed.has(id));
  for (let i = restIds.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [restIds[i], restIds[j]] = [restIds[j], restIds[i]];
  }
  const restSpots = [...spots].filter((s) => s !== 'umbrella_stand');
  restIds.forEach((id, idx) => {
    const targetSpot = restSpots[(idx + 2) % restSpots.length];
    homeLoot[targetSpot].push(id);
  });

  // Stage 2 uses a brisk real-time clock scaled from destination deadline (in seconds)
  const deadlineSec = Math.round(destination.deadlineMinutes * 3.2 * difficulty.timeMultiplier);

  // Stage 3: Deterministic On the Bus stops, braking/turning/pothole events & seat release
  const onBusCfg = data.scenarios.onBus;
  const onBusDiff = difficulty.onBus;
  const stopsPool = [...onBusCfg.intermediateStops];
  for (let i = stopsPool.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [stopsPool[i], stopsPool[j]] = [stopsPool[j], stopsPool[i]];
  }
  const stopSpacingSec = onBusDiff.rideDurationSec / (onBusCfg.stopsBeforeDestination + 1);
  const busStops: BusRouteStop[] = [];
  for (let i = 0; i < onBusCfg.stopsBeforeDestination; i++) {
    busStops.push({
      index: i + 1,
      name: stopsPool[i % stopsPool.length],
      atSec: Math.round((i + 1) * stopSpacingSec * 10) / 10,
      isDestination: false
    });
  }
  busStops.push({
    index: onBusCfg.stopsBeforeDestination + 1,
    name: destination.shortName,
    atSec: onBusDiff.rideDurationSec,
    isDestination: true
  });

  // Deterministic braking, turns & potholes distributed smoothly across the ride
  const busMotionEvents: ScheduledBusEvent[] = [];
  const startPad = Math.max(3.6, onBusDiff.warningLeadSec + 1.2);
  const endPad = onBusDiff.rideDurationSec - 3.2;
  const usableSpan = Math.max(8, endPad - startPad);
  const slotLen = usableSpan / Math.max(1, onBusDiff.eventCount);
  for (let i = 0; i < onBusDiff.eventCount; i++) {
    const evDef = rngPick(rng, onBusCfg.eventTypes);
    const jitter = rngRange(rng, 0.15, 0.72) * slotLen;
    const minPrevEnd =
      i > 0
        ? busMotionEvents[i - 1].atSec +
          busMotionEvents[i - 1].durationSec +
          Math.max(1.2, onBusDiff.warningLeadSec * 0.7)
        : startPad;
    const atSec = Math.min(endPad, Math.max(minPrevEnd, startPad + i * slotLen + jitter));
    busMotionEvents.push({
      type: evDef.id,
      label: evDef.label,
      atSec: Math.round(atSec * 10) / 10,
      durationSec: onBusCfg.eventDurationSec,
      force: evDef.force * onBusDiff.eventForceMultiplier,
      direction: evDef.direction,
      shake: evDef.shake
    });
  }

  // Seeded moment when a seated commuter stands up and frees a seat
  const shouldFreeSeat = rng() <= onBusDiff.seatFreeChance;
  const busSeatReleaseAtSec = shouldFreeSeat
    ? Math.round(rngRange(rng, onBusCfg.seatReleaseWindowSec[0], onBusCfg.seatReleaseWindowSec[1]) * 10) / 10
    : null;
  const busSeatReleaseIndex = Math.floor(rng() * Math.max(1, Math.min(onBusDiff.occupiedSeatCount, onBusCfg.seatCount)));

  // Stage 4: Unexpected Event deterministic wait, auto fare, clue & On Foot obstacles
  const evCfg = data.scenarios.eventStage;
  const evDiff = difficulty.eventStage;
  const baseWait = evCfg.waitBaseSec[unexpectedEvent.id] ?? 12;
  const waitJitter = rngRange(rng, -evCfg.waitJitterSec * 0.45, evCfg.waitJitterSec * 0.55);
  const eventWaitSec = Math.max(
    6,
    Math.round((baseWait + waitJitter) * evDiff.waitMultiplier * 10) / 10
  );
  const eventWaitIsShort = waitJitter <= 0.5;
  const cluePool = evCfg.conductorClues[unexpectedEvent.id][eventWaitIsShort ? 'short' : 'long'];
  const eventConductorClue = rngPick(rng, cluePool);
  const eventAutoFare =
    character.abilityId === 'discount_pass'
      ? Math.round(unexpectedEvent.autoFare * 0.8)
      : unexpectedEvent.autoFare;

  // Seeded obstacles along the On Foot stretch (x: footStartX + 60 .. footFinishX - 70)
  const eventObstacles: EventObstacleSeed[] = [];
  const obsStart = evCfg.footStartX + 60;
  const obsEnd = evCfg.footFinishX - 70;
  const obsSpan = Math.max(120, obsEnd - obsStart);
  const obsCount = evDiff.obstacleCount;
  const carColors = ['#c95a44', '#4d6f8a', '#d99b26', '#6b8e5e', '#8c5a7a'];
  for (let i = 0; i < obsCount; i++) {
    const slotX = obsStart + ((i + rngRange(rng, 0.2, 0.8)) * obsSpan) / obsCount;
    const roll = rng();
    if (roll < 0.36) {
      eventObstacles.push({
        kind: 'puddle',
        x: Math.round(slotX),
        y: Math.round(rngRange(rng, 224, 276))
      });
    } else if (roll < 0.7) {
      eventObstacles.push({
        kind: 'barrier',
        x: Math.round(slotX),
        y: Math.round(rngRange(rng, 224, 278))
      });
    } else {
      eventObstacles.push({
        kind: 'vehicle',
        x: Math.round(slotX),
        y: Math.round(rngRange(rng, 232, 278)),
        speed: Math.round(evDiff.vehicleSpeed * rngRange(rng, 0.85, 1.18)),
        color: rngPick(rng, carColors)
      });
    }
  }

  // Stage 5: Deterministic Arrival target classroom, clues & muddy courtyard patches
  const arrCfg = data.scenarios.arrival;
  const arrDiff = difficulty.arrival;
  const arrivalCorrectDoorIndex = Math.floor(rng() * arrCfg.doors.length);
  const targetDoor = arrCfg.doors[arrivalCorrectDoorIndex];
  const wrongDoor = arrCfg.doors[(arrivalCorrectDoorIndex + 1) % arrCfg.doors.length];

  const arrivalMudPatches: ArrivalMudSeed[] = [];
  let mudTries = 0;
  while (arrivalMudPatches.length < arrDiff.mudCount && mudTries < 60) {
    mudTries++;
    const mx = Math.round(rngRange(rng, 212, 548));
    const my = Math.round(rngRange(rng, 232, 312));
    if (arrivalMudPatches.some((m) => Math.hypot(m.x - mx, (m.y - my) * 1.4) < 58)) continue;
    arrivalMudPatches.push({
      x: mx,
      y: my,
      rx: Math.round(rngRange(rng, 18, 28)),
      ry: Math.round(rngRange(rng, 9, 13))
    });
  }

  const arrivalSignClue = `Notice: Attendance today in ${targetDoor.wing} Wing (${targetDoor.sign}).`;
  const arrivalStudentClue = `Student: "Roll call got moved to the ${targetDoor.wing.toLowerCase()} door — ${targetDoor.name}!"`;
  const arrivalHelperClue = `Helper: "Not ${wrongDoor.name} — try the ${targetDoor.wing.toLowerCase()} entrance."`;

  // Pick 1-2 linked situations per level (Easy: 1, Normal: 1-2, Hard/Expert: 2)
  const pickN = <T,>(pool: T[], count: number): T[] => {
    const copy = [...pool];
    for (let i = copy.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy.slice(0, Math.min(count, copy.length));
  };

  const countFor = (isNormalFlex = false): number => {
    if (difficulty.id === 'easy') return 1;
    if (difficulty.id === 'hard' || difficulty.id === 'expert') return 2;
    return isNormalFlex && rng() > 0.45 ? 2 : 1;
  };

  const isRainy = weather.rainIntensity > 0.25;
  const homePool: HomeSituationId[] = ['power_cut', 'phone_dead', 'hidden_keys', 'water_cut'];
  const busStopPool: BusStopSituationId[] = isRainy
    ? ['delayed_bus', 'overcrowded_bus', 'wrong_route_sign', 'sudden_rain', 'sudden_rain']
    : ['delayed_bus', 'overcrowded_bus', 'wrong_route_sign', 'sudden_rain'];
  const onBusPool: OnBusSituationId[] = ['fare_change', 'bag_snagged', 'blocked_exit', 'help_passenger'];
  const roadPool: RoadSituationId[] = isRainy
    ? ['waterlogging', 'waterlogging', 'signal_failure', 'road_work', 'flat_tyre', 'procession']
    : ['waterlogging', 'road_work', 'flat_tyre', 'procession', 'signal_failure'];
  const campusPool: CampusSituationId[] = ['closed_main_gate', 'classroom_changed', 'security_queue'];

  const pickUnique = <T,>(pool: T[], count: number): T[] => {
    const unique = Array.from(new Set(pickN(pool, pool.length)));
    // Keep rain-linked weighted priority on first slot
    if (unique.length < count) return unique;
    const out: T[] = [];
    for (let guard = 0; guard < 24 && out.length < count; guard++) {
      const cand = rngPick(rng, pool);
      if (!out.includes(cand)) out.push(cand);
    }
    return out;
  };

  const situations: ActiveSituations = {
    home: pickUnique(homePool, countFor(true)),
    busStop: pickUnique(busStopPool, countFor(true)),
    onBus: pickUnique(onBusPool, countFor(true)),
    road: pickUnique(roadPool, countFor(true)),
    campus: pickUnique(campusPool, countFor(true))
  };

  // Hidden keys spot (always one of the guaranteed-reachable spots)
  if (opts.forceHiddenKeys && !situations.home.includes('hidden_keys')) {
    situations.home.push('hidden_keys');
  }
  const keysSpot: HomeSpotId =
    opts.keysSpotOverride ?? rngPick(rng, ['drawers', 'desk', 'sofa', 'wardrobe'] as HomeSpotId[]);

  const roadLabelMap: Record<RoadSituationId, string> = {
    waterlogging: 'Waterlogging',
    road_work: 'Road Work',
    flat_tyre: 'Flat Tyre',
    procession: 'Street Procession',
    signal_failure: 'Signal Failure'
  };
  const roadClueMap: Record<RoadSituationId, string> = {
    waterlogging: 'Knee-deep water ahead — stay on high pavement or take an auto!',
    road_work: 'Crew digging the lane — detour cones ahead.',
    flat_tyre: 'Bus tyre went flat — mechanic is on the way!',
    procession: 'Parade crossing the avenue — slow moving crowd ahead.',
    signal_failure: 'Traffic lights went dark — intersection backed up!'
  };
  const primaryRoad = situations.road[0];
  const roadSituationLabel = roadLabelMap[primaryRoad];
  const roadClue = roadClueMap[primaryRoad];

  return {
    seed,
    journeyCode: encodeJourneyCode(seed, difficulty.id, destination.id),
    difficulty,
    character,
    destination,
    weather,
    targetRoute,
    homeLoot,
    puddleSeeds,
    busSchedule,
    unexpectedEvent,
    busFare,
    deadlineSec,
    busMotionEvents,
    busStops,
    busSeatReleaseAtSec,
    busSeatReleaseIndex,
    eventWaitSec,
    eventWaitIsShort,
    eventAutoFare,
    eventObstacles,
    eventConductorClue,
    arrivalCorrectDoorIndex,
    arrivalMudPatches,
    arrivalSignClue,
    arrivalStudentClue,
    arrivalHelperClue,
    situations,
    keysSpot,
    roadSituationLabel,
    roadClue
  };
}
