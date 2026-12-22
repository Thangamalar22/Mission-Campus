import { GAME_HEIGHT, GAME_WIDTH } from './iso';
import { PALETTE } from './palette';
import { makeCanvas, poly, px, pxEllipse, pxLine, tileHash } from './pixelUtils';
import type { WeatherConfig } from '../types';

export const BUS_AISLE_BOUNDS = {
  xMin: 56,
  xMax: 556,
  yMin: 228,
  yMax: 282
};

export interface BusSeatDef {
  index: number;
  x: number; // screen center x
  y: number; // seat anchor floor y
  sitX: number;
  sitY: number;
}

/** 6 angled window seats spaced neatly across the rear wall */
export const BUS_SEATS: BusSeatDef[] = [0, 1, 2, 3, 4, 5].map((i) => {
  const x = 86 + i * 82;
  return {
    index: i,
    x,
    y: 222,
    sitX: x + 2,
    sitY: 214
  };
});

/** 3 vertical brass grab poles along the aisle */
export const BUS_POLES_X = [148, 304, 460];

/** Overhead hanging hand strap X anchors */
export const BUS_STRAPS_X = [104, 194, 248, 348, 404, 506];

export const WINDOW_BAND = {
  yTop: 68,
  yBottom: 162,
  left: 26,
  right: 576
};

/** Sky & distant town skyline scrolling behind the bus windows (tileable horizontally: 640px wide) */
export function buildSkylineTile(weather: WeatherConfig): HTMLCanvasElement {
  const w = 640;
  const h = WINDOW_BAND.yBottom - WINDOW_BAND.yTop;
  const { canvas, ctx } = makeCanvas(w, h);

  // Weather-aware sky gradient bands
  const skyTop =
    weather.skyTint === 'stormy'
      ? '#4d6070'
      : weather.skyTint === 'overcast'
        ? '#7b99a8'
        : '#88c1d6';
  const skyMid =
    weather.skyTint === 'stormy'
      ? '#6b7e8c'
      : weather.skyTint === 'overcast'
        ? '#a4bec9'
        : '#b9e0e8';
  const skyBot =
    weather.skyTint === 'stormy'
      ? '#8a99a3'
      : weather.skyTint === 'overcast'
        ? '#cfd8d4'
        : '#f2e8cf';

  px(ctx, 0, 0, w, 28, skyTop);
  px(ctx, 0, 28, w, 28, skyMid);
  px(ctx, 0, 56, w, h - 56, skyBot);

  // Soft pixel clouds
  const cloudColor = weather.skyTint === 'stormy' ? '#5e6f7d' : '#f6f0e2';
  for (let i = 0; i < 6; i++) {
    const cx = 36 + i * 108 + (i % 2) * 14;
    const cy = 14 + (i % 3) * 8;
    px(ctx, cx, cy, 38, 6, cloudColor);
    px(ctx, cx + 6, cy - 5, 22, 5, cloudColor);
  }

  // Sun peeking through on sunny runs
  if (weather.skyTint === 'sunny') {
    pxEllipse(ctx, 518, 22, 13, 13, '#fff0b8');
    pxEllipse(ctx, 518, 22, 9, 9, '#ffd87e');
  }

  // Distant silhouette buildings & rooftops
  let x = 0;
  let idx = 0;
  const distCols =
    weather.skyTint === 'stormy'
      ? ['#475563', '#3d4a57', '#525f6e']
      : weather.skyTint === 'overcast'
        ? ['#6e808a', '#5d6e78', '#7d8e96']
        : ['#8ea3a8', '#7a8f96', '#9fb0ad'];

  while (x < w) {
    const bw = 28 + Math.floor(tileHash(idx, 1, 7) * 30);
    const bh = 22 + Math.floor(tileHash(idx, 2, 7) * 28);
    const col = distCols[idx % distCols.length];
    px(ctx, x, h - bh - 12, bw - 2, bh + 12, col);
    // Occasional pitched roof or clock spire
    if (idx % 5 === 2) {
      poly(
        ctx,
        [
          { x: x - 1, y: h - bh - 12 },
          { x: x + (bw - 2) / 2, y: h - bh - 24 },
          { x: x + bw - 1, y: h - bh - 12 }
        ],
        distCols[(idx + 1) % distCols.length]
      );
    }
    x += bw;
    idx++;
  }

  return canvas;
}

/** Midground street facade scrolling behind the bus windows (tileable: 640px wide) */
export function buildStreetTile(weather: WeatherConfig): HTMLCanvasElement {
  const w = 640;
  const h = WINDOW_BAND.yBottom - WINDOW_BAND.yTop;
  const { canvas, ctx } = makeCanvas(w, h);

  const brickPalette = [
    { wall: '#c78c73', trim: '#9e624d', awning: PALETTE.teal, roof: PALETTE.slateRoof },
    { wall: '#e6d3ad', trim: '#b89f72', awning: PALETTE.coral, roof: PALETTE.tileRoof },
    { wall: '#a9b89c', trim: '#788c6c', awning: PALETTE.ochre, roof: PALETTE.slateRoofDark },
    { wall: '#d6a58e', trim: '#9c6c58', awning: PALETTE.tealDark, roof: PALETTE.tileRoofDark },
    { wall: '#dec6a0', trim: '#ad946e', awning: PALETTE.roseBrick, roof: PALETTE.slateRoof }
  ];

  // Sidewalk & curb strip at bottom
  px(ctx, 0, h - 14, w, 14, PALETTE.cobbleB);
  px(ctx, 0, h - 14, w, 2, PALETTE.curbTop);
  for (let cx = 0; cx < w; cx += 12) {
    px(ctx, cx, h - 10, 1, 10, PALETTE.cobbleLine);
  }
  // Wet sheen when raining
  if (weather.rainIntensity > 0.2) {
    for (let px0 = 8; px0 < w; px0 += 48) {
      px(ctx, px0, h - 8, 22, 3, PALETTE.puddleMid);
      px(ctx, px0 + 4, h - 7, 10, 1, PALETTE.puddleShine);
    }
  }

  // Row of cozy storefronts & townhouses with small trees between
  let x = 6;
  let bIdx = 0;
  while (x < w - 20) {
    if (bIdx % 4 === 2) {
      // Street tree
      px(ctx, x + 12, h - 34, 5, 22, PALETTE.trunk);
      px(ctx, x + 14, h - 34, 2, 22, PALETTE.trunkDark);
      pxEllipse(ctx, x + 14, h - 40, 15, 13, PALETTE.leafDeep);
      pxEllipse(ctx, x + 13, h - 42, 13, 11, PALETTE.leafMid);
      pxEllipse(ctx, x + 10, h - 45, 7, 6, PALETTE.leafHighlight);
      x += 34;
      bIdx++;
      continue;
    }

    const theme = brickPalette[bIdx % brickPalette.length];
    const bw = 62 + Math.floor(tileHash(bIdx, 3, 19) * 26);
    const bh = 46 + Math.floor(tileHash(bIdx, 4, 19) * 18);
    const topY = h - 14 - bh;

    // Building body
    px(ctx, x, topY, bw, bh, PALETTE.ink);
    px(ctx, x + 1, topY + 1, bw - 2, bh - 1, theme.wall);
    // Roof cornice
    px(ctx, x - 1, topY - 4, bw + 2, 6, PALETTE.ink);
    px(ctx, x, topY - 3, bw, 4, theme.roof);
    px(ctx, x, topY + 2, bw, 2, theme.trim);

    // Upper floor warm windows
    const winCount = bw > 76 ? 3 : 2;
    const winGap = Math.floor((bw - winCount * 14) / (winCount + 1));
    for (let wi = 0; wi < winCount; wi++) {
      const wx = x + winGap + wi * (14 + winGap);
      px(ctx, wx, topY + 9, 14, 14, PALETTE.ink);
      const lit = weather.rainIntensity > 0.25 || tileHash(bIdx, wi, 9) > 0.45;
      px(ctx, wx + 1, topY + 10, 12, 12, lit ? PALETTE.windowWarm : PALETTE.glassMid);
      px(ctx, wx + 1, topY + 10, 5, 5, lit ? PALETTE.windowGlow : PALETTE.glassLight);
      px(ctx, wx + 6, topY + 10, 1, 12, PALETTE.ink);
      px(ctx, wx + 1, topY + 16, 12, 1, PALETTE.ink);
    }

    // Shop awning & storefront glass
    px(ctx, x + 4, h - 32, bw - 8, 6, PALETTE.ink);
    for (let sx = 0; sx < bw - 10; sx += 6) {
      px(ctx, x + 5 + sx, h - 31, Math.min(6, bw - 10 - sx), 4, (sx / 6) % 2 === 0 ? theme.awning : PALETTE.cream);
    }
    px(ctx, x + 6, h - 26, bw - 12, 12, PALETTE.ink);
    px(ctx, x + 7, h - 25, bw - 14, 10, weather.rainIntensity > 0.2 ? PALETTE.windowWarm : PALETTE.glassDark);
    px(ctx, x + 9, h - 23, 8, 4, PALETTE.windowGlow);

    x += bw + 10;
    bIdx++;
  }

  // Vintage street lamps along curb
  for (let lx = 58; lx < w; lx += 160) {
    px(ctx, lx, h - 48, 2, 36, PALETTE.ink);
    px(ctx, lx - 3, h - 52, 8, 6, PALETTE.ink);
    px(ctx, lx - 2, h - 51, 6, 4, weather.rainIntensity > 0.2 ? PALETTE.windowGlow : PALETTE.cream);
  }

  return canvas;
}

/** Crisp scrolling bus-stop shelter + readable stop name board seen through the bus windows */
export function buildWindowStopSignCanvas(
  stopName: string,
  isDestination: boolean
): HTMLCanvasElement {
  const w = 132;
  const h = WINDOW_BAND.yBottom - WINDOW_BAND.yTop;
  const { canvas, ctx } = makeCanvas(w, h);

  // Stop pole & shelter back so it pops unmistakably against the passing street
  const accent = isDestination ? PALETTE.teal : PALETTE.coral;
  const accentDark = isDestination ? PALETTE.tealDark : PALETTE.coralDark;

  // Shelter frame
  px(ctx, 14, h - 52, 104, 42, PALETTE.ink);
  px(ctx, 16, h - 48, 100, 36, isDestination ? '#1d4d4d' : '#4a3d35');
  px(ctx, 18, h - 44, 96, 28, isDestination ? '#9cd0cf' : '#c7d3d4');
  // Diagonal glass reflection
  pxLine(ctx, 26, h - 42, 42, h - 18, '#eaf5f5', 2);
  pxLine(ctx, 84, h - 42, 98, h - 18, '#eaf5f5', 2);

  // Roof awning
  px(ctx, 10, h - 58, 112, 8, PALETTE.ink);
  px(ctx, 12, h - 56, 108, 4, accent);
  px(ctx, 12, h - 52, 108, 2, accentDark);

  // Big readable cream signboard on shelter fascia
  const label = isDestination ? `★ ${stopName}` : stopName;
  px(ctx, 8, 8, w - 16, 22, PALETTE.ink);
  px(ctx, 10, 10, w - 20, 18, isDestination ? PALETTE.teal : PALETTE.cream);
  px(ctx, 10, 10, w - 20, 2, isDestination ? PALETTE.tealLight : '#fff9ea');
  // Pole connecting signboard down to sidewalk
  px(ctx, w / 2 - 2, 30, 4, h - 38, PALETTE.ink);
  px(ctx, w / 2 - 1, 30, 2, h - 38, PALETTE.creamDark);

  // Crisp pixel-friendly monospace text
  ctx.font = 'bold 10px "Courier New", monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = isDestination ? PALETTE.cream : PALETTE.ink;
  ctx.fillText(label, w / 2, 19);

  // Small stop beacon dot on destination sign
  if (isDestination) {
    pxEllipse(ctx, 16, 19, 3, 3, PALETTE.ochreLight);
    pxEllipse(ctx, w - 16, 19, 3, 3, PALETTE.ochreLight);
  }

  return canvas;
}

/**
 * Main bus interior frame with TRANSPARENT window cutouts so the parallax street scrolls behind!
 * Drawn on top of the street & sky layers, behind characters/seats/poles.
 */
export function buildBusShellCanvas(routeCode: string, destShort: string): HTMLCanvasElement {
  const { canvas, ctx } = makeCanvas(GAME_WIDTH, GAME_HEIGHT);

  // 1. Ceiling & header band (0..68)
  px(ctx, 0, 0, GAME_WIDTH, 68, PALETTE.ink);
  px(ctx, 0, 4, GAME_WIDTH, 60, '#efe3c6');
  px(ctx, 0, 4, GAME_WIDTH, 16, '#dfd0ab');
  // Ceiling ribs for angled depth
  for (let rx = 28; rx < GAME_WIDTH; rx += 96) {
    px(ctx, rx, 4, 4, 58, '#d4be92');
    px(ctx, rx + 4, 4, 1, 58, '#fff7e3');
  }
  // Glowing warm ceiling strip lamps
  for (let lx = 58; lx < 540; lx += 130) {
    px(ctx, lx, 16, 74, 9, PALETTE.ink);
    px(ctx, lx + 1, 17, 72, 7, PALETTE.windowGlow);
    px(ctx, lx + 3, 19, 68, 3, '#ffffff');
  }
  // Route placard mounted inside top-left ceiling
  px(ctx, 26, 30, 148, 22, PALETTE.ink);
  px(ctx, 28, 32, 144, 18, PALETTE.teal);
  px(ctx, 28, 32, 144, 2, PALETTE.tealLight);
  ctx.font = 'bold 11px "Courier New", monospace';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = PALETTE.cream;
  ctx.fillText(`${routeCode} · TO ${destShort}`, 36, 41);

  // Overhead window trim rail
  px(ctx, 0, 60, GAME_WIDTH, 8, PALETTE.ink);
  px(ctx, 0, 62, GAME_WIDTH, 4, '#d4be92');

  // 2. Left rear pillar & Right front driver bulkhead flanking the panoramic windows
  px(ctx, 0, 68, 26, 158, PALETTE.ink);
  px(ctx, 0, 68, 22, 158, '#e8d7b4');
  px(ctx, 0, 164, 22, 62, PALETTE.tealDark);

  // Driver bulkhead + front windshield hint on the right
  px(ctx, 576, 68, 64, 226, PALETTE.ink);
  px(ctx, 580, 68, 56, 222, '#e8d7b4');
  // Front door glass strip (exit doorway!)
  px(ctx, 558, 164, 22, 60, PALETTE.ink);
  px(ctx, 560, 166, 18, 56, PALETTE.tealDark);
  px(ctx, 562, 170, 6, 34, PALETTE.glassMid);
  px(ctx, 570, 170, 6, 34, PALETTE.glassMid);
  // Small driver cab window + silhouette steering wheel
  px(ctx, 592, 80, 38, 76, PALETTE.ink);
  px(ctx, 594, 82, 34, 72, PALETTE.glassMid);
  px(ctx, 594, 82, 12, 24, PALETTE.glassLight);
  px(ctx, 586, 164, 54, 126, PALETTE.teal);
  px(ctx, 586, 164, 54, 6, PALETTE.cream);
  // Steering wheel rim peeking out
  pxEllipse(ctx, 606, 178, 11, 5, PALETTE.ink);
  pxEllipse(ctx, 606, 178, 8, 3, PALETTE.teal);
  // "EXIT" decal above front door
  px(ctx, 584, 48, 42, 14, PALETTE.ink);
  px(ctx, 586, 50, 38, 10, PALETTE.coral);
  ctx.font = 'bold 8px "Courier New", monospace';
  ctx.textAlign = 'center';
  ctx.fillStyle = PALETTE.cream;
  ctx.fillText('EXIT', 605, 55);

  // 3. Vertical mullions dividing the panoramic windows (5 crisp panes)
  const mullionXs = [132, 242, 352, 462];
  for (const mx of mullionXs) {
    px(ctx, mx, 68, 10, 96, PALETTE.ink);
    px(ctx, mx + 2, 68, 6, 96, '#e8d7b4');
    px(ctx, mx + 2, 68, 2, 96, '#fff7e3');
  }
  // Subtle cream rounded corner pixels in each window pane
  const paneRanges = [
    [26, 132],
    [142, 242],
    [252, 352],
    [362, 462],
    [472, 576]
  ];
  for (const [x0, x1] of paneRanges) {
    px(ctx, x0, 68, 2, 2, PALETTE.ink);
    px(ctx, x1 - 2, 68, 2, 2, PALETTE.ink);
    px(ctx, x0, 160, 2, 2, PALETTE.ink);
    px(ctx, x1 - 2, 160, 2, 2, PALETTE.ink);
  }

  // 4. Lower cabin wall wainscoting (y: 162..224)
  px(ctx, 0, 162, 580, 6, PALETTE.ink);
  px(ctx, 0, 164, 580, 3, PALETTE.creamDark);
  px(ctx, 22, 168, 538, 54, PALETTE.teal);
  // Subtle vertical panel lines & cream pinstripe
  px(ctx, 22, 174, 538, 3, PALETTE.cream);
  px(ctx, 22, 214, 538, 8, PALETTE.tealDark);
  for (let wx = 60; wx < 560; wx += 44) {
    px(ctx, wx, 179, 1, 34, PALETTE.tealDark);
  }

  // 5. Walkable angled rubber aisle floor (y: 222..294)
  px(ctx, 0, 222, 582, 4, PALETTE.ink);
  px(ctx, 0, 226, 584, 68, '#464952');
  // Subtle floor ribs running in perspective across the aisle
  for (let fy = 230; fy < 292; fy += 8) {
    px(ctx, 0, fy, 584, 2, fy % 16 === 0 ? '#50535e' : '#3d4048');
  }
  // Diagonal deck slats for subtle depth/angled motion cues
  for (let fx = -20; fx < 590; fx += 44) {
    pxLine(ctx, fx, 226, fx - 14, 294, '#363840', 1);
  }
  // Yellow safety line near front exit door
  px(ctx, 548, 226, 6, 68, PALETTE.ink);
  px(ctx, 549, 226, 4, 68, PALETTE.ochreLight);
  for (let sy = 230; sy < 292; sy += 10) {
    px(ctx, 549, sy, 4, 4, PALETTE.ink);
  }

  // Floor mounting discs for the 3 vertical brass poles
  for (const poleX of BUS_POLES_X) {
    pxEllipse(ctx, poleX, 234, 8, 3, PALETTE.ink);
    pxEllipse(ctx, poleX, 234, 6, 2, PALETTE.ochre);
  }

  // 6. Overhead chrome/brass handrail bar (sits at y = 74)
  px(ctx, 26, 73, 550, 5, PALETTE.ink);
  px(ctx, 26, 74, 550, 3, PALETTE.ochre);
  px(ctx, 26, 74, 550, 1, PALETTE.ochreLight);

  // 7. Foreground cutaway bus skirt (y: 294..360)
  px(ctx, 0, 292, GAME_WIDTH, 5, PALETTE.ink);
  px(ctx, 0, 297, GAME_WIDTH, 14, PALETTE.cream);
  px(ctx, 0, 311, GAME_WIDTH, 4, PALETTE.ink);
  px(ctx, 0, 315, GAME_WIDTH, 32, PALETTE.teal);
  px(ctx, 0, 320, GAME_WIDTH, 4, PALETTE.creamDark);
  px(ctx, 0, 347, GAME_WIDTH, 13, PALETTE.tealDeep);
  // Decorative side rivets & wheel arch hints
  for (let rx = 32; rx < GAME_WIDTH; rx += 64) {
    px(ctx, rx, 303, 2, 2, PALETTE.creamDeep);
  }
  pxEllipse(ctx, 132, 358, 36, 22, PALETTE.ink);
  pxEllipse(ctx, 502, 358, 36, 22, PALETTE.ink);

  return canvas;
}

/** Single cushioned angled bus seat sprite (58×48, bottom-center anchored) */
export function buildSeatCanvas(isHighlighted = false): HTMLCanvasElement {
  const { canvas, ctx } = makeCanvas(58, 48);
  const fabric = isHighlighted ? '#52b09a' : PALETTE.coral;
  const fabricLight = isHighlighted ? '#87d4c2' : PALETTE.coralLight;
  const fabricDark = isHighlighted ? '#2d7d7d' : PALETTE.coralDark;

  // Under-seat soft shadow
  pxEllipse(ctx, 29, 44, 24, 4, 'rgba(20,16,12,0.38)');

  // Steel seat legs
  px(ctx, 14, 34, 4, 10, PALETTE.ink);
  px(ctx, 15, 34, 2, 9, PALETTE.creamDark);
  px(ctx, 40, 34, 4, 10, PALETTE.ink);
  px(ctx, 41, 34, 2, 9, PALETTE.creamDark);

  // Backrest (angled slightly toward the left so seat faces right/forward!)
  poly(
    ctx,
    [
      { x: 9, y: 6 },
      { x: 23, y: 6 },
      { x: 26, y: 31 },
      { x: 12, y: 31 }
    ],
    PALETTE.ink
  );
  poly(
    ctx,
    [
      { x: 11, y: 8 },
      { x: 21, y: 8 },
      { x: 24, y: 29 },
      { x: 14, y: 29 }
    ],
    fabric
  );
  // Subtle highlight edge on backrest
  pxLine(ctx, 12, 9, 14, 27, fabricLight, 2);
  // Cream antimacassar headrest cloth
  px(ctx, 11, 7, 11, 7, PALETTE.cream);
  px(ctx, 11, 13, 11, 1, PALETTE.creamDark);

  // Cushioned bottom bench facing right
  px(ctx, 14, 26, 36, 11, PALETTE.ink);
  px(ctx, 16, 28, 32, 6, fabric);
  px(ctx, 16, 28, 32, 2, fabricLight);
  px(ctx, 16, 34, 32, 2, fabricDark);

  // Armrest bar
  px(ctx, 22, 21, 22, 4, PALETTE.ink);
  px(ctx, 23, 22, 20, 2, PALETTE.creamDark);

  // Small sparkle badge when seat is freshly freed!
  if (isHighlighted) {
    px(ctx, 29, 2, 2, 6, '#fff0b8');
    px(ctx, 27, 4, 6, 2, '#fff0b8');
  }

  return canvas;
}

/** Vertical brass/ochre grab pole sprite (12×170, anchored at bottom center) */
export function buildPoleCanvas(glowing = false): HTMLCanvasElement {
  const { canvas, ctx } = makeCanvas(12, 170);
  const body = glowing ? '#ffe08a' : PALETTE.ochre;
  const hi = glowing ? '#fff9d6' : PALETTE.ochreLight;
  const shade = glowing ? '#d99b26' : PALETTE.ochreDark;

  // Pole shaft
  px(ctx, 3, 4, 6, 160, PALETTE.ink);
  px(ctx, 4, 4, 4, 160, body);
  px(ctx, 4, 4, 1, 160, hi);
  px(ctx, 7, 4, 1, 160, shade);

  // Top & bottom collars
  px(ctx, 1, 2, 10, 6, PALETTE.ink);
  px(ctx, 2, 3, 8, 4, shade);
  px(ctx, 1, 162, 10, 6, PALETTE.ink);
  px(ctx, 2, 163, 8, 4, shade);
  return canvas;
}

/** Hanging yellow hand strap sprite (14×32, anchored at top center to sway cleanly) */
export function buildHandStrapCanvas(): HTMLCanvasElement {
  const { canvas, ctx } = makeCanvas(14, 32);
  // Leather loop strap
  px(ctx, 5, 0, 4, 15, PALETTE.ink);
  px(ctx, 6, 1, 2, 13, PALETTE.creamDark);
  // Triangular yellow grip handle
  poly(
    ctx,
    [
      { x: 7, y: 13 },
      { x: 1, y: 29 },
      { x: 13, y: 29 }
    ],
    PALETTE.ink
  );
  poly(
    ctx,
    [
      { x: 7, y: 16 },
      { x: 3, y: 27 },
      { x: 11, y: 27 }
    ],
    PALETTE.ochreLight
  );
  // Hollow center cutout
  poly(
    ctx,
    [
      { x: 7, y: 19 },
      { x: 5, y: 25 },
      { x: 9, y: 25 }
    ],
    '#d9c6a3'
  );
  return canvas;
}
