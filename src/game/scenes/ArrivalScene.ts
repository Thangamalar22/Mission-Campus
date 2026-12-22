import Phaser from 'phaser';
import { buildArrivalCanvas, buildMudPatchCanvas } from '../art/arrivalArt';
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
  getJumpVelocityFactor,
  getMoveSpeedFactor,
  hasItem,
  logTimeline,
  showStatus
} from '../state';
import { unlockAchievement } from '../storage';
import type { EndingId, RunState } from '../types';
import type { BusStopHooks } from './BusStopScene';
import { HudOverlay } from '../ui/hudOverlay';
import { IdSearchOverlay } from '../ui/idSearchOverlay';
import { showLevelTitleCard } from '../ui/levelCard';
import { ResultsOverlay } from '../ui/resultsOverlay';

interface MudEntity {
  x: number;
  y: number;
  rx: number;
  ry: number;
  sprite: Phaser.GameObjects.Image;
  cooldown: number;
}

/**
 * Stage 5: Arrival — College Entrance Gate, Security Guard, Visitor Register,
 * Campus Tower Clock, Courtyard Muddy Patches, 3 Classroom Doors, and Full Results Screen.
 */
export class ArrivalScene extends Phaser.Scene {
  private state!: RunState;
  private hooks!: BusStopHooks;
  private hud!: HudOverlay;
  private idSearch!: IdSearchOverlay;
  private results!: ResultsOverlay;

  private pX = 66;
  private pY = 266;
  private pZ = 0;
  private pVz = 0;
  private pFacing: CharFacing = 'se';
  private pWalkTime = 0;
  private pStepTimer = 0;
  private pSlowTimer = 0;

  private gateCleared = false;
  private dismissCard?: () => void;
  private checkedBagNoId = false;
  private signingRegister = false;
  private registerTimer = 0;
  private finished = false;
  private newlyUnlocked: string[] = [];
  private hudSyncTimer = 0;
  private touchMove = { x: 0, y: 0 };
  private touchJumpQueued = false;
  private touchUseQueued = false;

  private playerSprite!: Phaser.GameObjects.Sprite;
  private playerShadow!: Phaser.GameObjects.Ellipse;
  private playerUmbrella!: Phaser.GameObjects.Image;
  private gateBar!: Phaser.GameObjects.Rectangle;
  private guardSprite!: Phaser.GameObjects.Sprite;
  private studentSprite!: Phaser.GameObjects.Sprite;
  private helperSprite!: Phaser.GameObjects.Sprite;
  private clockHandsGfx!: Phaser.GameObjects.Graphics;
  private closingLabelText!: Phaser.GameObjects.Text;
  private rainGfx!: Phaser.GameObjects.Graphics;
  private promptBg!: Phaser.GameObjects.Rectangle;
  private promptText!: Phaser.GameObjects.Text;
  private registerBarBg!: Phaser.GameObjects.Rectangle;
  private registerBarFill!: Phaser.GameObjects.Rectangle;
  private mudPatches: MudEntity[] = [];
  private rainDrops: Array<{ x: number; y: number; spd: number; len: number }> = [];
  private itemIcons: Record<string, HTMLCanvasElement> = {};
  private iconUrls: Record<string, string> = {};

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
    B: Phaser.Input.Keyboard.Key;
    P: Phaser.Input.Keyboard.Key;
    ESC: Phaser.Input.Keyboard.Key;
  };

  constructor() {
    super('ArrivalScene');
  }

  init(): void {
    this.hooks = this.registry.get('busStopHooks') as BusStopHooks;
    this.state = this.registry.get('runState') as RunState;
    this.state.currentStage = 'arrival';
    this.pX = 68;
    this.pY = 266;
    this.pZ = 0;
    this.pVz = 0;
    this.pFacing = 'se';
    this.pWalkTime = 0;
    this.pStepTimer = 0;
    this.pSlowTimer = 0;
    this.gateCleared = false;
    this.checkedBagNoId = false;
    this.signingRegister = false;
    this.registerTimer = 0;
    this.finished = false;
    this.newlyUnlocked = [];
    this.mudPatches = [];
    this.rainDrops = [];
  }

  create(): void {
    this.cameras.main.setBackgroundColor('#231c18');
    this.itemIcons = buildItemIcons();
    for (const [k, v] of Object.entries(this.itemIcons)) {
      this.iconUrls[k] = v.toDataURL();
    }

    this.generateTextures();
    this.buildWorld();
    this.setupInputs();
    this.setupUI();

    // If the player arrived already out of energy (e.g., from Stage 4), show Gave Up right away!
    if (this.state.energy <= 0 || this.state.arrivalOutcome === 'gave_up') {
      this.finishRun('gave_up');
      return;
    }

    // Level 5 title card + linked campus situations
    const campusSits = this.state.scenario.situations.campus;
    const campusLabels = campusSits.map((s) =>
      s === 'closed_main_gate'
        ? 'Main Gate Closed'
        : s === 'classroom_changed'
          ? 'Classroom Changed'
          : 'Security Queue'
    );
    this.dismissCard = showLevelTitleCard(document.getElementById('app')!, 'arrival', campusLabels);

    const targetDoor = this.state.data.scenarios.arrival.doors[this.state.scenario.arrivalCorrectDoorIndex];
    if (campusSits.includes('closed_main_gate')) {
      this.state.timeRemainingSec = Math.max(8, this.state.timeRemainingSec - 6);
      logTimeline(this.state, 'delay', 'Main gate closed — diverted to side gate (-6s).', 'arrival');
    }
    if (campusSits.includes('security_queue')) {
      this.state.timeRemainingSec = Math.max(8, this.state.timeRemainingSec - 5);
      logTimeline(this.state, 'delay', 'Long queue at campus security (-5s).', 'arrival');
    }
    if (campusSits.includes('classroom_changed')) {
      if (this.state.phoneCharged) {
        showStatus(this.state, `SMS: Class moved to ${targetDoor.name} (${targetDoor.sign})!`, 'good', 4.6);
        logTimeline(this.state, 'good', `Phone SMS alerted you: room moved to ${targetDoor.name}.`, 'arrival');
      } else if (this.state.helpedPassenger) {
        showStatus(
          this.state,
          `Passenger from bus: "Class moved — head to ${targetDoor.name}!"`,
          'good',
          4.8
        );
        logTimeline(
          this.state,
          'good',
          `Passenger you helped gave directions to ${targetDoor.name}!`,
          'arrival'
        );
      } else {
        showStatus(
          this.state,
          'Phone dead — no SMS! Check the notice board or ask someone.',
          'warn',
          4.2
        );
        logTimeline(
          this.state,
          'delay',
          'Phone was dead — missed the classroom-change SMS alert.',
          'arrival'
        );
      }
    } else if (this.state.scenario.difficulty.showWorldHints) {
      showStatus(this.state, 'Hint: Show your ID card at the gate (press E).', 'neutral', 4.0);
    } else {
      showStatus(this.state, `Arrived at ${this.state.scenario.destination.name}! Hurry to the gate.`, 'neutral', 3.5);
    }

    this.input.once('pointerdown', () => this.hooks.sound.unlock());
    this.input.keyboard?.once('keydown', () => this.hooks.sound.unlock());

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.dismissCard?.();
      this.idSearch?.destroy();
      this.results?.destroy();
      this.hud?.destroy();
    });
  }

  private replaceCanvas(key: string, canvas: HTMLCanvasElement): void {
    if (this.textures.exists(key)) this.textures.remove(key);
    this.textures.addCanvas(key, canvas);
  }

  private generateTextures(): void {
    const cfg = this.state.data.scenarios.arrival;
    this.replaceCanvas(
      'arrival_bg',
      buildArrivalCanvas(
        this.state.scenario.weather,
        this.state.scenario.destination,
        cfg.doors,
        cfg.gateX
      )
    );
    this.replaceCanvas('umbrella_player', buildUmbrellaTexture('#c95a44', '#f6ecd4'));

    const addSheet = (key: string, pal: Parameters<typeof buildCharacterSheet>[0], hat = false, hatCol = '#2d7d7d') => {
      if (this.textures.exists(key)) this.textures.remove(key);
      this.textures.addSpriteSheet(
        key,
        buildCharacterSheet(pal, true, hat, hatCol) as unknown as HTMLImageElement,
        { frameWidth: CHAR_FRAME_W, frameHeight: CHAR_FRAME_H }
      );
    };

    addSheet('player_sheet', this.state.scenario.character.palette, false);
    addSheet(
      'guard_sheet',
      {
        hair: '#2a221d',
        skin: '#c4865a',
        coat: '#2d4d5e',
        scarf: '#f0c563',
        pants: '#1e2c36',
        bag: '#2d4d5e',
        shoes: '#1a1512'
      },
      true,
      '#1e3c4a'
    );
    addSheet(
      'student_sheet',
      {
        hair: '#4f3322',
        skin: '#e0b08a',
        coat: '#c95a44',
        scarf: '#f6ecd4',
        pants: '#35495e',
        bag: '#6c4a32',
        shoes: '#2b211a'
      },
      false
    );
    addSheet(
      'helper_sheet',
      {
        hair: '#5c554e',
        skin: '#d69c72',
        coat: '#5c8252',
        scarf: '#e8d7b4',
        pants: '#383d45',
        bag: '#755336',
        shoes: '#261e19'
      },
      true,
      '#755336'
    );
  }

  private buildWorld(): void {
    const cfg = this.state.data.scenarios.arrival;
    this.add.image(0, 0, 'arrival_bg').setOrigin(0, 0).setDepth(-1000);

    // Gate wrought-iron barrier bar (swings up & fades when ID/register clears!)
    this.gateBar = this.add
      .rectangle(cfg.gateX + 10, 268, 12, 92, 0x2b211a)
      .setStrokeStyle(2, 0x4a525a)
      .setDepth(210);

    // Campus Tower Clock live hands + closing time badge
    this.clockHandsGfx = this.add.graphics().setDepth(-400);
    this.closingLabelText = this.add
      .text(258, 92, `CLOSES ${cfg.closingHourLabel}`, {
        fontFamily: '"Courier New", monospace',
        fontSize: '7px',
        fontStyle: 'bold',
        color: '#2b211a',
        backgroundColor: '#f6ecd4',
        padding: { left: 3, right: 3, top: 1, bottom: 1 }
      })
      .setOrigin(0.5)
      .setDepth(-390);

    // Seeded muddy patches in the courtyard
    this.state.scenario.arrivalMudPatches.forEach((m, idx) => {
      const key = `mud_${idx}`;
      this.replaceCanvas(key, buildMudPatchCanvas(m.rx, m.ry));
      const sp = this.add.image(m.x, m.y, key).setDepth(-200);
      this.mudPatches.push({ x: m.x, y: m.y, rx: m.rx, ry: m.ry, sprite: sp, cooldown: 0 });
    });

    // Security guard beside gatehouse
    this.guardSprite = this.add
      .sprite(cfg.gateX - 10, 240, 'guard_sheet', FACING_ROW.sw * 4)
      .setOrigin(0.5, 34 / CHAR_FRAME_H)
      .setDepth(238);

    // Campus NPCs providing in-world directions (no pop-up choices!)
    this.studentSprite = this.add
      .sprite(312, 262, 'student_sheet', FACING_ROW.sw * 4)
      .setOrigin(0.5, 34 / CHAR_FRAME_H)
      .setDepth(262);

    this.helperSprite = this.add
      .sprite(486, 286, 'helper_sheet', FACING_ROW.sw * 4)
      .setOrigin(0.5, 34 / CHAR_FRAME_H)
      .setDepth(286);

    // Player
    this.playerShadow = this.add.ellipse(this.pX, this.pY + 1, 14, 6, 0x1f1712, 0.35);
    this.playerSprite = this.add
      .sprite(this.pX, this.pY, 'player_sheet', FACING_ROW[this.pFacing] * 4)
      .setOrigin(0.5, 34 / CHAR_FRAME_H);
    this.playerUmbrella = this.add
      .image(this.pX, this.pY - 26, 'umbrella_player')
      .setOrigin(0.5, 22 / 28)
      .setVisible(false);

    // Visitor register progress bar above podium
    this.registerBarBg = this.add
      .rectangle(cfg.gateX - 10, 198, 46, 8, 0x2b211a)
      .setDepth(905)
      .setVisible(false);
    this.registerBarFill = this.add
      .rectangle(cfg.gateX - 31, 198, 0, 4, 0xf2cf66)
      .setOrigin(0, 0.5)
      .setDepth(906)
      .setVisible(false);

    // Diegetic prompt above player
    this.promptBg = this.add
      .rectangle(0, 0, 92, 14, 0xf6ecd4, 0.96)
      .setStrokeStyle(2, 0x2b211a)
      .setDepth(920)
      .setVisible(false);
    this.promptText = this.add
      .text(0, 0, '', {
        fontFamily: '"Courier New", monospace',
        fontSize: '8px',
        fontStyle: 'bold',
        color: '#2b211a'
      })
      .setOrigin(0.5)
      .setDepth(921)
      .setVisible(false);

    // Rain overlay
    this.rainGfx = this.add.graphics().setDepth(850);
    const dropCount = Math.round(this.state.scenario.weather.rainIntensity * 90);
    for (let i = 0; i < dropCount; i++) {
      this.rainDrops.push({
        x: Math.random() * GAME_WIDTH,
        y: Math.random() * GAME_HEIGHT,
        spd: 195 + Math.random() * 90,
        len: 7 + Math.random() * 5
      });
    }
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
      B: kb.addKey(Phaser.Input.Keyboard.KeyCodes.B),
      P: kb.addKey(Phaser.Input.Keyboard.KeyCodes.P),
      ESC: kb.addKey(Phaser.Input.Keyboard.KeyCodes.ESC)
    };
  }

  private setupUI(): void {
    const container = document.getElementById('app')!;
    this.idSearch = new IdSearchOverlay(container, {
      icons: this.iconUrls,
      onFoundId: (searchDurationSec, wasBuried) => {
        this.gateCleared = true;
        this.openGateVisual();
        this.hooks.sound.playSuccess();
        if (searchDurationSec < 2.0 && unlockAchievement('quick_draw')) {
          this.newlyUnlocked.push('quick_draw');
        }
        if (wasBuried || searchDurationSec >= 2.2) {
          logTimeline(
            this.state,
            'delay',
            `Spent ${searchDurationSec.toFixed(1)}s digging ID card out of a cluttered bag at the gate.`,
            'arrival'
          );
          showStatus(
            this.state,
            `ID card shown after ${searchDurationSec.toFixed(1)}s digging! Gate open.`,
            'good',
            3.0
          );
        } else {
          logTimeline(
            this.state,
            'good',
            `Quickly showed ID card to the guard (${searchDurationSec.toFixed(1)}s).`,
            'arrival'
          );
          showStatus(this.state, 'ID card checked! Head into the courtyard.', 'good', 2.8);
        }
        this.restoreFocus();
      },
      onNoIdClose: () => {
        this.checkedBagNoId = true;
        showStatus(
          this.state,
          'No ID card! Press E at the gate to sign the visitor register.',
          'warn',
          3.6
        );
        this.restoreFocus();
      },
      onCancel: () => this.restoreFocus()
    });

    this.results = new ResultsOverlay(container, {
      onReplaySame: () => this.hooks.onRestart({ newSeed: false, code: this.state.scenario.journeyCode }),
      onNewJourney: () => this.hooks.onRestart({ newSeed: true }),
      onMainMenu: () => this.hooks.onMainMenu?.()
    });

    this.hud = new HudOverlay(container, {
      icons: this.itemIcons,
      getSettings: () => this.hooks.getSettings(),
      onSettingsChange: (patch) => {
        this.hooks.updateSettings(patch);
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
      onOpenBackpack: () => {
        if (!this.gateCleared && !this.finished && !this.idSearch.getOpen()) {
          this.idSearch.open(this.state);
        }
      },
      onMainMenu: () => this.hooks.onMainMenu?.(),
      onRestart: (opts) => this.hooks.onRestart(opts)
    });

    this.syncHud();
  }

  private restoreFocus(): void {
    (document.activeElement as HTMLElement | null)?.blur?.();
    this.game.canvas.setAttribute('tabindex', '0');
    this.game.canvas.focus();
  }

  private openGateVisual(): void {
    this.tweens.add({
      targets: this.gateBar,
      alpha: 0,
      scaleY: 0.1,
      duration: 280
    });
  }

  private toggleUmbrella(): void {
    if (!hasItem(this.state, 'umbrella')) {
      showStatus(this.state, 'No umbrella in your backpack!', 'warn', 2.2);
      return;
    }
    this.state.umbrellaOpen = !this.state.umbrellaOpen;
    this.hooks.sound.playUmbrella();
  }

  private finishRun(ending: EndingId): void {
    if (this.finished) return;
    this.finished = true;
    this.idSearch.close();
    this.state.arrivalOutcome = ending;

    if (ending !== 'gave_up' && unlockAchievement('first_bell')) {
      this.newlyUnlocked.push('first_bell');
    }
    if (ending === 'on_time') {
      this.hooks.sound.playSuccess();
      if (unlockAchievement('on_time_hero')) this.newlyUnlocked.push('on_time_hero');
    } else if (ending === 'late') {
      this.hooks.sound.playBusBell();
    } else {
      this.hooks.sound.playWrong();
    }
    if (
      ending !== 'gave_up' &&
      (this.state.scenario.difficulty.id === 'hard' ||
        this.state.scenario.difficulty.id === 'expert') &&
      unlockAchievement('peak_commuter')
    ) {
      this.newlyUnlocked.push('peak_commuter');
    }
    if (this.state.onBusOutcome && this.state.busFalls === 0 && unlockAchievement('steady_rider')) {
      this.newlyUnlocked.push('steady_rider');
    }

    this.syncHud();
    this.results.show(this.state, this.newlyUnlocked);
  }

  private syncHud(): void {
    this.hud.sync(this.state, {
      sheltered: false,
      timetableVisible: false,
      stageFinished: this.finished,
      activeBus: null,
      nextBusInSec: null,
      puddlesHit: this.state.mudHits,
      stageLabel: 'ARRIVAL',
      canWalkOption: false
    });
  }

  private getNearestInteractable(): { kind: string; label: string; doorIdx?: number } | null {
    const cfg = this.state.data.scenarios.arrival;

    if (!this.gateCleared && this.pX >= cfg.gateX - 58 && this.pX <= cfg.gateX + 18 && this.pY < 300) {
      if (this.signingRegister) return { kind: 'signing', label: 'SIGNING REGISTER...' };
      if (this.checkedBagNoId) return { kind: 'register', label: 'E · SIGN REGISTER' };
      return { kind: 'gate', label: 'E · SHOW ID / CHECK BAG' };
    }

    // Courtyard directory signboard (x=248, y=224)
    if (Math.hypot(this.pX - 248, this.pY - 228) < 38) {
      return { kind: 'sign', label: 'E · READ NOTICE' };
    }

    // Student NPC
    if (Math.hypot(this.pX - this.studentSprite.x, this.pY - this.studentSprite.y) < 38) {
      return { kind: 'student', label: 'E · ASK STUDENT' };
    }

    // Campus Helper NPC
    if (Math.hypot(this.pX - this.helperSprite.x, this.pY - this.helperSprite.y) < 38) {
      return { kind: 'helper', label: 'E · ASK HELPER' };
    }

    // Three academic doors along y ~ 224
    for (let i = 0; i < cfg.doors.length; i++) {
      const d = cfg.doors[i];
      if (Math.abs(this.pX - d.x) < 30 && this.pY <= 246) {
        return { kind: 'door', label: `E · ENTER ${d.sign}`, doorIdx: i };
      }
    }

    return null;
  }

  private handleUse(): void {
    if (this.idSearch.getOpen()) {
      if (this.idSearch.isReady()) this.idSearch.completeAction();
      return;
    }

    const near = this.getNearestInteractable();
    if (!near) {
      this.toggleUmbrella();
      return;
    }

    const cfg = this.state.data.scenarios.arrival;

    if (near.kind === 'gate') {
      this.hooks.sound.playInteract();
      this.idSearch.open(this.state);
      return;
    }

    if (near.kind === 'register') {
      this.signingRegister = true;
      this.registerTimer = 0;
      this.registerBarBg.setVisible(true);
      this.registerBarFill.setVisible(true);
      this.hooks.sound.playInteract();
      showStatus(this.state, 'Signing the visitor register...', 'warn', 3.0);
      return;
    }

    if (near.kind === 'sign') {
      this.hooks.sound.playInteract();
      showStatus(this.state, this.state.scenario.arrivalSignClue, 'neutral', 4.5);
      return;
    }

    if (near.kind === 'student') {
      this.hooks.sound.playInteract();
      showStatus(this.state, this.state.scenario.arrivalStudentClue, 'good', 4.5);
      return;
    }

    if (near.kind === 'helper') {
      this.hooks.sound.playInteract();
      showStatus(this.state, this.state.scenario.arrivalHelperClue, 'neutral', 4.5);
      return;
    }

    if (near.kind === 'door' && near.doorIdx !== undefined) {
      if (near.doorIdx === this.state.scenario.arrivalCorrectDoorIndex) {
        const door = cfg.doors[near.doorIdx];
        logTimeline(
          this.state,
          'good',
          `Reached ${door.name} (${door.sign})!`,
          'arrival'
        );
        const earlySec = cfg.earlyThresholdSec ?? 42;
        const onTimeSec = cfg.onTimeThresholdSec ?? 22;
        const rem = this.state.timeRemainingSec;
        const ending: EndingId =
          this.state.energy <= 0
            ? 'gave_up'
            : rem >= earlySec
              ? 'early'
              : rem >= onTimeSec
                ? 'on_time'
                : rem >= cfg.lateThresholdSec
                  ? 'just_in_time'
                  : 'late';
        this.finishRun(ending);
      } else {
        const wrong = cfg.doors[near.doorIdx];
        this.state.wrongDoorsChecked += 1;
        this.state.timeRemainingSec = Math.max(0, this.state.timeRemainingSec - cfg.wrongDoorTimePenaltySec);
        this.state.energy = Math.max(0, this.state.energy - cfg.wrongDoorEnergyPenalty);
        this.hooks.sound.playWrong();
        showStatus(
          this.state,
          `Wrong room! That's ${wrong.name} (-${cfg.wrongDoorTimePenaltySec}s).`,
          'warn',
          3.2
        );
        logTimeline(
          this.state,
          'delay',
          `Checked wrong door (${wrong.name}) — lost ${cfg.wrongDoorTimePenaltySec}s.`,
          'arrival'
        );
      }
    }
  }

  private drawTowerClock(): void {
    const cx = 258;
    const cy = 64;
    const rem = this.state.timeRemainingSec;
    const ratio = Math.min(1, rem / Math.max(1, this.state.scenario.deadlineSec));

    this.clockHandsGfx.clear();
    // Minute hand sweeping toward 12 o'clock (closing time!)
    const minAngle = -Math.PI / 2 - ratio * Math.PI * 1.4;
    this.clockHandsGfx.lineStyle(2, 0x2b211a, 1);
    this.clockHandsGfx.beginPath();
    this.clockHandsGfx.moveTo(cx, cy);
    this.clockHandsGfx.lineTo(cx + Math.cos(minAngle) * 14, cy + Math.sin(minAngle) * 14);
    this.clockHandsGfx.strokePath();

    // Hour hand near 9 o'clock
    const hrAngle = Math.PI - 0.12 * ratio;
    this.clockHandsGfx.lineStyle(3, rem < 15 ? 0xc95a44 : 0x2d7d7d, 1);
    this.clockHandsGfx.beginPath();
    this.clockHandsGfx.moveTo(cx, cy);
    this.clockHandsGfx.lineTo(cx + Math.cos(hrAngle) * 9, cy + Math.sin(hrAngle) * 9);
    this.clockHandsGfx.strokePath();

    this.clockHandsGfx.fillStyle(0x2b211a, 1);
    this.clockHandsGfx.fillCircle(cx, cy, 2);

    this.closingLabelText.setColor(rem < 15 ? '#963f2e' : '#2b211a');
  }

  update(_time: number, rawDelta: number): void {
    const dt = Math.min(0.05, rawDelta / 1000);
    const cfg = this.state.data.scenarios.arrival;

    if (Phaser.Input.Keyboard.JustDown(this.keys.P) || Phaser.Input.Keyboard.JustDown(this.keys.ESC)) {
      if (!this.idSearch.getOpen() && !this.finished) {
        this.state.paused = !this.state.paused;
        this.syncHud();
      }
    }

    if (this.state.paused || this.finished) {
      return;
    }

    // Clock ALWAYS keeps running (even while digging through your backpack or signing the register!)
    this.state.elapsedSec += dt;
    this.state.timeRemainingSec = Math.max(0, this.state.timeRemainingSec - dt);
    if (this.state.statusTimer > 0) {
      this.state.statusTimer -= dt;
      if (this.state.statusTimer <= 0) this.state.statusMessage = '';
    }

    if (this.state.energy <= 0) {
      logTimeline(this.state, 'damage', 'Energy reached zero outside the entrance.', 'arrival');
      this.finishRun('gave_up');
      return;
    }
    if (this.state.timeRemainingSec <= 0) {
      logTimeline(this.state, 'delay', 'Closing bell rang before you reached attendance.', 'arrival');
      this.finishRun('missed_attendance');
      return;
    }

    // Advance ID search modal digging progress while clock runs!
    if (this.idSearch.getOpen()) {
      this.idSearch.step(dt);
      this.drawTowerClock();
      this.hudSyncTimer += dt;
      if (this.hudSyncTimer >= 0.1) {
        this.hudSyncTimer = 0;
        this.syncHud();
      }
      return;
    }

    // Shortcut B to open backpack search at gate
    if (Phaser.Input.Keyboard.JustDown(this.keys.B) && !this.gateCleared) {
      this.idSearch.open(this.state);
      return;
    }

    // Visitor register slow signing progress (when ID card was left at home!)
    if (this.signingRegister) {
      this.registerTimer += dt;
      const pct = Math.min(1, this.registerTimer / cfg.registerDurationSec);
      this.registerBarFill.width = Math.round(42 * pct);
      if (this.registerTimer >= cfg.registerDurationSec) {
        this.signingRegister = false;
        this.registerBarBg.setVisible(false);
        this.registerBarFill.setVisible(false);
        this.gateCleared = true;
        this.openGateVisual();
        const mins = Math.round(cfg.noIdMinutesLost * this.state.scenario.difficulty.arrival.noIdTimeMultiplier);
        const penSec = Math.round(cfg.noIdTimePenaltySec * this.state.scenario.difficulty.arrival.noIdTimeMultiplier);
        this.state.gateDelayMinutes = mins;
        this.state.timeRemainingSec = Math.max(0, this.state.timeRemainingSec - penSec);
        this.hooks.sound.playBusBell();
        showStatus(
          this.state,
          `Signed visitor register — ${mins} min lost! Hurry inside.`,
          'warn',
          3.8
        );
        logTimeline(
          this.state,
          'delay',
          `ID card left at home, ${mins} minutes lost at the gate signing the visitor register.`,
          'arrival'
        );
      }
      this.drawTowerClock();
      this.syncHud();
      return;
    }

    // Movement (blocked past gateX until gateCleared!)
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
      const slow = this.pSlowTimer > 0 ? 0.58 : 1.0;
      const speed = 102 * getMoveSpeedFactor(this.state) * slow;
      const maxX = this.gateCleared ? 604 : cfg.gateX - 6;
      this.pX = Phaser.Math.Clamp(this.pX + nx * speed * dt, 26, maxX);
      this.pY = Phaser.Math.Clamp(this.pY + ny * speed * dt * 0.72, 224, 314);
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
    if (this.pSlowTimer > 0) this.pSlowTimer -= dt;

    // Jump over muddy patches
    const jumpPressed = Phaser.Input.Keyboard.JustDown(this.keys.SPACE) || this.touchJumpQueued;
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

    // Interact
    const usePressed = Phaser.Input.Keyboard.JustDown(this.keys.E) || this.touchUseQueued;
    this.touchUseQueued = false;
    if (usePressed) {
      this.handleUse();
    }

    // Muddy patch collisions
    for (const m of this.mudPatches) {
      if (m.cooldown > 0) m.cooldown -= dt;
      if (this.pZ > 5) continue;
      const dx = this.pX - m.x;
      const dy = this.pY - m.y;
      if ((dx * dx) / (m.rx * m.rx) + (dy * dy) / (m.ry * m.ry) < 0.85 && m.cooldown <= 0) {
        m.cooldown = 1.3;
        this.pSlowTimer = cfg.mudPenalty.slowSec;
        this.state.mudHits += 1;
        this.state.energy = Math.max(0, this.state.energy - cfg.mudPenalty.energy);
        this.state.bagCondition = Math.max(0, this.state.bagCondition - cfg.mudPenalty.bagCondition);
        this.hooks.sound.playSplash();
        showStatus(this.state, 'Muddy splash! Jump over patches with Space.', 'warn', 2.2);
        logTimeline(
          this.state,
          'damage',
          'Slipped through a muddy courtyard patch — bag and shoes dirtied.',
          'arrival'
        );
      }
    }

    // Rain exposure outside doors
    const rain = this.state.scenario.weather.rainIntensity;
    if (rain > 0.15 && !(this.state.umbrellaOpen && hasItem(this.state, 'umbrella'))) {
      this.state.energy = Math.max(0, this.state.energy - 0.65 * rain * dt);
      this.state.bagCondition = Math.max(0, this.state.bagCondition - 0.8 * rain * dt);
    }

    // Update player & NPCs
    const col = this.pZ > 2 ? 3 : this.pWalkTime > 0 ? 1 + (Math.floor(this.pWalkTime) % 2) : 0;
    this.playerSprite
      .setFrame(FACING_ROW[this.pFacing] * 4 + col)
      .setPosition(this.pX, this.pY - this.pZ)
      .setDepth(this.pY);
    this.playerShadow
      .setPosition(this.pX, this.pY + 1)
      .setScale(Math.max(0.55, 1 - this.pZ / 70))
      .setDepth(this.pY - 0.5);
    this.playerUmbrella
      .setVisible(this.state.umbrellaOpen && hasItem(this.state, 'umbrella'))
      .setPosition(this.pX, this.pY - this.pZ - 26)
      .setDepth(this.pY + 0.4);

    // Subtle breathing bob for NPCs
    const t = this.time.now / 1000;
    if (!this.hooks.getSettings().reducedMotion) {
      this.guardSprite.y = 240 + Math.sin(t * 2.1) * 0.5;
      this.studentSprite.y = 262 + Math.sin(t * 2.5 + 1) * 0.5;
      this.helperSprite.y = 286 + Math.sin(t * 1.9 + 2) * 0.5;
    }

    // Diegetic prompt
    const near = this.getNearestInteractable();
    if (near) {
      this.promptText.setText(near.label).setPosition(this.pX, this.pY - this.pZ - 42).setVisible(true);
      this.promptBg
        .setSize(this.promptText.width + 10, 14)
        .setPosition(this.pX, this.pY - this.pZ - 42)
        .setVisible(true);
    } else {
      this.promptText.setVisible(false);
      this.promptBg.setVisible(false);
    }

    // Rain overlay
    this.rainGfx.clear();
    if (!this.hooks.getSettings().reducedMotion && this.rainDrops.length > 0) {
      this.rainGfx.lineStyle(1, 0xd8ecf2, 0.42);
      for (const d of this.rainDrops) {
        d.x -= 28 * dt;
        d.y += d.spd * dt;
        if (d.y > GAME_HEIGHT || d.x < -10) {
          d.y = -10;
          d.x = Math.random() * (GAME_WIDTH + 60);
        }
        this.rainGfx.beginPath();
        this.rainGfx.moveTo(Math.round(d.x), Math.round(d.y));
        this.rainGfx.lineTo(Math.round(d.x - 3), Math.round(d.y + d.len));
        this.rainGfx.strokePath();
      }
    }

    this.drawTowerClock();

    this.hudSyncTimer += dt;
    if (this.hudSyncTimer >= 0.1) {
      this.hudSyncTimer = 0;
      this.syncHud();
    }
  }
}
