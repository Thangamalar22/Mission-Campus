import Phaser from 'phaser';
import {
  buildBedCanvas,
  buildDeskCanvas,
  buildDrawersCanvas,
  buildFridgeCanvas,
  buildHomeRoomCanvas,
  buildKitchenCounterCanvas,
  buildKitchenTableCanvas,
  buildRadioTableCanvas,
  buildShelfCanvas,
  buildShoeRackCanvas,
  buildSofaCanvas,
  buildUmbrellaStandCanvas,
  buildWardrobeCanvas,
  buildWaterFilterCanvas,
  HOME_COLLIDERS,
  HOME_HOTSPOTS,
  homeDepth,
  HOUSE_MAX_X,
  HOUSE_MAX_Y,
  HOUSE_MIN_X,
  HOUSE_MIN_Y,
  KEY_SPAWN_POSITIONS,
  WINDOW_RECTS,
  type HomeHotspot
} from '../art/homeArt';
import { GAME_HEIGHT, GAME_WIDTH } from '../art/iso';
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
  getItemDef,
  getJumpVelocityFactor,
  getMoveSpeedFactor,
  logTimeline,
  showStatus
} from '../state';
import type { HomeSpotId, RunState } from '../types';
import type { BusStopHooks } from './BusStopScene';
import { BackpackGridUI } from '../ui/backpackGrid';
import { HudOverlay } from '../ui/hudOverlay';
import { showLevelTitleCard } from '../ui/levelCard';

const SEARCHABLE_SPOTS = new Set<string>([
  'bed',
  'desk',
  'drawers',
  'shelf',
  'sofa',
  'kitchen_counter',
  'wardrobe',
  'umbrella_stand'
]);

/** Stage 1: Home — wide 3-room cutaway home (Kitchen · Bedroom · Living/Entrance) with 4x4 packing. */
export class HomeScene extends Phaser.Scene {
  private state!: RunState;
  private hooks!: BusStopHooks;
  private hud!: HudOverlay;
  private packUI!: BackpackGridUI;

  private pX = 320;
  private pY = 204;
  private pZ = 0;
  private pVz = 0;
  private pFacing: CharFacing = 'se';
  private pWalkTime = 0;
  private pStepTimer = 0;

  private playerSprite!: Phaser.GameObjects.Sprite;
  private playerShadow!: Phaser.GameObjects.Ellipse;
  private worldPromptBg!: Phaser.GameObjects.Rectangle;
  private worldPromptText!: Phaser.GameObjects.Text;
  private sparkles = new Map<string, Phaser.GameObjects.Text>();
  private rainGraphics!: Phaser.GameObjects.Graphics;
  private outdoorRainGfx!: Phaser.GameObjects.Graphics;
  private radioWaveGfx!: Phaser.GameObjects.Graphics;
  private powerDimOverlay!: Phaser.GameObjects.Rectangle;
  private keySprite?: Phaser.GameObjects.Image;
  private keyHalo?: Phaser.GameObjects.Arc;
  private keySparkleGfx!: Phaser.GameObjects.Graphics;
  private keyBaseX = 0;
  private keyBaseY = 0;
  private dismissCard?: () => void;
  private radioOn = false;
  private radioTimer = 0;
  private leaving = false;
  private hudSyncTimer = 0;
  private touchMove = { x: 0, y: 0 };
  private touchJumpQueued = false;
  private touchUseQueued = false;
  private itemIcons: Record<string, HTMLCanvasElement> = {};
  private iconUrls: Record<string, string> = {};
  private onWindowResize = () => {
    this.scale.refresh();
  };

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
    super('HomeScene');
  }

  init(): void {
    this.hooks = this.registry.get('busStopHooks') as BusStopHooks;
    this.state = this.registry.get('runState') as RunState;
    this.state.currentStage = 'home';
    this.state.timeRemainingSec = this.state.scenario.difficulty.homeTimerSec;
    this.state.elapsedSec = 0;
    this.leaving = false;
    this.radioOn = false;
    this.radioTimer = 0;
    this.pX = 320;
    this.pY = 204;
    this.pZ = 0;
    this.pVz = 0;
    this.pFacing = 'se';
    this.pWalkTime = 0;
    this.pStepTimer = 0;
    this.sparkles.clear();
  }

  create(): void {
    this.cameras.main.setBackgroundColor('#354f30');
    this.itemIcons = buildItemIcons();
    for (const [k, c] of Object.entries(this.itemIcons)) {
      this.iconUrls[k] = c.toDataURL();
    }

    this.generateTextures();
    this.buildRoom();
    this.setupInputs();
    this.setupUI();

    window.addEventListener('resize', this.onWindowResize);

    // Subtle dim overlay for power cut situation (always playable, flip breaker near entrance!)
    this.powerDimOverlay = this.add
      .rectangle(GAME_WIDTH / 2, GAME_HEIGHT / 2, GAME_WIDTH, GAME_HEIGHT, 0x161218, 0.42)
      .setDepth(840)
      .setVisible(this.state.scenario.situations.home.includes('power_cut') && !this.state.powerRestored);

    const homeLabels = this.state.scenario.situations.home.map((s) =>
      s === 'power_cut'
        ? 'Power Cut'
        : s === 'phone_dead'
          ? 'Phone Low'
          : s === 'hidden_keys'
            ? 'Hidden Keys'
            : 'Water Cut'
    );
    this.dismissCard = showLevelTitleCard(document.getElementById('app')!, 'home', homeLabels);
    for (const s of this.state.scenario.situations.home) {
      logTimeline(
        this.state,
        'info',
        s === 'power_cut'
          ? 'Morning power cut — house lights dimmed.'
          : s === 'phone_dead'
            ? 'Phone battery was dead — charge at desk if time allows.'
            : s === 'hidden_keys'
              ? 'House keys misplaced inside the home.'
              : 'Kitchen water supply interrupted.',
        'home'
      );
    }

    if (this.state.scenario.difficulty.showWorldHints) {
      showStatus(this.state, 'Check all 3 rooms before leaving.', 'neutral', 3.6);
    }

    this.input.once('pointerdown', () => this.hooks.sound.unlock());
    this.input.keyboard?.once('keydown', () => this.hooks.sound.unlock());

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      window.removeEventListener('resize', this.onWindowResize);
      this.dismissCard?.();
      this.packUI?.destroy();
      this.hud?.destroy();
    });
  }

  private replaceCanvas(key: string, canvas: HTMLCanvasElement): void {
    if (this.textures.exists(key)) this.textures.remove(key);
    this.textures.addCanvas(key, canvas);
  }

  private generateTextures(): void {
    this.replaceCanvas('home_room', buildHomeRoomCanvas(this.state.scenario.weather));
    this.replaceCanvas('home_counter', buildKitchenCounterCanvas());
    this.replaceCanvas('home_fridge', buildFridgeCanvas());
    this.replaceCanvas('home_filter', buildWaterFilterCanvas());
    this.replaceCanvas('home_table', buildKitchenTableCanvas());
    this.replaceCanvas('home_bed', buildBedCanvas().canvas);
    this.replaceCanvas('home_desk', buildDeskCanvas().canvas);
    this.replaceCanvas('home_shelf', buildShelfCanvas().canvas);
    this.replaceCanvas('home_drawers', buildDrawersCanvas().canvas);
    this.replaceCanvas('home_wardrobe', buildWardrobeCanvas());
    this.replaceCanvas('home_umbrella_stand', buildUmbrellaStandCanvas());
    this.replaceCanvas('home_sofa', buildSofaCanvas().canvas);
    this.replaceCanvas('home_radio', buildRadioTableCanvas().canvas);
    this.replaceCanvas('home_shoes', buildShoeRackCanvas());
    if (this.itemIcons.keys) {
      this.replaceCanvas('home_keys', this.itemIcons.keys);
    }

    if (this.textures.exists('player_sheet')) this.textures.remove('player_sheet');
    this.textures.addSpriteSheet(
      'player_sheet',
      buildCharacterSheet(this.state.scenario.character.palette, true) as unknown as HTMLImageElement,
      { frameWidth: CHAR_FRAME_W, frameHeight: CHAR_FRAME_H }
    );
  }

  private buildRoom(): void {
    this.add.image(0, 0, 'home_room').setOrigin(0, 0).setDepth(-1000);

    // Helper for top-left-anchored pixel-art furniture props
    const place = (key: string, x: number, y: number, sortY: number) => {
      this.add.image(x, y, key).setOrigin(0, 0).setDepth(homeDepth(x, sortY));
    };

    // Kitchen
    place('home_counter', 36, 86, 130);
    place('home_fridge', 146, 74, 132);
    place('home_filter', 36, 134, 180);
    place('home_table', 82, 246, 294);

    // Bedroom
    place('home_bed', 222, 98, 166);
    place('home_desk', 303, 94, 132);
    place('home_shelf', 379, 80, 132);
    place('home_drawers', 223, 258, 302);

    // Living & Entrance
    place('home_wardrobe', 439, 74, 132);
    place('home_umbrella_stand', 575, 96, 134);
    place('home_sofa', 439, 252, 298);
    place('home_radio', 519, 254, 294);
    place('home_shoes', 557, 258, 296);

    // Twinkling sparkle affordance on unsearched furniture spots
    for (const hs of HOME_HOTSPOTS) {
      if (!SEARCHABLE_SPOTS.has(hs.id)) continue;
      if (this.state.searchedSpots.includes(hs.id as HomeSpotId)) continue;
      const star = this.add
        .text(hs.x, hs.iconY, '✦', {
          fontFamily: '"Courier New", monospace',
          fontSize: '11px',
          color: '#fff4bd'
        })
        .setOrigin(0.5, 0.5)
        .setDepth(860);
      this.sparkles.set(hs.id, star);
    }

    // Window rain streaks + subtle outdoor garden rain + radio sound waves + key sparkle
    this.rainGraphics = this.add.graphics().setDepth(-850);
    this.outdoorRainGfx = this.add.graphics().setDepth(845);
    this.radioWaveGfx = this.add.graphics().setDepth(870);
    this.keySparkleGfx = this.add.graphics().setDepth(902);

    // Real visible, reachable, clickable/tappable Keys sprite when hidden_keys is active!
    this.keySprite = undefined;
    this.keyHalo = undefined;
    if (!this.state.hasKeys) {
      const kPos = KEY_SPAWN_POSITIONS[this.state.scenario.keysSpot] ?? KEY_SPAWN_POSITIONS.drawers;
      this.keyBaseX = kPos.x;
      this.keyBaseY = kPos.y;
      this.keyHalo = this.add
        .circle(kPos.x, kPos.y, 12, 0xffe08a, 0.35)
        .setDepth(901);
      this.keySprite = this.add
        .image(kPos.x, kPos.y, 'home_keys')
        .setScale(1.25)
        .setDepth(905)
        .setInteractive({ useHandCursor: true });
      this.keySprite.on('pointerdown', () => {
        if (this.isNearKeys() || Math.hypot(this.pX - this.keyBaseX, this.pY - this.keyBaseY) < 92) {
          this.pickupKeys();
        } else {
          showStatus(this.state, 'Walk closer to grab the keys!', 'neutral', 2.0);
        }
      });
    }

    // Player (~25% larger relative to screen!)
    this.playerShadow = this.add
      .ellipse(this.pX, this.pY + 2, 18, 7, 0x1f1712, 0.36)
      .setDepth(this.pY - 0.5);
    this.playerSprite = this.add
      .sprite(this.pX, this.pY, 'player_sheet', FACING_ROW[this.pFacing] * 4)
      .setOrigin(0.5, 34 / CHAR_FRAME_H)
      .setScale(1.25)
      .setDepth(this.pY);

    // Compact diegetic prompt above player
    this.worldPromptBg = this.add
      .rectangle(0, 0, 86, 14, 0xf6ecd4, 0.96)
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
      B: kb.addKey(Phaser.Input.Keyboard.KeyCodes.B),
      P: kb.addKey(Phaser.Input.Keyboard.KeyCodes.P),
      ESC: kb.addKey(Phaser.Input.Keyboard.KeyCodes.ESC)
    };
  }

  private setupUI(): void {
    const container = document.getElementById('app')!;
    this.packUI = new BackpackGridUI(container, {
      icons: this.iconUrls,
      onClose: () => {
        (document.activeElement as HTMLElement | null)?.blur?.();
        this.game.canvas.setAttribute('tabindex', '0');
        this.game.canvas.focus();
      },
      onChange: () => this.syncHud(),
      playSound: (kind) => {
        if (kind === 'pick' || kind === 'rotate') this.hooks.sound.playInteract();
        else if (kind === 'drop') this.hooks.sound.playStep();
        else this.hooks.sound.playWrong();
      }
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
      onToggleUmbrella: () => {
        this.packUI.open(this.state);
      },
      onCloseTimetable: () => {},
      onOpenBackpack: () => {
        if (this.packUI.getOpen()) this.packUI.close();
        else this.packUI.open(this.state);
      },
      onWalkFromStop: () => {},
      onMainMenu: () => this.hooks.onMainMenu?.(),
      onRestart: (opts) => this.hooks.onRestart(opts)
    });

    this.syncHud();
  }

  private syncHud(): void {
    this.hud.sync(this.state, {
      sheltered: true,
      timetableVisible: false,
      stageFinished: false,
      activeBus: null,
      nextBusInSec: null,
      puddlesHit: 0,
      stageLabel: 'HOME',
      canWalkOption: false
    });
  }

  private isNearKeys(): boolean {
    if (this.state.hasKeys || !this.keySprite) return false;
    return Math.hypot(this.pX - this.keyBaseX, this.pY - this.keyBaseY) <= 58;
  }

  private pickupKeys(): void {
    if (this.state.hasKeys) return;
    this.state.hasKeys = true;
    this.keySprite?.destroy();
    this.keySprite = undefined;
    this.keyHalo?.destroy();
    this.keyHalo = undefined;
    this.keySparkleGfx.clear();
    this.hooks.sound.playBusBell();
    const kLabel = KEY_SPAWN_POSITIONS[this.state.scenario.keysSpot]?.label ?? 'inside';
    showStatus(this.state, `Picked up house keys (${kLabel})! Door unlocked.`, 'good', 3.2);
    logTimeline(this.state, 'good', `Found misplaced keys ${kLabel}.`, 'home');
    this.syncHud();
  }

  private getNearestHotspot(): HomeHotspot | null {
    let best: HomeHotspot | null = null;
    let bestDist = Infinity;
    for (const hs of HOME_HOTSPOTS) {
      const d = Math.hypot(this.pX - hs.x, this.pY - hs.y);
      if (d <= hs.radius && d < bestDist) {
        best = hs;
        bestDist = d;
      }
    }
    return best;
  }

  private handleInteract(hs: HomeHotspot | null): void {
    if (!hs || this.leaving) return;

    if (hs.id === 'door') {
      if (!this.state.hasKeys) {
        this.hooks.sound.playWrong();
        showStatus(
          this.state,
          'Door locked! Look for the sparkling keys inside the house.',
          'warn',
          3.0
        );
        return;
      }
      this.leaveHome('Walked out the front door.');
      return;
    }

    if (hs.id === 'window') {
      this.hooks.sound.playInteract();
      const w = this.state.scenario.weather;
      const clue =
        w.id === 'downpour'
          ? 'Window: Heavy rain sheets the glass and garden puddles pool outside.'
          : w.id === 'drizzle'
            ? 'Window: Fine drizzle dots the fence and stepping stones.'
            : w.id === 'windy'
              ? 'Window: Gray clouds rush past the garden hedge.'
              : 'Window: Bright sunshine across the garden path.';
      showStatus(this.state, clue, 'neutral', 4.0);
      return;
    }

    if (hs.id === 'radio') {
      this.hooks.sound.playBusBell();
      this.radioOn = true;
      this.radioTimer = 4.5;
      const w = this.state.scenario.weather;
      const line =
        w.id === 'downpour'
          ? 'Radio: "...heavy showers all morning, roads slick!"'
          : w.id === 'drizzle'
            ? 'Radio: "...passing drizzle through the rush hour."'
            : w.id === 'windy'
              ? 'Radio: "...gusty winds with scattered light rain."'
              : 'Radio: "...clear skies and mild air all morning!"';
      showStatus(this.state, line, 'neutral', 4.2);
      return;
    }

    if (hs.id === 'fridge') {
      this.hooks.sound.playInteract();
      showStatus(this.state, 'Fridge: Milk and leftovers — check the counter for lunch!', 'neutral', 2.8);
      return;
    }
    if (hs.id === 'water_filter') {
      this.hooks.sound.playInteract();
      if (this.state.scenario.situations.home.includes('water_cut')) {
        showStatus(this.state, 'Water Cut: Tap dry — grab the pre-filled bottle on the counter!', 'warn', 3.2);
      } else {
        showStatus(this.state, 'Water Filter: Fresh cool water ready to go.', 'neutral', 2.6);
      }
      return;
    }
    if (hs.id === 'coat_hooks') {
      this.hooks.sound.playInteract();
      if (!this.state.powerRestored) {
        this.state.powerRestored = true;
        this.powerDimOverlay.setVisible(false);
        showStatus(this.state, 'Flipped breaker by the hooks — lights back ON!', 'good', 2.8);
        logTimeline(this.state, 'good', 'Restored power at the entrance breaker.', 'home');
      } else {
        showStatus(this.state, 'Coat Hooks: Spare scarf and raincoat hung by the door.', 'neutral', 2.6);
      }
      return;
    }
    if (hs.id === 'shoe_rack') {
      this.hooks.sound.playInteract();
      showStatus(this.state, 'Shoe Rack: Sneakers lined up by the entrance.', 'neutral', 2.6);
      return;
    }

    // Searchable furniture across Kitchen, Bedroom & Living/Entrance!
    const spotId = hs.id as HomeSpotId;
    const justGotKeys = spotId === this.state.scenario.keysSpot && !this.state.hasKeys;
    if (justGotKeys) {
      this.pickupKeys();
    }
    if (spotId === 'desk' && !this.state.phoneCharged && this.state.powerRestored) {
      this.state.phoneCharged = true;
      showStatus(this.state, 'Topped up your phone at the desk charger!', 'good', 2.8);
      logTimeline(this.state, 'good', 'Charged phone at the desk — SMS alerts active!', 'home');
    } else if (spotId === 'desk' && !this.state.phoneCharged && !this.state.powerRestored) {
      showStatus(this.state, 'Desk charger dead — restore power near the coat hooks first!', 'warn', 2.8);
    }
    const loot = this.state.scenario.homeLoot[spotId] ?? [];
    this.hooks.sound.playInteract();
    if (!this.state.searchedSpots.includes(spotId)) {
      this.state.searchedSpots.push(spotId);
      const star = this.sparkles.get(spotId);
      if (star) star.setVisible(false);
      let newlyFound: string | undefined;
      for (const id of loot) {
        if (!this.state.foundItems.includes(id)) {
          this.state.foundItems.push(id);
          newlyFound = id;
        }
      }
      if (loot.length > 0) {
        const names = loot.map((id) => getItemDef(this.state, id)?.name ?? id).join(', ');
        showStatus(
          this.state,
          justGotKeys
            ? `Found Keys + ${names}! Door unlocked.`
            : `${hs.label}: Found ${names}.`,
          'good',
          3.0
        );
        this.packUI.open(this.state, newlyFound);
      } else if (!justGotKeys) {
        showStatus(this.state, `${hs.label}: Nothing useful here.`, 'neutral', 2.0);
      }
    } else if (!justGotKeys) {
      this.packUI.open(this.state);
    }
    this.syncHud();
  }

  private leaveHome(reason: string): void {
    if (this.leaving) return;
    this.leaving = true;
    this.packUI.close();
    this.state.leftHomeAtSec = Math.round(this.state.elapsedSec);
    const weight = getBackpackWeight(this.state);
    logTimeline(
      this.state,
      'info',
      `${reason} (${this.state.backpack.length} items, ${weight} kg)`,
      'home'
    );
    this.state.currentStage = 'bus_stop';
    this.state.timeRemainingSec = this.state.scenario.deadlineSec;
    this.state.elapsedSec = 0;
    this.state.checkedTimetable = false;
    this.state.umbrellaOpen = false;
    this.state.boardedRoute = null;
    this.state.walkedFromStop = false;
    this.state.statusMessage = '';
    this.state.statusTimer = 0;
    this.scene.start('BusStopScene');
  }

  private collides(x: number, y: number): boolean {
    const padX = 9;
    const padY = 6;
    for (const box of HOME_COLLIDERS) {
      if (
        x > box.x0 - padX &&
        x < box.x1 + padX &&
        y > box.y0 - padY &&
        y < box.y1 + padY
      ) {
        return true;
      }
    }
    return false;
  }

  update(_time: number, rawDelta: number): void {
    const dt = Math.min(0.05, rawDelta / 1000);

    if (Phaser.Input.Keyboard.JustDown(this.keys.P)) {
      this.state.paused = !this.state.paused;
      this.syncHud();
    }

    if (Phaser.Input.Keyboard.JustDown(this.keys.B) && !this.state.paused) {
      if (this.packUI.getOpen()) this.packUI.close();
      else this.packUI.open(this.state);
    }

    if (this.state.paused || this.leaving) return;

    // Timer ALWAYS runs during Home stage (including while organizing bag)
    this.state.elapsedSec += dt;
    this.state.timeRemainingSec = Math.max(0, this.state.timeRemainingSec - dt);
    if (this.state.statusTimer > 0) {
      this.state.statusTimer -= dt;
      if (this.state.statusTimer <= 0) this.state.statusMessage = '';
    }
    if (this.state.timeRemainingSec <= 0) {
      this.state.hasKeys = true;
      this.leaveHome('Time ran out — rushed out with what was packed!');
      return;
    }

    const packingOpen = this.packUI.getOpen();
    if (!packingOpen) {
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
        const speed = 112 * getMoveSpeedFactor(this.state);
        const nextX = Phaser.Math.Clamp(this.pX + nx * speed * dt, HOUSE_MIN_X + 8, HOUSE_MAX_X - 8);
        const nextY = Phaser.Math.Clamp(this.pY + ny * speed * dt, HOUSE_MIN_Y + 8, HOUSE_MAX_Y - 4);
        if (!this.collides(nextX, this.pY)) this.pX = nextX;
        if (!this.collides(this.pX, nextY)) this.pY = nextY;

        if (nx < -0.15 && ny >= -0.15) this.pFacing = 'sw';
        else if (nx >= 0.15 && ny >= -0.15) this.pFacing = 'se';
        else if (nx >= 0.15 && ny < -0.15) this.pFacing = 'ne';
        else if (nx < -0.15 && ny < -0.15) this.pFacing = 'nw';
        this.pWalkTime += dt * 9.8;
        if (this.pZ === 0) {
          this.pStepTimer -= dt;
          if (this.pStepTimer <= 0) {
            this.pStepTimer = 0.27;
            this.hooks.sound.playStep();
          }
        }
      } else {
        this.pWalkTime = 0;
      }

      // Jump (heavier bag = lower jump!)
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

      const usePressed = Phaser.Input.Keyboard.JustDown(this.keys.E) || this.touchUseQueued;
      this.touchUseQueued = false;
      if (usePressed) {
        if (this.isNearKeys()) {
          this.pickupKeys();
        } else {
          this.handleInteract(this.getNearestHotspot());
        }
      }
    } else {
      this.touchJumpQueued = false;
      this.touchUseQueued = false;
      this.pWalkTime = 0;
    }

    // Update player sprite (25% larger!)
    const frameCol =
      this.pZ > 2 ? 3 : this.pWalkTime > 0 ? 1 + (Math.floor(this.pWalkTime) % 2) : 0;
    this.playerSprite
      .setFrame(FACING_ROW[this.pFacing] * 4 + frameCol)
      .setPosition(this.pX, this.pY - this.pZ)
      .setDepth(homeDepth(this.pX, this.pY));
    const shScale = Math.max(0.55, 1 - this.pZ / 70) * 1.25;
    this.playerShadow
      .setPosition(this.pX, this.pY + 2)
      .setScale(shScale, shScale)
      .setDepth(homeDepth(this.pX, this.pY) - 0.5);

    // Subtle sparkle twinkle on unsearched furniture
    const t = this.time.now / 1000;
    for (const [id, star] of this.sparkles.entries()) {
      if (!star.visible) continue;
      star.setAlpha(0.45 + Math.sin(t * 3 + id.length) * 0.45);
    }

    // Animated raindrops in BOTH windows + surrounding rainy garden!
    this.rainGraphics.clear();
    this.outdoorRainGfx.clear();
    if (this.state.scenario.weather.rainIntensity > 0.15 && !this.hooks.getSettings().reducedMotion) {
      const ri = this.state.scenario.weather.rainIntensity;
      this.rainGraphics.lineStyle(1, 0xe8f6fa, 0.72);
      for (const wr of WINDOW_RECTS) {
        const count = Math.round(ri * 7);
        for (let i = 0; i < count; i++) {
          const rx = wr.x + 4 + ((i * 11 + Math.floor(t * 16)) % (wr.w - 8));
          const ry = wr.y + 3 + ((t * 48 + i * 13) % (wr.h - 6));
          this.rainGraphics.beginPath();
          this.rainGraphics.moveTo(Math.round(rx), Math.round(ry));
          this.rainGraphics.lineTo(Math.round(rx - 2), Math.round(ry + 5));
          this.rainGraphics.strokePath();
        }
      }
      // Subtle falling drops on the exterior garden margin only
      this.outdoorRainGfx.lineStyle(1, 0xd8ecf2, 0.42);
      const outDrops = Math.round(ri * 28);
      for (let i = 0; i < outDrops; i++) {
        const gx = (i * 53 + Math.floor(t * 14)) % GAME_WIDTH;
        const gy = (t * 150 + i * 29) % GAME_HEIGHT;
        const insideHouse = gx > 26 && gx < 614 && gy > 48 && gy < 316;
        if (insideHouse) continue;
        this.outdoorRainGfx.beginPath();
        this.outdoorRainGfx.moveTo(Math.round(gx), Math.round(gy));
        this.outdoorRainGfx.lineTo(Math.round(gx - 2), Math.round(gy + 6));
        this.outdoorRainGfx.strokePath();
      }
    }

    // Subtle musical waves when radio plays
    this.radioWaveGfx.clear();
    if (this.radioOn) {
      this.radioTimer -= dt;
      if (this.radioTimer <= 0) this.radioOn = false;
      const r = 6 + ((t * 18) % 14);
      this.radioWaveGfx.lineStyle(1, 0xffe08a, Math.max(0, 1 - r / 20));
      this.radioWaveGfx.strokeCircle(536, 266, r);
    }

    // Animated golden sparkle & bob on visible Keys pickup!
    this.keySparkleGfx.clear();
    if (this.keySprite && this.keyHalo && !this.state.hasKeys) {
      const nearKeys = this.isNearKeys();
      const bob = Math.sin(t * 4.5) * 2.2;
      this.keySprite.setPosition(this.keyBaseX, this.keyBaseY + bob);
      this.keyHalo.setPosition(this.keyBaseX, this.keyBaseY + bob);
      this.keyHalo.setScale(nearKeys ? 1.25 + Math.sin(t * 8) * 0.2 : 0.85 + Math.sin(t * 3.5) * 0.1);
      this.keyHalo.setFillStyle(0xffe08a, nearKeys ? 0.55 : 0.28);

      const glintR = nearKeys ? 14 : 9;
      this.keySparkleGfx.fillStyle(0xfff9c4, nearKeys ? 0.95 : 0.65);
      for (let i = 0; i < (nearKeys ? 4 : 2); i++) {
        const ang = t * (nearKeys ? 3.2 : 1.6) + (i * Math.PI) / (nearKeys ? 2 : 1);
        const sx = Math.round(this.keyBaseX + Math.cos(ang) * glintR);
        const sy = Math.round(this.keyBaseY + bob + Math.sin(ang) * (glintR * 0.65));
        this.keySparkleGfx.fillRect(sx - 1, sy - 2, 2, 4);
        this.keySparkleGfx.fillRect(sx - 2, sy - 1, 4, 2);
      }
    }

    // Diegetic prompt above player (KEYS ALWAYS takes priority with "Press E / Tap"!)
    const nearKeys = !packingOpen && this.isNearKeys();
    const near = packingOpen ? null : this.getNearestHotspot();
    if (nearKeys) {
      this.worldPromptText
        .setText('KEYS · Press E / Tap')
        .setPosition(this.keyBaseX, this.keyBaseY - 22)
        .setVisible(true);
      this.worldPromptBg
        .setSize(this.worldPromptText.width + 10, 15)
        .setPosition(this.keyBaseX, this.keyBaseY - 22)
        .setVisible(true);
    } else if (near) {
      const label =
        near.id === 'door'
          ? 'E · LEAVE'
          : !SEARCHABLE_SPOTS.has(near.id)
            ? `E · ${near.label}`
            : this.state.searchedSpots.includes(near.id as HomeSpotId)
              ? `E · ${near.label} (BAG)`
              : `E · SEARCH ${near.label}`;
      this.worldPromptText.setText(label).setPosition(this.pX, this.pY - this.pZ - 52).setVisible(true);
      this.worldPromptBg
        .setSize(this.worldPromptText.width + 10, 14)
        .setPosition(this.pX, this.pY - this.pZ - 52)
        .setVisible(true);
    } else {
      this.worldPromptText.setVisible(false);
      this.worldPromptBg.setVisible(false);
    }

    // Sync HUD (~10 Hz)
    this.hudSyncTimer += dt;
    if (this.hudSyncTimer >= 0.1) {
      this.hudSyncTimer = 0;
      this.syncHud();
    }
  }
}
