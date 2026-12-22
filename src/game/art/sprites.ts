import type { CharacterPalette } from '../types';
import { PALETTE } from './palette';
import { makeCanvas, px } from './pixelUtils';

export const CHAR_FRAME_W = 24;
export const CHAR_FRAME_H = 38;

/** Frame indices inside the 4-col × 4-row sheet: rows = [sw, se, ne, nw] */
export type CharFacing = 'sw' | 'se' | 'ne' | 'nw';
export const FACING_ROW: Record<CharFacing, number> = {
  sw: 0,
  se: 1,
  ne: 2,
  nw: 3
};

function darkenHex(hex: string, amt = 0.22): string {
  const clean = hex.replace('#', '');
  const n = parseInt(clean, 16);
  const r = Math.max(0, Math.floor(((n >> 16) & 255) * (1 - amt)));
  const g = Math.max(0, Math.floor(((n >> 8) & 255) * (1 - amt)));
  const b = Math.max(0, Math.floor((n & 255) * (1 - amt)));
  return `#${r.toString(16).padStart(2, '0')}${g.toString(16).padStart(2, '0')}${b.toString(16).padStart(2, '0')}`;
}

function drawCharacterFrame(
  ctx: CanvasRenderingContext2D,
  ox: number,
  oy: number,
  pal: CharacterPalette,
  facing: CharFacing,
  pose: 'idle' | 'walk1' | 'walk2' | 'jump',
  hasBag: boolean,
  hasHat = false,
  hatColor: string = PALETTE.ochre
): void {
  const coatDark = darkenHex(pal.coat, 0.22);
  const hairDark = darkenHex(pal.hair, 0.22);
  const pantsDark = darkenHex(pal.pants, 0.22);
  const bagDark = darkenHex(pal.bag, 0.25);

  const flipX = facing === 'se' || facing === 'ne';
  const showBack = facing === 'ne' || facing === 'nw';

  const bounce = pose === 'walk1' || pose === 'walk2' ? -1 : pose === 'jump' ? -3 : 0;
  const cx = ox + 12;
  const footY = oy + 34 + (pose === 'jump' ? -2 : 0);

  // Helper that flips around cx
  const r = (dx: number, y: number, w: number, h: number, color: string) => {
    const x = flipX ? cx - dx - w : cx + dx;
    px(ctx, x, y, w, h, color);
  };

  // Back-side backpack when facing viewer (behind torso edge)
  if (hasBag && !showBack) {
    r(3, footY - 21 + bounce, 5, 11, PALETTE.ink);
    r(4, footY - 20 + bounce, 4, 9, pal.bag);
    r(4, footY - 14 + bounce, 4, 3, bagDark);
    r(5, footY - 16 + bounce, 2, 1, PALETTE.creamDark); // buckle
  }

  // Legs & shoes
  const leftLegOff = pose === 'walk1' ? -2 : pose === 'walk2' ? 2 : pose === 'jump' ? -1 : 0;
  const rightLegOff = pose === 'walk1' ? 2 : pose === 'walk2' ? -2 : pose === 'jump' ? 2 : 0;
  const leftLift = pose === 'walk1' ? 1 : pose === 'jump' ? 3 : 0;
  const rightLift = pose === 'walk2' ? 1 : pose === 'jump' ? 2 : 0;

  // Back leg
  r(-1 + rightLegOff, footY - 10 - rightLift, 4, 8, PALETTE.ink);
  r(0 + rightLegOff, footY - 9 - rightLift, 2, 7, pantsDark);
  r(-1 + rightLegOff, footY - 2 - rightLift, 4, 3, pal.shoes);

  // Front leg
  r(-4 + leftLegOff, footY - 10 - leftLift, 4, 8, PALETTE.ink);
  r(-3 + leftLegOff, footY - 9 - leftLift, 2, 7, pal.pants);
  r(-5 + leftLegOff, footY - 2 - leftLift, 5, 3, pal.shoes);

  // Back arm
  const armSwing = pose === 'walk1' ? 2 : pose === 'walk2' ? -2 : pose === 'jump' ? -2 : 0;
  if (!showBack) {
    r(-6, footY - 18 + bounce + (armSwing > 0 ? 1 : 0), 3, 7, PALETTE.ink);
    r(-5, footY - 17 + bounce + (armSwing > 0 ? 1 : 0), 2, 5, coatDark);
    r(-5, footY - 12 + bounce + (armSwing > 0 ? 1 : 0), 2, 2, pal.skin);
  }

  // Torso coat
  r(-5, footY - 21 + bounce, 10, 12, PALETTE.ink);
  r(-4, footY - 20 + bounce, 8, 10, pal.coat);
  r(1, footY - 20 + bounce, 3, 10, coatDark);
  // Subtle coat button line
  if (!showBack) {
    r(-2, footY - 18 + bounce, 1, 1, PALETTE.creamDark);
    r(-2, footY - 15 + bounce, 1, 1, PALETTE.creamDark);
    r(-2, footY - 12 + bounce, 1, 1, PALETTE.creamDark);
  }

  // Scarf + fluttering tail
  r(-5, footY - 22 + bounce, 10, 3, PALETTE.ink);
  r(-4, footY - 21 + bounce, 8, 2, pal.scarf);
  const tailWave = pose === 'walk1' || pose === 'jump' ? 1 : 0;
  r(3, footY - 20 + bounce, 3, 4 + tailWave, pal.scarf);
  r(4, footY - 16 + bounce + tailWave, 2, 2, pal.scarf);

  // Front arm
  const frontArmY = footY - 18 + bounce - (armSwing > 0 ? 1 : 0);
  r(3, frontArmY, 3, 7, PALETTE.ink);
  r(4, frontArmY + 1, 2, 5, pal.coat);
  r(4, frontArmY + 5, 2, 2, pal.skin);

  // Backpack drawn on top when facing away
  if (hasBag && showBack) {
    r(-5, footY - 20 + bounce, 10, 10, PALETTE.ink);
    r(-4, footY - 19 + bounce, 8, 8, pal.bag);
    r(-4, footY - 14 + bounce, 8, 3, bagDark);
    r(-3, footY - 18 + bounce, 6, 1, PALETTE.creamDark); // strap trim
    r(-1, footY - 15 + bounce, 2, 2, PALETTE.ochreLight); // brass clasp
  }

  // Head
  const headY = footY - 31 + bounce;
  r(-5, headY, 10, 10, PALETTE.ink);
  r(-4, headY + 1, 8, 8, showBack ? pal.hair : pal.skin);

  // Hair cap
  r(-5, headY - 1, 10, 4, PALETTE.ink);
  r(-4, headY, 8, 3, pal.hair);
  if (showBack) {
    r(-4, headY + 2, 8, 6, pal.hair);
    r(1, headY + 2, 3, 6, hairDark);
  } else {
    // Side hair & bangs
    r(2, headY + 1, 3, 6, hairDark);
    r(-4, headY + 1, 2, 2, pal.hair);
    // Expressive eyes (looking slightly in movement direction)
    r(-3, headY + 4, 1, 2, PALETTE.ink);
    r(0, headY + 4, 1, 2, PALETTE.ink);
    // Rosy pixel cheek
    r(-4, headY + 6, 1, 1, '#e89886');
    r(1, headY + 6, 1, 1, '#e89886');
  }

  // Optional hat for commuters
  if (hasHat) {
    r(-6, headY, 12, 2, PALETTE.ink);
    r(-5, headY - 1, 10, 2, hatColor);
    r(-4, headY - 3, 8, 2, hatColor);
    r(-4, headY - 1, 8, 1, darkenHex(hatColor, 0.2));
  }
}

export function buildCharacterSheet(
  pal: CharacterPalette,
  hasBag = true,
  hasHat = false,
  hatColor: string = PALETTE.ochre
): HTMLCanvasElement {
  const { canvas, ctx } = makeCanvas(CHAR_FRAME_W * 4, CHAR_FRAME_H * 4);
  const facings: CharFacing[] = ['sw', 'se', 'ne', 'nw'];
  const poses: Array<'idle' | 'walk1' | 'walk2' | 'jump'> = ['idle', 'walk1', 'walk2', 'jump'];

  facings.forEach((facing, row) => {
    poses.forEach((pose, col) => {
      drawCharacterFrame(
        ctx,
        col * CHAR_FRAME_W,
        row * CHAR_FRAME_H,
        pal,
        facing,
        pose,
        hasBag,
        hasHat,
        hatColor
      );
    });
  });

  return canvas;
}

/** Crisp pixel-art open umbrella sprite anchored near bottom-center handle. */
export function buildUmbrellaTexture(stripeA: string = PALETTE.coral, stripeB: string = PALETTE.cream): HTMLCanvasElement {
  const { canvas, ctx } = makeCanvas(34, 28);
  // Tip
  px(ctx, 16, 1, 2, 2, PALETTE.ink);
  // Dome outline
  px(ctx, 9, 3, 16, 2, PALETTE.ink);
  px(ctx, 5, 5, 24, 3, PALETTE.ink);
  px(ctx, 2, 8, 30, 5, PALETTE.ink);
  px(ctx, 1, 11, 32, 3, PALETTE.ink);
  // Dome striped fill
  px(ctx, 10, 4, 14, 2, stripeA);
  px(ctx, 6, 6, 22, 3, stripeA);
  px(ctx, 3, 9, 28, 3, stripeA);
  // Cream stripes
  px(ctx, 13, 4, 8, 2, stripeB);
  px(ctx, 12, 6, 10, 6, stripeB);
  px(ctx, 15, 4, 4, 8, stripeA);
  // Side highlights
  px(ctx, 6, 7, 3, 5, stripeB);
  px(ctx, 25, 7, 3, 5, stripeB);
  // Scalloped bottom shadow
  px(ctx, 2, 12, 30, 1, darkenHex(stripeA, 0.25));
  for (let x = 2; x < 31; x += 6) {
    px(ctx, x, 13, 4, 1, PALETTE.ink);
  }
  // Wooden handle shaft
  px(ctx, 16, 14, 2, 12, PALETTE.ink);
  px(ctx, 16, 14, 1, 11, PALETTE.trunk);
  return canvas;
}
