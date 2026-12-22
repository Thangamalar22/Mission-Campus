import { makeCanvas, px } from './pixelUtils';
import { PALETTE } from './palette';

export function buildItemIcons(): Record<string, HTMLCanvasElement> {
  const icons: Record<string, HTMLCanvasElement> = {};

  const create = (name: string, draw: (ctx: CanvasRenderingContext2D) => void) => {
    const { canvas, ctx } = makeCanvas(16, 16);
    draw(ctx);
    icons[name] = canvas;
  };

  create('umbrella', (c) => {
    px(c, 7, 2, 2, 1, PALETTE.ink);
    px(c, 4, 3, 8, 2, PALETTE.coral);
    px(c, 3, 5, 10, 3, PALETTE.coral);
    px(c, 6, 3, 4, 5, PALETTE.cream);
    px(c, 3, 7, 10, 1, PALETTE.coralDark);
    px(c, 7, 8, 2, 5, PALETTE.trunkDark);
    px(c, 5, 13, 3, 1, PALETTE.trunkDark);
    px(c, 5, 12, 1, 1, PALETTE.trunkDark);
  });

  create('card', (c) => {
    px(c, 2, 4, 12, 8, PALETTE.ink);
    px(c, 3, 5, 10, 6, PALETTE.tealLight);
    px(c, 3, 6, 10, 2, PALETTE.tealDark);
    px(c, 4, 9, 4, 1, PALETTE.ochreLight);
    px(c, 10, 9, 2, 1, PALETTE.cream);
  });

  create('wallet', (c) => {
    px(c, 2, 4, 12, 9, PALETTE.ink);
    px(c, 3, 5, 10, 7, PALETTE.trunk);
    px(c, 3, 8, 10, 4, PALETTE.trunkDark);
    px(c, 9, 7, 4, 3, PALETTE.ochre);
    px(c, 10, 8, 1, 1, PALETTE.ink);
  });

  create('keys', (c) => {
    // Shiny brass ring & two house keys
    px(c, 2, 5, 6, 6, PALETTE.ink);
    px(c, 3, 6, 4, 4, PALETTE.ochreLight);
    px(c, 4, 7, 2, 2, PALETTE.ink);
    // Shaft & teeth
    px(c, 7, 6, 8, 4, PALETTE.ink);
    px(c, 8, 7, 6, 2, PALETTE.ochreLight);
    px(c, 10, 9, 2, 3, PALETTE.ink);
    px(c, 11, 9, 1, 2, PALETTE.ochre);
    px(c, 13, 9, 2, 4, PALETTE.ink);
    px(c, 13, 9, 1, 3, PALETTE.ochre);
    // Small glint pixel
    px(c, 3, 5, 2, 1, '#fff9d6');
  });

  create('id_card', (c) => {
    px(c, 2, 3, 12, 10, PALETTE.ink);
    px(c, 3, 4, 10, 8, PALETTE.cream);
    px(c, 3, 4, 10, 2, PALETTE.teal);
    px(c, 4, 7, 3, 4, PALETTE.coral);
    px(c, 8, 7, 4, 1, PALETTE.inkSoft);
    px(c, 8, 9, 3, 1, PALETTE.inkSoft);
  });

  create('badge', (c) => {
    px(c, 6, 1, 4, 3, PALETTE.teal);
    px(c, 3, 4, 10, 10, PALETTE.ink);
    px(c, 4, 5, 8, 8, PALETTE.cream);
    px(c, 5, 6, 6, 2, PALETTE.ochre);
    px(c, 5, 9, 6, 3, PALETTE.tealLight);
  });

  create('slip', (c) => {
    px(c, 3, 2, 10, 12, PALETTE.ink);
    px(c, 4, 3, 8, 10, PALETTE.cream);
    px(c, 7, 4, 2, 4, PALETTE.coral);
    px(c, 6, 5, 4, 2, PALETTE.coral);
    px(c, 5, 9, 6, 1, PALETTE.inkSoft);
    px(c, 5, 11, 4, 1, PALETTE.inkSoft);
  });

  create('passport', (c) => {
    px(c, 3, 2, 10, 12, PALETTE.ink);
    px(c, 4, 3, 8, 10, PALETTE.tealDeep);
    px(c, 6, 5, 4, 4, PALETTE.ochreLight);
    px(c, 7, 6, 2, 2, PALETTE.tealDeep);
    px(c, 5, 10, 6, 1, PALETTE.ochreLight);
  });

  create('notebook', (c) => {
    px(c, 3, 2, 10, 12, PALETTE.ink);
    px(c, 4, 3, 8, 10, PALETTE.sage);
    px(c, 4, 3, 2, 10, PALETTE.sageDark);
    px(c, 7, 5, 4, 3, PALETTE.cream);
  });

  create('laptop', (c) => {
    px(c, 3, 3, 10, 7, PALETTE.ink);
    px(c, 4, 4, 8, 5, PALETTE.glassMid);
    px(c, 5, 5, 3, 2, PALETTE.glassLight);
    px(c, 1, 10, 14, 3, PALETTE.ink);
    px(c, 2, 11, 12, 1, PALETTE.creamDark);
  });

  create('bottle', (c) => {
    px(c, 6, 1, 4, 2, PALETTE.ink);
    px(c, 5, 3, 6, 11, PALETTE.ink);
    px(c, 6, 4, 4, 9, PALETTE.glassLight);
    px(c, 6, 7, 4, 6, PALETTE.tealLight);
    px(c, 7, 4, 1, 4, PALETTE.cream);
  });

  create('charger', (c) => {
    px(c, 5, 4, 6, 7, PALETTE.ink);
    px(c, 6, 5, 4, 5, PALETTE.cream);
    px(c, 6, 2, 1, 2, PALETTE.inkSoft);
    px(c, 9, 2, 1, 2, PALETTE.inkSoft);
    px(c, 7, 11, 2, 3, PALETTE.ink);
    px(c, 9, 13, 3, 1, PALETTE.ink);
  });

  create('cover', (c) => {
    px(c, 3, 4, 10, 9, PALETTE.ink);
    px(c, 4, 5, 8, 7, PALETTE.ochreLight);
    px(c, 5, 3, 6, 2, PALETTE.ochreDark);
    px(c, 5, 7, 6, 1, PALETTE.ochre);
  });

  create('phone', (c) => {
    px(c, 4, 1, 8, 14, PALETTE.ink);
    px(c, 5, 2, 6, 12, PALETTE.tealLight);
    px(c, 5, 3, 6, 8, '#bfe8eb');
    px(c, 6, 4, 2, 4, '#ffffff');
    px(c, 7, 12, 2, 1, PALETTE.cream);
  });

  create('lunch_box', (c) => {
    px(c, 2, 5, 12, 9, PALETTE.ink);
    px(c, 3, 6, 10, 7, PALETTE.coral);
    px(c, 3, 6, 10, 3, PALETTE.coralLight);
    px(c, 6, 3, 4, 2, PALETTE.ink);
    px(c, 7, 4, 2, 1, PALETTE.creamDark);
    px(c, 3, 9, 10, 1, PALETTE.cream);
    px(c, 6, 8, 4, 3, PALETTE.ochreLight);
  });

  create('plush_bear', (c) => {
    px(c, 3, 2, 3, 3, PALETTE.ink);
    px(c, 10, 2, 3, 3, PALETTE.ink);
    px(c, 4, 3, 2, 2, '#b57d4d');
    px(c, 10, 3, 2, 2, '#b57d4d');
    px(c, 4, 4, 8, 7, PALETTE.ink);
    px(c, 5, 5, 6, 5, '#c48f5a');
    px(c, 6, 6, 1, 1, PALETTE.ink);
    px(c, 9, 6, 1, 1, PALETTE.ink);
    px(c, 7, 8, 2, 1, '#5c3c28');
    px(c, 3, 10, 10, 5, PALETTE.ink);
    px(c, 4, 11, 8, 3, '#b57d4d');
    px(c, 6, 10, 4, 2, PALETTE.coral); // bowtie
  });

  create('retro_game', (c) => {
    px(c, 2, 4, 12, 9, PALETTE.ink);
    px(c, 3, 5, 10, 7, '#d9d2c5');
    px(c, 5, 6, 6, 4, '#6e9469');
    px(c, 6, 7, 2, 2, '#3b5738');
    px(c, 3, 10, 2, 1, PALETTE.ink);
    px(c, 10, 10, 1, 1, PALETTE.coral);
    px(c, 12, 9, 1, 1, PALETTE.coral);
  });

  create('fancy_mug', (c) => {
    px(c, 3, 4, 8, 10, PALETTE.ink);
    px(c, 4, 5, 6, 8, PALETTE.cream);
    px(c, 4, 6, 6, 2, PALETTE.teal);
    px(c, 11, 6, 3, 5, PALETTE.ink);
    px(c, 11, 7, 2, 3, PALETTE.creamDark);
    px(c, 5, 2, 1, 2, '#d8ecf2');
    px(c, 8, 1, 1, 3, '#d8ecf2');
  });

  // HUD resource icons
  create('clock', (c) => {
    px(c, 4, 2, 8, 12, PALETTE.ink);
    px(c, 2, 4, 12, 8, PALETTE.ink);
    px(c, 3, 4, 10, 8, PALETTE.cream);
    px(c, 4, 3, 8, 10, PALETTE.cream);
    px(c, 7, 4, 2, 4, PALETTE.ink);
    px(c, 7, 7, 4, 2, PALETTE.coral);
  });

  create('energy', (c) => {
    px(c, 8, 1, 3, 5, PALETTE.ink);
    px(c, 5, 6, 7, 3, PALETTE.ink);
    px(c, 5, 9, 3, 6, PALETTE.ink);
    px(c, 8, 2, 2, 4, PALETTE.ochreLight);
    px(c, 6, 6, 5, 2, PALETTE.ochreLight);
    px(c, 6, 8, 2, 5, PALETTE.ochre);
  });

  create('coin', (c) => {
    px(c, 4, 2, 8, 12, PALETTE.ink);
    px(c, 2, 4, 12, 8, PALETTE.ink);
    px(c, 4, 3, 8, 10, PALETTE.ochre);
    px(c, 3, 4, 10, 8, PALETTE.ochreLight);
    px(c, 7, 5, 2, 6, PALETTE.ochreDark);
  });

  create('bag', (c) => {
    px(c, 6, 2, 4, 2, PALETTE.ink);
    px(c, 3, 4, 10, 10, PALETTE.ink);
    px(c, 4, 5, 8, 8, PALETTE.coral);
    px(c, 4, 5, 8, 3, PALETTE.coralLight);
    px(c, 6, 8, 4, 3, PALETTE.creamDark);
    px(c, 7, 9, 2, 1, PALETTE.ink);
  });

  create('sound_on', (c) => {
    px(c, 2, 6, 3, 4, PALETTE.ink);
    px(c, 5, 4, 3, 8, PALETTE.ink);
    px(c, 6, 5, 1, 6, PALETTE.cream);
    px(c, 10, 5, 1, 6, PALETTE.teal);
    px(c, 12, 3, 1, 10, PALETTE.teal);
  });

  create('sound_off', (c) => {
    px(c, 2, 6, 3, 4, PALETTE.inkSoft);
    px(c, 5, 4, 3, 8, PALETTE.inkSoft);
    px(c, 10, 5, 1, 1, PALETTE.coral);
    px(c, 11, 6, 1, 1, PALETTE.coral);
    px(c, 12, 7, 1, 2, PALETTE.coral);
    px(c, 13, 5, 1, 1, PALETTE.coral);
    px(c, 10, 10, 1, 1, PALETTE.coral);
    px(c, 13, 10, 1, 1, PALETTE.coral);
  });

  return icons;
}
