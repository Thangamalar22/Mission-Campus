import Phaser from 'phaser';
import {
  buildBusShellCanvas,
  buildHandStrapCanvas,
  buildPoleCanvas,
  buildSeatCanvas,
  buildSkylineTile,
  buildStreetTile,
  buildWindowStopSignCanvas,
  BUS_AISLE_BOUNDS,
  BUS_POLES_X,
  BUS_SEATS,
  BUS_STRAPS_X,
  WINDOW_BAND
} from '../art/busInteriorArt';
import { GAME_WIDTH } from '../art/iso';
import {
  buildCharacterSheet,
  CHAR_FRAME_H,
  CHAR_FRAME_W,
  FACING_ROW,
  type CharFacing
} from '../art/sprites';
import { buildItemIcons } from '../art/uiIcons';
import {
  getBackpackWeight,
  getMoveSpeedFactor,
  hasItem,
  logTimeline,
  showStatus
} from '../state';
import type { BusRouteStop, CharacterPalette, RunState, ScheduledBusEvent } from '../types';
import type { BusStopHooks } from './BusStopScene';
import { HudOverlay, type OnBusHudState } from '../ui/hudOverlay';
import { showLevelTitleCard } from '../ui/levelCard';

interface SeatEntity {
  index: number;
  x: number;
  y: number;
  sitX: number;
  sitY: number;
  occupied: boolean;
  justFreed: boolean;
  sprite: Phaser.GameObjects.Image;
  npcSprite: Phaser.GameObjects.Sprite | null;
  npcKey: string | null;
}

interface CrowdNpc {
  x: number;
  y: number;
  baseX: number;
  facing: CharFacing;
  sprite: Phaser.GameObjects.Sprite;
  shadow: Phaser.GameObjects.Ellipse;
  swayPhase: number;
}

interface WindowStopEntity {
  stop: BusRouteStop;
  sprite: Phaser.GameObjects.Image;
  passed: boolean;
}

const PASSENGER_PALETTES: Array<{ pal: CharacterPalette; hat: boolean; hatCol: string }> = [
  {
    pal: { hair: '#4a3222', skin: '#e3b28b', coat: '#527885', scarf: '#f0c563', pants: '#2f3540', bag: '#754e34', shoes: '#241c17' },
    hat: false,
    hatCol: '#b85c3e'
  },
  {
    pal: { hair: '#211917', skin: '#c4865c', coat: '#708a58', scarf: '#f2e2b6', pants: '#3a3b42', bag: '#4c3a2b', shoes: '#211915' },
    hat: true,
    hatCol: '#c95a44'
  },
  {
    pal: { hair: '#734b30', skin: '#f0c8a8', coat: '#a35c6b', scarf: '#dce6e8', pants: '#303b4a', bag: '#6b4730', shoes: '#261d19' },
    hat: false,
    hatCol: '#2d7d7d'
  },
  {
    pal: { hair: '#2a242b', skin: '#b3744c', coat: '#8a6b48', scarf: '#52b09a', pants: '#2b2d36', bag: '#543e2d', shoes: '#211915' },
    hat: true,
    hatCol: '#4d5d6e'
  },
  {
    pal: { hair: '#946a3f', skin: '#edd0b4', coat: '#596182', scarf: '#e57b63', pants: '#353842', bag: '#6e4e35', shoes: '#2a201b' },
    hat: false,
    hatCol: '#d99b26'
  },
  {
    pal: { hair: '#1e1918', skin: '#d19770', coat: '#b56e45', scarf: '#f2e8cf', pants: '#36404a', bag: '#4f3a2c', shoes: '#241c17' },
    hat: true,
    hatCol: '#2d7d7d'
  }
];

const CONDUCTOR_PALETTE: CharacterPalette = {
  hair: '#2b211a',
  skin: '#cf9268',
  coat: '#1e5858',
  scarf: '#f0c563',
  pants: '#222b33',
  bag: '#6b4528',
  shoes: '#1a1411'
};

/** Stage 3: On the Bus — angled cutaway interior with balance physics, conductor, seats & window stops. */
export class OnBusScene extends Phaser.Scene {
  private state!: RunState;
  private hooks!: BusStopHooks;
  private hud!: HudOverlay;
  private itemIcons: Record<string, HTMLCanvasElement> = {};

  private cabinContainer!: Phaser.GameObjects.Container;
  private dismissCard?: () => void;
  private skylineTile!: Phaser.GameObjects.TileSprite;
  private streetTile!: Phaser.GameObjects.TileSprite;
  private windowRainGfx!: Phaser.GameObjects.Graphics;
  private windowStops: WindowStopEntity[] = [];
  private seats: SeatEntity[] = [];
  private poles: Phaser.GameObjects.Image[] = [];
  private straps: Phaser.GameObjects.Image[] = [];
  private crowd: CrowdNpc[] = [];
  private bellCordGfx!: Phaser.GameObjects.Graphics;
  private stopLampBg!: Phaser.GameObjects.Rectangle;
  private stopLampText!: Phaser.GameObjects.Text;
  private routeStripGfx!: Phaser.GameObjects.Graphics;
  private routeStripTexts: Phaser.GameObjects.Text[] = [];

  // Player state inside the bus aisle
  private pX = 186;
  private pY = 256;
  private pFacing: CharFacing = 'se';
  private pWalkTime = 0;
  private pStepTimer = 0;
  private pSeatedSeatIndex: number | null = null;
  private pHolding = false;
  private pHoldingPole = false;
  private pFallStunTimer = 0;
  private pTilt = 0;

  private playerSprite!: Phaser.GameObjects.Sprite;
  private playerShadow!: Phaser.GameObjects.Ellipse;
  private gripRingGfx!: Phaser.GameObjects.Graphics;
  private worldPromptBg!: Phaser.GameObjects.Rectangle;
  private worldPromptText!: Phaser.GameObjects.Text;

  // Conductor state
  private conductorSprite!: Phaser.GameObjects.Sprite;
  private conductorShadow!: Phaser.GameObjects.Ellipse;
  private conductorBubbleBg!: Phaser.GameObjects.Rectangle;
  private conductorBubbleText!: Phaser.GameObjects.Text;
  private conductorX = 560;
  private conductorY = 248;
  private conductorPhase: 'waiting' | 'approaching' | 'collecting' | 'leaving' | 'done' = 'waiting';
  private conductorSaidNoWallet = false;
  private conductorWaitLogTimer = 0;

  // Motion & balance physics
  private rideElapsedSec = 0;
  private busScrollSpeed = 165;
  private balance = 0; // -1 left fall .. +1 right fall
  private activeEvent: ScheduledBusEvent | null = null;
  private warningEvent: ScheduledBusEvent | null = null;
  private eventWarnedSet = new Set<number>();
  private eventStartedSet = new Set<number>();
  private eventEndedSet = new Set<number>();
  private potholeFlipTimer = 0;
  private potholeDir = 1;
  private strapAngle = 0;
  private strapVel = 0;
  private shakeTimer = 0;
  private shakeMag = 0;
  private cabinOffsetX = 0;
  private cabinOffsetY = 0;

  // Stops & bell
  private bellPulledTimer = 0;
  private bellRequested = false;
  private bellForDestination = false;
  private scheduledNoWalletDropoff = false;
  private dropoffStopName = '';
  private seatReleased = false;
  private stageFinished = false;
  private hudSyncTimer = 0;
  private rainDrops: Array<{ x: number; y: number; spd: number; len: number }> = [];

  // Inputs
  private keys!: {
    W: Phaser.Input.Keyboard.Key;
    A: Phaser.Input.Keyboard.Key;
    S: Phaser.Input.Keyboard.Key;
    D: Phaser.Input.Keyboard.Key;
    UP: Phaser.Input.Keyboard.Key;
    DOWN: Phaser.Input.Keyboard.Key;
    LEFT: Phaser.Input.Keyboard.Key;
    RIGHT: Phaser.Input.Keyboard.Key;
    E: Phaser.Input.Keyboard.Key;
    SPACE: Phaser.Input.Keyboard.Key;
    P: Phaser.Input.Keyboard.Key;
    ESC: Phaser.Input.Keyboard.Key;
  };
  private touchMove = { x: 0, y: 0 };
  private touchHold = false;
  private touchActQueued = false;
  private touchBellQueued = false;
  private prevKeyEDown = false;
  private holdPromptGrace = 0;

  constructor() {
    super('OnBusScene');
  }

  init(): void {
    this.hooks = this.registry.get('busStopHooks') as BusStopHooks;
    this.state = this.registry.get('runState') as RunState;
    this.state.currentStage = 'on_bus';
    this.state.onBusOutcome = null;
    this.state.boughtBusTicket = false;
    this.state.busFalls = 0;
    this.state.statusMessage = '';
    this.state.statusTimer = 0;

    this.rideElapsedSec = 0;
    this.pX = 508; // Start near front door where player just boarded!
    this.pY = 258;
    this.pFacing = 'sw';
    this.pWalkTime = 0;
    this.pStepTimer = 0;
    this.pSeatedSeatIndex = null;
    this.pHolding = false;
    this.pHoldingPole = false;
    this.pFallStunTimer = 0;
    this.pTilt = 0;

    this.conductorX = 562;
    this.conductorY = 248;
    this.conductorPhase = 'waiting';
    this.conductorSaidNoWallet = false;
    this.conductorWaitLogTimer = 0;

    this.balance = 0;
    this.activeEvent = null;
    this.warningEvent = null;
    this.eventWarnedSet.clear();
    this.eventStartedSet.clear();
    this.eventEndedSet.clear();
    this.potholeFlipTimer = 0;
    this.potholeDir = 1;
    this.strapAngle = 0;
    this.strapVel = 0;
    this.shakeTimer = 0;
    this.shakeMag = 0;
    this.cabinOffsetX = 0;
    this.cabinOffsetY = 0;

    this.bellPulledTimer = 0;
    this.bellRequested = false;
    this.bellForDestination = false;
    this.scheduledNoWalletDropoff = false;
    this.dropoffStopName = '';
    this.seatReleased = false;
    this.stageFinished = false;
    this.hudSyncTimer = 0;
    this.touchHold = false;
    this.touchActQueued = false;
    this.touchBellQueued = false;
    this.prevKeyEDown = false;
    this.holdPromptGrace = 0;

    this.windowStops = [];
    this.seats = [];
    this.poles = [];
    this.straps = [];
    this.crowd = [];
    this.routeStripTexts = [];
    this.rainDrops = [];
  }

  create(): void {
    this.cameras.main.setBackgroundColor('#1e1713');
    this.itemIcons = buildItemIcons();

    this.generateTextures();
    this.buildBusInterior();
    this.setupInputs();
    this.setupHud();

    // Subtle rain bed inside the bus (muffled!)
    this.hooks.sound.setRainAmbience(this.state.scenario.weather.rainIntensity * 0.45);
    this.input.once('pointerdown', () => this.hooks.sound.unlock());
    this.input.keyboard?.once('keydown', () => this.hooks.sound.unlock());

    // Helpful crisp onboarding toast (never checklist clutter!)
    const dest = this.state.scenario.destination.shortName;
    if (this.state.scenario.difficulty.onBus.showStopNames) {
      showStatus(
        this.state,
        `On Route ${this.state.scenario.targetRoute} — watch for ${dest} & ring the bell (Space)!`,
        'good',
        4.2
      );
    } else {
      showStatus(
        this.state,
        `Route ${this.state.scenario.targetRoute} — watch the window signs for ${dest}!`,
        'neutral',
        3.6
      );
    }

    logTimeline(
      this.state,
      'info',
      `Riding Route ${this.state.scenario.targetRoute} (${getBackpackWeight(this.state)} kg bag).`,
      'on_bus'
    );

    const busSits = this.state.scenario.situations.onBus;
    const busLabels = busSits.map((s) =>
      s === 'fare_change'
        ? 'Fare Change Needed'
        : s === 'bag_snagged'
          ? 'Bag Snagged'
          : s === 'blocked_exit'
            ? 'Blocked Exit'
            : 'Help a Passenger'
    );
    this.dismissCard = showLevelTitleCard(document.getElementById('app')!, 'on_bus', busLabels);

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.dismissCard?.();
      this.hud?.destroy();
    });
  }

  private replaceCanvas(key: string, canvas: HTMLCanvasElement): void {
    if (this.textures.exists(key)) this.textures.remove(key);
    this.textures.addCanvas(key, canvas);
  }

  private replaceSpriteSheet(key: string, canvas: HTMLCanvasElement): void {
    if (this.textures.exists(key)) this.textures.remove(key);
    this.textures.addSpriteSheet(key, canvas as unknown as HTMLImageElement, {
      frameWidth: CHAR_FRAME_W,
      frameHeight: CHAR_FRAME_H
    });
  }

  private generateTextures(): void {
    const weather = this.state.scenario.weather;
    const sc = this.state.scenario;

    this.replaceCanvas('bus_skyline', buildSkylineTile(weather));
    this.replaceCanvas('bus_street', buildStreetTile(weather));
    this.replaceCanvas('bus_shell', buildBusShellCanvas(sc.targetRoute, sc.destination.shortName));
    this.replaceCanvas('bus_seat', buildSeatCanvas(false));
    this.replaceCanvas('bus_seat_free', buildSeatCanvas(true));
    this.replaceCanvas('bus_pole', buildPoleCanvas(false));
    this.replaceCanvas('bus_pole_glow', buildPoleCanvas(true));
    this.replaceCanvas('bus_strap', buildHandStrapCanvas());

    sc.busStops.forEach((st, idx) => {
      this.replaceCanvas(
        `bus_stop_sign_${idx}`,
        buildWindowStopSignCanvas(st.name, st.isDestination)
      );
    });

    this.replaceSpriteSheet(
      'player_sheet',
      buildCharacterSheet(sc.character.palette, true)
    );
    this.replaceSpriteSheet(
      'conductor_sheet',
      buildCharacterSheet(CONDUCTOR_PALETTE, true, true, '#d99b26')
    );
    PASSENGER_PALETTES.forEach((p, i) => {
      this.replaceSpriteSheet(
        `bus_pax_${i}`,
        buildCharacterSheet(p.pal, false, p.hat, p.hatCol)
      );
    });
  }

  private buildBusInterior(): void {
    this.cabinContainer = this.add.container(0, 0);

    const winH = WINDOW_BAND.yBottom - WINDOW_BAND.yTop;
    // 1. Parallax sky & distant town behind the windows
    this.skylineTile = this.add
      .tileSprite(0, WINDOW_BAND.yTop, GAME_WIDTH, winH, 'bus_skyline')
      .setOrigin(0, 0)
      .setDepth(-500);
    this.cabinContainer.add(this.skylineTile);

    // 2. Midground street facade scrolling past
    this.streetTile = this.add
      .tileSprite(0, WINDOW_BAND.yTop, GAME_WIDTH, winH, 'bus_street')
      .setOrigin(0, 0)
      .setDepth(-450);
    this.cabinContainer.add(this.streetTile);

    // 3. Scrolling stop signs & shelters positioned behind the window frame
    this.state.scenario.busStops.forEach((stop, idx) => {
      const startX = 300 + stop.atSec * this.busScrollSpeed;
      const sprite = this.add
        .image(startX, WINDOW_BAND.yTop, `bus_stop_sign_${idx}`)
        .setOrigin(0.5, 0)
        .setDepth(-410);
      this.cabinContainer.add(sprite);
      this.windowStops.push({ stop, sprite, passed: false });
    });

    // 4. Rain streaks across the window glass
    this.windowRainGfx = this.add.graphics().setDepth(-380);
    this.cabinContainer.add(this.windowRainGfx);
    const rainCount = Math.round(this.state.scenario.weather.rainIntensity * 48);
    for (let i = 0; i < rainCount; i++) {
      this.rainDrops.push({
        x: WINDOW_BAND.left + Math.random() * (WINDOW_BAND.right - WINDOW_BAND.left),
        y: WINDOW_BAND.yTop + Math.random() * winH,
        spd: 170 + Math.random() * 80,
        len: 6 + Math.random() * 6
      });
    }

    // 5. Cutaway bus interior shell (with transparent window openings!)
    const shell = this.add.image(0, 0, 'bus_shell').setOrigin(0, 0).setDepth(-300);
    this.cabinContainer.add(shell);

    // 6. Overhead route progress strip (Easy shows stop names, Hard/Norm/Exp show progress dots!)
    this.routeStripGfx = this.add.graphics().setDepth(-200);
    this.cabinContainer.add(this.routeStripGfx);
    this.buildOverheadRouteStrip();

    // 7. STOP REQUESTED lamp near front door bulkhead
    this.stopLampBg = this.add
      .rectangle(526, 41, 86, 18, 0x3b2a24)
      .setStrokeStyle(2, 0x2b211a)
      .setDepth(-195);
    this.stopLampText = this.add
      .text(526, 41, 'STOP BELL', {
        fontFamily: '"Courier New", monospace',
        fontSize: '8px',
        fontStyle: 'bold',
        color: '#8f7d69'
      })
      .setOrigin(0.5, 0.5)
      .setDepth(-194);
    this.cabinContainer.add([this.stopLampBg, this.stopLampText]);

    // 8. Hanging yellow hand straps (sway with bus physics!)
    for (const sx of BUS_STRAPS_X) {
      const strap = this.add
        .image(sx, 75, 'bus_strap')
        .setOrigin(0.5, 0)
        .setDepth(180);
      this.cabinContainer.add(strap);
      this.straps.push(strap);
    }

    // 9. Overhead braided bell cord (clickable/tappable to ring the bell!)
    this.bellCordGfx = this.add.graphics().setDepth(190);
    this.cabinContainer.add(this.bellCordGfx);
    const cordHit = this.add
      .rectangle(300, 66, 540, 26, 0x000000, 0)
      .setInteractive({ useHandCursor: true });
    cordHit.on('pointerdown', () => {
      this.touchBellQueued = true;
    });
    this.cabinContainer.add(cordHit);

    // 10. 6 Angled window seats + seeded seated passengers
    const occupiedTarget = Math.min(
      BUS_SEATS.length,
      this.state.scenario.difficulty.onBus.occupiedSeatCount
    );
    const seatIndices = [0, 1, 2, 3, 4, 5];
    // Keep release index always among the occupied seats
    const releaseIdx = Math.min(this.state.scenario.busSeatReleaseIndex, occupiedTarget - 1);
    const occupiedSet = new Set<number>();
    if (occupiedTarget > 0) occupiedSet.add(releaseIdx);
    // Spread remaining occupied seats naturally from back to front
    let seedShift = this.state.scenario.seed % 6;
    for (let i = 0; i < seatIndices.length && occupiedSet.size < occupiedTarget; i++) {
      occupiedSet.add((i + seedShift) % seatIndices.length);
    }

    BUS_SEATS.forEach((def, idx) => {
      const isOccupied = occupiedSet.has(idx);
      const seatImg = this.add
        .image(def.x, def.y, isOccupied ? 'bus_seat' : 'bus_seat_free')
        .setOrigin(0.5, 44 / 48)
        .setDepth(def.y - 4);
      this.cabinContainer.add(seatImg);

      let npcSprite: Phaser.GameObjects.Sprite | null = null;
      let npcKey: string | null = null;
      if (isOccupied) {
        npcKey = `bus_pax_${idx % PASSENGER_PALETTES.length}`;
        npcSprite = this.add
          .sprite(def.sitX, def.sitY, npcKey, FACING_ROW.se * 4)
          .setOrigin(0.5, 34 / CHAR_FRAME_H)
          .setDepth(def.y - 1);
        this.cabinContainer.add(npcSprite);
      }

      this.seats.push({
        index: def.index,
        x: def.x,
        y: def.y,
        sitX: def.sitX,
        sitY: def.sitY,
        occupied: isOccupied,
        justFreed: false,
        sprite: seatImg,
        npcSprite,
        npcKey
      });
    });

    // 11. Standing aisle crowd (scales with difficulty.onBus.aisleCrowdCount from JSON!)
    const crowdCount = this.state.scenario.difficulty.onBus.aisleCrowdCount;
    const crowdSpots = [
      { x: 112, y: 244 },
      { x: 246, y: 274 },
      { x: 374, y: 242 },
      { x: 422, y: 272 }
    ];
    for (let i = 0; i < Math.min(crowdCount, crowdSpots.length); i++) {
      const cs = crowdSpots[i];
      const paxKey = `bus_pax_${(i + 2) % PASSENGER_PALETTES.length}`;
      const shadow = this.add
        .ellipse(cs.x, cs.y + 1, 14, 5, 0x1f1712, 0.36)
        .setDepth(cs.y - 0.5);
      const facing: CharFacing = i % 2 === 0 ? 'se' : 'sw';
      const spr = this.add
        .sprite(cs.x, cs.y, paxKey, FACING_ROW[facing] * 4)
        .setOrigin(0.5, 34 / CHAR_FRAME_H)
        .setDepth(cs.y);
      this.cabinContainer.add([shadow, spr]);
      this.crowd.push({
        x: cs.x,
        y: cs.y,
        baseX: cs.x,
        facing,
        sprite: spr,
        shadow,
        swayPhase: i * 1.3
      });
    }

    // 12. 3 Vertical brass grab poles
    for (const pxPos of BUS_POLES_X) {
      const pole = this.add
        .image(pxPos, 236, 'bus_pole')
        .setOrigin(0.5, 164 / 170)
        .setDepth(236);
      this.cabinContainer.add(pole);
      this.poles.push(pole);
    }

    // 13. Conductor NPC (walks down aisle to collect fare)
    this.conductorShadow = this.add
      .ellipse(this.conductorX, this.conductorY + 1, 14, 5, 0x1f1712, 0.36)
      .setDepth(this.conductorY - 0.5)
      .setVisible(false);
    this.conductorSprite = this.add
      .sprite(this.conductorX, this.conductorY, 'conductor_sheet', FACING_ROW.sw * 4)
      .setOrigin(0.5, 34 / CHAR_FRAME_H)
      .setDepth(this.conductorY)
      .setVisible(false);
    this.conductorBubbleBg = this.add
      .rectangle(0, 0, 96, 16, 0xfff4bd, 0.96)
      .setStrokeStyle(2, 0x2b211a)
      .setDepth(915)
      .setVisible(false);
    this.conductorBubbleText = this.add
      .text(0, 0, '', {
        fontFamily: '"Courier New", monospace',
        fontSize: '7px',
        fontStyle: 'bold',
        color: '#2b211a'
      })
      .setOrigin(0.5, 0.5)
      .setDepth(916)
      .setVisible(false);
    this.cabinContainer.add([
      this.conductorShadow,
      this.conductorSprite,
      this.conductorBubbleBg,
      this.conductorBubbleText
    ]);

    // 14. Player sprite + shadow + pole grip highlight ring
    this.gripRingGfx = this.add.graphics().setDepth(905);
    this.playerShadow = this.add
      .ellipse(this.pX, this.pY + 1, 15, 6, 0x1f1712, 0.38)
      .setDepth(this.pY - 0.5);
    this.playerSprite = this.add
      .sprite(this.pX, this.pY, 'player_sheet', FACING_ROW[this.pFacing] * 4)
      .setOrigin(0.5, 34 / CHAR_FRAME_H)
      .setDepth(this.pY);
    this.cabinContainer.add([this.gripRingGfx, this.playerShadow, this.playerSprite]);

    // 15. Compact diegetic prompt directly above the player
    this.worldPromptBg = this.add
      .rectangle(0, 0, 88, 14, 0xf6ecd4, 0.96)
      .setStrokeStyle(2, 0x2b211a)
      .setDepth(920)
      .setVisible(false);
    this.worldPromptText = this.add
      .text(0, 0, '', {
        fontFamily: '"Courier New", monospace',
        fontSize: '8px',
        fontStyle: 'bold',
        color: '#2b211a'
      })
      .setOrigin(0.5, 0.5)
      .setDepth(921)
      .setVisible(false);
    this.cabinContainer.add([this.worldPromptBg, this.worldPromptText]);
  }

  private buildOverheadRouteStrip(): void {
    const stops = this.state.scenario.busStops;
    const showNames = this.state.scenario.difficulty.onBus.showStopNames;
    const x0 = 200;
    const x1 = 460;
    const y = 41;

    stops.forEach((st, idx) => {
      const tx = x0 + ((x1 - x0) * idx) / Math.max(1, stops.length - 1);
      const short = showNames
        ? st.name.split(' ')[0].slice(0, 7)
        : st.isDestination
          ? 'DEST'
          : `${idx + 1}`;
      const label = this.add
        .text(tx, y + 11, short, {
          fontFamily: '"Courier New", monospace',
          fontSize: '7px',
          fontStyle: 'bold',
          color: st.isDestination ? '#1e5858' : '#544032'
        })
        .setOrigin(0.5, 0.5)
        .setDepth(-196);
      this.cabinContainer.add(label);
      this.routeStripTexts.push(label);
    });
  }

  private setupInputs(): void {
    const kb = this.input.keyboard!;
    this.keys = {
      W: kb.addKey(Phaser.Input.Keyboard.KeyCodes.W),
      A: kb.addKey(Phaser.Input.Keyboard.KeyCodes.A),
      S: kb.addKey(Phaser.Input.Keyboard.KeyCodes.S),
      D: kb.addKey(Phaser.Input.Keyboard.KeyCodes.D),
      UP: kb.addKey(Phaser.Input.Keyboard.KeyCodes.UP),
      DOWN: kb.addKey(Phaser.Input.Keyboard.KeyCodes.DOWN),
      LEFT: kb.addKey(Phaser.Input.Keyboard.KeyCodes.LEFT),
      RIGHT: kb.addKey(Phaser.Input.Keyboard.KeyCodes.RIGHT),
      E: kb.addKey(Phaser.Input.Keyboard.KeyCodes.E),
      SPACE: kb.addKey(Phaser.Input.Keyboard.KeyCodes.SPACE),
      P: kb.addKey(Phaser.Input.Keyboard.KeyCodes.P),
      ESC: kb.addKey(Phaser.Input.Keyboard.KeyCodes.ESC)
    };
  }

  private setupHud(): void {
    const container = document.getElementById('app')!;
    this.hud = new HudOverlay(container, {
      icons: this.itemIcons,
      getSettings: () => this.hooks.getSettings(),
      onSettingsChange: (patch) => {
        this.hooks.updateSettings(patch);
        if (patch.soundEnabled !== undefined) {
          this.hooks.sound.setEnabled(patch.soundEnabled);
          this.hooks.sound.setRainAmbience(
            patch.soundEnabled ? this.state.scenario.weather.rainIntensity * 0.45 : 0
          );
        }
        this.syncHud();
      },
      onPauseToggle: () => {
        this.state.paused = !this.state.paused;
        this.syncHud();
      },
      onTouchMove: (x, y) => {
        this.touchMove.x = x;
        this.touchMove.y = y;
      },
      onTouchJump: () => {
        // Not used on the bus (kept for interface compatibility)
      },
      onTouchUse: () => {
        this.touchActQueued = true;
      },
      onTouchHold: (down: boolean) => {
        this.touchHold = down;
      },
      onTouchBell: () => {
        this.touchBellQueued = true;
      },
      onToggleUmbrella: () => {},
      onCloseTimetable: () => {},
      onContinue: () => {
        if (this.scene.isActive('OnBusScene')) {
          this.state.currentStage = 'event';
          this.scene.start('EventScene');
        }
      },
      onMainMenu: () => this.hooks.onMainMenu?.(),
      onRestart: (opts) => this.hooks.onRestart(opts)
    });

    this.syncHud();
  }

  private getNearestFreeSeat(): SeatEntity | null {
    let best: SeatEntity | null = null;
    let bestDist = Infinity;
    for (const seat of this.seats) {
      if (seat.occupied) continue;
      const d = Math.hypot(this.pX - seat.x, this.pY - (seat.y + 16));
      if (d < 36 && d < bestDist) {
        best = seat;
        bestDist = d;
      }
    }
    return best;
  }

  private getNearestPoleX(): { x: number; dist: number } {
    let bestX = BUS_POLES_X[0];
    let bestDist = Infinity;
    for (const pxPos of BUS_POLES_X) {
      const d = Math.abs(this.pX - pxPos);
      if (d < bestDist) {
        bestDist = d;
        bestX = pxPos;
      }
    }
    return { x: bestX, dist: bestDist };
  }

  private isNearConductorForFare(): boolean {
    if (this.conductorPhase !== 'collecting') return false;
    return Math.abs(this.pX - this.conductorX) < 58;
  }

  private ringBell(): void {
    this.bellPulledTimer = 0.55;
    this.hooks.sound.playBusBell();

    const cfg = this.state.data.scenarios.onBus;
    const destStop = this.state.scenario.busStops[this.state.scenario.busStops.length - 1];
    const inDestWindow =
      this.rideElapsedSec >= destStop.atSec - cfg.bellWindowBeforeStopSec &&
      this.rideElapsedSec <= destStop.atSec + cfg.bellWindowAfterStopSec;

    if (inDestWindow) {
      this.bellRequested = true;
      this.bellForDestination = true;
      showStatus(
        this.state,
        `Stop requested for ${this.state.scenario.destination.name}!`,
        'good',
        3.0
      );
      logTimeline(
        this.state,
        'good',
        `Rang the bell in time for ${this.state.scenario.destination.name}.`,
        'on_bus'
      );
    } else if (this.rideElapsedSec < destStop.atSec - cfg.bellWindowBeforeStopSec) {
      this.bellRequested = true;
      this.bellForDestination = false;
      showStatus(this.state, 'Too early — watch the window signs for your stop!', 'warn', 2.4);
    } else {
      showStatus(this.state, 'Too late — already passing your stop!', 'warn', 2.4);
    }
  }

  private tryBuyTicket(): void {
    if (this.conductorPhase !== 'collecting') return;
    const hasWallet = hasItem(this.state, 'wallet');
    const fare = this.state.scenario.busFare;

    if (!hasWallet || this.state.money < fare) {
      this.handleNoWalletWithConductor();
      return;
    }

    this.state.money -= fare;
    this.state.boughtBusTicket = true;
    this.conductorPhase = 'leaving';
    this.hooks.sound.playTicketPunch();
    if (this.state.scenario.situations.onBus.includes('fare_change')) {
      this.state.timeRemainingSec = Math.max(1, this.state.timeRemainingSec - 4);
      showStatus(this.state, `Paid $${fare} — conductor hunted for change (-4s).`, 'warn', 3.0);
      logTimeline(
        this.state,
        'delay',
        `Fare change needed for $${fare} ticket — lost 4s waiting for coins.`,
        'on_bus'
      );
    } else {
      showStatus(this.state, `Ticket bought ($${fare})! Enjoy the ride.`, 'good', 2.8);
      logTimeline(
        this.state,
        'good',
        `Bought bus ticket from conductor ($${fare}).`,
        'on_bus'
      );
    }
  }

  private handleNoWalletWithConductor(): void {
    if (this.conductorSaidNoWallet) return;
    this.conductorSaidNoWallet = true;
    this.conductorPhase = 'leaving';
    this.scheduledNoWalletDropoff = true;

    const nextStop =
      this.state.scenario.busStops.find((s) => s.atSec > this.rideElapsedSec + 1.2) ??
      this.state.scenario.busStops[this.state.scenario.busStops.length - 1];
    this.dropoffStopName = nextStop.name;
    this.hooks.sound.playWrong();
    showStatus(
      this.state,
      `No wallet! Conductor lets you off at ${nextStop.name} to walk.`,
      'warn',
      4.5
    );
    logTimeline(
      this.state,
      'delay',
      `Had no wallet for the conductor — getting off at ${nextStop.name} to walk.`,
      'on_bus'
    );
  }

  private finishStage(outcome: 'arrived' | 'missed_stop' | 'no_wallet'): void {
    if (this.stageFinished) return;
    this.stageFinished = true;
    this.state.onBusOutcome = outcome;
    const cfg = this.state.data.scenarios.onBus;

    if (outcome === 'arrived') {
      this.hooks.sound.playBusHiss();
      this.hooks.sound.playSuccess();
      showStatus(
        this.state,
        `Arrived at ${this.state.scenario.destination.name}!`,
        'good',
        4.0
      );
      logTimeline(
        this.state,
        'good',
        `Stepped off at ${this.state.scenario.destination.name}.`,
        'on_bus'
      );
    } else if (outcome === 'missed_stop') {
      this.state.timeRemainingSec = Math.max(
        0,
        this.state.timeRemainingSec - cfg.missedStopTimePenaltySec
      );
      this.state.energy = Math.max(0, this.state.energy - cfg.missedStopEnergyPenalty);
      this.state.walkedFromStop = true;
      this.hooks.sound.playWrong();
      showStatus(
        this.state,
        `Missed your stop! Walked back (-${cfg.missedStopTimePenaltySec}s, -${cfg.missedStopEnergyPenalty} energy).`,
        'warn',
        4.5
      );
      logTimeline(
        this.state,
        'delay',
        `Missed ${this.state.scenario.destination.name} — walked back (-${cfg.missedStopTimePenaltySec}s, -${cfg.missedStopEnergyPenalty} energy).`,
        'on_bus'
      );
    } else {
      this.state.timeRemainingSec = Math.max(
        0,
        this.state.timeRemainingSec - cfg.noWalletTimePenaltySec
      );
      this.state.energy = Math.max(0, this.state.energy - cfg.noWalletEnergyPenalty);
      this.state.walkedFromStop = true;
      this.hooks.sound.playBusHiss();
      showStatus(
        this.state,
        `Got off at ${this.dropoffStopName} (no wallet) — walking (-${cfg.noWalletTimePenaltySec}s).`,
        'warn',
        4.5
      );
      logTimeline(
        this.state,
        'delay',
        `No wallet — got off at ${this.dropoffStopName} and walked (-${cfg.noWalletTimePenaltySec}s, -${cfg.noWalletEnergyPenalty} energy).`,
        'on_bus'
      );
    }

    this.syncHud();

    // Advance seamlessly into Stage 4: Unexpected Event
    this.time.delayedCall(1200, () => {
      if (this.scene.isActive('OnBusScene')) {
        this.state.currentStage = 'event';
        this.scene.start('EventScene');
      }
    });
  }

  private getHudState(): OnBusHudState {
    const showNames = this.state.scenario.difficulty.onBus.showStopNames;
    const nextWs =
      this.windowStops.find((ws) => !ws.passed) ??
      this.windowStops[this.windowStops.length - 1];
    const nextStop = nextWs.stop;
    const hasFreeSeat = this.getNearestFreeSeat() !== null;
    const nearConductor = this.isNearConductorForFare();
    const canPay = nearConductor && hasItem(this.state, 'wallet') && this.state.money >= this.state.scenario.busFare;

    let actLabel = '';
    if (canPay) actLabel = `PAY $${this.state.scenario.busFare}`;
    else if (this.pSeatedSeatIndex !== null) actLabel = 'STAND';
    else if (hasFreeSeat) actLabel = 'SIT';

    const ev = this.activeEvent ?? this.warningEvent;
    let warnProgress = 0;
    if (this.warningEvent) {
      const lead = this.state.scenario.difficulty.onBus.warningLeadSec;
      const remain = Math.max(0, this.warningEvent.atSec - this.rideElapsedSec);
      warnProgress = Math.max(0, Math.min(1, 1 - remain / Math.max(0.1, lead)));
    }

    return {
      balance: this.balance,
      showBalanceMeter:
        (this.activeEvent !== null || this.warningEvent !== null || Math.abs(this.balance) > 0.08) &&
        this.pSeatedSeatIndex === null &&
        !this.stageFinished,
      warningLabel: ev ? ev.label : null,
      warningType: ev ? ev.type : null,
      warningIsActive: this.activeEvent !== null,
      warningProgress: warnProgress,
      warningDirection:
        ev?.type === 'turn_left'
          ? -1
          : ev?.type === 'turn_right'
            ? 1
            : ev?.type === 'brake'
              ? 1
              : 0,
      isHolding: this.pHolding,
      isHoldingPole: this.pHoldingPole,
      isSeated: this.pSeatedSeatIndex !== null,
      actLabel,
      showStopNames: showNames,
      nextStopLabel: showNames ? nextStop.name : 'Watch window',
      bellRequested: this.bellRequested
    };
  }

  private syncHud(): void {
    this.hud.sync(this.state, {
      sheltered: true,
      timetableVisible: false,
      stageFinished: this.stageFinished,
      activeBus: null,
      nextBusInSec: null,
      puddlesHit: 0,
      stageLabel: 'ON BUS',
      canWalkOption: false,
      onBus: this.getHudState()
    });
  }

  update(_time: number, rawDelta: number): void {
    const dt = Math.min(0.05, rawDelta / 1000);
    const reduced = this.hooks.getSettings().reducedMotion;

    if (Phaser.Input.Keyboard.JustDown(this.keys.P) || Phaser.Input.Keyboard.JustDown(this.keys.ESC)) {
      this.state.paused = !this.state.paused;
      this.syncHud();
    }

    if (this.state.paused || this.stageFinished) {
      this.hudSyncTimer += dt;
      if (this.hudSyncTimer > 0.15) {
        this.hudSyncTimer = 0;
        this.syncHud();
      }
      return;
    }

    const cfg = this.state.data.scenarios.onBus;

    // 1. Advance timers (carried forward seamlessly from Bus Stop!)
    this.rideElapsedSec += dt;
    this.state.elapsedSec += dt;
    this.state.timeRemainingSec = Math.max(0, this.state.timeRemainingSec - dt);
    if (this.state.statusTimer > 0) {
      this.state.statusTimer -= dt;
      if (this.state.statusTimer <= 0) this.state.statusMessage = '';
    }
    if (this.bellPulledTimer > 0) this.bellPulledTimer -= dt;
    if (this.pFallStunTimer > 0) this.pFallStunTimer -= dt;
    if (this.holdPromptGrace > 0) this.holdPromptGrace -= dt;

    // Energy drain: sitting saves energy!
    const drainRate =
      this.pSeatedSeatIndex !== null ? cfg.sittingEnergyDrainPerSec : cfg.standingEnergyDrainPerSec;
    this.state.energy = Math.max(0, this.state.energy - drainRate * dt);

    // 2. Motion events (braking, turns, potholes from journey seed)
    this.updateMotionEvents(dt);

    // 3. Player inputs (Move, Hold Pole, Sit/Stand, Pay Fare, Ring Bell)
    let ix = 0;
    let iy = 0;
    if (this.keys.A.isDown || this.keys.LEFT.isDown) ix -= 1;
    if (this.keys.D.isDown || this.keys.RIGHT.isDown) ix += 1;
    if (this.keys.W.isDown || this.keys.UP.isDown) iy -= 1;
    if (this.keys.S.isDown || this.keys.DOWN.isDown) iy += 1;
    ix += this.touchMove.x;
    iy += this.touchMove.y;

    const eDown = this.keys.E.isDown;
    const eJustPressed = eDown && !this.prevKeyEDown;
    this.prevKeyEDown = eDown;

    const actPressed = eJustPressed || this.touchActQueued;
    this.touchActQueued = false;

    const bellPressed = Phaser.Input.Keyboard.JustDown(this.keys.SPACE) || this.touchBellQueued;
    this.touchBellQueued = false;
    if (bellPressed) {
      this.ringBell();
    }

    // Contextual tap action: Unsnag bag, Help passenger, Clear exit, Pay fare, Sit, or Stand
    if (actPressed && this.pFallStunTimer <= 0) {
      if (!this.state.bagUnsnagged) {
        this.state.bagUnsnagged = true;
        this.hooks.sound.playInteract();
        showStatus(this.state, 'Unsnagged your backpack strap from the rail!', 'good', 2.4);
        logTimeline(this.state, 'delay', 'Backpack got snagged on a bus rail — freed it.', 'on_bus');
      } else if (
        this.state.scenario.situations.onBus.includes('help_passenger') &&
        !this.state.helpedPassenger &&
        this.pX < 340
      ) {
        this.state.helpedPassenger = true;
        this.state.timeRemainingSec = Math.max(1, this.state.timeRemainingSec - 4);
        this.hooks.sound.playBusBell();
        showStatus(this.state, 'Helped a passenger (-4s) — "I know a shortcut at campus!"', 'good', 3.4);
        logTimeline(
          this.state,
          'good',
          'Helped a fellow passenger on the bus (-4s) — they promised campus directions.',
          'on_bus'
        );
      } else if (!this.state.clearedExitBlock && this.pX > 420) {
        this.state.clearedExitBlock = true;
        this.state.timeRemainingSec = Math.max(1, this.state.timeRemainingSec - 3);
        this.hooks.sound.playInteract();
        showStatus(this.state, 'Excused yourself past the blocked exit (-3s).', 'neutral', 2.4);
        logTimeline(this.state, 'delay', 'Squeezed past a blocked bus exit (-3s).', 'on_bus');
      } else if (this.isNearConductorForFare()) {
        this.tryBuyTicket();
      } else if (this.pSeatedSeatIndex !== null) {
        this.pSeatedSeatIndex = null;
        this.pY = BUS_AISLE_BOUNDS.yMin + 10;
        this.hooks.sound.playStep();
        showStatus(this.state, 'Stood up in the aisle.', 'neutral', 1.4);
      } else if (!this.activeEvent) {
        const seat = this.getNearestFreeSeat();
        if (seat) {
          this.pSeatedSeatIndex = seat.index;
          this.pX = seat.sitX;
          this.pY = seat.sitY;
          this.balance = 0;
          this.pHolding = false;
          this.hooks.sound.playInteract();
          showStatus(this.state, 'Seated — saving energy & safe from braking!', 'good', 2.4);
        }
      }
    }

    // Hold Pole / Strap while E or touch HOLD is held down
    const wantHold = (eDown || this.touchHold) && this.pSeatedSeatIndex === null && this.pFallStunTimer <= 0;
    this.pHolding = wantHold;
    const nearestPole = this.getNearestPoleX();
    this.pHoldingPole = wantHold && nearestPole.dist < 38;

    // Movement down the aisle (standing only; if seated, nudging away stands up!)
    const mag = Math.hypot(ix, iy);
    if (this.pSeatedSeatIndex !== null) {
      if (mag > 0.35 && iy > 0.25) {
        this.pSeatedSeatIndex = null;
        this.pY = BUS_AISLE_BOUNDS.yMin + 12;
      }
      this.pWalkTime = 0;
    } else if (this.pFallStunTimer <= 0) {
      if (mag > 0.08) {
        const nx = ix / Math.max(1, mag);
        const ny = iy / Math.max(1, mag);
        const holdSlow = (this.pHolding ? 0.35 : 1.0) * (!this.state.bagUnsnagged ? 0.28 : 1.0);
        const speed = 104 * getMoveSpeedFactor(this.state) * holdSlow;
        this.pX = Phaser.Math.Clamp(
          this.pX + nx * speed * dt,
          BUS_AISLE_BOUNDS.xMin,
          BUS_AISLE_BOUNDS.xMax
        );
        this.pY = Phaser.Math.Clamp(
          this.pY + ny * speed * dt * 0.72,
          BUS_AISLE_BOUNDS.yMin,
          BUS_AISLE_BOUNDS.yMax
        );
        this.pFacing = nx >= 0 ? 'se' : 'sw';
        this.pWalkTime += dt * (this.pHolding ? 4.5 : 9.2);
        this.pStepTimer -= dt;
        if (this.pStepTimer <= 0 && !this.pHolding) {
          this.pStepTimer = 0.29;
          this.hooks.sound.playStep();
        }
      } else {
        this.pWalkTime = 0;
      }
    }

    // 4. Balance physics during braking, turns & potholes
    this.updateBalancePhysics(dt, ix);

    // 5. Conductor AI & ticket check
    this.updateConductor(dt);

    // 6. Seeded seat freeing up during ride
    this.updateSeatRelease();

    // 7. Scrolling street, window stops & rain
    this.updateScrollingWorld(dt, reduced);

    // 8. Check stop arrival / missed stop / no-wallet dropoff
    this.updateStopsAndOutcome();

    // 9. Update sprites, straps, bell cord, prompts & shake
    this.updateVisuals(dt, reduced);

    // 10. Sync HUD (~10Hz)
    this.hudSyncTimer += dt;
    if (this.hudSyncTimer >= 0.1) {
      this.hudSyncTimer = 0;
      this.syncHud();
    }
  }

  private updateMotionEvents(dt: number): void {
    const events = this.state.scenario.busMotionEvents;
    const lead = this.state.scenario.difficulty.onBus.warningLeadSec;

    this.warningEvent = null;
    this.activeEvent = null;

    for (let i = 0; i < events.length; i++) {
      const ev = events[i];
      const warnAt = ev.atSec - lead;
      const endAt = ev.atSec + ev.durationSec;

      if (this.rideElapsedSec >= warnAt && this.rideElapsedSec < ev.atSec) {
        this.warningEvent = ev;
        if (!this.eventWarnedSet.has(i)) {
          this.eventWarnedSet.add(i);
          this.hooks.sound.playBusWarning();
        }
      } else if (this.rideElapsedSec >= ev.atSec && this.rideElapsedSec <= endAt) {
        this.activeEvent = ev;
        if (!this.eventStartedSet.has(i)) {
          this.eventStartedSet.add(i);
          if (ev.type === 'pothole') {
            this.hooks.sound.playPothole();
            this.shakeTimer = 0.5;
            this.shakeMag = ev.shake;
          } else {
            this.shakeTimer = 0.25;
            this.shakeMag = ev.shake * 0.7;
          }
          // Kick hand straps dynamically!
          this.strapVel += (ev.direction !== 0 ? ev.direction : 1) * 4.2 * ev.force;
        }
        if (ev.type === 'pothole') {
          this.potholeFlipTimer -= dt;
          if (this.potholeFlipTimer <= 0) {
            this.potholeFlipTimer = 0.42;
            this.potholeDir *= -1;
            this.shakeTimer = Math.max(this.shakeTimer, 0.22);
            this.shakeMag = Math.max(this.shakeMag, ev.shake * 0.75);
          }
        }
      } else if (this.rideElapsedSec > endAt && this.eventStartedSet.has(i) && !this.eventEndedSet.has(i)) {
        this.eventEndedSet.add(i);
      }
    }
  }

  private updateBalancePhysics(dt: number, moveInputX: number): void {
    const cfg = this.state.data.scenarios.onBus;
    const rawWeight = getBackpackWeight(this.state);
    const effWeight =
      this.state.scenario.character.abilityId === 'light_pack' ? rawWeight * 0.75 : rawWeight;
    const weightFactor = 1 + effWeight * cfg.weightInstabilityPerKg;

    if (this.pSeatedSeatIndex !== null || this.pFallStunTimer > 0) {
      this.balance *= Math.max(0, 1 - 6 * dt);
      return;
    }

    if (this.activeEvent) {
      const ev = this.activeEvent;
      const pushDir = ev.type === 'pothole' ? this.potholeDir : ev.direction;
      const holdDiv = this.pHoldingPole
        ? cfg.poleHoldStabilityBonus
        : this.pHolding
          ? cfg.strapHoldStabilityBonus
          : 1.0;

      // Push player off-balance (heavier bag amplifies instability!)
      const pushRate = (0.78 * ev.force * weightFactor) / holdDiv;
      this.balance += pushDir * pushRate * dt;

      // Player actively counter-leans by moving left/right
      if (Math.abs(moveInputX) > 0.08) {
        this.balance += moveInputX * cfg.counterLeanPower * dt;
      }

      // Holding pole also pulls balance gently toward center
      if (this.pHolding) {
        this.balance -= Math.sign(this.balance) * (this.pHoldingPole ? 0.52 : 0.26) * dt;
      }

      if (Math.abs(this.balance) >= 1.0) {
        this.triggerFall(ev.label, effWeight);
      }
    } else {
      // Smoothly recover upright when bus rides steadily
      const rec = cfg.balanceRecoveryRate * (this.pHolding ? 2.2 : 1.0) * dt;
      if (Math.abs(this.balance) <= rec) this.balance = 0;
      else this.balance -= Math.sign(this.balance) * rec;
    }
  }

  private triggerFall(causeLabel: string, effWeight: number): void {
    const cfg = this.state.data.scenarios.onBus;
    this.balance = 0;
    this.pFallStunTimer = 1.05;
    this.pHolding = false;
    this.state.busFalls += 1;

    const ePen = cfg.fallEnergyPenalty;
    const bPen = Math.round(cfg.fallBagPenalty * (1 + effWeight * 0.05));
    this.state.energy = Math.max(0, this.state.energy - ePen);
    this.state.bagCondition = Math.max(0, this.state.bagCondition - bPen);
    this.shakeTimer = 0.35;
    this.shakeMag = 5;
    this.hooks.sound.playFall();
    showStatus(
      this.state,
      `Fell during ${causeLabel}! (-${ePen} energy, -${bPen} bag)`,
      'warn',
      2.8
    );
    logTimeline(
      this.state,
      'damage',
      `Lost balance during ${causeLabel} and fell (-${ePen} energy, -${bPen} bag).`,
      'on_bus'
    );
  }

  private updateConductor(dt: number): void {
    const cfg = this.state.data.scenarios.onBus;

    if (this.conductorPhase === 'waiting') {
      if (this.rideElapsedSec >= cfg.conductorArriveAtSec) {
        this.conductorPhase = 'approaching';
        this.conductorSprite.setVisible(true);
        this.conductorShadow.setVisible(true);
        this.conductorBubbleBg.setVisible(true);
        this.conductorBubbleText.setVisible(true);
        showStatus(this.state, 'Conductor is coming down the aisle for fares!', 'neutral', 2.6);
      }
      return;
    }

    if (this.conductorPhase === 'approaching') {
      const targetX = this.pX + 28;
      const dx = targetX - this.conductorX;
      if (Math.abs(dx) <= 6) {
        this.conductorPhase = 'collecting';
        this.conductorSprite.setFrame(FACING_ROW.sw * 4);
      } else {
        this.conductorX += Math.sign(dx) * cfg.conductorWalkSpeed * dt;
        const frame = 1 + (Math.floor(this.rideElapsedSec * 7) % 2);
        this.conductorSprite.setFrame(FACING_ROW[dx >= 0 ? 'se' : 'sw'] * 4 + frame);
      }
    } else if (this.conductorPhase === 'collecting') {
      // Gently follow if player walks far away
      const dx = this.pX + 28 - this.conductorX;
      if (Math.abs(dx) > 48) {
        this.conductorX += Math.sign(dx) * cfg.conductorWalkSpeed * 0.75 * dt;
      }

      const hasWallet = hasItem(this.state, 'wallet');
      const fare = this.state.scenario.busFare;
      if (!hasWallet || this.state.money < fare) {
        this.conductorWaitLogTimer += dt;
        if (this.conductorWaitLogTimer > 1.2) {
          this.handleNoWalletWithConductor();
        }
      }
    } else if (this.conductorPhase === 'leaving') {
      this.conductorX += cfg.conductorWalkSpeed * 0.9 * dt;
      const frame = 1 + (Math.floor(this.rideElapsedSec * 7) % 2);
      this.conductorSprite.setFrame(FACING_ROW.se * 4 + frame);
      if (this.conductorX > 590) {
        this.conductorPhase = 'done';
        this.conductorSprite.setVisible(false);
        this.conductorShadow.setVisible(false);
        this.conductorBubbleBg.setVisible(false);
        this.conductorBubbleText.setVisible(false);
      }
    }

    // Update conductor bubble & position
    const cy = this.conductorY;
    this.conductorSprite.setPosition(this.conductorX, cy).setDepth(cy + 1);
    this.conductorShadow.setPosition(this.conductorX, cy + 1).setDepth(cy + 0.5);

    if (this.conductorPhase !== 'done') {
      let msg = 'Tickets!';
      if (this.conductorPhase === 'collecting') {
        msg = hasItem(this.state, 'wallet')
          ? `Fare $${this.state.scenario.busFare} (E)`
          : 'No wallet?';
      } else if (this.conductorPhase === 'leaving') {
        msg = this.state.boughtBusTicket ? 'Thanks!' : 'Next stop!';
      }
      this.conductorBubbleText.setText(msg).setPosition(this.conductorX, cy - 42);
      this.conductorBubbleBg
        .setSize(this.conductorBubbleText.width + 8, 13)
        .setPosition(this.conductorX, cy - 42);
    }
  }

  private updateSeatRelease(): void {
    const relAt = this.state.scenario.busSeatReleaseAtSec;
    if (this.seatReleased || relAt === null || this.rideElapsedSec < relAt) return;
    this.seatReleased = true;

    const targetIdx = Math.min(this.seats.length - 1, this.state.scenario.busSeatReleaseIndex);
    const seat = this.seats[targetIdx];
    if (!seat || !seat.occupied) return;

    seat.occupied = false;
    seat.justFreed = true;
    seat.sprite.setTexture('bus_seat_free');
    if (seat.npcSprite) {
      seat.npcSprite.destroy();
      seat.npcSprite = null;
    }
    this.hooks.sound.playInteract();
    showStatus(this.state, 'A seat just opened up! Press E near it to sit.', 'good', 2.8);
    logTimeline(this.state, 'info', 'A passenger got off — a window seat opened up.', 'on_bus');
  }

  private updateScrollingWorld(dt: number, reduced: boolean): void {
    const slowdown = this.activeEvent?.type === 'brake' ? 0.42 : 1.0;
    const scrollSpd = this.busScrollSpeed * slowdown;
    if (!reduced) {
      this.skylineTile.tilePositionX += scrollSpd * 0.22 * dt;
      this.streetTile.tilePositionX += scrollSpd * dt;
    }

    // Position stop signs accurately so stop passes center window x = 300 at stop.atSec!
    for (const ws of this.windowStops) {
      const timeLeft = ws.stop.atSec - this.rideElapsedSec;
      ws.sprite.x = 300 + timeLeft * this.busScrollSpeed;
      ws.sprite.setVisible(ws.sprite.x > -90 && ws.sprite.x < GAME_WIDTH + 90);
    }

    // Animated diagonal rain streaks across the window panes
    this.windowRainGfx.clear();
    if (this.rainDrops.length > 0 && !reduced) {
      this.windowRainGfx.lineStyle(1, 0xe8f6fa, 0.55);
      for (const d of this.rainDrops) {
        d.x -= (scrollSpd * 0.45 + 32) * dt;
        d.y += d.spd * dt;
        if (d.y > WINDOW_BAND.yBottom || d.x < WINDOW_BAND.left - 8) {
          d.x = WINDOW_BAND.left + Math.random() * (WINDOW_BAND.right - WINDOW_BAND.left + 40);
          d.y = WINDOW_BAND.yTop - Math.random() * 14;
        }
        if (d.x >= WINDOW_BAND.left && d.x <= WINDOW_BAND.right && d.y >= WINDOW_BAND.yTop) {
          this.windowRainGfx.beginPath();
          this.windowRainGfx.moveTo(Math.round(d.x), Math.round(d.y));
          this.windowRainGfx.lineTo(Math.round(d.x - 4), Math.round(d.y + d.len));
          this.windowRainGfx.strokePath();
        }
      }
    }
  }

  private updateStopsAndOutcome(): void {
    const cfg = this.state.data.scenarios.onBus;
    const stops = this.state.scenario.busStops;
    const destStop = stops[stops.length - 1];

    // Check intermediate stops passing
    for (const ws of this.windowStops) {
      if (!ws.stop.isDestination && !ws.passed && this.rideElapsedSec >= ws.stop.atSec) {
        ws.passed = true;
        if (this.scheduledNoWalletDropoff && ws.stop.name === this.dropoffStopName) {
          this.finishStage('no_wallet');
          return;
        }
        // Reset an early mistimed bell request after passing an intermediate stop
        if (this.bellRequested && !this.bellForDestination) {
          this.bellRequested = false;
        }
      }
    }

    // Check destination stop arrival vs missing stop!
    if (this.rideElapsedSec >= destStop.atSec && !this.stageFinished) {
      if (this.scheduledNoWalletDropoff) {
        this.finishStage('no_wallet');
        return;
      }
      if (this.bellForDestination) {
        this.finishStage('arrived');
        return;
      }
      if (this.rideElapsedSec >= destStop.atSec + cfg.bellWindowAfterStopSec) {
        this.finishStage('missed_stop');
        return;
      }
    }
  }

  private updateVisuals(dt: number, reduced: boolean): void {
    const t = this.time.now / 1000;

    // 1. Hand strap spring-pendulum sway!
    const targetForce = this.activeEvent
      ? (this.activeEvent.type === 'pothole' ? this.potholeDir * 0.6 : this.activeEvent.direction) * 0.36
      : 0;
    this.strapVel += (-18 * (this.strapAngle - targetForce) - 4.5 * this.strapVel) * dt;
    this.strapAngle += this.strapVel * dt;
    const strapRot = reduced ? 0 : this.strapAngle + Math.sin(t * 2.1) * 0.03;
    for (const s of this.straps) {
      s.setRotation(strapRot);
    }

    // 2. Braided overhead bell cord (dips down when pulled!)
    const cordPull = this.bellPulledTimer > 0 ? 7 : 0;
    this.bellCordGfx.clear();
    this.bellCordGfx.lineStyle(2, 0x2b211a, 1);
    this.bellCordGfx.beginPath();
    this.bellCordGfx.moveTo(32, 66);
    this.bellCordGfx.lineTo(300, 68 + cordPull);
    this.bellCordGfx.lineTo(568, 66);
    this.bellCordGfx.strokePath();
    this.bellCordGfx.lineStyle(1, 0xc95a44, 1);
    this.bellCordGfx.beginPath();
    this.bellCordGfx.moveTo(32, 66);
    this.bellCordGfx.lineTo(300, 68 + cordPull);
    this.bellCordGfx.lineTo(568, 66);
    this.bellCordGfx.strokePath();
    for (let cx = 92; cx <= 500; cx += 102) {
      const py = 67 + cordPull * 0.8;
      this.bellCordGfx.fillStyle(0x2b211a, 1);
      this.bellCordGfx.fillRect(cx - 2, py, 5, 7);
      this.bellCordGfx.fillStyle(0xf0c563, 1);
      this.bellCordGfx.fillRect(cx - 1, py + 1, 3, 5);
    }

    // 3. STOP REQUESTED lamp
    if (this.bellRequested) {
      const flash = Math.floor(t * 6) % 2 === 0;
      this.stopLampBg.setFillStyle(flash ? 0xc95a44 : 0x963f2e);
      this.stopLampText.setText(this.bellForDestination ? 'STOP NEXT!' : 'STOP SET').setColor('#fff9ea');
    } else {
      this.stopLampBg.setFillStyle(0x3b2a24);
      this.stopLampText.setText('STOP BELL').setColor('#a6927c');
    }

    // 4. Overhead progress dots strip
    this.routeStripGfx.clear();
    const stops = this.state.scenario.busStops;
    const x0 = 200;
    const x1 = 460;
    const y = 39;
    this.routeStripGfx.lineStyle(3, 0x2b211a, 1);
    this.routeStripGfx.beginPath();
    this.routeStripGfx.moveTo(x0, y);
    this.routeStripGfx.lineTo(x1, y);
    this.routeStripGfx.strokePath();
    const totalDur = this.state.scenario.difficulty.onBus.rideDurationSec;
    const progX = x0 + Math.min(1, this.rideElapsedSec / Math.max(1, totalDur)) * (x1 - x0);
    this.routeStripGfx.lineStyle(2, 0x2d7d7d, 1);
    this.routeStripGfx.beginPath();
    this.routeStripGfx.moveTo(x0, y);
    this.routeStripGfx.lineTo(progX, y);
    this.routeStripGfx.strokePath();

    stops.forEach((st, idx) => {
      const tx = x0 + ((x1 - x0) * idx) / Math.max(1, stops.length - 1);
      const passed = this.rideElapsedSec >= st.atSec;
      this.routeStripGfx.fillStyle(0x2b211a, 1);
      this.routeStripGfx.fillCircle(tx, y, st.isDestination ? 5 : 4);
      this.routeStripGfx.fillStyle(
        passed ? 0x4aa19e : st.isDestination ? 0xf0c563 : 0xf6ecd4,
        1
      );
      this.routeStripGfx.fillCircle(tx, y, st.isDestination ? 3 : 2);
    });

    // 5. Pole glow when player is close / holding
    const nearPole = this.getNearestPoleX();
    BUS_POLES_X.forEach((pxPos, idx) => {
      const lit = this.pHoldingPole && Math.abs(pxPos - nearPole.x) < 2;
      this.poles[idx].setTexture(lit ? 'bus_pole_glow' : 'bus_pole');
    });

    // 6. Standing crowd subtle sway
    for (const npc of this.crowd) {
      const sway = reduced ? 0 : this.strapAngle * 0.55 + Math.sin(t * 2.4 + npc.swayPhase) * 0.03;
      npc.sprite.setRotation(sway);
      npc.sprite.setDepth(npc.y);
      npc.shadow.setDepth(npc.y - 0.5);
    }

    // 7. Player sprite, lean tilt, fall tumble & pole grip ring
    const frameCol =
      this.pFallStunTimer > 0
        ? 3
        : this.pSeatedSeatIndex !== null
          ? 0
          : this.pWalkTime > 0
            ? 1 + (Math.floor(this.pWalkTime) % 2)
            : 0;
    const targetTilt = this.pFallStunTimer > 0 ? 1.15 : this.balance * 0.38;
    this.pTilt += (targetTilt - this.pTilt) * Math.min(1, dt * 12);

    const drawY =
      this.pSeatedSeatIndex !== null
        ? this.pY
        : this.pFallStunTimer > 0
          ? this.pY + 5
          : this.pY;

    this.playerSprite
      .setFrame(FACING_ROW[this.pFacing] * 4 + frameCol)
      .setPosition(this.pX, drawY)
      .setRotation(this.pTilt)
      .setDepth(this.pSeatedSeatIndex !== null ? this.seats[this.pSeatedSeatIndex].y + 1 : this.pY);
    this.playerShadow
      .setPosition(this.pX, this.pY + 1)
      .setVisible(this.pSeatedSeatIndex === null)
      .setDepth(this.pY - 0.5);

    this.gripRingGfx.clear();
    if (this.pHolding) {
      this.gripRingGfx.lineStyle(2, this.pHoldingPole ? 0xffe08a : 0x7ad68d, 0.9);
      this.gripRingGfx.strokeCircle(this.pX, drawY - 18, 12);
    }

    // 8. World prompt above player
    let prompt = '';
    if (this.isNearConductorForFare()) {
      prompt = hasItem(this.state, 'wallet')
        ? `E · PAY $${this.state.scenario.busFare}`
        : 'NO WALLET!';
    } else if (this.pSeatedSeatIndex !== null) {
      prompt = 'E · STAND';
    } else if (this.pHolding) {
      prompt = this.pHoldingPole ? 'HOLDING POLE' : 'HOLDING STRAP';
    } else if (this.activeEvent || this.warningEvent) {
      prompt = 'HOLD E · A/D LEAN';
    } else if (this.getNearestFreeSeat()) {
      prompt = 'E · SIT';
    } else if (nearPole.dist < 38) {
      prompt = 'HOLD E · POLE';
    }

    if (prompt && !this.stageFinished) {
      this.worldPromptText.setText(prompt).setPosition(this.pX, drawY - 46).setVisible(true);
      this.worldPromptBg
        .setSize(this.worldPromptText.width + 10, 14)
        .setPosition(this.pX, drawY - 46)
        .setVisible(true);
    } else {
      this.worldPromptText.setVisible(false);
      this.worldPromptBg.setVisible(false);
    }

    // 9. Cabin bump / pothole camera shake
    if (this.shakeTimer > 0 && !reduced) {
      this.shakeTimer -= dt;
      this.cabinOffsetX = Math.round((Math.random() - 0.5) * 2 * this.shakeMag * 0.6);
      this.cabinOffsetY = Math.round((Math.random() - 0.5) * 2 * this.shakeMag);
    } else {
      this.cabinOffsetX = 0;
      this.cabinOffsetY = Math.round(
        reduced ? 0 : Math.sin(t * 9.5) * (this.activeEvent?.type === 'brake' ? 0.3 : 0.6)
      );
    }
    this.cabinContainer.setPosition(this.cabinOffsetX, this.cabinOffsetY);
  }
}
