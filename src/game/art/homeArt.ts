import { GAME_HEIGHT, GAME_WIDTH } from './iso';
import { PALETTE } from './palette';
import { makeCanvas, px, pxEllipse, pxLine, tileHash } from './pixelUtils';
import type { HomeSpotId, WeatherConfig } from '../types';

// Wide 3-room cutaway home bounds inside the 640×360 canvas
export const HOUSE_OUTER = { x0: 24, y0: 46, x1: 616, y1: 318 };
export const HOUSE_MIN_X = 36;
export const HOUSE_MAX_X = 604;
export const HOUSE_MIN_Y = 104;
export const HOUSE_MAX_Y = 304;

// Backward-compatible exported aliases (unused by new oblique HomeScene, kept minimal)
export const HOME_OX = 320;
export const HOME_OY = 200;

export function homeDepth(x: number, y: number, bias = 0): number {
  return y + x * 0.001 + bias;
}

export interface HomeHotspot {
  id:
    | HomeSpotId
    | 'window'
    | 'radio'
    | 'door'
    | 'fridge'
    | 'water_filter'
    | 'coat_hooks'
    | 'shoe_rack';
  label: string;
  x: number;
  y: number;
  radius: number;
  iconY: number;
}

export const HOME_HOTSPOTS: HomeHotspot[] = [
  // Kitchen (left)
  { id: 'kitchen_counter', label: 'COUNTER', x: 90, y: 138, radius: 42, iconY: 108 },
  { id: 'fridge', label: 'FRIDGE', x: 170, y: 142, radius: 34, iconY: 96 },
  { id: 'water_filter', label: 'FILTER', x: 56, y: 172, radius: 32, iconY: 144 },

  // Bedroom (middle)
  { id: 'bed', label: 'BED', x: 258, y: 172, radius: 44, iconY: 128 },
  { id: 'desk', label: 'DESK', x: 338, y: 144, radius: 36, iconY: 112 },
  { id: 'window', label: 'WINDOW', x: 330, y: 116, radius: 36, iconY: 74 },
  { id: 'shelf', label: 'SHELF', x: 398, y: 144, radius: 34, iconY: 98 },
  { id: 'drawers', label: 'DRAWERS', x: 258, y: 256, radius: 38, iconY: 264 },

  // Living & Entrance (right)
  { id: 'wardrobe', label: 'WARDROBE', x: 465, y: 146, radius: 38, iconY: 98 },
  { id: 'coat_hooks', label: 'HOOKS', x: 514, y: 122, radius: 22, iconY: 78 },
  { id: 'door', label: 'LEAVE', x: 550, y: 126, radius: 36, iconY: 76 },
  { id: 'umbrella_stand', label: 'UMBRELLA', x: 586, y: 142, radius: 32, iconY: 108 },
  { id: 'sofa', label: 'SOFA', x: 478, y: 244, radius: 42, iconY: 258 },
  { id: 'radio', label: 'RADIO', x: 536, y: 252, radius: 30, iconY: 258 },
  { id: 'shoe_rack', label: 'SHOES', x: 580, y: 252, radius: 32, iconY: 262 }
];

/** Guaranteed open, walkable key pickup coordinates (clear of all HOME_COLLIDERS & walls!). */
export const KEY_SPAWN_POSITIONS: Record<HomeSpotId, { x: number; y: number; label: string }> = {
  drawers: { x: 258, y: 248, label: 'by the drawers' },
  desk: { x: 338, y: 148, label: 'in front of the desk' },
  sofa: { x: 478, y: 240, label: 'by the sofa' },
  wardrobe: { x: 466, y: 148, label: 'by the wardrobe' },
  bed: { x: 258, y: 184, label: 'beside the bed' },
  shelf: { x: 398, y: 148, label: 'by the bookshelf' },
  kitchen_counter: { x: 90, y: 146, label: 'by the counter' },
  umbrella_stand: { x: 582, y: 150, label: 'by the umbrella stand' }
};

/** Solid AABB colliders for walls & furniture (leaves wide open 84px doorways at y: 162..246!). */
export const HOME_COLLIDERS: Array<{ x0: number; y0: number; x1: number; y1: number }> = [
  // Cut-away inner wall: Kitchen | Bedroom (doorway open at y: 162..246!)
  { x0: 204, y0: 96, x1: 216, y1: 162 },
  { x0: 204, y0: 246, x1: 216, y1: 314 },

  // Cut-away inner wall: Bedroom | Living & Entrance (doorway open at y: 162..246!)
  { x0: 424, y0: 96, x1: 436, y1: 162 },
  { x0: 424, y0: 246, x1: 436, y1: 314 },

  // Kitchen furniture
  { x0: 36, y0: 96, x1: 140, y1: 130 },   // Counter & lunch box spot
  { x0: 146, y0: 92, x1: 196, y1: 132 },  // Fridge
  { x0: 36, y0: 146, x1: 68, y1: 180 },   // Water filter
  { x0: 84, y0: 250, x1: 158, y1: 294 },  // Kitchen table

  // Bedroom furniture
  { x0: 222, y0: 98, x1: 294, y1: 166 },  // Bed
  { x0: 304, y0: 96, x1: 372, y1: 132 },  // Study desk
  { x0: 380, y0: 96, x1: 418, y1: 132 },  // Bookshelf
  { x0: 224, y0: 262, x1: 292, y1: 302 }, // Chest of drawers

  // Living / Entrance furniture
  { x0: 440, y0: 96, x1: 492, y1: 132 },  // Wardrobe
  { x0: 576, y0: 102, x1: 604, y1: 134 }, // Umbrella stand
  { x0: 440, y0: 256, x1: 514, y1: 298 }, // Teal sofa
  { x0: 520, y0: 262, x1: 552, y1: 294 }, // Side table + radio
  { x0: 558, y0: 260, x1: 604, y1: 296 }  // Shoe rack
];

export const WINDOW_RECTS = [
  { x: 64, y: 56, w: 62, h: 32 },   // Kitchen window
  { x: 296, y: 56, w: 72, h: 34 }   // Bedroom big window
];

/** Full 640×360 pixel-art neighborhood garden + wide 3-room cutaway home shell. */
export function buildHomeRoomCanvas(weather: WeatherConfig): HTMLCanvasElement {
  const { canvas, ctx } = makeCanvas(GAME_WIDTH, GAME_HEIGHT);

  const isRainy = weather.rainIntensity > 0.15;
  const grassA = weather.skyTint === 'sunny' ? '#6d9b51' : weather.skyTint === 'overcast' ? '#567a48' : '#405d3b';
  const grassB = weather.skyTint === 'sunny' ? '#5d8a43' : weather.skyTint === 'overcast' ? '#49693d' : '#354f30';
  const skyCol =
    weather.skyTint === 'sunny' ? '#81c3db' : weather.skyTint === 'overcast' ? '#8da3ad' : '#4c6070';
  const cloudCol =
    weather.skyTint === 'sunny' ? '#fff7e6' : weather.skyTint === 'overcast' ? '#c9d5db' : '#738594';

  // 1. Lush exterior garden background (NO dark empty void!)
  px(ctx, 0, 0, GAME_WIDTH, GAME_HEIGHT, grassA);
  for (let ty = 0; ty < GAME_HEIGHT; ty += 16) {
    for (let tx = 0; tx < GAME_WIDTH; tx += 16) {
      if (tileHash(tx, ty, 5) > 0.52) {
        px(ctx, tx, ty, 16, 16, grassB);
      }
      if (tileHash(tx, ty, 9) > 0.85) {
        px(ctx, tx + 4, ty + 6, 2, 2, isRainy ? '#8fb092' : '#f2cf66');
      }
    }
  }

  // Neighboring garden walls & roofs peeking along top edge
  px(ctx, 0, 0, 120, 32, '#b86c58');
  px(ctx, 0, 28, 120, 6, '#874c3d');
  px(ctx, 510, 0, 130, 34, '#c9b492');
  px(ctx, 510, 30, 130, 5, '#9a8464');
  // Wooden backyard picket fence along top edge
  px(ctx, 118, 22, 396, 4, '#6e4c36');
  px(ctx, 118, 32, 396, 4, '#593b27');
  for (let fx = 122; fx < 512; fx += 14) {
    px(ctx, fx, 14, 8, 26, '#8f6544');
    px(ctx, fx + 1, 12, 6, 3, '#a87a56');
  }

  // Rainy garden bushes along left, right & top margins
  const bushSpots = [
    [12, 82], [12, 164], [12, 250], [14, 336],
    [628, 86], [628, 180], [628, 262], [626, 338],
    [170, 38], [430, 38], [260, 36]
  ];
  for (const [bx, by] of bushSpots) {
    pxEllipse(ctx, bx, by + 4, 12, 8, PALETTE.leafDeep);
    pxEllipse(ctx, bx - 1, by, 10, 7, PALETTE.leafMid);
    pxEllipse(ctx, bx - 3, by - 3, 5, 4, PALETTE.leafHighlight);
  }

  // Stepping-stone cobbled garden path along the bottom front porch!
  px(ctx, 0, 318, GAME_WIDTH, 42, grassB);
  px(ctx, 210, 322, 220, 26, PALETTE.cobbleC);
  for (let sx = 16; sx < GAME_WIDTH; sx += 30) {
    px(ctx, sx, 326 + (sx % 60 === 16 ? 0 : 4), 22, 14, PALETTE.cobbleA);
    px(ctx, sx + 1, 327 + (sx % 60 === 16 ? 0 : 4), 20, 12, PALETTE.cobbleD);
  }
  // Right garden footpath leading out from front door!
  for (let sy = 56; sy < 326; sy += 24) {
    px(ctx, 620, sy, 14, 16, PALETTE.cobbleB);
    px(ctx, 621, sy + 1, 12, 14, PALETTE.cobbleD);
  }
  // Garden puddles when raining
  if (isRainy) {
    pxEllipse(ctx, 118, 342, 20, 5, PALETTE.puddleDeep);
    pxEllipse(ctx, 115, 341, 12, 2, PALETTE.puddleShine);
    pxEllipse(ctx, 502, 342, 24, 5, PALETTE.puddleDeep);
    pxEllipse(ctx, 498, 341, 14, 2, PALETTE.puddleShine);
  }

  // 2. Soft drop shadow underneath cutaway house shell
  px(ctx, HOUSE_OUTER.x0 + 4, HOUSE_OUTER.y0 + 6, HOUSE_OUTER.x1 - HOUSE_OUTER.x0, HOUSE_OUTER.y1 - HOUSE_OUTER.y0, 'rgba(20, 16, 12, 0.35)');

  // Outer cutaway thick walls frame
  px(ctx, HOUSE_OUTER.x0, HOUSE_OUTER.y0, HOUSE_OUTER.x1 - HOUSE_OUTER.x0, HOUSE_OUTER.y1 - HOUSE_OUTER.y0, PALETTE.ink);
  // Roof/wall-top cream cutaway bevel
  px(ctx, HOUSE_OUTER.x0 + 3, HOUSE_OUTER.y0 + 3, HOUSE_OUTER.x1 - HOUSE_OUTER.x0 - 6, HOUSE_OUTER.y1 - HOUSE_OUTER.y0 - 6, '#c9b492');
  // Thick lower wall slab face
  px(ctx, HOUSE_OUTER.x0 + 3, HOUSE_OUTER.y1 - 10, HOUSE_OUTER.x1 - HOUSE_OUTER.x0 - 6, 7, '#594230');

  // 3. Back interior walls across all 3 rooms (y: 54..96)
  // Kitchen back wall (warm cream-sage tiles)
  px(ctx, 34, 54, 170, 44, '#e5e3cf');
  for (let kx = 34; kx < 204; kx += 12) {
    px(ctx, kx, 54, 1, 44, 'rgba(130, 145, 122, 0.25)');
  }
  // Bedroom back wall (cozy striped warm cream wallpaper)
  px(ctx, 216, 54, 208, 44, '#ece0c7');
  for (let bx = 224; bx < 424; bx += 16) {
    px(ctx, bx, 54, 2, 44, 'rgba(182, 160, 128, 0.28)');
  }
  // Living / Entrance back wall (cream with warm teal wainscot trim)
  px(ctx, 436, 54, 170, 44, '#e8dcc3');
  px(ctx, 436, 80, 170, 18, '#5a8f8c');
  // Baseboards across all back walls
  px(ctx, 34, 92, 572, 6, '#7a583b');
  px(ctx, 34, 54, 572, 3, '#d4c09e');

  // Subtle wooden room header plaques on upper wall lip (helps quick room scanning)
  const drawPlaque = (x: number, text: string) => {
    px(ctx, x, 47, 56, 9, PALETTE.ink);
    px(ctx, x + 1, 48, 54, 7, PALETTE.cream);
    ctx.font = 'bold 6px "Courier New", monospace';
    ctx.fillStyle = PALETTE.ink;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, x + 28, 52);
  };
  drawPlaque(88, 'KITCHEN');
  drawPlaque(292, 'BEDROOM');
  drawPlaque(494, 'ENTRANCE');

  // 4. Room floors!
  // Kitchen checkered cream & sage tile floor (x: 34..204, y: 98..308)
  for (let y = 98; y < 308; y += 16) {
    for (let x = 34; x < 204; x += 16) {
      const alt = ((Math.floor(x / 16) + Math.floor(y / 16)) & 1) === 0;
      const w = Math.min(16, 204 - x);
      const h = Math.min(16, 308 - y);
      px(ctx, x, y, w, h, alt ? '#e4dbc4' : '#c9d1bd');
      px(ctx, x, y, w, 1, 'rgba(92, 85, 70, 0.14)');
      px(ctx, x, y, 1, h, 'rgba(92, 85, 70, 0.14)');
    }
  }

  // Bedroom + Living/Entrance warm oak wood-plank floor (x: 216..606, y: 98..308)
  px(ctx, 216, 98, 390, 210, '#c29866');
  for (let y = 98; y < 308; y += 14) {
    const h = Math.min(14, 308 - y);
    px(ctx, 216, y, 390, 1, 'rgba(92, 60, 35, 0.28)');
    const off = ((Math.floor(y / 14) & 1) * 20);
    for (let x = 216 + off; x < 606; x += 40) {
      const th = tileHash(x, y, 17);
      const w = Math.min(38, 606 - x);
      if (th > 0.55) px(ctx, x + 1, y + 1, w, h - 1, 'rgba(222, 184, 128, 0.25)');
      else if (th < 0.2) px(ctx, x + 1, y + 1, w, h - 1, 'rgba(130, 92, 54, 0.18)');
      px(ctx, x, y, 1, h, 'rgba(92, 60, 35, 0.24)');
    }
  }

  // Floor weather light spills beneath both windows
  const lightCol =
    weather.skyTint === 'sunny'
      ? 'rgba(255, 232, 152, 0.26)'
      : weather.skyTint === 'overcast'
        ? 'rgba(195, 220, 232, 0.15)'
        : 'rgba(120, 158, 190, 0.14)';
  px(ctx, 64, 98, 62, 74, lightCol);
  px(ctx, 296, 98, 72, 92, lightCol);

  // Cozy bedroom woven coral & cream striped rug
  px(ctx, 232, 162, 176, 86, '#7a3e2e');
  px(ctx, 234, 164, 172, 82, '#c26b55');
  px(ctx, 244, 174, 152, 62, '#e8d7b4');
  px(ctx, 256, 184, 128, 42, '#d1846b');
  px(ctx, 268, 194, 104, 22, '#e8d7b4');

  // Living / Entrance teal & cream rug + welcome doormat!
  px(ctx, 450, 166, 134, 72, '#1d4f4f');
  px(ctx, 452, 168, 130, 68, '#2d7d7d');
  px(ctx, 460, 176, 114, 52, '#5a9e9a');
  px(ctx, 470, 184, 94, 36, '#f0e2c2');
  // Doormat in front of teal front door
  px(ctx, 528, 104, 44, 22, PALETTE.ink);
  px(ctx, 530, 106, 40, 18, '#9c6e44');
  px(ctx, 534, 110, 32, 10, '#b58454');

  // 5. Cut-away inner room divider walls (low waist-high stubs — player is ALWAYS visible!)
  const drawDivider = (x0: number) => {
    // Upper stub wall (y: 54..162)
    px(ctx, x0, 54, 12, 108, PALETTE.ink);
    px(ctx, x0 + 2, 56, 8, 104, '#c9b492');
    // Lower stub wall (y: 246..312)
    px(ctx, x0, 246, 12, 66, PALETTE.ink);
    px(ctx, x0 + 2, 248, 8, 62, '#c9b492');
    // Threshold floor strips inside the wide open doorways (y: 162..246)
    px(ctx, x0 + 1, 162, 10, 84, '#9c744e');
    px(ctx, x0 + 3, 164, 6, 80, '#b5895f');
  };
  drawDivider(204);
  drawDivider(424);

  // 6. Back-wall windows (weather-aware!), painting, coat hooks, wall clock, & front door!
  for (const wr of WINDOW_RECTS) {
    px(ctx, wr.x - 2, wr.y - 2, wr.w + 4, wr.h + 4, PALETTE.ink);
    px(ctx, wr.x, wr.y, wr.w, wr.h, skyCol);
    // Exterior garden bushes hint
    px(ctx, wr.x, wr.y + wr.h - 8, wr.w, 8, weather.skyTint === 'sunny' ? '#7a9e66' : '#4f6454');
    pxEllipse(ctx, wr.x + 18, wr.y + 12, 9, 4, cloudCol);
    pxEllipse(ctx, wr.x + wr.w - 18, wr.y + 10, 8, 3, cloudCol);
    if (weather.skyTint === 'sunny') {
      pxEllipse(ctx, wr.x + wr.w - 12, wr.y + 8, 5, 5, '#ffe580');
    }
    // Mullions & sill
    px(ctx, wr.x + wr.w / 2 - 1, wr.y, 2, wr.h, '#f6ecd4');
    px(ctx, wr.x, wr.y + wr.h / 2 - 1, wr.w, 2, '#f6ecd4');
    px(ctx, wr.x - 4, wr.y + wr.h, wr.w + 8, 5, PALETTE.cream);
    // Curtains on bedroom window
    if (wr.w > 66) {
      px(ctx, wr.x - 8, wr.y - 2, 10, wr.h + 8, PALETTE.teal);
      px(ctx, wr.x + wr.w - 2, wr.y - 2, 10, wr.h + 8, PALETTE.teal);
    }
  }

  // Framed painting above bed
  px(ctx, 234, 60, 42, 26, '#5c4129');
  px(ctx, 236, 62, 38, 22, '#89b8c7');
  px(ctx, 236, 74, 38, 10, '#70995d');
  px(ctx, 260, 66, 5, 5, '#ffd87e');

  // Coat hooks between Wardrobe & Front Door
  px(ctx, 496, 66, 28, 8, '#69462d');
  for (let hx = 500; hx <= 518; hx += 9) {
    px(ctx, hx, 70, 2, 4, PALETTE.ochreLight);
  }
  // Tiny hanging scarf & rain jacket silhouettes!
  px(ctx, 498, 73, 7, 16, PALETTE.coral);
  px(ctx, 507, 73, 8, 20, PALETTE.ochre);

  // Teal Front Exit Door (LEAVE!)
  px(ctx, 528, 54, 44, 48, '#61442c');
  px(ctx, 531, 57, 38, 42, PALETTE.teal);
  px(ctx, 535, 62, 30, 14, PALETTE.tealDark);
  px(ctx, 535, 80, 30, 14, PALETTE.tealDark);
  px(ctx, 540, 64, 20, 10, skyCol); // door peep window
  px(ctx, 562, 79, 4, 4, PALETTE.ochreLight); // brass knob
  // Tiny "EXIT" header plaque
  px(ctx, 538, 47, 24, 8, PALETTE.coral);
  ctx.font = 'bold 6px "Courier New", monospace';
  ctx.fillStyle = PALETTE.cream;
  ctx.fillText('EXIT', 550, 51);

  // Small wall clock right of door
  pxEllipse(ctx, 588, 72, 7, 7, PALETTE.ink);
  pxEllipse(ctx, 588, 72, 5, 5, PALETTE.cream);
  px(ctx, 588, 69, 1, 4, PALETTE.ink);
  px(ctx, 588, 72, 3, 1, PALETTE.coral);

  return canvas;
}

/** Kitchen counter with sink, kettle, chopping board & lunch box spot. */
export function buildKitchenCounterCanvas(): HTMLCanvasElement {
  const { canvas, ctx } = makeCanvas(106, 46);
  px(ctx, 0, 10, 106, 36, PALETTE.ink);
  px(ctx, 2, 12, 102, 16, '#ede2cb'); // marble-cream counter top
  px(ctx, 2, 28, 102, 16, '#7a583b'); // cabinet doors
  for (let dx = 6; dx < 96; dx += 24) {
    px(ctx, dx, 30, 20, 12, '#8c6544');
    px(ctx, dx + 16, 34, 2, 3, PALETTE.ochreLight);
  }
  // Sink basin + faucet
  px(ctx, 10, 14, 24, 12, '#7c99a3');
  px(ctx, 12, 16, 20, 8, '#a7c6d1');
  px(ctx, 21, 8, 3, 8, '#d4d8dc');
  // Chopping board + coral lunch box spot!
  px(ctx, 44, 15, 22, 10, '#c29263');
  px(ctx, 48, 12, 14, 10, PALETTE.ink);
  px(ctx, 49, 13, 12, 8, PALETTE.coral);
  px(ctx, 50, 14, 10, 3, PALETTE.coralLight);
  // Teal kettle
  px(ctx, 78, 10, 12, 12, PALETTE.ink);
  px(ctx, 79, 12, 10, 9, PALETTE.teal);
  px(ctx, 82, 9, 4, 2, PALETTE.ink);
  return canvas;
}

/** Retro cream & teal fridge. */
export function buildFridgeCanvas(): HTMLCanvasElement {
  const { canvas, ctx } = makeCanvas(52, 62);
  px(ctx, 2, 2, 48, 58, PALETTE.ink);
  px(ctx, 4, 4, 44, 54, '#e9efe8');
  px(ctx, 4, 4, 44, 6, '#9cd0cf');
  // Freezer split line & chrome handles
  px(ctx, 4, 24, 44, 2, PALETTE.ink);
  px(ctx, 8, 12, 3, 8, '#8d9699');
  px(ctx, 8, 30, 3, 16, '#8d9699');
  // Little colorful magnets
  px(ctx, 26, 30, 5, 5, PALETTE.coral);
  px(ctx, 34, 32, 4, 4, PALETTE.ochreLight);
  px(ctx, 28, 38, 6, 4, PALETTE.teal);
  return canvas;
}

/** Water filter dispenser with cool blue jug on top. */
export function buildWaterFilterCanvas(): HTMLCanvasElement {
  const { canvas, ctx } = makeCanvas(34, 52);
  // White cabinet stand
  px(ctx, 4, 18, 26, 32, PALETTE.ink);
  px(ctx, 6, 20, 22, 28, '#f0ece1');
  px(ctx, 10, 24, 14, 10, '#c7d3d4');
  // Tap dots (blue cold / red warm)
  px(ctx, 12, 28, 3, 3, '#3c85c4');
  px(ctx, 19, 28, 3, 3, PALETTE.coral);
  // Cool blue glass water jug on top!
  px(ctx, 7, 3, 20, 17, PALETTE.ink);
  px(ctx, 9, 5, 16, 13, '#72b6d9');
  px(ctx, 11, 7, 5, 8, '#c7e8f5');
  px(ctx, 13, 1, 8, 3, '#2d7d7d');
  return canvas;
}

/** Kitchen table with checkered cloth & 2 stools. */
export function buildKitchenTableCanvas(): HTMLCanvasElement {
  const { canvas, ctx } = makeCanvas(78, 52);
  // Chairs peeking left/right
  px(ctx, 2, 16, 12, 20, '#6e4c36');
  px(ctx, 64, 16, 12, 20, '#6e4c36');
  // Table body & legs
  px(ctx, 12, 8, 54, 38, PALETTE.ink);
  px(ctx, 14, 10, 50, 26, '#c2905b');
  px(ctx, 14, 36, 50, 8, '#7a5434');
  // Cream & coral runner cloth
  px(ctx, 28, 10, 22, 26, PALETTE.cream);
  px(ctx, 32, 10, 14, 26, PALETTE.coralLight);
  // Tiny mug
  px(ctx, 36, 18, 6, 6, PALETTE.teal);
  px(ctx, 37, 19, 4, 2, PALETTE.cream);
  return canvas;
}

/** Cozy bedroom Bed (coral quilt + 2 cream pillows). */
export function buildBedCanvas(): { canvas: HTMLCanvasElement; ax: number; ay: number } {
  const { canvas, ctx } = makeCanvas(74, 74);
  px(ctx, 2, 2, 70, 70, PALETTE.ink);
  // Wooden headboard
  px(ctx, 4, 4, 66, 12, '#704b30');
  px(ctx, 4, 12, 66, 3, '#593b25');
  // Cream fitted sheet & plump pillows
  px(ctx, 4, 15, 66, 52, PALETTE.cream);
  px(ctx, 8, 17, 26, 14, PALETTE.ink);
  px(ctx, 9, 18, 24, 12, '#fff9ea');
  px(ctx, 40, 17, 26, 14, PALETTE.ink);
  px(ctx, 41, 18, 24, 12, '#fff9ea');
  // Coral striped quilt
  px(ctx, 4, 34, 66, 33, PALETTE.coral);
  px(ctx, 4, 34, 66, 5, PALETTE.creamMid);
  px(ctx, 4, 60, 66, 7, PALETTE.coralDark);
  // Lower bed frame rail
  px(ctx, 4, 66, 66, 4, '#593b25');
  return { canvas, ax: 37, ay: 37 };
}

/** Wooden study desk with open notebook, brass lamp & coral stool. */
export function buildDeskCanvas(): { canvas: HTMLCanvasElement; ax: number; ay: number } {
  const { canvas, ctx } = makeCanvas(70, 44);
  px(ctx, 2, 4, 66, 30, PALETTE.ink);
  px(ctx, 4, 6, 62, 18, '#b88556');
  px(ctx, 4, 24, 62, 8, '#855a37');
  // Open notebook
  px(ctx, 18, 9, 18, 12, PALETTE.cream);
  px(ctx, 26, 9, 1, 12, PALETTE.inkSoft);
  // Brass lamp
  px(ctx, 50, 4, 10, 8, PALETTE.teal);
  px(ctx, 53, 12, 4, 6, PALETTE.ochre);
  px(ctx, 52, 10, 6, 2, PALETTE.windowGlow);
  // Cute coral stool tucked under front
  pxEllipse(ctx, 35, 36, 9, 5, PALETTE.ink);
  pxEllipse(ctx, 35, 35, 7, 4, PALETTE.coral);
  return { canvas, ax: 35, ay: 22 };
}

/** Bookshelf packed with colorful spines & potted plant. */
export function buildShelfCanvas(): { canvas: HTMLCanvasElement; ax: number; ay: number } {
  const { canvas, ctx } = makeCanvas(40, 56);
  px(ctx, 2, 4, 36, 48, PALETTE.ink);
  px(ctx, 4, 6, 32, 44, '#593b25');
  const cols = ['#c95a44', '#2d7d7d', '#d99b26', '#739169', '#8a5d8c', '#e8d7b4'];
  [10, 22, 34].forEach((sy, row) => {
    px(ctx, 4, sy + 9, 32, 3, '#9e6f45');
    for (let bx = 6; bx < 32; bx += 5) {
      px(ctx, bx, sy + 2, 4, 7, cols[(row * 3 + bx) % cols.length]);
    }
  });
  // Potted plant on top
  px(ctx, 14, 0, 12, 5, PALETTE.leafMid);
  px(ctx, 16, 4, 8, 4, PALETTE.coral);
  return { canvas, ax: 20, ay: 28 };
}

/** Chest of drawers with brass knobs & folded scarf. */
export function buildDrawersCanvas(): { canvas: HTMLCanvasElement; ax: number; ay: number } {
  const { canvas, ctx } = makeCanvas(70, 44);
  px(ctx, 2, 2, 66, 40, PALETTE.ink);
  px(ctx, 4, 4, 62, 16, '#bf8b5c');
  px(ctx, 4, 20, 62, 20, '#8f603c');
  for (let row = 0; row < 2; row++) {
    px(ctx, 8, 22 + row * 9, 54, 7, '#a8764c');
    px(ctx, 34, 24 + row * 9, 4, 2, PALETTE.ochreLight);
  }
  // Folded teal scarf on top
  px(ctx, 16, 7, 22, 9, PALETTE.teal);
  px(ctx, 18, 9, 18, 5, PALETTE.tealLight);
  return { canvas, ax: 35, ay: 22 };
}

/** Tall wooden wardrobe in the Living / Entrance area. */
export function buildWardrobeCanvas(): HTMLCanvasElement {
  const { canvas, ctx } = makeCanvas(54, 62);
  px(ctx, 2, 2, 50, 58, PALETTE.ink);
  px(ctx, 4, 4, 46, 54, '#7d5436');
  px(ctx, 6, 8, 20, 44, '#946542');
  px(ctx, 28, 8, 20, 44, '#946542');
  px(ctx, 22, 28, 3, 6, PALETTE.ochreLight);
  px(ctx, 29, 28, 3, 6, PALETTE.ochreLight);
  // Top crown trim
  px(ctx, 2, 2, 50, 5, '#593a24');
  return canvas;
}

/** Teal ceramic umbrella stand beside the front door. */
export function buildUmbrellaStandCanvas(): HTMLCanvasElement {
  const { canvas, ctx } = makeCanvas(28, 42);
  // Striped umbrella handle & folded tip peeking up!
  px(ctx, 11, 2, 6, 20, PALETTE.ink);
  px(ctx, 12, 4, 4, 16, PALETTE.coral);
  px(ctx, 12, 8, 4, 3, PALETTE.cream);
  px(ctx, 12, 14, 4, 3, PALETTE.cream);
  px(ctx, 10, 0, 5, 3, PALETTE.trunkDark);
  // Ceramic teal pot
  px(ctx, 4, 18, 20, 22, PALETTE.ink);
  px(ctx, 6, 20, 16, 18, PALETTE.teal);
  px(ctx, 6, 20, 16, 4, PALETTE.tealLight);
  return canvas;
}

/** Cozy teal & cream living-room sofa. */
export function buildSofaCanvas(): { canvas: HTMLCanvasElement; ax: number; ay: number } {
  const { canvas, ctx } = makeCanvas(76, 48);
  px(ctx, 2, 4, 72, 40, PALETTE.ink);
  // Armrests
  px(ctx, 4, 8, 10, 34, '#225e5e');
  px(ctx, 62, 8, 10, 34, '#225e5e');
  // Plush seat cushion
  px(ctx, 14, 8, 48, 22, '#3c8f8f');
  // Throw pillows
  px(ctx, 16, 10, 14, 12, PALETTE.cream);
  px(ctx, 46, 10, 14, 12, PALETTE.ochreLight);
  // Backrest along bottom edge (facing inward!)
  px(ctx, 4, 28, 68, 14, '#2d7d7d');
  px(ctx, 4, 28, 68, 3, '#4aa19e');
  return { canvas, ax: 38, ay: 24 };
}

/** Side table with vintage cream-and-teal Radio. */
export function buildRadioTableCanvas(): { canvas: HTMLCanvasElement; ax: number; ay: number } {
  const { canvas, ctx } = makeCanvas(34, 42);
  px(ctx, 2, 12, 30, 28, PALETTE.ink);
  px(ctx, 4, 14, 26, 24, '#b88556');
  // Radio body
  px(ctx, 6, 6, 22, 16, PALETTE.ink);
  px(ctx, 8, 8, 18, 12, PALETTE.cream);
  px(ctx, 10, 10, 8, 8, PALETTE.inkSoft); // speaker grille
  px(ctx, 20, 11, 4, 4, PALETTE.ochreLight); // dial
  pxLine(ctx, 24, 6, 28, 0, PALETTE.ink, 1); // antenna
  return { canvas, ax: 17, ay: 24 };
}

/** Wooden shoe rack near entrance with neat pixel sneakers. */
export function buildShoeRackCanvas(): HTMLCanvasElement {
  const { canvas, ctx } = makeCanvas(48, 40);
  px(ctx, 2, 6, 44, 30, PALETTE.ink);
  px(ctx, 4, 8, 40, 26, '#8f6544');
  // 2 shelf tiers
  px(ctx, 6, 12, 36, 8, '#593b25');
  px(ctx, 6, 23, 36, 8, '#593b25');
  // Sneakers!
  px(ctx, 8, 14, 8, 5, PALETTE.coral);
  px(ctx, 18, 14, 8, 5, PALETTE.coral);
  px(ctx, 28, 14, 8, 5, PALETTE.cream);
  px(ctx, 10, 25, 8, 5, PALETTE.teal);
  px(ctx, 22, 25, 8, 5, PALETTE.ochreLight);
  return canvas;
}
