import Phaser from 'phaser';
import {
  buildAutoRickshawCanvas,
  buildAutoStandSignCanvas,
  buildBarrierCanvas,
  buildDiversionSignCanvas,
  buildEventStreetCanvas,
  buildFootFinishSignCanvas,
  buildPixelCarCanvas,
  buildSideBusCanvas,
  EVENT_WALK_BOUNDS
} from '../art/eventArt';
import { buildPuddleCanvas } from '../art/busStopArt';
import { GAME_HEIGHT, GAME_WIDTH } from '../art/iso';
import {
  buildCharacterSheet,
  buildUmbrellaTexture,
  CHAR_FRAME_H,
  CHAR_FRAME_W,
  FACING_ROW,
  type CharFacing
} from '../art/sprites';
import { buildItemIcons } from '../art/uiIcons';
import {
  getBackpackWeight,
  getJumpVelocityFactor,
  getMoveSpeedFactor,
  hasItem,
  logTimeline,
  showStatus
} from '../state';
import type { CharacterPalette, RunState } from '../types';
import type { BusStopHooks } from './BusStopScene';
import { HudOverlay } from '../ui/hudOverlay';
import { showLevelTitleCard } from '../ui/levelCard';

interface ObstacleEntity {
  kind: 'puddle' | 'barrier' | 'vehicle';
  x: number;
  y: number;
  speed: number;
  rx: number;
  ry: number;
  cooldown: number;
  sprite: Phaser.GameObjects.Image;
}

interface SmokePuff {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  life: number;
  maxLife: number;
  color: number;
}

const CONDUCTOR_PALETTE: CharacterPalette = {
  hair: '#2b211a',
  skin: '#cf9268',
  coat: '#1e5858',
  scarf: '#f0c563',
  pants: '#222b33',
  bag: '#6b4528',
  shoes: '#1a1411'
};

const AUTO_DRIVER_PALETTE: CharacterPalette = {
  hair: '#241c18',
  skin: '#bd8057',
  coat: '#d49a33',
  scarf: '#2f7d4d',
  pants: '#3b3733',
  bag: '#6b4730',
  shoes: '#211915'
};

/** Stage 4: Unexpected Event — breakdown, traffic jam, or diversion in pixel-art street view. */
export class EventScene extends Phaser.Scene {
  private state!: RunState;
  private hooks!: BusStopHooks;
  private hud!: HudOverlay;
  private itemIcons: Record<string, HTMLCanvasElement> = {};

  private pX = 166;
  private pY = 248;
  private pZ = 0;
  private pVz = 0;
  private pFacing: CharFacing = 'se';
  private pWalkTime = 0;
  private pStepTimer = 0;
  private pSlowTimer = 0;
  private pWetFlash = 0;

  private playerSprite!: Phaser.GameObjects.Sprite;
  private playerShadow!: Phaser.GameObjects.Ellipse;
  private playerUmbrella!: Phaser.GameObjects.Image;
  private worldPromptBg!: Phaser.GameObjects.Rectangle;
  private worldPromptText!: Phaser.GameObjects.Text;

  private replBusSprite!: Phaser.GameObjects.Image;
  private waitBarFill!: Phaser.GameObjects.Rectangle;
  private waitLabel!: Phaser.GameObjects.Text;
  private autoSprite!: Phaser.GameObjects.Image;
  private honkTexts: Phaser.GameObjects.Text[] = [];
  private hazardLight!: Phaser.GameObjects.Arc;
  private smokeGfx!: Phaser.GameObjects.Graphics;
  private rainGfx!: Phaser.GameObjects.Graphics;
  private dismissCard?: () => void;

  private obstacles: ObstacleEntity[] = [];
  private trafficCars: Phaser.GameObjects.Image[] = [];
  private smokePuffs: SmokePuff[] = [];
  private rainDrops: Array<{ x: number; y: number; spd: number; len: number }> = [];

  private waitElapsedSec = 0;
  private smokeTimer = 0;
  private rainLogTimer = 0;
  private triedNoMoneyAuto = false;
  private autoDeparting = false;
  private transitioning = false;
  private hudSyncTimer = 0;
  private hitsCount = 0;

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
    P: Phaser.Input.Keyboard.Key;
    ESC: Phaser.Input.Keyboard.Key;
  };
  private touchMove = { x: 0, y: 0 };
  private touchJumpQueued = false;
  private touchUseQueued = false;

  constructor() {
    super('EventScene');
  }

  init(): void {
    this.hooks = this.registry.get('busStopHooks') as BusStopHooks;
    this.state = this.registry.get('runState') as RunState;
    this.state.currentStage = 'event';
    this.state.eventOutcome = null;
    this.state.statusMessage = '';
    this.state.statusTimer = 0;

    this.pX = 166;
    this.pY = 248;
    this.pZ = 0;
    this.pVz = 0;
    this.pFacing = 'se';
    this.pWalkTime = 0;
    this.pStepTimer = 0;
    this.pSlowTimer = 0;
    this.pWetFlash = 0;

    this.waitElapsedSec = 0;
    this.smokeTimer = 0;
    this.rainLogTimer = 0;
    this.triedNoMoneyAuto = false;
    this.autoDeparting = false;
    this.transitioning = false;
    this.hudSyncTimer = 0;
    this.hitsCount = 0;
    this.touchJumpQueued = false;
    this.touchUseQueued = false;

    this.obstacles = [];
    this.trafficCars = [];
    this.honkTexts = [];
    this.smokePuffs = [];
    this.rainDrops = [];
  }

  create(): void {
    const cfg = this.state.data.scenarios.eventStage;
    this.cameras.main.setBackgroundColor('#1e1713');
    this.cameras.main.setBounds(0, 0, cfg.streetLengthPx, GAME_HEIGHT);

    this.itemIcons = buildItemIcons();
    this.generateTextures();
    this.buildWorld();
    this.setupInputs();
    this.setupHud();

    this.hooks.sound.setRainAmbience(this.state.scenario.weather.rainIntensity);
    this.input.once('pointerdown', () => this.hooks.sound.unlock());
    this.input.keyboard?.once('keydown', () => this.hooks.sound.unlock());

    this.cameras.main.startFollow(this.playerSprite, true, 0.14, 0.14);

    const roadLabels = this.state.scenario.situations.road.map((r) =>
      r === 'waterlogging'
        ? 'Waterlogging'
        : r === 'road_work'
          ? 'Road Work'
          : r === 'flat_tyre'
            ? 'Flat Tyre'
            : r === 'procession'
              ? 'Procession'
              : 'Signal Failure'
    );
    this.dismissCard = showLevelTitleCard(document.getElementById('app')!, 'event', roadLabels);
    showStatus(
      this.state,
      `${this.state.scenario.roadSituationLabel}! ${this.state.scenario.roadClue}`,
      'warn',
      4.0
    );
    logTimeline(
      this.state,
      'delay',
      `Road situation: ${this.state.scenario.roadSituationLabel} halted Route ${this.state.scenario.targetRoute}.`,
      'event'
    );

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
    const sc = this.state.scenario;
    const cfg = this.state.data.scenarios.eventStage;

    this.replaceCanvas(
      'ev_street',
      buildEventStreetCanvas(cfg.streetLengthPx, sc.weather, sc.destination.shortName)
    );
    this.replaceCanvas(
      'ev_bus_stopped',
      buildSideBusCanvas(sc.targetRoute, '#2d7d7d', sc.unexpectedEvent.id === 'breakdown', true)
    );
    this.replaceCanvas(
      'ev_bus_repl',
      buildSideBusCanvas(sc.targetRoute, '#2d7d7d', false, true)
    );
    this.replaceCanvas('ev_auto', buildAutoRickshawCanvas());
    this.replaceCanvas('ev_auto_sign', buildAutoStandSignCanvas(sc.eventAutoFare));
    this.replaceCanvas('ev_barrier', buildBarrierCanvas());
    this.replaceCanvas('ev_diversion', buildDiversionSignCanvas());
    this.replaceCanvas('ev_finish', buildFootFinishSignCanvas(sc.destination.shortName));
    this.replaceCanvas('ev_puddle', buildPuddleCanvas('med').canvas);
    this.replaceCanvas('umbrella_player', buildUmbrellaTexture('#c95a44', '#f6ecd4'));

    ['#c95a44', '#4d6f8a', '#d99b26', '#6b8e5e', '#8c5a7a'].forEach((col, i) => {
      this.replaceCanvas(`ev_car_${i}`, buildPixelCarCanvas(col, i === 1));
    });

    this.replaceSpriteSheet('player_sheet', buildCharacterSheet(sc.character.palette, true));
    this.replaceSpriteSheet('ev_conductor', buildCharacterSheet(CONDUCTOR_PALETTE, true, true, '#d99b26'));
    this.replaceSpriteSheet('ev_driver', buildCharacterSheet(AUTO_DRIVER_PALETTE, false, false));
  }

  private buildWorld(): void {
    const sc = this.state.scenario;
    const cfg = this.state.data.scenarios.eventStage;
    const evId = sc.unexpectedEvent.id;

    // 1. Pixel-art scrolling town avenue
    this.add.image(0, 0, 'ev_street').setOrigin(0, 0).setDepth(-500);

    // 2. Approaching replacement bus (creeps in from left while waiting!)
    this.replBusSprite = this.add
      .image(-120, 198, 'ev_bus_repl')
      .setOrigin(0.5, 74 / 82)
      .setDepth(190);

    // 3. Stopped cream-and-teal bus
    this.add
      .image(118, 202, 'ev_bus_stopped')
      .setOrigin(0.5, 74 / 82)
      .setDepth(196);
    this.hazardLight = this.add.circle(194, 182, 4, 0xffd15c, 0.9).setDepth(200);

    // Diegetic wait progress bar on the bus roof (passive wait — NO choice pop-up!)
    this.add
      .rectangle(118, 114, 96, 10, 0x2b211a, 0.9)
      .setStrokeStyle(1, 0xf6ecd4)
      .setDepth(240);
    this.waitBarFill = this.add
      .rectangle(72, 114, 0, 6, 0x7ad68d, 1)
      .setOrigin(0, 0.5)
      .setDepth(241);
    this.waitLabel = this.add
      .text(
        118,
        101,
        evId === 'breakdown'
          ? 'WAIT: REPAIR / BUS'
          : evId === 'traffic'
            ? 'WAIT: TRAFFIC'
            : 'WAIT: DETOUR',
        {
          fontFamily: '"Courier New", monospace',
          fontSize: '7px',
          fontStyle: 'bold',
          color: '#f6ecd4',
          backgroundColor: '#2b211a',
          padding: { left: 3, right: 3, top: 1, bottom: 1 }
        }
      )
      .setOrigin(0.5, 0.5)
      .setDepth(242);

    // 4. Event-specific world storytelling!
    if (evId === 'breakdown') {
      // Warning triangle + crouching mechanic by popped engine hood
      this.add.rectangle(206, 198, 10, 8, 0xc95a44).setStrokeStyle(1, 0x2b211a).setDepth(199);
      this.add
        .sprite(204, 210, 'ev_driver', FACING_ROW.nw * 4)
        .setOrigin(0.5, 34 / CHAR_FRAME_H)
        .setScale(0.92, 0.85)
        .setDepth(205);
    } else if (evId === 'traffic') {
      // Bumper-to-bumper honking cars & delivery van ahead of the bus (clear of Auto Stand!)
      const jamXs = [232, 386, 458];
      jamXs.forEach((cx, i) => {
        const car = this.add
          .image(cx, 196 + (i % 2) * 3, `ev_car_${i}`)
          .setOrigin(0.5, 30 / 36)
          .setDepth(194 + i);
        this.trafficCars.push(car);
        const honk = this.add
          .text(cx, 160, i === 1 ? 'BEEP!' : 'HONK!', {
            fontFamily: '"Courier New", monospace',
            fontSize: '7px',
            fontStyle: 'bold',
            color: '#2b211a',
            backgroundColor: '#fff4bd',
            padding: { left: 2, right: 2, top: 1, bottom: 1 }
          })
          .setOrigin(0.5, 0.5)
          .setDepth(230)
          .setVisible(false);
        this.honkTexts.push(honk);
      });
    } else if (evId === 'diversion') {
      // Road-closed striped barricades & ochre DIVERTED / DETOUR sign
      this.add.image(252, 198, 'ev_diversion').setOrigin(0.5, 42 / 44).setDepth(201);
      this.add.image(294, 204, 'ev_barrier').setOrigin(0.5, 25 / 28).setDepth(202);
      this.add.image(216, 206, 'ev_barrier').setOrigin(0.5, 25 / 28).setDepth(203);
    }

    // 5. Conductor beside the bus door with live seeded world clue bubble
    this.add
      .sprite(154, 218, 'ev_conductor', FACING_ROW.se * 4)
      .setOrigin(0.5, 34 / CHAR_FRAME_H)
      .setDepth(218);
    const clueText = this.add
      .text(114, 174, sc.eventConductorClue, {
        fontFamily: '"Courier New", monospace',
        fontSize: '7px',
        fontStyle: 'bold',
        color: '#2b211a'
      })
      .setOrigin(0.5, 0.5)
      .setDepth(261);
    this.add
      .rectangle(114, 174, clueText.width + 10, 14, 0xfff4bd, 0.96)
      .setStrokeStyle(2, 0x2b211a)
      .setDepth(260);

    // 6. Auto-Rickshaw Stand in the center zone
    this.add
      .image(cfg.autoStandX, 218, 'ev_auto_sign')
      .setOrigin(0.5, 52 / 54)
      .setDepth(212);
    this.autoSprite = this.add
      .image(cfg.autoStandX + 26, 224, 'ev_auto')
      .setOrigin(0.5, 40 / 48)
      .setDepth(216);
    this.add
      .sprite(cfg.autoStandX - 6, 224, 'ev_driver', FACING_ROW.se * 4)
      .setOrigin(0.5, 34 / CHAR_FRAME_H)
      .setDepth(217);

    // 7. On Foot stretch pixel-art obstacles (puddles, barriers, moving vehicles)
    sc.eventObstacles.forEach((obs, i) => {
      if (obs.kind === 'puddle') {
        const sp = this.add.image(obs.x, obs.y, 'ev_puddle').setDepth(obs.y - 25);
        this.obstacles.push({ kind: 'puddle', x: obs.x, y: obs.y, speed: 0, rx: 18, ry: 8, cooldown: 0, sprite: sp });
      } else if (obs.kind === 'barrier') {
        const sp = this.add
          .image(obs.x, obs.y, 'ev_barrier')
          .setOrigin(0.5, 25 / 28)
          .setDepth(obs.y);
        this.obstacles.push({ kind: 'barrier', x: obs.x, y: obs.y, speed: 0, rx: 15, ry: 10, cooldown: 0, sprite: sp });
      } else {
        const sp = this.add
          .image(obs.x, obs.y, `ev_car_${i % 5}`)
          .setOrigin(0.5, 30 / 36)
          .setDepth(obs.y);
        this.obstacles.push({
          kind: 'vehicle',
          x: obs.x,
          y: obs.y,
          speed: obs.speed ?? 65,
          rx: 26,
          ry: 11,
          cooldown: 0,
          sprite: sp
        });
      }
    });

    // Destination corner arch signpost at the end of the On Foot dash
    this.add
      .image(cfg.footFinishX + 18, 226, 'ev_finish')
      .setOrigin(0.5, 82 / 86)
      .setDepth(214);

    // 8. Smoke & rain VFX
    this.smokeGfx = this.add.graphics().setDepth(245);
    this.rainGfx = this.add.graphics().setScrollFactor(0).setDepth(840);
    const rainCount = Math.round(sc.weather.rainIntensity * 95);
    for (let i = 0; i < rainCount; i++) {
      this.rainDrops.push({
        x: Math.random() * GAME_WIDTH,
        y: Math.random() * GAME_HEIGHT,
        spd: 195 + Math.random() * 90,
        len: 7 + Math.random() * 7
      });
    }

    // 9. Player shadow, sprite, umbrella & compact world prompt
    this.playerShadow = this.add.ellipse(this.pX, this.pY + 1, 14, 6, 0x1f1712, 0.36);
    this.playerSprite = this.add
      .sprite(this.pX, this.pY, 'player_sheet', FACING_ROW[this.pFacing] * 4)
      .setOrigin(0.5, 34 / CHAR_FRAME_H);
    this.playerUmbrella = this.add
      .image(this.pX, this.pY - 26, 'umbrella_player')
      .setOrigin(0.5, 22 / 28)
      .setVisible(false);

    this.worldPromptBg = this.add
      .rectangle(0, 0, 90, 14, 0xf6ecd4, 0.96)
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
            patch.soundEnabled ? this.state.scenario.weather.rainIntensity : 0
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
        this.touchJumpQueued = true;
      },
      onTouchUse: () => {
        this.touchUseQueued = true;
      },
      onToggleUmbrella: () => this.toggleUmbrella(),
      onCloseTimetable: () => {},
      onMainMenu: () => this.hooks.onMainMenu?.(),
      onRestart: (opts) => this.hooks.onRestart(opts)
    });
    this.syncHud();
  }

  private syncHud(): void {
    this.hud.sync(this.state, {
      sheltered: this.isSheltered(),
      timetableVisible: false,
      stageFinished: false,
      activeBus: null,
      nextBusInSec: null,
      puddlesHit: this.hitsCount,
      stageLabel: 'EVENT',
      canWalkOption: false
    });
  }

  private isSheltered(): boolean {
    return this.pX >= 115 && this.pX <= 165 && this.pY <= 220;
  }

  private isNearAutoStand(): boolean {
    const cfg = this.state.data.scenarios.eventStage;
    return Math.abs(this.pX - cfg.autoStandX) <= cfg.autoStandRadius && this.pY <= 268;
  }

  private toggleUmbrella(): void {
    if (!hasItem(this.state, 'umbrella')) {
      showStatus(this.state, 'No umbrella packed — rain hurts your bag & energy!', 'warn', 2.4);
      this.hooks.sound.playWrong();
      return;
    }
    this.state.umbrellaOpen = !this.state.umbrellaOpen;
    this.hooks.sound.playUmbrella();
    showStatus(
      this.state,
      this.state.umbrellaOpen ? 'Umbrella opened.' : 'Umbrella folded away.',
      'neutral',
      1.8
    );
  }

  private goToArrival(outcome: 'wait' | 'auto' | 'foot'): void {
    if (this.transitioning) return;
    this.transitioning = true;
    this.state.eventOutcome = outcome;
    this.hooks.sound.playSuccess();
    this.time.delayedCall(450, () => {
      if (this.scene.isActive('EventScene')) {
        this.state.currentStage = 'arrival';
        this.scene.start('ArrivalScene');
      }
    });
  }

  private tryHailAuto(): void {
    const fare = this.state.scenario.eventAutoFare;
    const hasWallet = hasItem(this.state, 'wallet');
    if (!hasWallet || this.state.money < fare) {
      this.triedNoMoneyAuto = true;
      this.hooks.sound.playWrong();
      showStatus(
        this.state,
        hasWallet
          ? `Not enough money for auto ($${fare} needed). Wait or go on foot!`
          : `No wallet for auto ($${fare} needed). Wait or go on foot!`,
        'warn',
        3.6
      );
      logTimeline(
        this.state,
        'delay',
        hasWallet
          ? `Tried auto stand, but only had $${Math.round(this.state.money)} (needed $${fare}).`
          : 'Tried auto stand without a wallet — could not hire an auto.',
        'event'
      );
      return;
    }

    const cfg = this.state.data.scenarios.eventStage;
    this.state.money -= fare;
    this.state.energy = Math.max(0, this.state.energy - cfg.autoRideEnergyCost);
    this.state.timeRemainingSec = Math.max(0, this.state.timeRemainingSec - cfg.autoRideTimeCostSec);
    this.autoDeparting = true;
    this.hooks.sound.playTicketPunch();
    logTimeline(
      this.state,
      'good',
      `Hailed an auto-rickshaw ($${fare}, -${cfg.autoRideTimeCostSec}s).`,
      'event'
    );
    showStatus(this.state, `Hailed auto ($${fare})! Heading to ${this.state.scenario.destination.name}.`, 'good', 2.4);
    this.goToArrival('auto');
  }

  update(_time: number, rawDelta: number): void {
    const dt = Math.min(0.05, rawDelta / 1000);
    const reduced = this.hooks.getSettings().reducedMotion;

    if (Phaser.Input.Keyboard.JustDown(this.keys.P) || Phaser.Input.Keyboard.JustDown(this.keys.ESC)) {
      this.state.paused = !this.state.paused;
      this.syncHud();
    }

    if (this.autoDeparting) {
      this.autoSprite.x += 175 * dt;
      this.playerSprite.setVisible(false);
      this.playerShadow.setVisible(false);
      this.playerUmbrella.setVisible(false);
    }

    if (this.state.paused || this.transitioning) return;

    const cfg = this.state.data.scenarios.eventStage;
    const sc = this.state.scenario;
    const t = this.time.now / 1000;

    // 1. Clocks & toast timer
    this.state.elapsedSec += dt;
    this.state.timeRemainingSec = Math.max(0, this.state.timeRemainingSec - dt);
    if (this.state.statusTimer > 0) {
      this.state.statusTimer -= dt;
      if (this.state.statusTimer <= 0) this.state.statusMessage = '';
    }
    if (this.pSlowTimer > 0) this.pSlowTimer -= dt;
    if (this.pWetFlash > 0) this.pWetFlash -= dt;

    // If energy hits 0, proceed cleanly to ArrivalScene (Gave Up ending)
    if (this.state.energy <= 0) {
      this.state.arrivalOutcome = 'gave_up';
      logTimeline(this.state, 'damage', 'Ran out of energy during the detour.', 'event');
      this.goToArrival('foot');
      return;
    }

    // 2. Player movement (heavy bag slows running)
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
      const slow = this.pSlowTimer > 0 ? 0.56 : 1.0;
      const spd = cfg.footBaseSpeed * getMoveSpeedFactor(this.state) * slow;
      this.pX = Phaser.Math.Clamp(this.pX + nx * spd * dt, EVENT_WALK_BOUNDS.xMin, EVENT_WALK_BOUNDS.xMax);
      this.pY = Phaser.Math.Clamp(this.pY + ny * spd * dt * 0.72, EVENT_WALK_BOUNDS.yMin, EVENT_WALK_BOUNDS.yMax);
      this.pFacing = nx >= 0 ? 'se' : 'sw';
      this.pWalkTime += dt * (this.pSlowTimer > 0 ? 5.5 : 9.4);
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

    // 3. Jump (heavy bag lowers jump height)
    const jumpPressed = Phaser.Input.Keyboard.JustDown(this.keys.SPACE) || this.touchJumpQueued;
    this.touchJumpQueued = false;
    if (jumpPressed && this.pZ <= 0.1) {
      const charBonus = sc.character.abilityId === 'quick_step' ? 1.1 : 1.0;
      this.pVz = cfg.footJumpVelocity * getJumpVelocityFactor(this.state) * charBonus;
      this.hooks.sound.playJump();
    }
    if (this.pZ > 0 || this.pVz !== 0) {
      this.pVz -= 470 * dt;
      this.pZ += this.pVz * dt;
      if (this.pZ <= 0) {
        this.pZ = 0;
        this.pVz = 0;
      }
    }

    // 4. Use / Hail Auto / Toggle Umbrella
    const usePressed = Phaser.Input.Keyboard.JustDown(this.keys.E) || this.touchUseQueued;
    this.touchUseQueued = false;
    if (usePressed) {
      if (this.isNearAutoStand()) {
        this.tryHailAuto();
        if (this.transitioning) return;
      } else {
        this.toggleUmbrella();
      }
    }

    // 5. Option 1: Stay by the bus — passive progress bar & creeping replacement bus (NO pop-up!)
    const byBus = this.pX <= cfg.busZoneMaxX;
    if (byBus) {
      this.waitElapsedSec += dt;
      this.state.energy = Math.max(0, this.state.energy - cfg.waitEnergyDrainPerSec * dt);
      const frac = Math.min(1, this.waitElapsedSec / Math.max(1, sc.eventWaitSec));
      this.waitBarFill.width = Math.round(92 * frac);
      this.waitLabel.setText(
        sc.unexpectedEvent.id === 'breakdown'
          ? 'WAIT: REPAIR / BUS'
          : sc.unexpectedEvent.id === 'traffic'
            ? 'WAIT: TRAFFIC'
            : 'WAIT: DETOUR'
      );
      this.replBusSprite.x = -120 + frac * 170;
      if (frac >= 1) {
        logTimeline(
          this.state,
          'delay',
          `Waited ${Math.round(this.waitElapsedSec)}s for ${sc.unexpectedEvent.id === 'breakdown' ? 'replacement bus' : 'road to clear'}.`,
          'event'
        );
        this.goToArrival('wait');
        return;
      }
    } else {
      this.waitLabel.setText('BUS WAITING');
    }

    // 6. Option 3: On Foot dash obstacles (puddles, barriers, moving vehicles)
    for (const obs of this.obstacles) {
      if (obs.cooldown > 0) obs.cooldown -= dt;
      if (obs.kind === 'vehicle') {
        obs.x -= obs.speed * dt;
        if (obs.x < cfg.footStartX - 30) {
          obs.x = cfg.footFinishX + 20;
        }
        obs.sprite.x = obs.x;
        obs.sprite.setDepth(obs.y);
      }
      const dx = Math.abs(this.pX - obs.x);
      const dy = Math.abs(this.pY - obs.y);
      const canJumpOver = obs.kind !== 'vehicle' ? this.pZ > 6 : this.pZ > 18;
      if (!canJumpOver && obs.cooldown <= 0 && dx < obs.rx && dy < obs.ry) {
        obs.cooldown = 1.25;
        this.hitsCount += 1;
        const pen = cfg.footObstaclePenalties[obs.kind];
        this.pSlowTimer = pen.slowSec;
        this.pWetFlash = obs.kind === 'puddle' ? 0.55 : 0.25;
        this.state.energy = Math.max(0, this.state.energy - pen.energy);
        this.state.bagCondition = Math.max(0, this.state.bagCondition - pen.bagCondition);
        this.state.timeRemainingSec = Math.max(0, this.state.timeRemainingSec - pen.timeSec);
        if (obs.kind === 'puddle') {
          this.hooks.sound.playSplash();
          showStatus(this.state, 'Splash! Jump over puddles with Space.', 'warn', 2.0);
          logTimeline(this.state, 'damage', 'Splashed through a puddle on foot.', 'event');
        } else if (obs.kind === 'barrier') {
          this.pX = Math.max(EVENT_WALK_BOUNDS.xMin, this.pX - 10);
          this.hooks.sound.playPothole();
          showStatus(this.state, 'Bumped a road barrier! Jump or steer around.', 'warn', 2.0);
          logTimeline(this.state, 'delay', 'Bumped a road barrier while dashing on foot.', 'event');
        } else {
          this.hooks.sound.playWrong();
          showStatus(this.state, 'Clipped by slow traffic! Steer around cars.', 'warn', 2.2);
          logTimeline(this.state, 'damage', 'Got nudged by passing traffic on foot.', 'event');
        }
      }
    }

    if (this.pX >= cfg.footFinishX) {
      this.state.walkedFromStop = true;
      logTimeline(
        this.state,
        'info',
        `Walked past ${sc.unexpectedEvent.label} (${this.hitsCount} bumps, ${getBackpackWeight(this.state)} kg bag).`,
        'event'
      );
      this.goToArrival('foot');
      return;
    }

    // 7. Rain without umbrella damages bag & drains energy
    const rain = sc.weather.rainIntensity;
    const umbrellaProtects = this.state.umbrellaOpen && hasItem(this.state, 'umbrella');
    if (rain > 0.12 && !this.isSheltered() && !umbrellaProtects) {
      const mult = sc.difficulty.eventStage.rainMultiplier * rain;
      const bagMod = sc.character.abilityId === 'weather_sense' ? 0.7 : 1.0;
      this.state.energy = Math.max(0, this.state.energy - cfg.rainExposurePenaltyPerSec.energy * mult * dt);
      this.state.bagCondition = Math.max(0, this.state.bagCondition - cfg.rainExposurePenaltyPerSec.bagCondition * mult * bagMod * dt);
      this.state.wetness = Math.min(100, this.state.wetness + sc.weather.wetnessRate * 3 * dt);
      this.rainLogTimer += dt;
      if (this.rainLogTimer > 6.5) {
        this.rainLogTimer = 0;
        logTimeline(
          this.state,
          'damage',
          hasItem(this.state, 'umbrella')
            ? 'Walked in rain without opening umbrella.'
            : 'Exposed to rain without an umbrella packed.',
          'event'
        );
      }
    }

    // 8. Living world animation
    this.updateEffects(dt, t, reduced);

    // 9. Update player sprite & prompt
    const frameCol = this.pZ > 2 ? 3 : this.pWalkTime > 0 ? 1 + (Math.floor(this.pWalkTime) % 2) : 0;
    this.playerSprite
      .setFrame(FACING_ROW[this.pFacing] * 4 + frameCol)
      .setPosition(this.pX, this.pY - this.pZ)
      .setDepth(this.pY);
    if (this.pWetFlash > 0) this.playerSprite.setTint(0xb5d8eb);
    else this.playerSprite.clearTint();
    const shScale = Math.max(0.55, 1 - this.pZ / 72);
    this.playerShadow
      .setPosition(this.pX, this.pY + 1)
      .setScale(shScale, shScale)
      .setDepth(this.pY - 0.5);
    this.playerUmbrella
      .setVisible(this.state.umbrellaOpen && hasItem(this.state, 'umbrella'))
      .setPosition(this.pX, this.pY - this.pZ - 26)
      .setDepth(this.pY + 0.4);

    let prompt = '';
    if (this.isNearAutoStand()) {
      prompt = this.triedNoMoneyAuto
        ? 'NEED WALLET / CASH'
        : `E · HAIL AUTO ($${sc.eventAutoFare})`;
    } else if (byBus) {
      prompt = `WAITING ${Math.round(Math.min(100, (this.waitElapsedSec / Math.max(1, sc.eventWaitSec)) * 100))}%`;
    } else if (rain > 0.15 && !umbrellaProtects && hasItem(this.state, 'umbrella')) {
      prompt = 'E · UMBRELLA';
    }
    if (prompt) {
      this.worldPromptText.setText(prompt).setPosition(this.pX, this.pY - this.pZ - 46).setVisible(true);
      this.worldPromptBg
        .setSize(this.worldPromptText.width + 10, 14)
        .setPosition(this.pX, this.pY - this.pZ - 46)
        .setVisible(true);
    } else {
      this.worldPromptText.setVisible(false);
      this.worldPromptBg.setVisible(false);
    }

    this.hudSyncTimer += dt;
    if (this.hudSyncTimer >= 0.1) {
      this.hudSyncTimer = 0;
      this.syncHud();
    }
  }

  private updateEffects(dt: number, t: number, reduced: boolean): void {
    const evId = this.state.scenario.unexpectedEvent.id;

    this.hazardLight.setFillStyle(0xffd15c, Math.floor(t * 3.5) % 2 === 0 ? 0.95 : 0.2);

    this.smokeGfx.clear();
    if (evId === 'breakdown' && !reduced) {
      this.smokeTimer -= dt;
      if (this.smokeTimer <= 0) {
        this.smokeTimer = 0.22;
        this.smokePuffs.push({
          x: 194 + (Math.random() - 0.5) * 8,
          y: 170,
          vx: (Math.random() - 0.5) * 10 + 4,
          vy: -20 - Math.random() * 14,
          r: 4,
          life: 0,
          maxLife: 1.4,
          color: Math.random() > 0.4 ? 0xd9d6d0 : 0x8f8c87
        });
      }
    }
    for (let i = this.smokePuffs.length - 1; i >= 0; i--) {
      const p = this.smokePuffs[i];
      p.life += dt;
      if (p.life >= p.maxLife) {
        this.smokePuffs.splice(i, 1);
        continue;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.r += 4.5 * dt;
      const a = (1 - p.life / p.maxLife) * 0.65;
      this.smokeGfx.fillStyle(p.color, a);
      this.smokeGfx.fillCircle(Math.round(p.x), Math.round(p.y), Math.round(p.r));
    }

    if (evId === 'traffic') {
      this.honkTexts.forEach((ht, i) => {
        const show = Math.floor(t * 1.4 + i * 0.9) % 3 === 0;
        ht.setVisible(show);
        if (show) ht.y = 160 - Math.sin(t * 5 + i) * 2;
      });
      if (!reduced) {
        this.trafficCars.forEach((car, i) => {
          car.y = 196 + (i % 2) * 3 + Math.round(Math.sin(t * 16 + i) * 0.5);
        });
      }
    }

    this.rainGfx.clear();
    if (this.rainDrops.length > 0 && !reduced) {
      this.rainGfx.lineStyle(1, 0xd8ecf2, 0.44);
      for (const d of this.rainDrops) {
        d.x -= 48 * dt;
        d.y += d.spd * dt;
        if (d.y > GAME_HEIGHT + 12 || d.x < -12) {
          d.x = Math.random() * (GAME_WIDTH + 60);
          d.y = -12 - Math.random() * 24;
        }
        this.rainGfx.beginPath();
        this.rainGfx.moveTo(Math.round(d.x), Math.round(d.y));
        this.rainGfx.lineTo(Math.round(d.x - 3), Math.round(d.y + d.len));
        this.rainGfx.strokePath();
      }
    }
  }
}
