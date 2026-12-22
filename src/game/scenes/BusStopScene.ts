import Phaser from 'phaser';
import {
  buildBusCanvas,
  BUS_ANCHOR_X,
  BUS_ANCHOR_Y
} from '../art/busArt';
import {
  buildBusPoleCanvas,
  buildGroundCanvas,
  buildLampCanvas,
  buildPlanterCanvas,
  buildPuddleCanvas,
  buildShelterBackCanvas,
  buildShelterRoofCanvas,
  buildShopsCanvas,
  buildTreeCanvas
} from '../art/busStopArt';
import {
  BUS_ROAD_V,
  BUS_STOP_POLE_POS,
  BUS_STOP_U,
  GAME_HEIGHT,
  GAME_WIDTH,
  isoDepth,
  isoToScreen,
  SHELTER_ZONE,
  SIDEWALK_BOUNDS,
  TIMETABLE_POS
} from '../art/iso';
import {
  buildCharacterSheet,
  buildUmbrellaTexture,
  CHAR_FRAME_H,
  CHAR_FRAME_W,
  FACING_ROW,
  type CharFacing
} from '../art/sprites';
import { buildItemIcons } from '../art/uiIcons';
import { SoundEngine } from '../audio';
import {
  getJumpVelocityFactor,
  getMoveSpeedFactor,
  hasItem,
  logTimeline,
  showStatus
} from '../state';
import { unlockAchievement } from '../storage';
import type { BusScheduleEntry, RunState, SettingsState } from '../types';
import { HudOverlay } from '../ui/hudOverlay';
import { showLevelTitleCard } from '../ui/levelCard';

interface PuddleEntity {
  u: number;
  v: number;
  rx: number;
  ry: number;
  sprite: Phaser.GameObjects.Image;
  splashCooldown: number;
}

interface CommuterNpc {
  u: number;
  v: number;
  baseU: number;
  dir: number;
  speed: number;
  facing: CharFacing;
  sprite: Phaser.GameObjects.Sprite;
  shadow: Phaser.GameObjects.Ellipse;
  umbrella?: Phaser.GameObjects.Image;
  waitTimer: number;
  isStroller: boolean;
}

interface RainDrop {
  x: number;
  y: number;
  speed: number;
  len: number;
}

interface SplashFx {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  color: string;
}

interface ActiveBus {
  entry: BusScheduleEntry;
  u: number;
  phase: 'arriving' | 'stopped' | 'departing';
  stopTimer: number;
  doorOpen: boolean;
  wheelPhase: number;
  sprite: Phaser.GameObjects.Image;
  routeBadge: Phaser.GameObjects.Text;
  texKey: string;
  lastDoorState: boolean;
  wrongBuzzCooldown: number;
}

export interface BusStopHooks {
  getSettings: () => SettingsState;
  updateSettings: (patch: Partial<SettingsState>) => void;
  onRestart: (opts: { newSeed: boolean; code?: string; difficulty?: string; weather?: string; destination?: string }) => void;
  onStartNew?: (opts: { characterId: string; difficulty: string }) => void;
  onStartCode?: (opts: { code: string; characterId: string }) => void;
  onMainMenu?: () => void;
  sound: SoundEngine;
}

export class BusStopScene extends Phaser.Scene {
  private state!: RunState;
  private hooks!: BusStopHooks;
  private hud!: HudOverlay;

  // Player physics in iso coordinates
  private pU = -108;
  private pV = 24;
  private pZ = 0;
  private pVz = 0;
  private pFacing: CharFacing = 'se';
  private pWalkTime = 0;
  private pStepTimer = 0;
  private pWetFlash = 0;
  private pSlowTimer = 0;

  private playerSprite!: Phaser.GameObjects.Sprite;
  private playerShadow!: Phaser.GameObjects.Ellipse;
  private playerUmbrella!: Phaser.GameObjects.Image;

  private shelterBack!: Phaser.GameObjects.Image;
  private shelterRoof!: Phaser.GameObjects.Image;
  private lampHalos: Phaser.GameObjects.Arc[] = [];
  private treeSprites: Array<{ sprite: Phaser.GameObjects.Image; baseX: number; phase: number }> = [];
  private puddles: PuddleEntity[] = [];
  private npcs: CommuterNpc[] = [];
  private activeBus: ActiveBus | null = null;
  private nextBusIndex = 0;
  private arrivalLamp!: Phaser.GameObjects.Arc;
  private hintGraphics!: Phaser.GameObjects.Graphics;
  private rainGraphics!: Phaser.GameObjects.Graphics;
  private rippleGraphics!: Phaser.GameObjects.Graphics;

  private rainDrops: RainDrop[] = [];
  private splashParticles: SplashFx[] = [];
  private ripples: Array<{ x: number; y: number; r: number; maxR: number; alpha: number }> = [];

  private keys!: {
    W: Phaser.Input.Keyboard.Key;
    A: Phaser.Input.Keyboard.Key;
    S: Phaser.Input.Keyboard.Key;
    D: Phaser.Input.Keyboard.Key;
    UP: Phaser.Input.Keyboard.Key;
    DOWN: Phaser.Input.Keyboard.Key;
    LEFT: Phaser.Input.Keyboard.Key;
    RIGHT: Phaser.Input.Keyboard.Key;
    SPACE: Phaser.Input.Keyboard.Key;
    E: Phaser.Input.Keyboard.Key;
    ESC: Phaser.Input.Keyboard.Key;
    P: Phaser.Input.Keyboard.Key;
  };

  private touchMove = { x: 0, y: 0 };
  private touchJumpQueued = false;
  private touchUseQueued = false;

  private worldPromptText!: Phaser.GameObjects.Text;
  private worldPromptBg!: Phaser.GameObjects.Rectangle;
  private stageFinished = false;
  private timetableVisible = false;
  private timetableTimer = 0;
  private rainExposureLogTimer = 0;
  private puddlesHit = 0;
  private wasSheltered = false;
  private hudSyncTimer = 0;
  private itemIcons: Record<string, HTMLCanvasElement> = {};
  private cloudSprites: Array<{ obj: Phaser.GameObjects.Rectangle; speed: number }> = [];
  private moodOverlay!: Phaser.GameObjects.Rectangle;
  private triedNoWallet = false;
  private boardingToBus = false;
  private suddenRainActive = false;
  private crowdedBoardsLeft = 0;
  private dismissCard?: () => void;

  constructor() {
    super('BusStopScene');
  }

  init(): void {
    this.hooks = this.registry.get('busStopHooks') as BusStopHooks;
    this.state = this.registry.get('runState') as RunState;
    this.stageFinished = false;
    this.boardingToBus = false;
    this.suddenRainActive = false;
    this.crowdedBoardsLeft = this.state.scenario.situations.busStop.includes('overcrowded_bus') ? 1 : 0;
    this.timetableVisible = false;
    this.timetableTimer = 0;
    this.puddlesHit = 0;
    this.nextBusIndex = 0;
    this.pU = -108;
    this.pV = 24;
    this.pZ = 0;
    this.pVz = 0;
    this.pFacing = 'se';
    this.pWalkTime = 0;
    this.pStepTimer = 0;
    this.pSlowTimer = 0;
    this.puddles = [];
    this.npcs = [];
    this.lampHalos = [];
    this.treeSprites = [];
    this.rainDrops = [];
    this.splashParticles = [];
    this.ripples = [];
    this.activeBus = null;
    this.cloudSprites = [];
    this.triedNoWallet = false;
  }

  create(): void {
    this.cameras.main.setBackgroundColor('#2b211a');
    this.itemIcons = buildItemIcons();

    this.generateTextures();
    this.buildWorld();
    this.buildPlayersAndNpcs();
    this.buildRainAndFx();
    this.setupInputs();
    this.setupHud();

    // Start ambient rain bed if unlocked later
    this.input.once('pointerdown', () => {
      this.hooks.sound.unlock();
      this.hooks.sound.setRainAmbience(this.state.scenario.weather.rainIntensity);
    });
    this.input.keyboard?.once('keydown', () => {
      this.hooks.sound.unlock();
      this.hooks.sound.setRainAmbience(this.state.scenario.weather.rainIntensity);
    });

    const bsSits = this.state.scenario.situations.busStop;
    const bsLabels = bsSits.map((s) =>
      s === 'delayed_bus'
        ? 'Delayed Bus'
        : s === 'overcrowded_bus'
          ? 'Overcrowded Bus'
          : s === 'wrong_route_sign'
            ? 'Wrong Signboard'
            : 'Sudden Rain'
    );
    this.dismissCard = showLevelTitleCard(document.getElementById('app')!, 'bus_stop', bsLabels);
    for (const s of bsSits) {
      logTimeline(
        this.state,
        'delay',
        s === 'delayed_bus'
          ? 'Bus schedule delayed at the stop.'
          : s === 'overcrowded_bus'
            ? 'Bus arrived crowded — queue push needed.'
            : s === 'wrong_route_sign'
              ? 'Bus front signboard flickered the wrong route number.'
              : 'Sudden rain squall hit the bus stop.',
        'bus_stop'
      );
    }
    if (bsSits.includes('delayed_bus')) {
      this.state.timeRemainingSec = Math.max(8, this.state.timeRemainingSec - 6);
    }
    if (bsSits.includes('sudden_rain')) {
      this.time.delayedCall(4500, () => {
        if (!this.scene.isActive('BusStopScene')) return;
        this.suddenRainActive = true;
        showStatus(this.state, 'Sudden rain! Take cover or open your umbrella (E).', 'warn', 3.4);
      });
    }

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.dismissCard?.();
      this.hud?.destroy();
    });
  }

  private replaceCanvasTexture(key: string, canvas: HTMLCanvasElement): void {
    if (this.textures.exists(key)) {
      this.textures.remove(key);
    }
    this.textures.addCanvas(key, canvas);
  }

  private replaceSpriteSheet(
    key: string,
    canvas: HTMLCanvasElement,
    frameWidth: number,
    frameHeight: number
  ): void {
    if (this.textures.exists(key)) {
      this.textures.remove(key);
    }
    this.textures.addSpriteSheet(key, canvas as unknown as HTMLImageElement, {
      frameWidth,
      frameHeight
    });
  }

  private generateTextures(): void {
    const weather = this.state.scenario.weather;

    this.replaceCanvasTexture('ground_layer', buildGroundCanvas(weather));
    this.replaceCanvasTexture('shops_layer', buildShopsCanvas(weather));

    const shBack = buildShelterBackCanvas();
    this.replaceCanvasTexture('shelter_back', shBack.canvas);
    const shRoof = buildShelterRoofCanvas();
    this.replaceCanvasTexture('shelter_roof', shRoof.canvas);

    this.replaceCanvasTexture('bus_pole', buildBusPoleCanvas().canvas);
    this.replaceCanvasTexture('street_lamp', buildLampCanvas().canvas);
    this.replaceCanvasTexture('planter_0', buildPlanterCanvas(0).canvas);
    this.replaceCanvasTexture('planter_1', buildPlanterCanvas(1).canvas);
    this.replaceCanvasTexture('tree_green', buildTreeCanvas(false).canvas);
    this.replaceCanvasTexture('tree_autumn', buildTreeCanvas(true).canvas);

    (['small', 'med', 'large'] as const).forEach((sz) => {
      this.replaceCanvasTexture(`puddle_${sz}`, buildPuddleCanvas(sz).canvas);
    });

    // Umbrella textures
    this.replaceCanvasTexture('umbrella_player', buildUmbrellaTexture('#c95a44', '#f6ecd4'));
    this.replaceCanvasTexture('umbrella_yellow', buildUmbrellaTexture('#e0b34c', '#f6ecd4'));

    // Player character sheet
    this.replaceSpriteSheet(
      'player_sheet',
      buildCharacterSheet(this.state.scenario.character.palette, true),
      CHAR_FRAME_W,
      CHAR_FRAME_H
    );

    // Three charming NPC commuter sheets
    const npcPalettes = [
      {
        key: 'npc_0',
        pal: {
          hair: '#5c3c28',
          skin: '#e0b08a',
          coat: '#496e7d',
          scarf: '#f0c563',
          pants: '#2e343d',
          bag: '#754e34',
          shoes: '#241c17'
        },
        hat: true,
        hatCol: '#b85c3e'
      },
      {
        key: 'npc_1',
        pal: {
          hair: '#241b17',
          skin: '#bd8057',
          coat: '#6d8254',
          scarf: '#f2e2b6',
          pants: '#3a3b42',
          bag: '#4c3a2b',
          shoes: '#211915'
        },
        hat: false,
        hatCol: '#d99b26'
      },
      {
        key: 'npc_2',
        pal: {
          hair: '#7d5336',
          skin: '#f0c8a8',
          coat: '#a35d6a',
          scarf: '#d9e4e6',
          pants: '#303b4a',
          bag: '#6b4730',
          shoes: '#261d19'
        },
        hat: true,
        hatCol: '#2d7d7d'
      }
    ];
    npcPalettes.forEach((n) => {
      this.replaceSpriteSheet(
        n.key,
        buildCharacterSheet(n.pal, true, n.hat, n.hatCol),
        CHAR_FRAME_W,
        CHAR_FRAME_H
      );
    });
  }

  private buildWorld(): void {
    // 1. Ground & sky layer
    this.add.image(0, 0, 'ground_layer').setOrigin(0, 0).setDepth(-1000);

    // Subtle drifting cloud wisps near the upper-right sky
    if (!this.hooks.getSettings().reducedMotion) {
      for (let i = 0; i < 3; i++) {
        const cw = this.add.rectangle(460 + i * 75, 22 + i * 16, 30 + i * 6, 4, 0xfff5e4, 0.28);
        cw.setDepth(-995);
        this.cloudSprites.push({ obj: cw, speed: 4 + i * 2 });
      }
    }

    // 2. Shops & garden wall
    this.add.image(0, 0, 'shops_layer').setOrigin(0, 0).setDepth(-500);

    // 3. Seeded puddles on the cobbled sidewalk
    for (const ps of this.state.scenario.puddleSeeds) {
      const sp = isoToScreen(ps.u, ps.v, 0);
      const tex = this.textures.get(`puddle_${ps.size}`).getSourceImage() as HTMLCanvasElement;
      const img = this.add.image(sp.x, sp.y, `puddle_${ps.size}`).setDepth(-200);
      this.puddles.push({
        u: ps.u,
        v: ps.v,
        rx: tex.width / 2 - 4,
        ry: tex.height / 2 - 4,
        sprite: img,
        splashCooldown: 0
      });
    }

    // 4. Bus shelter BACK (bench, glass windbreak, timetable box)
    const shPos = isoToScreen(0, 0, 0);
    this.shelterBack = this.add
      .image(shPos.x, shPos.y, 'shelter_back')
      .setOrigin(68 / 136, 78 / 112)
      .setDepth(isoDepth(0, 8, -2));

    // Bus shelter ROOF (elevated above characters standing inside)
    this.shelterRoof = this.add
      .image(shPos.x, shPos.y, 'shelter_roof')
      .setOrigin(68 / 136, 78 / 112)
      .setDepth(isoDepth(0, 42, 48));

    // 5. Bus Stop Pole + blinking amber arrival beacon
    const polePos = isoToScreen(BUS_STOP_POLE_POS.u, BUS_STOP_POLE_POS.v, 0);
    this.add
      .image(polePos.x, polePos.y, 'bus_pole')
      .setOrigin(0.5, 66 / 72)
      .setDepth(isoDepth(BUS_STOP_POLE_POS.u, BUS_STOP_POLE_POS.v));
    this.arrivalLamp = this.add
      .circle(polePos.x, polePos.y - 66, 3, 0xffd15c, 0.25)
      .setDepth(isoDepth(BUS_STOP_POLE_POS.u, BUS_STOP_POLE_POS.v) + 1);

    // 6. Vintage street lamps with soft warm light halos
    const isRainy = this.state.scenario.weather.rainIntensity > 0.1;
    const lampSpots = [
      { u: -138, v: 46 },
      { u: 84, v: 46 },
      { u: 204, v: 46 }
    ];
    for (const ls of lampSpots) {
      const lp = isoToScreen(ls.u, ls.v, 0);
      this.add
        .image(lp.x, lp.y, 'street_lamp')
        .setOrigin(0.5, 80 / 88)
        .setDepth(isoDepth(ls.u, ls.v));
      const halo = this.add
        .circle(lp.x, lp.y - 70, isRainy ? 30 : 22, 0xffe08a, isRainy ? 0.18 : 0.08)
        .setDepth(isoDepth(ls.u, ls.v) + 2);
      this.lampHalos.push(halo);
    }

    // 7. Wooden flower planters
    const planterSpots = [
      { u: -162, v: -2, vIdx: 0 },
      { u: -82, v: -2, vIdx: 1 },
      { u: 68, v: 0, vIdx: 0 },
      { u: 152, v: 0, vIdx: 1 }
    ];
    for (const pl of planterSpots) {
      const pp = isoToScreen(pl.u, pl.v, 0);
      this.add
        .image(pp.x, pp.y, `planter_${pl.vIdx}`)
        .setOrigin(0.5, 26 / 34)
        .setDepth(isoDepth(pl.u, pl.v));
    }

    // 8. Lush town trees (sidewalk edge + far park strip)
    const treeSpots = [
      { u: -218, v: 26, key: 'tree_green', phase: 0.0 },
      { u: 186, v: 20, key: 'tree_autumn', phase: 1.7 },
      { u: -28, v: 186, key: 'tree_green', phase: 0.8 },
      { u: 112, v: 192, key: 'tree_green', phase: 2.6 },
      { u: 242, v: 176, key: 'tree_autumn', phase: 3.4 }
    ];
    for (const tr of treeSpots) {
      const tp = isoToScreen(tr.u, tr.v, 0);
      const sprite = this.add
        .image(tp.x, tp.y, tr.key)
        .setOrigin(0.5, 86 / 96)
        .setDepth(isoDepth(tr.u, tr.v));
      this.treeSprites.push({ sprite, baseX: tp.x, phase: tr.phase });
    }

    // Subtle weather atmospheric mood overlay
    const moodColor =
      this.state.scenario.weather.skyTint === 'stormy'
        ? 0x1d2d3a
        : this.state.scenario.weather.skyTint === 'overcast'
          ? 0x2c3c47
          : 0xffe4b3;
    const moodAlpha =
      this.state.scenario.weather.skyTint === 'stormy'
        ? 0.2
        : this.state.scenario.weather.skyTint === 'overcast'
          ? 0.1
          : 0.04;
    this.moodOverlay = this.add
      .rectangle(GAME_WIDTH / 2, GAME_HEIGHT / 2, GAME_WIDTH, GAME_HEIGHT, moodColor, moodAlpha)
      .setDepth(800);
    void this.moodOverlay;
  }

  private buildPlayersAndNpcs(): void {
    // Player shadow, sprite, and optional umbrella
    const pPos = isoToScreen(this.pU, this.pV, 0);
    this.playerShadow = this.add.ellipse(pPos.x, pPos.y + 1, 14, 6, 0x1f1712, 0.36);
    this.playerSprite = this.add
      .sprite(pPos.x, pPos.y, 'player_sheet', FACING_ROW[this.pFacing] * 4)
      .setOrigin(0.5, 34 / CHAR_FRAME_H);
    this.playerUmbrella = this.add
      .image(pPos.x, pPos.y - 24, 'umbrella_player')
      .setOrigin(0.5, 22 / 28)
      .setVisible(false);

    // Waiting NPC under the bus shelter
    const rainy = this.state.scenario.weather.rainIntensity > 0.2;
    const makeNpc = (
      key: string,
      u: number,
      v: number,
      facing: CharFacing,
      isStroller: boolean,
      giveUmbrella: boolean
    ): CommuterNpc => {
      const sp = isoToScreen(u, v, 0);
      const shadow = this.add.ellipse(sp.x, sp.y + 1, 13, 5, 0x1f1712, 0.32);
      const sprite = this.add
        .sprite(sp.x, sp.y, key, FACING_ROW[facing] * 4)
        .setOrigin(0.5, 34 / CHAR_FRAME_H);
      const umbrella = giveUmbrella
        ? this.add.image(sp.x, sp.y - 24, 'umbrella_yellow').setOrigin(0.5, 22 / 28)
        : undefined;
      return {
        u,
        v,
        baseU: u,
        dir: 1,
        speed: isStroller ? 22 : 0,
        facing,
        sprite,
        shadow,
        umbrella,
        waitTimer: 0,
        isStroller
      };
    };

    this.npcs.push(makeNpc('npc_0', 12, 16, 'se', false, false)); // sheltered commuter
    this.npcs.push(makeNpc('npc_1', -46, 36, 'se', false, rainy)); // commuter by pole with yellow umbrella
    this.npcs.push(makeNpc('npc_2', 122, 18, 'sw', true, rainy)); // strolling shopper
  }

  private buildRainAndFx(): void {
    this.hintGraphics = this.add.graphics().setDepth(900);
    this.rippleGraphics = this.add.graphics().setDepth(-190);
    this.rainGraphics = this.add.graphics().setDepth(850);

    const dropCount = Math.round(this.state.scenario.weather.rainIntensity * 115);
    for (let i = 0; i < dropCount; i++) {
      this.rainDrops.push({
        x: Math.random() * GAME_WIDTH,
        y: Math.random() * GAME_HEIGHT,
        speed: 195 + Math.random() * 110,
        len: 7 + Math.random() * 7
      });
    }

    // Small crisp in-world prompt tag (for "E: Check route" or "E: Board 42B")
    this.worldPromptBg = this.add
      .rectangle(0, 0, 74, 16, 0xf6ecd4, 0.96)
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
      SPACE: kb.addKey(Phaser.Input.Keyboard.KeyCodes.SPACE),
      E: kb.addKey(Phaser.Input.Keyboard.KeyCodes.E),
      ESC: kb.addKey(Phaser.Input.Keyboard.KeyCodes.ESC),
      P: kb.addKey(Phaser.Input.Keyboard.KeyCodes.P)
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
            patch.soundEnabled ? this.state.scenario.weather.rainIntensity : 0
          );
        }
        this.hud.sync(this.state, {
          sheltered: this.isPlayerSheltered(),
          timetableVisible: this.timetableVisible,
          stageFinished: this.stageFinished,
          activeBus: this.activeBus ? this.activeBus.entry : null,
          nextBusInSec: this.getNextBusEtaSec(),
          puddlesHit: this.puddlesHit
        });
      },
      onPauseToggle: () => {
        this.state.paused = !this.state.paused;
        this.hud.sync(this.state, {
          sheltered: this.isPlayerSheltered(),
          timetableVisible: this.timetableVisible,
          stageFinished: this.stageFinished,
          activeBus: this.activeBus ? this.activeBus.entry : null,
          nextBusInSec: this.getNextBusEtaSec(),
          puddlesHit: this.puddlesHit
        });
      },
      onTouchMove: (x, y) => {
        this.touchMove.x = x;
        this.touchMove.y = y;
      },
      onTouchJump: () => {
        this.touchJumpQueued = true;
      },
      onTouchUse: () => {
        this.touchUseQueued = true;
      },
      onToggleUmbrella: () => {
        this.toggleUmbrella();
      },
      onCloseTimetable: () => {
        this.timetableVisible = false;
      },
      onWalkFromStop: () => {
        this.continueByWalking();
      },
      onMainMenu: () => this.hooks.onMainMenu?.(),
      onRestart: (opts) => {
        this.hooks.onRestart(opts);
      }
    });

    this.hud.sync(this.state, {
      sheltered: this.isPlayerSheltered(),
      timetableVisible: this.timetableVisible,
      stageFinished: this.stageFinished,
      activeBus: null,
      nextBusInSec: this.getNextBusEtaSec(),
      puddlesHit: 0,
      canWalkOption: this.triedNoWallet
    });
  }

  private getNextBusEtaSec(): number | null {
    const next = this.state.scenario.busSchedule[this.nextBusIndex];
    if (!next) return null;
    return Math.max(0, Math.ceil(next.arriveAtSec - this.state.elapsedSec));
  }

  private isPlayerSheltered(): boolean {
    const inShelter =
      this.pU >= SHELTER_ZONE.uMin &&
      this.pU <= SHELTER_ZONE.uMax &&
      this.pV >= SHELTER_ZONE.vMin &&
      this.pV <= SHELTER_ZONE.vMax;
    const underShopAwning = this.pV <= -2 && this.pU >= -230 && this.pU <= 190;
    return inShelter || underShopAwning;
  }

  private isNearTimetable(): boolean {
    return Math.hypot(this.pU - TIMETABLE_POS.u, this.pV - TIMETABLE_POS.v) < 34;
  }

  private isNearBusDoor(): boolean {
    if (!this.activeBus || this.activeBus.phase !== 'stopped') return false;
    return this.pU >= -46 && this.pU <= 46 && this.pV >= 28 && this.pV <= SIDEWALK_BOUNDS.vMax + 2;
  }

  private toggleUmbrella(): void {
    if (!hasItem(this.state, 'umbrella')) {
      showStatus(this.state, 'No umbrella in your backpack!', 'warn', 2.4);
      logTimeline(this.state, 'info', 'Checked bag for an umbrella, none packed.');
      this.hooks.sound.playWrong();
      return;
    }
    this.state.umbrellaOpen = !this.state.umbrellaOpen;
    this.hooks.sound.playUmbrella();
    showStatus(
      this.state,
      this.state.umbrellaOpen ? 'Umbrella opened.' : 'Umbrella folded away.',
      'neutral',
      2.0
    );
  }

  private handleUseAction(): void {
    if (this.stageFinished || this.state.paused) return;

    if (this.isNearBusDoor() && this.activeBus) {
      this.tryBoardBus(this.activeBus);
      return;
    }

    if (this.isNearTimetable()) {
      this.timetableVisible = !this.timetableVisible;
      this.timetableTimer = 7.5;
      this.hooks.sound.playInteract();
      if (!this.state.checkedTimetable) {
        this.state.checkedTimetable = true;
        logTimeline(
          this.state,
          'good',
          `Checked timetable: ${this.state.scenario.targetRoute} goes to ${this.state.scenario.destination.name}.`
        );
      }
      return;
    }

    // Otherwise toggle umbrella in world!
    this.toggleUmbrella();
  }

  private tryBoardBus(bus: ActiveBus): void {
    if (!bus.entry.isCorrect) {
      if (bus.wrongBuzzCooldown <= 0) {
        this.hooks.sound.playWrong();
        showStatus(
          this.state,
          `Route ${bus.entry.routeCode} goes to ${bus.entry.destinationLabel}, not ${this.state.scenario.destination.shortName}.`,
          'warn',
          3.0
        );
        logTimeline(
          this.state,
          'delay',
          `Almost boarded wrong route ${bus.entry.routeCode} (${bus.entry.destinationLabel}).`
        );
        bus.wrongBuzzCooldown = 2.0;
      }
      return;
    }

    if (this.crowdedBoardsLeft > 0) {
      this.crowdedBoardsLeft -= 1;
      this.hooks.sound.playWrong();
      showStatus(this.state, 'Bus is crowded! Press E again to squeeze aboard.', 'warn', 2.4);
      this.state.timeRemainingSec = Math.max(1, this.state.timeRemainingSec - 2);
      return;
    }

    // Correct route! Conductor collects the fare on the bus — allow boarding even without a wallet!
    const hasWallet = hasItem(this.state, 'wallet');
    this.state.boardedRoute = bus.entry.routeCode;
    this.stageFinished = true;
    this.boardingToBus = true;
    this.timetableVisible = false;
    this.hooks.sound.playBusBell();
    this.hooks.sound.playSuccess();
    logTimeline(
      this.state,
      hasWallet ? 'good' : 'delay',
      hasWallet
        ? `Boarded Route ${bus.entry.routeCode} to ${this.state.scenario.destination.name}.`
        : `Boarded Route ${bus.entry.routeCode} without a wallet — conductor will check fares.`,
      'bus_stop'
    );

    if (this.puddlesHit === 0) {
      unlockAchievement('dry_shoes');
    }
    unlockAchievement('bus_stop_clear');
    showStatus(this.state, `Boarded Route ${bus.entry.routeCode}! Stepping inside...`, 'good', 2.0);
    this.hud.sync(this.state, {
      sheltered: this.isPlayerSheltered(),
      timetableVisible: false,
      stageFinished: false,
      activeBus: bus.entry,
      nextBusInSec: null,
      puddlesHit: this.puddlesHit,
      canWalkOption: false
    });
    this.time.delayedCall(550, () => {
      if (this.scene.isActive('BusStopScene')) {
        this.state.currentStage = 'on_bus';
        this.scene.start('OnBusScene');
      }
    });
  }

  private continueByWalking(): void {
    if (this.stageFinished) return;
    const timeCost = 40;
    this.state.timeRemainingSec = Math.max(0, this.state.timeRemainingSec - timeCost);
    this.state.energy = Math.max(0, this.state.energy - 15);
    this.state.walkedFromStop = true;
    this.stageFinished = true;
    this.timetableVisible = false;
    this.hooks.sound.playStep();
    logTimeline(
      this.state,
      'delay',
      `Had no fare — walked on foot from the bus stop (-${timeCost}s, -15 energy).`
    );
    showStatus(this.state, `Walking to ${this.state.scenario.destination.name} (-40s)...`, 'warn', 4.0);
    this.hud.sync(this.state, {
      sheltered: this.isPlayerSheltered(),
      timetableVisible: false,
      stageFinished: true,
      activeBus: null,
      nextBusInSec: null,
      puddlesHit: this.puddlesHit,
      canWalkOption: false
    });
  }

  update(_time: number, rawDelta: number): void {
    const dt = Math.min(0.05, rawDelta / 1000);

    if (Phaser.Input.Keyboard.JustDown(this.keys.ESC) || Phaser.Input.Keyboard.JustDown(this.keys.P)) {
      this.state.paused = !this.state.paused;
      this.hudSyncTimer = 1;
    }

    // Gentle living animations even on subtle pause screen
    const reduced = this.hooks.getSettings().reducedMotion;

    if (this.state.paused || this.stageFinished) {
      this.hudSyncTimer += dt;
      if (this.hudSyncTimer > 0.15) {
        this.hudSyncTimer = 0;
        this.hud.sync(this.state, {
          sheltered: this.isPlayerSheltered(),
          timetableVisible: this.timetableVisible,
          stageFinished: this.stageFinished && !this.boardingToBus,
          activeBus: this.activeBus ? this.activeBus.entry : null,
          nextBusInSec: this.getNextBusEtaSec(),
          puddlesHit: this.puddlesHit,
          canWalkOption: this.triedNoWallet
        });
      }
      return;
    }

    // 1. Timers & status toast
    this.state.elapsedSec += dt;
    this.state.timeRemainingSec = Math.max(0, this.state.timeRemainingSec - dt);
    if (this.state.statusTimer > 0) {
      this.state.statusTimer -= dt;
      if (this.state.statusTimer <= 0) this.state.statusMessage = '';
    }
    if (this.timetableVisible && !this.isNearTimetable()) {
      this.timetableTimer -= dt;
      if (this.timetableTimer <= 0) this.timetableVisible = false;
    }

    if (this.state.timeRemainingSec <= 0) {
      this.stageFinished = true;
      logTimeline(this.state, 'delay', 'Missed the morning deadline at the bus stop.');
      this.hooks.sound.playWrong();
    }

    // 2. Player movement (screen-space directions mapped smoothly onto the iso sidewalk!)
    let ix = 0;
    let iy = 0;
    if (this.keys.A.isDown || this.keys.LEFT.isDown) ix -= 1;
    if (this.keys.D.isDown || this.keys.RIGHT.isDown) ix += 1;
    if (this.keys.W.isDown || this.keys.UP.isDown) iy -= 1;
    if (this.keys.S.isDown || this.keys.DOWN.isDown) iy += 1;
    ix += this.touchMove.x;
    iy += this.touchMove.y;

    const mag = Math.hypot(ix, iy);
    if (mag > 0.08) {
      const nx = ix / Math.max(1, mag);
      const ny = iy / Math.max(1, mag);
      // Convert screen direction (dx, dy) into isometric (du, dv)
      let du = nx * 0.65 - ny * 1.15;
      let dv = nx * 0.65 + ny * 1.15;
      const isoMag = Math.hypot(du, dv) || 1;
      du /= isoMag;
      dv /= isoMag;

      const baseSpeed = 92;
      const puddleSlow = this.pSlowTimer > 0 ? 0.64 : 1.0;
      const speed = baseSpeed * getMoveSpeedFactor(this.state) * puddleSlow;

      this.pU = Phaser.Math.Clamp(
        this.pU + du * speed * dt,
        SIDEWALK_BOUNDS.uMin,
        SIDEWALK_BOUNDS.uMax
      );
      this.pV = Phaser.Math.Clamp(
        this.pV + dv * speed * dt,
        SIDEWALK_BOUNDS.vMin,
        SIDEWALK_BOUNDS.vMax
      );

      // Update facing direction
      if (nx < -0.15 && ny >= -0.15) this.pFacing = 'sw';
      else if (nx >= 0.15 && ny >= -0.15) this.pFacing = 'se';
      else if (nx >= 0.15 && ny < -0.15) this.pFacing = 'ne';
      else if (nx < -0.15 && ny < -0.15) this.pFacing = 'nw';
      else this.pFacing = ny > 0 ? 'se' : 'nw';

      this.pWalkTime += dt * (this.pSlowTimer > 0 ? 6 : 9.5);
      if (this.pZ === 0) {
        this.pStepTimer -= dt;
        if (this.pStepTimer <= 0) {
          this.pStepTimer = 0.28;
          this.hooks.sound.playStep();
        }
      }
    } else {
      this.pWalkTime = 0;
    }

    if (this.pSlowTimer > 0) this.pSlowTimer -= dt;
    if (this.pWetFlash > 0) this.pWetFlash -= dt;

    // 3. Jumping (Space / Jump button — heavier bag = lower jump!)
    const jumpPressed =
      Phaser.Input.Keyboard.JustDown(this.keys.SPACE) || this.touchJumpQueued;
    this.touchJumpQueued = false;
    if (jumpPressed && this.pZ <= 0.1) {
      const baseVz = this.state.scenario.character.abilityId === 'quick_step' ? 166 : 152;
      this.pVz = baseVz * getJumpVelocityFactor(this.state);
      this.hooks.sound.playJump();
    }
    if (this.pZ > 0 || this.pVz !== 0) {
      this.pVz -= 460 * dt;
      this.pZ += this.pVz * dt;
      if (this.pZ <= 0) {
        this.pZ = 0;
        this.pVz = 0;
      }
    }

    // 4. Interact / Use (E / Use button)
    const usePressed = Phaser.Input.Keyboard.JustDown(this.keys.E) || this.touchUseQueued;
    this.touchUseQueued = false;
    if (usePressed) {
      if (this.triedNoWallet && this.pU >= 175) {
        this.continueByWalking();
      } else {
        this.handleUseAction();
      }
    }

    // 5. Puddle collisions (jumping cleanly clears puddles!)
    const pScreen = isoToScreen(this.pU, this.pV, 0);
    for (const puddle of this.puddles) {
      if (puddle.splashCooldown > 0) puddle.splashCooldown -= dt;
      if (this.pZ > 4) continue;
      const dx = pScreen.x - puddle.sprite.x;
      const dy = pScreen.y - puddle.sprite.y;
      const inside = (dx * dx) / (puddle.rx * puddle.rx) + (dy * dy) / (puddle.ry * puddle.ry) < 0.85;
      if (inside && puddle.splashCooldown <= 0) {
        puddle.splashCooldown = 1.4;
        this.pSlowTimer = 0.9;
        this.pWetFlash = 0.5;
        this.puddlesHit += 1;
        const pen = this.state.data.scenarios.busStop.puddleSplashPenalty;
        const mult = this.state.scenario.difficulty.puddleMultiplier;
        const bagCover = hasItem(this.state, 'rain_cover') ? 0.5 : 1.0;
        this.state.energy = Math.max(0, this.state.energy - Math.round(pen.energy * mult));
        this.state.bagCondition = Math.max(
          0,
          this.state.bagCondition - Math.round(pen.bagCondition * mult * bagCover)
        );
        this.state.wetness = Math.min(100, this.state.wetness + 18);
        this.hooks.sound.playSplash();
        this.spawnSplash(pScreen.x, pScreen.y, 12, '#cbe8f0');
        showStatus(this.state, 'Splash! Jump over puddles with Space.', 'warn', 2.4);
        logTimeline(this.state, 'damage', 'Stepped in a puddle — shoes and bag got splashed.');
      }
    }

    // 6. Rain exposure vs shelter/umbrella
    const sheltered = this.isPlayerSheltered();
    if (sheltered && !this.wasSheltered && this.state.scenario.weather.rainIntensity > 0.15) {
      showStatus(this.state, 'Dry under cover.', 'good', 1.8);
    }
    this.wasSheltered = sheltered;

    const rain = this.suddenRainActive
      ? Math.max(0.85, this.state.scenario.weather.rainIntensity)
      : this.state.scenario.weather.rainIntensity;
    const umbrellaProtects = this.state.umbrellaOpen && hasItem(this.state, 'umbrella');
    if (rain > 0.1 && !sheltered && !umbrellaProtects) {
      const rp = this.state.data.scenarios.busStop.rainExposurePenaltyPerSec;
      const mult = this.state.scenario.difficulty.rainPenaltyMultiplier * rain;
      const bagMod =
        (this.state.scenario.character.abilityId === 'weather_sense' ? 0.7 : 1.0) *
        (hasItem(this.state, 'rain_cover') ? 0.5 : 1.0);
      this.state.energy = Math.max(0, this.state.energy - rp.energy * mult * dt);
      this.state.bagCondition = Math.max(0, this.state.bagCondition - rp.bagCondition * mult * bagMod * dt);
      this.state.wetness = Math.min(100, this.state.wetness + this.state.scenario.weather.wetnessRate * 3.5 * dt);
      this.rainExposureLogTimer += dt;
      if (this.rainExposureLogTimer > 6.5) {
        this.rainExposureLogTimer = 0;
        logTimeline(this.state, 'damage', 'Stood out in the rain without shelter or umbrella.');
      }
    } else if (sheltered) {
      this.state.wetness = Math.max(0, this.state.wetness - 4 * dt);
    }

    // 7. Update player sprite & depth
    const frameCol =
      this.pZ > 2
        ? 3
        : this.pWalkTime > 0
          ? 1 + (Math.floor(this.pWalkTime) % 2)
          : 0;
    this.playerSprite.setFrame(FACING_ROW[this.pFacing] * 4 + frameCol);
    this.playerSprite.setPosition(pScreen.x, pScreen.y - this.pZ);
    this.playerSprite.setDepth(isoDepth(this.pU, this.pV));
    if (this.pWetFlash > 0) this.playerSprite.setTint(0xb5d8eb);
    else this.playerSprite.clearTint();

    const shScale = Math.max(0.55, 1 - this.pZ / 70);
    this.playerShadow.setPosition(pScreen.x, pScreen.y + 1).setScale(shScale, shScale);
    this.playerShadow.setDepth(isoDepth(this.pU, this.pV) - 0.5);

    this.playerUmbrella.setVisible(this.state.umbrellaOpen && hasItem(this.state, 'umbrella'));
    this.playerUmbrella.setPosition(pScreen.x, pScreen.y - this.pZ - 26);
    this.playerUmbrella.setDepth(isoDepth(this.pU, this.pV) + 0.4);

    // Subtle shelter roof transparency when player stands inside
    this.shelterRoof.setAlpha(sheltered && this.pV >= 2 ? 0.78 : 1.0);

    // 8. Animate NPC commuters
    this.updateNpcs(dt, reduced);

    // 9. Update bus schedule & cream-and-teal bus
    this.updateBus(dt);

    // 10. Living world effects (trees sway, clouds drift, lamp glow pulses, rain & puddles)
    this.updateEnvironment(dt, reduced);
    this.updatePromptsAndHints();

    // 11. Sync HUD overlay smoothly (~10 Hz)
    this.hudSyncTimer += dt;
    if (this.hudSyncTimer >= 0.1) {
      this.hudSyncTimer = 0;
      this.hud.sync(this.state, {
        sheltered,
        timetableVisible: this.timetableVisible,
        stageFinished: this.stageFinished,
        activeBus: this.activeBus ? this.activeBus.entry : null,
        nextBusInSec: this.getNextBusEtaSec(),
        puddlesHit: this.puddlesHit,
        canWalkOption: this.triedNoWallet
      });
    }
  }

  private updateNpcs(dt: number, reduced: boolean): void {
    const t = this.time.now / 1000;
    for (const npc of this.npcs) {
      if (npc.isStroller) {
        if (npc.waitTimer > 0) {
          npc.waitTimer -= dt;
        } else {
          npc.u += npc.dir * npc.speed * dt;
          if (npc.u > npc.baseU + 64) {
            npc.dir = -1;
            npc.facing = 'sw';
            npc.waitTimer = 1.6;
          } else if (npc.u < npc.baseU - 48) {
            npc.dir = 1;
            npc.facing = 'ne';
            npc.waitTimer = 1.8;
          }
        }
      }
      const sp = isoToScreen(npc.u, npc.v, 0);
      const col =
        npc.isStroller && npc.waitTimer <= 0
          ? 1 + (Math.floor(t * 6) % 2)
          : 0;
      npc.sprite.setFrame(FACING_ROW[npc.facing] * 4 + col);
      npc.sprite.setPosition(sp.x, sp.y + (reduced || npc.isStroller ? 0 : Math.sin(t * 2 + npc.u) * 0.4));
      npc.sprite.setDepth(isoDepth(npc.u, npc.v));
      npc.shadow.setPosition(sp.x, sp.y + 1).setDepth(isoDepth(npc.u, npc.v) - 0.5);
      if (npc.umbrella) {
        npc.umbrella.setPosition(sp.x, sp.y - 26).setDepth(isoDepth(npc.u, npc.v) + 0.4);
      }
    }
  }

  private updateBus(dt: number): void {
    // Spawn next scheduled bus
    if (!this.activeBus) {
      const next = this.state.scenario.busSchedule[this.nextBusIndex];
      if (next && this.state.elapsedSec >= next.arriveAtSec) {
        this.spawnBus(next);
        this.nextBusIndex += 1;
      }
    }

    // Blink arrival beacon when a bus is approaching or stopped
    if (this.activeBus) {
      const blink = Math.floor(this.time.now / 260) % 2 === 0;
      this.arrivalLamp.setFillStyle(0xffd15c, blink ? 0.95 : 0.2);
    } else {
      this.arrivalLamp.setFillStyle(0xffd15c, 0.18);
    }

    if (!this.activeBus) return;
    const bus = this.activeBus;
    if (bus.wrongBuzzCooldown > 0) bus.wrongBuzzCooldown -= dt;

    if (bus.phase === 'arriving') {
      const dist = bus.u - BUS_STOP_U;
      const spd = Math.max(26, Math.min(138, dist * 1.15));
      bus.u -= spd * dt;
      bus.wheelPhase -= spd * dt * 0.12;
      if (bus.u <= BUS_STOP_U) {
        bus.u = BUS_STOP_U;
        bus.phase = 'stopped';
        bus.doorOpen = true;
        bus.stopTimer =
          this.state.data.scenarios.busStop.busIntervalSec * 0 +
          this.state.data.scenarios.busStop.boardingWindowSec +
          this.state.scenario.difficulty.boardingWindowBonusSec;
        this.hooks.sound.playBusHiss();
        showStatus(
          this.state,
          `Route ${bus.entry.routeCode} (${bus.entry.destinationLabel}) arrived at the stop.`,
          bus.entry.isCorrect ? 'good' : 'neutral',
          3.0
        );
      }
    } else if (bus.phase === 'stopped') {
      bus.stopTimer -= dt;
      if (bus.stopTimer <= 0) {
        bus.doorOpen = false;
        bus.phase = 'departing';
        if (bus.entry.isCorrect) {
          logTimeline(
            this.state,
            'delay',
            `Missed Route ${bus.entry.routeCode} — waiting for the next bus.`
          );
          showStatus(
            this.state,
            `Route ${bus.entry.routeCode} departed! Another is on the way.`,
            'warn',
            3.0
          );
        }
      }
    } else if (bus.phase === 'departing') {
      const spd = 135;
      bus.u -= spd * dt;
      bus.wheelPhase -= spd * dt * 0.12;
      if (bus.u < -360) {
        bus.sprite.destroy();
        bus.routeBadge.destroy();
        this.activeBus = null;
        return;
      }
    }

    // Redraw bus canvas when door state toggles (crisp door glow & wheel rotation!)
    if (bus.lastDoorState !== bus.doorOpen || bus.phase !== 'stopped') {
      bus.lastDoorState = bus.doorOpen;
      const canvas = buildBusCanvas({
        routeCode: bus.entry.routeCode,
        destinationLabel: bus.entry.destinationLabel,
        accentColor: bus.entry.accentColor,
        doorOpen: bus.doorOpen,
        headlightsOn: this.state.scenario.weather.rainIntensity > 0.15 || bus.phase !== 'departing',
        wheelPhase: bus.wheelPhase
      });
      this.replaceCanvasTexture(bus.texKey, canvas);
      bus.sprite.setTexture(bus.texKey);
    }

    const sp = isoToScreen(bus.u, BUS_ROAD_V, 0);
    bus.sprite.setPosition(sp.x, sp.y);
    bus.sprite.setDepth(isoDepth(bus.u, BUS_ROAD_V, 10));

    // Crisp floating route placard above the bus roof so route is instantly legible at a glance
    bus.routeBadge.setPosition(sp.x - 10, sp.y - 68);
    bus.routeBadge.setDepth(isoDepth(bus.u, BUS_ROAD_V, 60));
  }

  private spawnBus(entry: BusScheduleEntry): void {
    const startU = 340;
    const texKey = 'active_bus_tex';
    const canvas = buildBusCanvas({
      routeCode: entry.routeCode,
      destinationLabel: entry.destinationLabel,
      accentColor: entry.accentColor,
      doorOpen: false,
      headlightsOn: true,
      wheelPhase: 0
    });
    this.replaceCanvasTexture(texKey, canvas);

    const sp = isoToScreen(startU, BUS_ROAD_V, 0);
    const sprite = this.add
      .image(sp.x, sp.y, texKey)
      .setOrigin(BUS_ANCHOR_X / 200, BUS_ANCHOR_Y / 148)
      .setDepth(isoDepth(startU, BUS_ROAD_V, 10));

    const labelCode =
      entry.isCorrect && this.state.scenario.situations.busStop.includes('wrong_route_sign')
        ? `${entry.routeCode}?`
        : entry.routeCode;
    const routeBadge = this.add
      .text(sp.x - 10, sp.y - 68, `${labelCode} · ${entry.destinationLabel}`, {
        fontFamily: '"Courier New", monospace',
        fontSize: '8px',
        fontStyle: 'bold',
        color: '#2b211a',
        backgroundColor: '#f6ecd4',
        padding: { left: 4, right: 4, top: 2, bottom: 2 }
      })
      .setOrigin(0.5, 0.5)
      .setDepth(isoDepth(startU, BUS_ROAD_V, 60));

    this.activeBus = {
      entry,
      u: startU,
      phase: 'arriving',
      stopTimer: 0,
      doorOpen: false,
      wheelPhase: 0,
      sprite,
      routeBadge,
      texKey,
      lastDoorState: false,
      wrongBuzzCooldown: 0
    };
  }

  private spawnSplash(x: number, y: number, count: number, color: string): void {
    for (let i = 0; i < count; i++) {
      const ang = -Math.PI + Math.random() * Math.PI;
      const spd = 28 + Math.random() * 44;
      this.splashParticles.push({
        x,
        y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 14,
        life: 0,
        maxLife: 0.35 + Math.random() * 0.2,
        color
      });
    }
    this.ripples.push({ x, y, r: 3, maxR: 16, alpha: 0.85 });
  }

  private updateEnvironment(dt: number, reduced: boolean): void {
    const t = this.time.now / 1000;

    // Gentle tree sway in breeze
    if (!reduced) {
      const windAmp = this.state.scenario.weather.id === 'windy' ? 1.8 : 0.7;
      for (const tr of this.treeSprites) {
        tr.sprite.x = Math.round(tr.baseX + Math.sin(t * 1.4 + tr.phase) * windAmp);
      }
      // Subtle lamp glow pulse
      for (let i = 0; i < this.lampHalos.length; i++) {
        const base = this.state.scenario.weather.rainIntensity > 0.1 ? 0.18 : 0.08;
        this.lampHalos[i].setFillStyle(0xffe08a, base + Math.sin(t * 2.3 + i) * 0.025);
      }
      // Drifting sky clouds
      for (const c of this.cloudSprites) {
        c.obj.x -= c.speed * dt;
        if (c.obj.x < -40) c.obj.x = GAME_WIDTH + 40;
      }
    }

    // Rain streaks
    this.rainGraphics.clear();
    if (this.rainDrops.length > 0 && !reduced) {
      this.rainGraphics.lineStyle(1, 0xd8ecf2, 0.42);
      const slant = this.state.scenario.weather.id === 'windy' ? -5.5 : -2.6;
      for (const d of this.rainDrops) {
        d.x += slant * d.speed * dt * 0.12;
        d.y += d.speed * dt;
        if (d.y > GAME_HEIGHT + 12 || d.x < -12) {
          d.x = Math.random() * (GAME_WIDTH + 80);
          d.y = -12 - Math.random() * 40;
        }
        this.rainGraphics.beginPath();
        this.rainGraphics.moveTo(Math.round(d.x), Math.round(d.y));
        this.rainGraphics.lineTo(Math.round(d.x + slant), Math.round(d.y + d.len));
        this.rainGraphics.strokePath();
      }
      // Random gentle raindrop ripples on puddles
      if (Math.random() < this.state.scenario.weather.rainIntensity * 0.45 && this.puddles.length > 0) {
        const p = this.puddles[Math.floor(Math.random() * this.puddles.length)];
        this.ripples.push({
          x: p.sprite.x + (Math.random() - 0.5) * p.rx * 1.2,
          y: p.sprite.y + (Math.random() - 0.5) * p.ry * 1.1,
          r: 1,
          maxR: 6 + Math.random() * 5,
          alpha: 0.65
        });
      }
    }

    // Puddle ripples & splash droplets
    this.rippleGraphics.clear();
    for (let i = this.ripples.length - 1; i >= 0; i--) {
      const rp = this.ripples[i];
      rp.r += 18 * dt;
      rp.alpha -= 1.25 * dt;
      if (rp.alpha <= 0 || rp.r >= rp.maxR) {
        this.ripples.splice(i, 1);
        continue;
      }
      this.rippleGraphics.lineStyle(1, 0xe8f6fa, rp.alpha);
      this.rippleGraphics.strokeEllipse(rp.x, rp.y, rp.r * 2, rp.r);
    }

    for (let i = this.splashParticles.length - 1; i >= 0; i--) {
      const fx = this.splashParticles[i];
      fx.life += dt;
      if (fx.life >= fx.maxLife) {
        this.splashParticles.splice(i, 1);
        continue;
      }
      fx.vy += 170 * dt;
      fx.x += fx.vx * dt;
      fx.y += fx.vy * dt;
      const a = 1 - fx.life / fx.maxLife;
      this.rainGraphics.fillStyle(0xd8f0f7, a);
      this.rainGraphics.fillRect(Math.round(fx.x), Math.round(fx.y), 2, 2);
    }
  }

  private updatePromptsAndHints(): void {
    this.hintGraphics.clear();

    // Easy-only subtle world hints (never shown on Normal / Hard / Expert!)
    if (this.state.scenario.difficulty.showWorldHints) {
      const bob = Math.sin(this.time.now / 250) * 3;
      if (!this.state.checkedTimetable) {
        const tp = isoToScreen(TIMETABLE_POS.u, TIMETABLE_POS.v, 54);
        this.drawChevron(tp.x, tp.y + bob, 0xf2cf66);
      } else if (this.activeBus && this.activeBus.entry.isCorrect && this.activeBus.phase === 'stopped') {
        const bp = isoToScreen(0, 42, 42);
        this.drawChevron(bp.x, bp.y + bob, 0x7ad68d);
      }
    }

    // Minimal diegetic world interaction prompt directly above the player
    let prompt = '';
    if (this.triedNoWallet && this.pU >= 175) {
      prompt = 'E · WALK (-40s)';
    } else if (this.isNearBusDoor() && this.activeBus) {
      prompt = `E · BOARD ${this.activeBus.entry.routeCode}`;
    } else if (this.isNearTimetable()) {
      prompt = 'E · TIMETABLE';
    } else if (
      this.state.scenario.weather.rainIntensity > 0.2 &&
      !this.isPlayerSheltered() &&
      !this.state.umbrellaOpen &&
      hasItem(this.state, 'umbrella') &&
      this.state.scenario.difficulty.showWorldHints
    ) {
      prompt = 'E · UMBRELLA';
    }

    if (prompt) {
      const sp = isoToScreen(this.pU, this.pV, this.pZ + 44);
      this.worldPromptText.setText(prompt).setPosition(sp.x, sp.y).setVisible(true);
      this.worldPromptBg
        .setSize(this.worldPromptText.width + 10, 14)
        .setPosition(sp.x, sp.y)
        .setVisible(true);
    } else {
      this.worldPromptText.setVisible(false);
      this.worldPromptBg.setVisible(false);
    }

    void this.shelterBack;
  }

  private drawChevron(x: number, y: number, color: number): void {
    this.hintGraphics.fillStyle(0x2b211a, 1);
    this.hintGraphics.fillTriangle(x - 6, y - 4, x + 6, y - 4, x, y + 4);
    this.hintGraphics.fillStyle(color, 1);
    this.hintGraphics.fillTriangle(x - 4, y - 3, x + 4, y - 3, x, y + 2);
  }
}
