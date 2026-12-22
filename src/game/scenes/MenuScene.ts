import Phaser from 'phaser';
import { buildBusCanvas, BUS_ANCHOR_X, BUS_ANCHOR_Y } from '../art/busArt';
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
import { BUS_ROAD_V, GAME_HEIGHT, GAME_WIDTH, isoDepth, isoToScreen } from '../art/iso';
import type { GameDataBundle } from '../types';
import type { BusStopHooks } from './BusStopScene';
import { MainMenuOverlay } from '../ui/mainMenuOverlay';

/** Animated isometric town backdrop (passing bus, rain, warm lamps, swaying trees) hosting Menu screens. */
export class MenuScene extends Phaser.Scene {
  private menu!: MainMenuOverlay;
  private busImg!: Phaser.GameObjects.Image;
  private busU = 190;
  private treeSprites: Array<{ sprite: Phaser.GameObjects.Image; baseX: number; phase: number }> = [];
  private lampHalos: Phaser.GameObjects.Arc[] = [];
  private rainGfx!: Phaser.GameObjects.Graphics;
  private rainDrops: Array<{ x: number; y: number; spd: number; len: number }> = [];

  constructor() {
    super('MenuScene');
  }

  create(): void {
    const data = this.registry.get('gameData') as GameDataBundle;
    const hooks = this.registry.get('busStopHooks') as BusStopHooks;
    const weather = data.scenarios.weathers[1]; // cozy light drizzle town backdrop
    this.treeSprites = [];
    this.lampHalos = [];
    this.rainDrops = [];

    const replace = (key: string, canvas: HTMLCanvasElement) => {
      if (this.textures.exists(key)) this.textures.remove(key);
      this.textures.addCanvas(key, canvas);
    };

    replace('menu_ground', buildGroundCanvas(weather));
    replace('menu_shops', buildShopsCanvas(weather));
    replace('menu_shelter_b', buildShelterBackCanvas().canvas);
    replace('menu_shelter_r', buildShelterRoofCanvas().canvas);
    replace('menu_pole', buildBusPoleCanvas().canvas);
    replace('menu_lamp', buildLampCanvas().canvas);
    replace('menu_planter', buildPlanterCanvas(0).canvas);
    replace('menu_tree_g', buildTreeCanvas(false).canvas);
    replace('menu_tree_a', buildTreeCanvas(true).canvas);
    replace('menu_puddle', buildPuddleCanvas('med').canvas);
    replace(
      'menu_bus',
      buildBusCanvas({
        routeCode: '42B',
        destinationLabel: 'COLLEGE',
        accentColor: '#2d7d7d',
        doorOpen: false,
        headlightsOn: true,
        wheelPhase: 0
      })
    );

    this.add.image(0, 0, 'menu_ground').setOrigin(0, 0).setDepth(-1000);
    this.add.image(0, 0, 'menu_shops').setOrigin(0, 0).setDepth(-500);

    const pud = isoToScreen(-108, 30, 0);
    this.add.image(pud.x, pud.y, 'menu_puddle').setDepth(-200);
    const pud2 = isoToScreen(116, 28, 0);
    this.add.image(pud2.x, pud2.y, 'menu_puddle').setDepth(-200);

    const sh = isoToScreen(0, 0, 0);
    this.add.image(sh.x, sh.y, 'menu_shelter_b').setOrigin(68 / 136, 78 / 112).setDepth(isoDepth(0, 8));
    this.add.image(sh.x, sh.y, 'menu_shelter_r').setOrigin(68 / 136, 78 / 112).setDepth(isoDepth(0, 42, 40));

    const pole = isoToScreen(-54, 46, 0);
    this.add.image(pole.x, pole.y, 'menu_pole').setOrigin(0.5, 66 / 72).setDepth(isoDepth(-54, 46));

    [{ u: -138, v: 46 }, { u: 84, v: 46 }].forEach((ls) => {
      const lp = isoToScreen(ls.u, ls.v, 0);
      this.add.image(lp.x, lp.y, 'menu_lamp').setOrigin(0.5, 80 / 88).setDepth(isoDepth(ls.u, ls.v));
      const halo = this.add.circle(lp.x, lp.y - 70, 28, 0xffe08a, 0.2).setDepth(isoDepth(ls.u, ls.v) + 2);
      this.lampHalos.push(halo);
    });

    const pl = isoToScreen(-82, -2, 0);
    this.add.image(pl.x, pl.y, 'menu_planter').setOrigin(0.5, 26 / 34).setDepth(isoDepth(-82, -2));

    const tr1Pos = isoToScreen(-218, 26, 0);
    const tr1 = this.add.image(tr1Pos.x, tr1Pos.y, 'menu_tree_g').setOrigin(0.5, 86 / 96).setDepth(isoDepth(-218, 26));
    this.treeSprites.push({ sprite: tr1, baseX: tr1Pos.x, phase: 0 });
    const tr2Pos = isoToScreen(186, 20, 0);
    const tr2 = this.add.image(tr2Pos.x, tr2Pos.y, 'menu_tree_a').setOrigin(0.5, 86 / 96).setDepth(isoDepth(186, 20));
    this.treeSprites.push({ sprite: tr2, baseX: tr2Pos.x, phase: 1.7 });

    this.busU = 110;
    const bp = isoToScreen(this.busU, BUS_ROAD_V, 0);
    this.busImg = this.add
      .image(bp.x, bp.y, 'menu_bus')
      .setOrigin(BUS_ANCHOR_X / 200, BUS_ANCHOR_Y / 148)
      .setDepth(isoDepth(this.busU, BUS_ROAD_V, 10));

    this.rainGfx = this.add.graphics().setDepth(850);
    for (let i = 0; i < 48; i++) {
      this.rainDrops.push({
        x: Math.random() * GAME_WIDTH,
        y: Math.random() * GAME_HEIGHT,
        spd: 185 + Math.random() * 85,
        len: 7 + Math.random() * 5
      });
    }

    const params = new URLSearchParams(window.location.search);
    const startPanel = params.get('guide') ? 'guide' : 'home';
    const forceTouch = params.get('guide') === 'touch';

    const container = document.getElementById('app')!;
    this.menu = new MainMenuOverlay(container, data, {
      getSettings: () => hooks.getSettings(),
      updateSettings: (patch) => hooks.updateSettings(patch),
      initialPanel: startPanel,
      forceTouchGuide: forceTouch,
      onStartNewJourney: ({ characterId, difficulty }) => {
        hooks.sound.unlock();
        hooks.onStartNew?.({ characterId, difficulty });
      },
      onStartJourneyCode: ({ code, characterId }) => {
        hooks.sound.unlock();
        hooks.onStartCode?.({ code, characterId });
      }
    });

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.menu?.destroy();
    });
  }

  update(_time: number, rawDelta: number): void {
    const dt = Math.min(0.05, rawDelta / 1000);
    const hooks = this.registry.get('busStopHooks') as BusStopHooks;
    const reduced = hooks.getSettings().reducedMotion;

    if (!reduced) {
      const t = this.time.now / 1000;
      if (this.busImg) {
        this.busU -= 42 * dt;
        if (this.busU < -280) this.busU = 310;
        const bp = isoToScreen(this.busU, BUS_ROAD_V, 0);
        this.busImg.setPosition(bp.x, bp.y).setDepth(isoDepth(this.busU, BUS_ROAD_V, 10));
      }
      for (const tr of this.treeSprites) {
        tr.sprite.x = Math.round(tr.baseX + Math.sin(t * 1.4 + tr.phase) * 0.8);
      }
      for (let i = 0; i < this.lampHalos.length; i++) {
        this.lampHalos[i].setFillStyle(0xffe08a, 0.2 + Math.sin(t * 2.2 + i) * 0.03);
      }
      this.rainGfx.clear();
      this.rainGfx.lineStyle(1, 0xd8ecf2, 0.36);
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
    } else {
      this.rainGfx.clear();
    }
  }
}
