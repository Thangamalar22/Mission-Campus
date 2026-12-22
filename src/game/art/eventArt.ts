import { GAME_HEIGHT } from './iso';
import { PALETTE } from './palette';
import { makeCanvas, poly, px, pxEllipse, tileHash } from './pixelUtils';
import type { WeatherConfig } from '../types';

export const EVENT_WALK_BOUNDS = {
  xMin: 34,
  xMax: 1020,
  yMin: 214,
  yMax: 284
};

/** Full 1060×360 pixel-art town avenue for the Unexpected Event stage. */
export function buildEventStreetCanvas(
  streetWidth: number,
  weather: WeatherConfig,
  destShort: string
): HTMLCanvasElement {
  const { canvas, ctx } = makeCanvas(streetWidth, GAME_HEIGHT);

  // 1. Sky gradient matching weather
  const skyTop =
    weather.skyTint === 'stormy'
      ? '#3d4f5e'
      : weather.skyTint === 'overcast'
        ? '#6c8a99'
        : '#7cb8d1';
  const skyMid =
    weather.skyTint === 'stormy'
      ? '#5b6f7e'
      : weather.skyTint === 'overcast'
        ? '#96b3bf'
        : '#b4dde8';
  const skyBot =
    weather.skyTint === 'stormy'
      ? '#7c8d99'
      : weather.skyTint === 'overcast'
        ? '#cbd6d2'
        : '#f2e8cf';

  px(ctx, 0, 0, streetWidth, 34, skyTop);
  px(ctx, 0, 34, streetWidth, 34, skyMid);
  px(ctx, 0, 68, streetWidth, 42, skyBot);

  if (weather.skyTint === 'sunny') {
    pxEllipse(ctx, 240, 32, 16, 16, '#fff0b8');
    pxEllipse(ctx, 240, 32, 11, 11, '#ffd87e');
  }

  // Fluffy pixel clouds
  const cloudCol = weather.skyTint === 'stormy' ? '#516270' : '#f7f1e3';
  for (let cx = 40; cx < streetWidth; cx += 155) {
    const cy = 18 + (Math.floor(cx / 155) % 3) * 10;
    px(ctx, cx, cy, 44, 7, cloudCol);
    px(ctx, cx + 8, cy - 6, 26, 6, cloudCol);
  }

  // 2. Cozy storefronts & townhouses along the far edge (y: 66..148)
  const themes = [
    { wall: '#c78c73', trim: '#9e624d', awning: PALETTE.teal, roof: PALETTE.slateRoof },
    { wall: '#e6d3ad', trim: '#b89f72', awning: PALETTE.coral, roof: PALETTE.tileRoof },
    { wall: '#a9b89c', trim: '#788c6c', awning: PALETTE.ochre, roof: PALETTE.slateRoofDark },
    { wall: '#d6a58e', trim: '#9c6c58', awning: PALETTE.tealDark, roof: PALETTE.tileRoofDark },
    { wall: '#dec6a0', trim: '#ad946e', awning: PALETTE.roseBrick, roof: PALETTE.slateRoof }
  ];

  let bx = 8;
  let bi = 0;
  while (bx < streetWidth - 20) {
    if (bi % 4 === 2) {
      // Town tree gap
      px(ctx, bx + 16, 118, 6, 32, PALETTE.trunk);
      px(ctx, bx + 18, 118, 2, 32, PALETTE.trunkDark);
      pxEllipse(ctx, bx + 19, 108, 20, 17, PALETTE.leafDeep);
      pxEllipse(ctx, bx + 17, 105, 17, 14, PALETTE.leafMid);
      pxEllipse(ctx, bx + 13, 100, 9, 8, PALETTE.leafHighlight);
      bx += 46;
      bi++;
      continue;
    }

    const th = themes[bi % themes.length];
    const bw = 72 + Math.floor(tileHash(bi, 5, 29) * 28);
    const bh = 62 + Math.floor(tileHash(bi, 7, 29) * 18);
    const topY = 148 - bh;

    px(ctx, bx, topY, bw, bh, PALETTE.ink);
    px(ctx, bx + 1, topY + 1, bw - 2, bh - 1, th.wall);
    px(ctx, bx - 2, topY - 6, bw + 4, 8, PALETTE.ink);
    px(ctx, bx, topY - 4, bw, 5, th.roof);
    px(ctx, bx, topY + 4, bw, 2, th.trim);

    // Upper windows
    const wc = bw > 82 ? 3 : 2;
    const wg = Math.floor((bw - wc * 14) / (wc + 1));
    for (let wi = 0; wi < wc; wi++) {
      const wx = bx + wg + wi * (14 + wg);
      px(ctx, wx, topY + 12, 14, 16, PALETTE.ink);
      const lit = weather.rainIntensity > 0.2 || tileHash(bi, wi, 11) > 0.4;
      px(ctx, wx + 1, topY + 13, 12, 14, lit ? PALETTE.windowWarm : PALETTE.glassMid);
      px(ctx, wx + 1, topY + 13, 5, 6, lit ? PALETTE.windowGlow : PALETTE.glassLight);
      px(ctx, wx + 6, topY + 13, 1, 14, PALETTE.ink);
    }

    // Striped shop awning + glass door
    px(ctx, bx + 4, 122, bw - 8, 8, PALETTE.ink);
    for (let sx = 0; sx < bw - 10; sx += 8) {
      px(ctx, bx + 5 + sx, 123, Math.min(8, bw - 10 - sx), 6, (sx / 8) % 2 === 0 ? th.awning : PALETTE.cream);
    }
    px(ctx, bx + 6, 130, bw - 12, 18, PALETTE.ink);
    px(ctx, bx + 7, 131, bw - 14, 16, weather.rainIntensity > 0.2 ? PALETTE.windowWarm : PALETTE.glassDark);
    px(ctx, bx + 9, 133, 10, 5, PALETTE.windowGlow);

    bx += bw + 10;
    bi++;
  }

  // Far narrow pavement strip behind road
  px(ctx, 0, 148, streetWidth, 10, PALETTE.cobbleC);
  px(ctx, 0, 156, streetWidth, 3, PALETTE.curbSide);

  // 3. Upper roadway lane (y: 159..208) where stopped bus, jam & replacement bus sit
  px(ctx, 0, 159, streetWidth, 49, PALETTE.roadB);
  px(ctx, 0, 159, streetWidth, 5, PALETTE.roadC);
  for (let rx = 10; rx < streetWidth; rx += 54) {
    px(ctx, rx, 184, 28, 3, PALETTE.roadLine);
  }
  // Subtle rain puddles on the asphalt
  if (weather.rainIntensity > 0.2) {
    for (let px0 = 24; px0 < streetWidth; px0 += 120) {
      pxEllipse(ctx, px0, 198, 22, 5, PALETTE.puddleDeep);
      pxEllipse(ctx, px0 - 3, 197, 13, 2, PALETTE.puddleMid);
    }
  }

  // 4. Curbstone separating upper road from playable sidewalk
  px(ctx, 0, 206, streetWidth, 3, PALETTE.ink);
  px(ctx, 0, 209, streetWidth, 6, PALETTE.curbTop);
  px(ctx, 0, 214, streetWidth, 3, PALETTE.curbSide);

  // 5. Playable cobbled sidewalk + lower street edge (y: 217..292)
  px(ctx, 0, 217, streetWidth, 75, PALETTE.cobbleB);
  for (let row = 0; row < 5; row++) {
    const ry = 217 + row * 15;
    px(ctx, 0, ry, streetWidth, 1, PALETTE.cobbleLine);
    const offset = row % 2 === 0 ? 0 : 12;
    for (let col = offset; col < streetWidth; col += 24) {
      const h = tileHash(col, row, 41);
      const tone = h < 0.3 ? PALETTE.cobbleA : h < 0.65 ? PALETTE.cobbleB : h < 0.88 ? PALETTE.cobbleD : PALETTE.cobbleC;
      px(ctx, col + 1, ry + 1, 22, 13, tone);
      px(ctx, col, ry + 1, 1, 14, PALETTE.cobbleLine);
    }
  }

  // Painted directional pavement arrows toward the On Foot path (subtle world affordance, no popup!)
  px(ctx, 376, 248, 28, 4, PALETTE.cream);
  poly(
    ctx,
    [
      { x: 400, y: 242 },
      { x: 414, y: 250 },
      { x: 400, y: 258 }
    ],
    PALETTE.cream,
    PALETTE.ink
  );
  ctx.font = 'bold 8px "Courier New", monospace';
  ctx.fillStyle = PALETTE.inkSoft;
  ctx.textAlign = 'center';
  ctx.fillText(`ON FOOT → ${destShort}`, 454, 290);

  // Crosswalk stripes marking the transition into the On Foot dash zone
  for (let cy = 222; cy < 286; cy += 14) {
    px(ctx, 356, cy, 16, 8, PALETTE.cream);
    px(ctx, 356, cy + 7, 16, 1, PALETTE.cobbleLine);
  }

  // Vintage street lamps evenly spaced along curb
  for (let lx = 58; lx < streetWidth; lx += 160) {
    px(ctx, lx, 128, 4, 82, PALETTE.ink);
    px(ctx, lx + 1, 129, 2, 80, '#4f4a45');
    px(ctx, lx - 5, 118, 14, 12, PALETTE.ink);
    px(ctx, lx - 3, 120, 10, 8, weather.rainIntensity > 0.15 ? PALETTE.windowGlow : PALETTE.cream);
    px(ctx, lx - 6, 116, 16, 3, PALETTE.ink);
  }

  // 6. Foreground street gutter & dark bottom border (y: 292..360)
  px(ctx, 0, 292, streetWidth, 5, PALETTE.ink);
  px(ctx, 0, 297, streetWidth, 8, PALETTE.curbSide);
  px(ctx, 0, 305, streetWidth, 55, PALETTE.roadC);
  for (let lx = 20; lx < streetWidth; lx += 64) {
    px(ctx, lx, 330, 32, 3, PALETTE.roadYellow);
  }

  return canvas;
}

/** Side-view cream-and-teal town bus (166×78) with optional popped engine hood for Breakdown! */
export function buildSideBusCanvas(
  routeCode: string,
  accentColor: string = PALETTE.teal,
  hoodOpen = false,
  headlightsOn = true
): HTMLCanvasElement {
  const { canvas, ctx } = makeCanvas(172, 82);

  // Ground shadow
  pxEllipse(ctx, 84, 74, 76, 6, 'rgba(22,18,14,0.42)');

  // Main body shell
  px(ctx, 8, 12, 148, 56, PALETTE.ink);
  px(ctx, 10, 14, 144, 52, PALETTE.cream);
  // Curved roof cap
  px(ctx, 14, 8, 136, 6, PALETTE.ink);
  px(ctx, 16, 10, 132, 4, '#fff8e8');
  // Teal lower skirt
  px(ctx, 10, 42, 144, 24, accentColor);
  px(ctx, 10, 42, 144, 3, PALETTE.tealLight);
  px(ctx, 10, 62, 144, 4, PALETTE.tealDark);
  // Decorative ochre stripe
  px(ctx, 10, 38, 144, 4, PALETTE.ochre);

  // Side windows
  for (let i = 0; i < 4; i++) {
    const wx = 18 + i * 26;
    px(ctx, wx, 20, 20, 16, PALETTE.ink);
    px(ctx, wx + 1, 21, 18, 14, PALETTE.glassMid);
    px(ctx, wx + 1, 21, 7, 6, PALETTE.glassLight);
  }

  // Front folding door (right-side passenger door!)
  px(ctx, 126, 22, 16, 42, PALETTE.ink);
  px(ctx, 128, 24, 12, 38, '#2d241e');
  px(ctx, 129, 25, 4, 22, PALETTE.windowWarm);
  px(ctx, 135, 25, 4, 22, PALETTE.windowWarm);

  // Front windshield
  px(ctx, 144, 20, 10, 18, PALETTE.ink);
  px(ctx, 145, 21, 8, 16, PALETTE.glassLight);

  // Popped hood panel when broken down!
  if (hoodOpen) {
    poly(
      ctx,
      [
        { x: 148, y: 40 },
        { x: 168, y: 26 },
        { x: 168, y: 31 },
        { x: 151, y: 44 }
      ],
      PALETTE.ink
    );
    poly(
      ctx,
      [
        { x: 150, y: 40 },
        { x: 165, y: 29 },
        { x: 165, y: 32 },
        { x: 151, y: 42 }
      ],
      PALETTE.cream
    );
    // Dark open engine bay
    px(ctx, 148, 42, 10, 14, PALETTE.ink);
    px(ctx, 150, 44, 6, 10, '#3e3a38');
    px(ctx, 151, 46, 4, 3, PALETTE.coral);
  }

  // Route placard above front door
  px(ctx, 16, 11, 38, 9, PALETTE.ink);
  px(ctx, 17, 12, 36, 7, PALETTE.tealDark);
  ctx.font = 'bold 7px "Courier New", monospace';
  ctx.fillStyle = PALETTE.cream;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(routeCode, 35, 16);

  // Headlight glow
  if (headlightsOn) {
    px(ctx, 153, 52, 5, 6, '#fff0b8');
  }
  // Hazard tail light
  px(ctx, 6, 52, 4, 5, PALETTE.coral);

  // Wheels
  [36, 110].forEach((wx) => {
    pxEllipse(ctx, wx, 68, 12, 11, PALETTE.ink);
    pxEllipse(ctx, wx, 68, 7, 6, '#6e727a');
    pxEllipse(ctx, wx, 68, 3, 3, PALETTE.creamDark);
  });

  return canvas;
}

/** Iconic green-and-yellow pixel auto-rickshaw (64×48) */
export function buildAutoRickshawCanvas(): HTMLCanvasElement {
  const { canvas, ctx } = makeCanvas(64, 48);

  pxEllipse(ctx, 32, 42, 26, 4, 'rgba(20,16,12,0.4)');

  // Black/cream canvas canopy roof
  px(ctx, 8, 6, 40, 12, PALETTE.ink);
  px(ctx, 10, 8, 36, 9, '#2f3238');
  px(ctx, 10, 8, 36, 3, '#4e525c');

  // Side cab opening
  px(ctx, 10, 17, 36, 14, PALETTE.ink);
  px(ctx, 12, 18, 22, 12, '#24201c');
  // Yellow/ochre upper belt
  px(ctx, 8, 28, 46, 10, PALETTE.ink);
  px(ctx, 10, 29, 42, 4, PALETTE.ochreLight);
  // Signature auto green lower body
  px(ctx, 10, 33, 42, 6, '#2f7d4d');
  px(ctx, 44, 20, 8, 10, PALETTE.glassLight);
  // Front nose shield + headlight
  px(ctx, 50, 27, 8, 11, PALETTE.ink);
  px(ctx, 51, 28, 6, 9, PALETTE.ochreLight);
  px(ctx, 56, 31, 4, 4, '#fff0b8');

  // Wheels
  [18, 48].forEach((wx) => {
    pxEllipse(ctx, wx, 40, 6, 6, PALETTE.ink);
    pxEllipse(ctx, wx, 40, 3, 3, PALETTE.creamDark);
  });

  return canvas;
}

/** Auto stand fare placard signpost (66×54) */
export function buildAutoStandSignCanvas(fare: number): HTMLCanvasElement {
  const { canvas, ctx } = makeCanvas(66, 54);
  px(ctx, 31, 20, 4, 34, PALETTE.ink);
  px(ctx, 32, 20, 2, 33, PALETTE.creamDark);

  px(ctx, 6, 2, 54, 22, PALETTE.ink);
  px(ctx, 8, 4, 50, 18, PALETTE.ochre);
  px(ctx, 8, 4, 50, 2, PALETTE.ochreLight);

  ctx.font = 'bold 8px "Courier New", monospace';
  ctx.fillStyle = PALETTE.ink;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('AUTO STAND', 33, 10);
  ctx.fillStyle = '#1e5858';
  ctx.fillText(`FARE $${fare}`, 33, 18);
  return canvas;
}

/** Cute pixel car or delivery van (62×34) */
export function buildPixelCarCanvas(color: string, isVan = false): HTMLCanvasElement {
  const { canvas, ctx } = makeCanvas(64, 36);
  pxEllipse(ctx, 32, 31, 26, 4, 'rgba(20,16,12,0.36)');

  if (isVan) {
    px(ctx, 4, 6, 54, 22, PALETTE.ink);
    px(ctx, 6, 8, 50, 18, color);
    px(ctx, 40, 10, 14, 10, PALETTE.glassLight);
    px(ctx, 6, 20, 50, 4, PALETTE.cream);
  } else {
    px(ctx, 14, 6, 30, 12, PALETTE.ink);
    px(ctx, 16, 8, 26, 8, color);
    px(ctx, 18, 9, 10, 6, PALETTE.glassLight);
    px(ctx, 30, 9, 10, 6, PALETTE.glassLight);

    px(ctx, 4, 14, 54, 14, PALETTE.ink);
    px(ctx, 6, 16, 50, 10, color);
    px(ctx, 6, 22, 50, 4, 'rgba(0,0,0,0.2)');
  }

  // Brake light (left) & headlight (right)
  px(ctx, 4, 19, 3, 4, '#ff6e59');
  px(ctx, 56, 19, 3, 4, '#fff0b8');

  [16, 46].forEach((wx) => {
    pxEllipse(ctx, wx, 29, 6, 6, PALETTE.ink);
    pxEllipse(ctx, wx, 29, 3, 3, PALETTE.creamDark);
  });
  return canvas;
}

/** Road-work striped barricade (34×26) */
export function buildBarrierCanvas(): HTMLCanvasElement {
  const { canvas, ctx } = makeCanvas(34, 28);
  pxEllipse(ctx, 17, 25, 14, 3, 'rgba(20,16,12,0.34)');
  // A-frame legs
  px(ctx, 5, 12, 4, 14, PALETTE.ink);
  px(ctx, 25, 12, 4, 14, PALETTE.ink);
  // Striped plank
  px(ctx, 2, 6, 30, 10, PALETTE.ink);
  for (let sx = 0; sx < 28; sx += 7) {
    px(ctx, 3 + sx, 7, Math.min(7, 28 - sx), 8, (sx / 7) % 2 === 0 ? PALETTE.coral : PALETTE.cream);
  }
  // Flashing amber warning cap
  px(ctx, 14, 2, 6, 5, PALETTE.ink);
  px(ctx, 15, 3, 4, 3, PALETTE.ochreLight);
  return canvas;
}

/** Diversion detour signboard (56×44) */
export function buildDiversionSignCanvas(): HTMLCanvasElement {
  const { canvas, ctx } = makeCanvas(56, 44);
  px(ctx, 12, 22, 4, 20, PALETTE.ink);
  px(ctx, 40, 22, 4, 20, PALETTE.ink);
  px(ctx, 4, 4, 48, 22, PALETTE.ink);
  px(ctx, 6, 6, 44, 18, PALETTE.ochreLight);
  ctx.font = 'bold 8px "Courier New", monospace';
  ctx.fillStyle = PALETTE.ink;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('DIVERTED', 28, 12);
  ctx.fillStyle = PALETTE.coralDark;
  ctx.fillText('DETOUR', 28, 20);
  return canvas;
}

/** Destination corner finish arch/signpost at the end of the On Foot dash (72×82) */
export function buildFootFinishSignCanvas(destShort: string): HTMLCanvasElement {
  const { canvas, ctx } = makeCanvas(76, 86);
  px(ctx, 12, 16, 6, 68, PALETTE.ink);
  px(ctx, 13, 17, 4, 66, PALETTE.tealDark);
  px(ctx, 60, 16, 6, 68, PALETTE.ink);
  px(ctx, 61, 17, 4, 66, PALETTE.tealDark);

  px(ctx, 4, 6, 68, 22, PALETTE.ink);
  px(ctx, 6, 8, 64, 18, PALETTE.teal);
  px(ctx, 6, 8, 64, 2, PALETTE.tealLight);
  ctx.font = 'bold 9px "Courier New", monospace';
  ctx.fillStyle = PALETTE.cream;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(`★ ${destShort}`, 38, 17);
  return canvas;
}
