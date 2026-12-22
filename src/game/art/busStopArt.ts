import {
  GAME_HEIGHT,
  GAME_WIDTH,
  isoToScreen,
  isoToScreenFloat
} from './iso';
import { PALETTE } from './palette';
import {
  isoBox,
  isoFaceU,
  isoFaceV,
  isoQuad,
  makeCanvas,
  poly,
  px,
  pxEllipse,
  pxLine,
  tileHash
} from './pixelUtils';
import type { WeatherConfig } from '../types';

export interface ShopSpec {
  u0: number;
  u1: number;
  vFront: number;
  vBack: number;
  height: number;
  roofHeight: number;
  wallColor: string;
  wallSide: string;
  trimColor: string;
  roofColor: string;
  roofDark: string;
  awningA: string;
  awningB: string;
  signText: string;
  signBg: string;
  hasChimney?: boolean;
  hasFlowers?: boolean;
  hasCrates?: boolean;
}

const SHOPS: ShopSpec[] = [
  {
    u0: -252,
    u1: -144,
    vFront: -20,
    vBack: -96,
    height: 78,
    roofHeight: 20,
    wallColor: '#eadbc0',
    wallSide: '#cab694',
    trimColor: '#6f4e37',
    roofColor: PALETTE.tileRoof,
    roofDark: PALETTE.tileRoofDark,
    awningA: PALETTE.coral,
    awningB: PALETTE.cream,
    signText: 'BAKERY',
    signBg: PALETTE.coralDark,
    hasChimney: true,
    hasFlowers: true
  },
  {
    u0: -144,
    u1: -36,
    vFront: -20,
    vBack: -96,
    height: 86,
    roofHeight: 22,
    wallColor: '#9eb398',
    wallSide: '#778d73',
    trimColor: '#3b4a3a',
    roofColor: PALETTE.slateRoof,
    roofDark: PALETTE.slateRoofDark,
    awningA: PALETTE.teal,
    awningB: PALETTE.cream,
    signText: 'BOOKS',
    signBg: PALETTE.tealDeep
  },
  {
    u0: -36,
    u1: 76,
    vFront: -20,
    vBack: -96,
    height: 74,
    roofHeight: 18,
    wallColor: '#e8c98e',
    wallSide: '#c2a063',
    trimColor: '#5c4129',
    roofColor: '#9c523b',
    roofDark: '#6e3625',
    awningA: '#d48d2a',
    awningB: PALETTE.cream,
    signText: 'FLORIST',
    signBg: '#4d6646',
    hasFlowers: true
  },
  {
    u0: 76,
    u1: 190,
    vFront: -20,
    vBack: -96,
    height: 82,
    roofHeight: 22,
    wallColor: '#c97d67',
    wallSide: '#9c5c4a',
    trimColor: '#2d4745',
    roofColor: '#4c5966',
    roofDark: '#343e47',
    awningA: PALETTE.tealDark,
    awningB: PALETTE.cream,
    signText: 'MARKET',
    signBg: PALETTE.ink,
    hasChimney: true,
    hasCrates: true
  }
];

function drawSky(ctx: CanvasRenderingContext2D, weather: WeatherConfig): void {
  const skySets = {
    sunny: ['#7db3c7', '#9ecbd4', '#cbe1cf', '#f0e7cb'],
    overcast: ['#677c8a', '#8197a3', '#a2b2b8', '#c8cfc8'],
    stormy: ['#42525e', '#526573', '#687d8a', '#85969e']
  };
  const bands = skySets[weather.skyTint];
  const bandH = Math.ceil(GAME_HEIGHT / bands.length);
  bands.forEach((col, i) => {
    px(ctx, 0, i * bandH, GAME_WIDTH, bandH + 1, col);
  });

  // Soft pixel dither between sky bands
  for (let i = 0; i < bands.length - 1; i++) {
    const y = (i + 1) * bandH;
    for (let x = 0; x < GAME_WIDTH; x += 2) {
      if ((x + y) % 4 === 0) px(ctx, x, y - 1, 2, 1, bands[i + 1]);
      if ((x + y) % 4 === 2) px(ctx, x, y, 2, 1, bands[i]);
    }
  }

  // Cozy pixel clouds drifting near upper-right edge
  const cloudCol = weather.skyTint === 'sunny' ? '#fff7e6' : '#c7d3d9';
  const cloudShade = weather.skyTint === 'sunny' ? '#dce7df' : '#96a8b3';
  const drawCloud = (cx: number, cy: number, w: number) => {
    pxEllipse(ctx, cx, cy, w, 9, cloudShade);
    pxEllipse(ctx, cx, cy - 2, w - 2, 8, cloudCol);
    pxEllipse(ctx, cx - w * 0.45, cy, w * 0.55, 6, cloudCol);
    pxEllipse(ctx, cx + w * 0.42, cy + 1, w * 0.5, 6, cloudCol);
  };
  drawCloud(520, 38, 36);
  drawCloud(605, 64, 28);
  drawCloud(110, 26, 30);
}

/** Draw the full cobbled sidewalk, curb, road lane, crosswalk, and far park strip. */
export function buildGroundCanvas(weather: WeatherConfig): HTMLCanvasElement {
  const { canvas, ctx } = makeCanvas(GAME_WIDTH, GAME_HEIGHT);

  drawSky(ctx, weather);

  const isWet = weather.rainIntensity > 0.1;

  // 1. Far park strip grass (v = 158..285)
  isoQuad(ctx, -360, 158, 360, 310, -6, PALETTE.grassA);
  // Subtle lawn pixel blades & wildflowers
  for (let u = -280; u < 280; u += 12) {
    for (let v = 166; v < 260; v += 12) {
      const h = tileHash(u, v, 5);
      const p = isoToScreen(u, v, -6);
      if (p.x < -10 || p.x > GAME_WIDTH + 10 || p.y < -10 || p.y > GAME_HEIGHT + 10) continue;
      if (h > 0.55) px(ctx, p.x, p.y, 4, 2, PALETTE.grassB);
      if (h > 0.88) px(ctx, p.x + 2, p.y - 1, 2, 2, '#f5e278');
      else if (h < 0.08) px(ctx, p.x + 1, p.y - 1, 2, 2, '#fff5e6');
    }
  }

  // Far curbstone edge
  isoFaceV(ctx, -360, 360, 158, -6, 0, PALETTE.curbSide);
  isoQuad(ctx, -360, 158, 360, 166, -1, PALETTE.curbTop, PALETTE.curbShade);

  // 2. Main asphalt road surface (v = 56..158)
  isoQuad(ctx, -360, 56, 360, 158, -6, isWet ? '#424854' : PALETTE.roadA);
  // Wet sheen streaks / subtle asphalt grain
  for (let u = -300; u < 300; u += 8) {
    for (let v = 64; v < 152; v += 8) {
      const h = tileHash(u, v, 21);
      const p = isoToScreen(u, v, -6);
      if (p.x < -4 || p.x > GAME_WIDTH + 4 || p.y < -4 || p.y > GAME_HEIGHT + 4) continue;
      if (h > 0.65) px(ctx, p.x, p.y, 2, 1, isWet ? '#535c6b' : PALETTE.roadB);
      else if (h < 0.16) px(ctx, p.x, p.y, 2, 1, isWet ? '#363b45' : PALETTE.roadC);
    }
  }

  // Gutter shadow next to curb
  isoQuad(ctx, -360, 56, 360, 64, -6, isWet ? '#2f3540' : '#3d4047');

  // Storm drain grate near the curb
  isoQuad(ctx, -98, 58, -78, 66, -6, '#282c33', '#1c1f24');
  for (let gu = -95; gu <= -81; gu += 4) {
    const a = isoToScreen(gu, 59, -6);
    const b = isoToScreen(gu, 65, -6);
    pxLine(ctx, a.x, a.y, b.x, b.y, '#5a606b');
  }

  // Dashed white lane centerline along v = 112
  for (let u = -300; u < 300; u += 46) {
    if (u > -195 && u < -115) continue; // leave gap for crosswalk
    isoQuad(ctx, u, 118, u + 24, 122, -6, PALETTE.roadLine);
  }

  // Painted yellow bus stop bay box in front of shelter (u: -64..74, v: 64..116)
  const bayOutline = [
    isoToScreenFloat(-64, 62, -6),
    isoToScreenFloat(74, 62, -6),
    isoToScreenFloat(74, 112, -6),
    isoToScreenFloat(-64, 112, -6)
  ];
  ctx.save();
  ctx.strokeStyle = 'rgba(224, 179, 76, 0.78)';
  ctx.lineWidth = 2;
  ctx.setLineDash([6, 4]);
  ctx.beginPath();
  ctx.moveTo(bayOutline[0].x, bayOutline[0].y);
  bayOutline.slice(1).forEach((p) => ctx.lineTo(p.x, p.y));
  ctx.closePath();
  ctx.stroke();
  ctx.restore();

  // Isometric "BUS STOP" lettering painted on the bay
  ctx.save();
  const busTxt = isoToScreen(-20, 96, -6);
  ctx.translate(busTxt.x, busTxt.y);
  ctx.transform(1, -0.5, 0.85, 0.42, 0, 0);
  ctx.fillStyle = 'rgba(232, 222, 197, 0.65)';
  ctx.font = 'bold 12px "Courier New", monospace';
  ctx.fillText('BUS STOP', 0, 0);
  ctx.restore();

  // White zebra crosswalk (u: -182..-126)
  for (let v = 64; v <= 146; v += 14) {
    isoQuad(ctx, -182, v, -130, v + 8, -6, '#dfd6bf');
  }

  // 3. Raised cobbled sidewalk base (v = -24..56)
  isoQuad(ctx, -360, -24, 360, 56, 0, PALETTE.cobbleB);

  // Individual isometric cobblestone pavers (crisp running-bond grid!)
  const tileU = 14;
  const tileV = 10;
  for (let row = -3; row < 6; row++) {
    const v0 = row * tileV;
    const v1 = v0 + tileV;
    const stagger = (row & 1) * (tileU / 2);
    for (let u = -340; u < 340; u += tileU) {
      const uu0 = u + stagger;
      const uu1 = uu0 + tileU;
      const h = tileHash(uu0, v0, 7);
      let col: string = PALETTE.cobbleA;
      if (h < 0.25) col = PALETTE.cobbleC;
      else if (h < 0.55) col = PALETTE.cobbleB;
      else if (h > 0.84) col = PALETTE.cobbleD;
      // Slightly darken wet cobbles
      if (isWet && h > 0.4 && h < 0.6) col = '#ab9a7d';
      isoQuad(ctx, uu0 + 1, v0 + 1, uu1 - 1, v1 - 1, 0, col);
      // Tiny sunlit top bevel pixel on cobble edge
      const tl = isoToScreen(uu0 + 2, v0 + 2, 0);
      px(ctx, tl.x, tl.y, 2, 1, 'rgba(255, 248, 228, 0.35)');
    }
  }

  // Subtle shop window warm light spills onto the pavement
  [-198, -90, 22, 134].forEach((cu) => {
    isoQuad(ctx, cu - 36, -19, cu + 36, 4, 0, 'rgba(255, 218, 125, 0.16)');
  });

  // Yellow tactile curb strip right in front of the bus stop (u: -44..44, v: 47..53)
  isoQuad(ctx, -44, 48, 44, 54, 0, PALETTE.ochre, PALETTE.ochreDark);
  for (let u = -40; u <= 40; u += 6) {
    const tp = isoToScreen(u, 51, 0);
    px(ctx, tp.x, tp.y, 2, 1, PALETTE.ochreLight);
  }

  // Curbstone top edge slabs & drop face (z: -6..0)
  isoQuad(ctx, -360, 54, 360, 58, 0, PALETTE.curbTop, PALETTE.cobbleLine);
  isoFaceV(ctx, -360, 360, 58, -6, 0, PALETTE.curbSide, PALETTE.curbShade);
  // Curbstone joint ticks
  for (let u = -340; u <= 340; u += 22) {
    const cTop = isoToScreen(u, 58, 0);
    const cBot = isoToScreen(u, 58, -6);
    pxLine(ctx, cTop.x, cTop.y, cBot.x, cBot.y, PALETTE.curbShade);
  }
  // Yellow "no parking" paint along the bus bay curb
  isoFaceV(ctx, -64, 74, 58, -5, -1, PALETTE.ochre);

  // Far-side wrought-iron park fence along v = 164
  for (let u = -120; u <= 300; u += 18) {
    const bot = isoToScreen(u, 165, 0);
    const top = isoToScreen(u, 165, 22);
    pxLine(ctx, bot.x, bot.y, top.x, top.y, '#2d3338', 2);
    px(ctx, top.x - 1, top.y - 2, 4, 2, PALETTE.ochreDark);
  }
  const railA1 = isoToScreen(-120, 165, 19);
  const railA2 = isoToScreen(300, 165, 19);
  pxLine(ctx, railA1.x, railA1.y, railA2.x, railA2.y, '#2d3338', 2);
  const railB1 = isoToScreen(-120, 165, 8);
  const railB2 = isoToScreen(300, 165, 8);
  pxLine(ctx, railB1.x, railB1.y, railB2.x, railB2.y, '#2d3338', 1);

  return canvas;
}

/** Draw all four town shops with striped awnings, glowing windows, roofs, chimneys, and side courtyard. */
export function buildShopsCanvas(weather: WeatherConfig): HTMLCanvasElement {
  const { canvas, ctx } = makeCanvas(GAME_WIDTH, GAME_HEIGHT);
  const lightsStrong = weather.rainIntensity > 0.2;

  // Draw right-side garden wall/archway behind last shop (u: 190..310)
  isoBox(ctx, 190, 310, -28, -20, 0, 38, {
    top: '#c7b89c',
    frontV: '#b3a386',
    frontU: '#96876d',
    outline: PALETTE.ink
  });
  // Ivy tufts creeping along garden wall
  for (let u = 200; u < 290; u += 14) {
    const ip = isoToScreen(u, -20, 34);
    pxEllipse(ctx, ip.x, ip.y, 7, 5, PALETTE.leafDark);
    pxEllipse(ctx, ip.x - 1, ip.y - 2, 5, 4, PALETTE.leafMid);
  }

  // Draw shops strictly from back-right (+u) to front-left (-u) so nearer facades overlap cleanly
  for (let i = SHOPS.length - 1; i >= 0; i--) {
    drawShop(ctx, SHOPS[i], lightsStrong);
  }

  return canvas;
}

function drawShop(ctx: CanvasRenderingContext2D, s: ShopSpec, lightsStrong: boolean): void {
  const { u0, u1, vFront, vBack, height, roofHeight } = s;

  // Contact shadow right along base of shopfront
  isoQuad(ctx, u0, vFront, u1, vFront + 8, 0, 'rgba(30, 22, 18, 0.18)');

  // Main building box
  isoBox(ctx, u0, u1, vBack, vFront, 0, height, {
    top: s.roofDark,
    frontV: s.wallColor,
    frontU: s.wallSide,
    outline: PALETTE.ink
  });

  // Stone foundation plinth
  isoFaceV(ctx, u0, u1, vFront, 0, 8, '#8a7a68', PALETTE.ink);
  isoFaceU(ctx, u0, vBack, vFront, 0, 8, '#6e6051', PALETTE.ink);

  // Subtle brick/plaster texture flecks on front facade
  for (let u = u0 + 8; u < u1 - 8; u += 16) {
    for (let z = 14; z < height - 10; z += 14) {
      if (tileHash(u, z, 3) > 0.65) {
        const bp = isoToScreen(u, vFront, z);
        px(ctx, bp.x, bp.y, 4, 2, 'rgba(60, 40, 28, 0.12)');
      }
    }
  }

  // Decorative cornice moulding separating ground floor & upper floor
  isoFaceV(ctx, u0 - 1, u1 + 1, vFront + 1, 40, 44, s.trimColor, PALETTE.ink);
  isoFaceU(ctx, u0 - 1, vBack, vFront + 1, 40, 44, s.trimColor, PALETTE.ink);

  // Upper cornice under roofline
  isoFaceV(ctx, u0 - 2, u1 + 2, vFront + 2, height - 4, height, s.trimColor, PALETTE.ink);

  // Ground floor wooden door (right side of facade)
  const doorU0 = u1 - 30;
  const doorU1 = u1 - 10;
  isoFaceV(ctx, doorU0, doorU1, vFront, 0, 30, PALETTE.ink);
  isoFaceV(ctx, doorU0 + 2, doorU1 - 2, vFront, 1, 28, s.trimColor);
  isoFaceV(ctx, doorU0 + 5, doorU1 - 5, vFront, 15, 25, lightsStrong ? PALETTE.windowWarm : '#b5d6d9');
  // Brass doorknob
  const knob = isoToScreen(doorU0 + 4, vFront, 12);
  px(ctx, knob.x, knob.y, 2, 2, PALETTE.ochreLight);

  // Large ground-floor shop display window
  const winU0 = u0 + 12;
  const winU1 = doorU0 - 8;
  isoFaceV(ctx, winU0, winU1, vFront, 10, 32, PALETTE.ink);
  isoFaceV(
    ctx,
    winU0 + 2,
    winU1 - 2,
    vFront,
    12,
    30,
    lightsStrong ? PALETTE.windowWarm : '#8cb3ba'
  );
  // Warm interior glow bottom / reflection top
  isoFaceV(ctx, winU0 + 2, winU1 - 2, vFront, 12, 20, lightsStrong ? PALETTE.windowGlow : '#e8cb8e');
  // Window mullion divider
  const midU = Math.round((winU0 + winU1) / 2);
  const mBot = isoToScreen(midU, vFront, 11);
  const mTop = isoToScreen(midU, vFront, 31);
  pxLine(ctx, mBot.x, mBot.y, mTop.x, mTop.y, s.trimColor, 2);
  // Diagonal glass shine
  const g0 = isoToScreen(winU0 + 5, vFront, 14);
  const g1 = isoToScreen(winU0 + 14, vFront, 28);
  pxLine(ctx, g0.x, g0.y, g1.x, g1.y, 'rgba(255,255,255,0.45)');

  // 2nd-story windows (2 symmetrical windows with shutters & flower boxes)
  [u0 + 18, u0 + 62].forEach((wu) => {
    isoFaceV(ctx, wu, wu + 22, vFront, 50, 68, PALETTE.ink);
    isoFaceV(
      ctx,
      wu + 2,
      wu + 20,
      vFront,
      52,
      66,
      lightsStrong ? PALETTE.windowWarm : '#476878'
    );
    // Tiny cream curtains at top edges
    isoFaceV(ctx, wu + 2, wu + 7, vFront, 58, 66, PALETTE.creamMid);
    isoFaceV(ctx, wu + 15, wu + 20, vFront, 58, 66, PALETTE.creamMid);
    // Window crossbars
    const wb = isoToScreen(wu + 11, vFront, 52);
    const wt = isoToScreen(wu + 11, vFront, 66);
    pxLine(ctx, wb.x, wb.y, wt.x, wt.y, PALETTE.cream);
    // Flower box underneath
    isoFaceV(ctx, wu - 1, wu + 23, vFront + 2, 47, 51, '#6e4c36', PALETTE.ink);
    for (let fu = wu + 2; fu <= wu + 20; fu += 5) {
      const fp = isoToScreen(fu, vFront + 2, 52);
      px(ctx, fp.x - 1, fp.y - 2, 4, 3, PALETTE.leafMid);
      px(ctx, fp.x, fp.y - 3, 2, 2, fu % 2 === 0 ? '#f2798f' : PALETTE.ochreLight);
    }
  });

  // Hanging shop sign board above awning
  const signU0 = u0 + 24;
  const signU1 = u0 + 78;
  isoFaceV(ctx, signU0, signU1, vFront + 3, 41, 49, s.signBg, PALETTE.ink);
  ctx.save();
  const sp = isoToScreen(signU0 + 7, vFront + 3, 43);
  ctx.translate(sp.x, sp.y);
  ctx.transform(1, -0.5, 0, 1, 0, 0);
  ctx.fillStyle = PALETTE.cream;
  ctx.font = 'bold 7px "Courier New", monospace';
  ctx.fillText(s.signText, 0, 0);
  ctx.restore();

  // Signature striped scalloped awning projecting onto sidewalk!
  const awnV1 = vFront + 18;
  const awnZTop = 39;
  const awnZBot = 30;
  const stripes = 8;
  const stepU = (u1 - u0 - 8) / stripes;
  for (let i = 0; i < stripes; i++) {
    const au0 = u0 + 4 + i * stepU;
    const au1 = au0 + stepU;
    const col = i % 2 === 0 ? s.awningA : s.awningB;
    poly(
      ctx,
      [
        isoToScreenFloat(au0, vFront, awnZTop),
        isoToScreenFloat(au1, vFront, awnZTop),
        isoToScreenFloat(au1, awnV1, awnZBot),
        isoToScreenFloat(au0, awnV1, awnZBot)
      ],
      col,
      PALETTE.ink
    );
    // Scalloped front valence flap
    poly(
      ctx,
      [
        isoToScreenFloat(au0, awnV1, awnZBot),
        isoToScreenFloat(au1, awnV1, awnZBot),
        isoToScreenFloat(au1, awnV1, awnZBot - 5),
        isoToScreenFloat(au0, awnV1, awnZBot - 5)
      ],
      col,
      PALETTE.ink
    );
  }
  // Awning side triangle cap
  poly(
    ctx,
    [
      isoToScreenFloat(u0 + 4, vFront, awnZTop),
      isoToScreenFloat(u0 + 4, awnV1, awnZBot),
      isoToScreenFloat(u0 + 4, vFront, awnZBot)
    ],
    PALETTE.inkSoft
  );

  // Cute street-level props tucked against shopfront
  if (s.hasFlowers) {
    // Little wooden flower bucket display near door/window
    isoBox(ctx, winU0 - 2, winU0 + 18, vFront, vFront + 10, 0, 8, {
      top: '#416932',
      frontV: '#7d563c',
      frontU: '#5e3f2a',
      outline: PALETTE.ink
    });
    for (let fu = winU0 + 1; fu < winU0 + 17; fu += 5) {
      const fp = isoToScreen(fu, vFront + 5, 11);
      pxEllipse(ctx, fp.x, fp.y, 3, 2, fu % 2 === 0 ? '#f089a4' : '#f2c94c');
    }
  }
  if (s.hasCrates) {
    isoBox(ctx, u0 + 4, u0 + 18, vFront, vFront + 10, 0, 10, {
      top: '#c48f50',
      frontV: '#9e6f3a',
      frontU: '#785229',
      outline: PALETTE.ink
    });
    const cr = isoToScreen(u0 + 11, vFront + 5, 11);
    px(ctx, cr.x - 3, cr.y - 2, 3, 3, '#e07a5f');
    px(ctx, cr.x + 1, cr.y - 2, 3, 3, '#e8b948');
  }

  // Pitched gabled roof
  const vMid = (vBack + vFront) / 2;
  // Front-facing roof slope
  poly(
    ctx,
    [
      isoToScreenFloat(u0 - 2, vFront + 3, height),
      isoToScreenFloat(u1 + 2, vFront + 3, height),
      isoToScreenFloat(u1 + 2, vMid, height + roofHeight),
      isoToScreenFloat(u0 - 2, vMid, height + roofHeight)
    ],
    s.roofColor,
    PALETTE.ink
  );
  // Subtle shingle lines on roof slope
  for (let ru = u0 + 10; ru < u1; ru += 16) {
    const r0 = isoToScreen(ru, vFront + 2, height + 1);
    const r1 = isoToScreen(ru, vMid, height + roofHeight - 1);
    pxLine(ctx, r0.x, r0.y, r1.x, r1.y, s.roofDark);
  }
  // Gable triangle on -u side
  poly(
    ctx,
    [
      isoToScreenFloat(u0, vBack, height),
      isoToScreenFloat(u0, vFront, height),
      isoToScreenFloat(u0, vMid, height + roofHeight)
    ],
    s.wallSide,
    PALETTE.ink
  );
  // Roof ridge highlight
  const rr0 = isoToScreen(u0 - 2, vMid, height + roofHeight);
  const rr1 = isoToScreen(u1 + 2, vMid, height + roofHeight);
  pxLine(ctx, rr0.x, rr0.y, rr1.x, rr1.y, PALETTE.creamDark, 2);

  // Brick chimney
  if (s.hasChimney) {
    isoBox(ctx, u1 - 36, u1 - 20, vMid - 14, vMid - 2, height + roofHeight - 6, height + roofHeight + 14, {
      top: '#4a3d38',
      frontV: '#9e5c4a',
      frontU: '#7a4536',
      outline: PALETTE.ink
    });
  }
}

/**
 * Bus shelter BACK structure (posts, glass windbreak, wooden bench, timetable box, bin).
 * Drawn behind characters standing inside the shelter.
 */
export function buildShelterBackCanvas(): { canvas: HTMLCanvasElement; anchorX: number; anchorY: number } {
  const w = 136;
  const h = 112;
  const ax = 68;
  const ay = 78;
  const { canvas, ctx } = makeCanvas(w, h);
  const pt = (u: number, v: number, z = 0) => ({
    x: ax + (u + v),
    y: ay - u * 0.5 + v * 0.5 - z
  });

  const u0 = -38;
  const u1 = 38;
  const vBack = 6;
  const zTop = 52;

  // Soft interior shadow on cobbles under shelter
  poly(
    ctx,
    [pt(u0, vBack, 0), pt(u1, vBack, 0), pt(u1, 34, 0), pt(u0, 34, 0)],
    'rgba(24, 28, 32, 0.24)'
  );

  // Back glass panels (3 bays framed by dark teal steel)
  poly(
    ctx,
    [pt(u0, vBack, 5), pt(u1, vBack, 5), pt(u1, vBack, zTop - 2), pt(u0, vBack, zTop - 2)],
    'rgba(165, 212, 218, 0.52)',
    PALETTE.tealDeep
  );
  // Diagonal glass reflection highlights
  for (let gu = u0 + 6; gu < u1 - 12; gu += 25) {
    const g0 = pt(gu, vBack, 10);
    const g1 = pt(gu + 11, vBack, zTop - 6);
    pxLine(ctx, g0.x, g0.y, g1.x, g1.y, 'rgba(245, 252, 255, 0.45)', 2);
  }
  // Horizontal mid safety rail across glass
  const mr0 = pt(u0, vBack, 24);
  const mr1 = pt(u1, vBack, 24);
  pxLine(ctx, mr0.x, mr0.y, mr1.x, mr1.y, PALETTE.tealDark, 2);

  // Back steel corner & center posts
  [u0, -12, 14, u1].forEach((pu) => {
    const b = pt(pu, vBack, 0);
    const t = pt(pu, vBack, zTop);
    pxLine(ctx, b.x, b.y, t.x, t.y, PALETTE.tealDeep, 3);
    pxLine(ctx, b.x, b.y, t.x, t.y, PALETTE.tealLight, 1);
  });

  // Illuminated Route Timetable Case mounted on the left bay!
  poly(
    ctx,
    [pt(-33, vBack + 2, 18), pt(-15, vBack + 2, 18), pt(-15, vBack + 2, 42), pt(-33, vBack + 2, 42)],
    PALETTE.ink
  );
  poly(
    ctx,
    [pt(-31, vBack + 2, 20), pt(-17, vBack + 2, 20), pt(-17, vBack + 2, 40), pt(-31, vBack + 2, 40)],
    PALETTE.cream
  );
  // Tiny route map header & timetable lines
  poly(
    ctx,
    [pt(-31, vBack + 2, 35), pt(-17, vBack + 2, 35), pt(-17, vBack + 2, 40), pt(-31, vBack + 2, 40)],
    PALETTE.teal
  );
  for (let lz = 23; lz <= 32; lz += 3) {
    const la = pt(-29, vBack + 2, lz);
    const lb = pt(-19, vBack + 2, lz);
    pxLine(ctx, la.x, la.y, lb.x, lb.y, PALETTE.inkSoft);
  }

  // Warm wooden slat waiting bench inside shelter
  const bu0 = -8;
  const bu1 = 30;
  const bv0 = 10;
  const bv1 = 20;
  // Bench iron legs
  [bu0 + 3, bu1 - 3].forEach((lu) => {
    const lb = pt(lu, bv1, 0);
    const lt = pt(lu, bv1, 10);
    pxLine(ctx, lb.x, lb.y, lt.x, lt.y, PALETTE.ink, 2);
  });
  // Bench seat slats
  poly(
    ctx,
    [pt(bu0, bv0, 10), pt(bu1, bv0, 10), pt(bu1, bv1, 10), pt(bu0, bv1, 10)],
    '#a36e42',
    PALETTE.ink
  );
  poly(
    ctx,
    [pt(bu0, bv1, 8), pt(bu1, bv1, 8), pt(bu1, bv1, 10), pt(bu0, bv1, 10)],
    '#7a4e2c',
    PALETTE.ink
  );
  // Bench backrest slat
  poly(
    ctx,
    [pt(bu0, bv0 + 1, 14), pt(bu1, bv0 + 1, 14), pt(bu1, bv0 + 1, 20), pt(bu0, bv0 + 1, 20)],
    '#b57d4d',
    PALETTE.ink
  );

  // Small dark-teal cylindrical trash bin beside shelter right edge
  const binC = pt(u1 + 10, 14, 0);
  px(ctx, binC.x - 5, binC.y - 16, 10, 16, PALETTE.ink);
  px(ctx, binC.x - 4, binC.y - 15, 8, 14, PALETTE.tealDark);
  px(ctx, binC.x - 3, binC.y - 15, 3, 14, PALETTE.teal);
  pxEllipse(ctx, binC.x, binC.y - 16, 5, 2, PALETTE.ink);
  pxEllipse(ctx, binC.x, binC.y - 16, 4, 1.5, '#3b4a4a');

  return { canvas, anchorX: ax, anchorY: ay };
}

/**
 * Bus shelter ROOF & front support posts (drawn OVER characters standing inside!).
 */
export function buildShelterRoofCanvas(): { canvas: HTMLCanvasElement; anchorX: number; anchorY: number } {
  const w = 136;
  const h = 112;
  const ax = 68;
  const ay = 78;
  const { canvas, ctx } = makeCanvas(w, h);
  const pt = (u: number, v: number, z = 0) => ({
    x: ax + (u + v),
    y: ay - u * 0.5 + v * 0.5 - z
  });

  const u0 = -40;
  const u1 = 40;
  const v0 = 4;
  const v1 = 36;
  const zBack = 53;
  const zFront = 48;

  // Front thin steel corner posts
  [u0 + 2, u1 - 2].forEach((pu) => {
    const b = pt(pu, v1 - 2, 0);
    const t = pt(pu, v1 - 2, zFront);
    pxLine(ctx, b.x, b.y, t.x, t.y, PALETTE.tealDeep, 2);
  });

  // Curved glass/iron canopy roof
  poly(
    ctx,
    [pt(u0, v0, zBack), pt(u1, v0, zBack), pt(u1, v1, zFront), pt(u0, v1, zFront)],
    PALETTE.tealDark,
    PALETTE.ink
  );
  // Inset tinted translucent glass roof panel
  poly(
    ctx,
    [
      pt(u0 + 4, v0 + 4, zBack - 0.5),
      pt(u1 - 4, v0 + 4, zBack - 0.5),
      pt(u1 - 4, v1 - 4, zFront + 0.5),
      pt(u0 + 4, v1 - 4, zFront + 0.5)
    ],
    'rgba(186, 224, 226, 0.78)',
    PALETTE.tealDeep
  );
  // Steel roof ribs
  for (let ru = u0 + 20; ru < u1; ru += 20) {
    const ra = pt(ru, v0 + 2, zBack);
    const rb = pt(ru, v1 - 2, zFront);
    pxLine(ctx, ra.x, ra.y, rb.x, rb.y, PALETTE.tealDeep, 2);
  }
  // Cream-and-teal fascia sign strip facing the street
  poly(
    ctx,
    [pt(u0, v1, zFront - 5), pt(u1, v1, zFront - 5), pt(u1, v1, zFront), pt(u0, v1, zFront)],
    PALETTE.cream,
    PALETTE.ink
  );
  poly(
    ctx,
    [pt(u0, v1, zFront - 5), pt(u1, v1, zFront - 5), pt(u1, v1, zFront - 3), pt(u0, v1, zFront - 3)],
    PALETTE.teal
  );
  ctx.save();
  const st = pt(-26, v1, zFront - 2);
  ctx.translate(st.x, st.y);
  ctx.transform(1, -0.5, 0, 1, 0, 0);
  ctx.fillStyle = PALETTE.ink;
  ctx.font = 'bold 5px "Courier New", monospace';
  ctx.fillText('MAPLE ARCADE', 0, 0);
  ctx.restore();

  return { canvas, anchorX: ax, anchorY: ay };
}

/** Vintage bus stop pole with circular cream-and-teal bus emblem. */
export function buildBusPoleCanvas(): { canvas: HTMLCanvasElement; anchorX: number; anchorY: number } {
  const { canvas, ctx } = makeCanvas(28, 72);
  const cx = 14;
  const foot = 66;
  // Base shadow
  pxEllipse(ctx, cx, foot, 6, 3, PALETTE.shadow);
  // Iron base & post
  px(ctx, cx - 3, foot - 4, 6, 4, PALETTE.ink);
  px(ctx, cx - 1, foot - 52, 3, 49, PALETTE.tealDeep);
  px(ctx, cx, foot - 52, 1, 48, PALETTE.tealLight);
  // Circular bus emblem sign
  pxEllipse(ctx, cx, foot - 54, 9, 9, PALETTE.ink);
  pxEllipse(ctx, cx, foot - 54, 8, 8, PALETTE.cream);
  pxEllipse(ctx, cx, foot - 54, 6, 6, PALETTE.teal);
  // Mini pixel bus icon inside sign
  px(ctx, cx - 4, foot - 57, 8, 5, PALETTE.cream);
  px(ctx, cx - 3, foot - 56, 6, 2, PALETTE.tealDark);
  px(ctx, cx - 3, foot - 52, 2, 1, PALETTE.ink);
  px(ctx, cx + 1, foot - 52, 2, 1, PALETTE.ink);
  return { canvas, anchorX: cx, anchorY: foot };
}

/** Vintage wrought-iron street lamp with warm glowing glass lantern. */
export function buildLampCanvas(): { canvas: HTMLCanvasElement; anchorX: number; anchorY: number } {
  const { canvas, ctx } = makeCanvas(32, 88);
  const cx = 16;
  const foot = 80;
  pxEllipse(ctx, cx, foot, 7, 3, PALETTE.shadow);
  // Ornate pedestal
  px(ctx, cx - 4, foot - 5, 8, 5, PALETTE.ink);
  px(ctx, cx - 3, foot - 11, 6, 6, '#2b3438');
  px(ctx, cx - 1, foot - 64, 3, 54, '#242b2e');
  px(ctx, cx, foot - 64, 1, 52, '#4f5e63');
  // Crossbar arm
  px(ctx, cx - 6, foot - 64, 13, 2, PALETTE.ink);
  // Glass lantern housing
  px(ctx, cx - 5, foot - 75, 11, 11, PALETTE.ink);
  px(ctx, cx - 4, foot - 74, 9, 9, PALETTE.windowWarm);
  px(ctx, cx - 2, foot - 73, 5, 6, PALETTE.windowGlow);
  // Lantern finial roof
  px(ctx, cx - 6, foot - 77, 13, 2, PALETTE.ink);
  px(ctx, cx - 4, foot - 79, 9, 2, '#2b3438');
  px(ctx, cx - 1, foot - 82, 3, 3, PALETTE.ink);
  return { canvas, anchorX: cx, anchorY: foot };
}

/** Wooden isometric planter box overflowing with colorful flowers. */
export function buildPlanterCanvas(variant = 0): { canvas: HTMLCanvasElement; anchorX: number; anchorY: number } {
  const { canvas, ctx } = makeCanvas(40, 34);
  const cx = 20;
  const cy = 24;
  // Shadow
  pxEllipse(ctx, cx, cy + 2, 15, 7, 'rgba(30, 22, 18, 0.25)');
  // Local mini-iso box
  const pt = (u: number, v: number, z = 0) => ({ x: cx + (u + v), y: cy - u * 0.5 + v * 0.5 - z });
  poly(ctx, [pt(-10, -6, 0), pt(-10, 6, 0), pt(-10, 6, 9), pt(-10, -6, 9)], '#69472f', PALETTE.ink);
  poly(ctx, [pt(-10, 6, 0), pt(10, 6, 0), pt(10, 6, 9), pt(-10, 6, 9)], '#8c6040', PALETTE.ink);
  poly(ctx, [pt(-10, -6, 9), pt(10, -6, 9), pt(10, 6, 9), pt(-10, 6, 9)], '#4d3523', PALETTE.ink);
  // Leafy mound
  pxEllipse(ctx, cx, cy - 11, 12, 6, PALETTE.leafDeep);
  pxEllipse(ctx, cx - 1, cy - 13, 11, 5, PALETTE.leafDark);
  pxEllipse(ctx, cx - 2, cy - 15, 9, 4, PALETTE.leafMid);
  // Bright pixel blossoms
  const blossomCols =
    variant % 2 === 0
      ? ['#f27e93', '#fff0a6', '#e85d75']
      : ['#b490d6', '#f7c85c', '#fff4e0'];
  const spots = [
    [-7, -14],
    [-2, -16],
    [4, -15],
    [8, -12],
    [0, -12],
    [-5, -11]
  ];
  spots.forEach(([dx, dy], i) => {
    px(ctx, cx + dx, cy + dy, 3, 2, blossomCols[i % blossomCols.length]);
    px(ctx, cx + dx + 1, cy + dy, 1, 1, '#ffffff');
  });
  return { canvas, anchorX: cx, anchorY: cy + 2 };
}

/** Lush multi-layered pixel-art town tree. */
export function buildTreeCanvas(autumn = false): { canvas: HTMLCanvasElement; anchorX: number; anchorY: number } {
  const { canvas, ctx } = makeCanvas(76, 96);
  const cx = 38;
  const foot = 86;
  // Ground shadow
  pxEllipse(ctx, cx + 2, foot, 20, 9, 'rgba(28, 22, 18, 0.25)');
  // Trunk with roots
  px(ctx, cx - 6, foot - 6, 12, 7, PALETTE.ink);
  px(ctx, cx - 5, foot - 38, 10, 34, PALETTE.ink);
  px(ctx, cx - 4, foot - 37, 8, 33, PALETTE.trunk);
  px(ctx, cx + 1, foot - 37, 3, 33, PALETTE.trunkDark);
  // Little side branch hint
  px(ctx, cx + 4, foot - 28, 6, 3, PALETTE.trunkDark);

  const deep = autumn ? '#7d3422' : PALETTE.leafDeep;
  const dark = autumn ? '#ad492b' : PALETTE.leafDark;
  const mid = autumn ? '#d97b34' : PALETTE.leafMid;
  const light = autumn ? '#f2ba52' : PALETTE.leafHighlight;

  // Canopy dark base puffs
  pxEllipse(ctx, cx, foot - 48, 28, 20, PALETTE.ink);
  pxEllipse(ctx, cx - 12, foot - 56, 18, 16, deep);
  pxEllipse(ctx, cx + 14, foot - 52, 18, 16, deep);
  pxEllipse(ctx, cx, foot - 54, 26, 18, dark);
  // Mid leaf clusters
  pxEllipse(ctx, cx - 14, foot - 59, 14, 12, mid);
  pxEllipse(ctx, cx + 12, foot - 56, 14, 12, mid);
  pxEllipse(ctx, cx - 2, foot - 66, 18, 13, mid);
  // Sunlit upper-left highlights
  pxEllipse(ctx, cx - 10, foot - 68, 12, 9, light);
  pxEllipse(ctx, cx + 6, foot - 62, 9, 7, light);
  pxEllipse(ctx, cx - 16, foot - 56, 6, 5, light);
  // Tiny leaf pixel texture accents
  for (let i = 0; i < 18; i++) {
    const lx = cx - 20 + Math.floor(tileHash(i, 1, 99) * 40);
    const ly = foot - 74 + Math.floor(tileHash(i, 2, 99) * 32);
    px(ctx, lx, ly, 2, 2, i % 3 === 0 ? light : deep);
  }

  return { canvas, anchorX: cx, anchorY: foot };
}

/** Glossy isometric puddle reflecting sky & shop lights. */
export function buildPuddleCanvas(size: 'small' | 'med' | 'large'): {
  canvas: HTMLCanvasElement;
  w: number;
  h: number;
  rx: number;
  ry: number;
} {
  const rx = size === 'small' ? 14 : size === 'med' ? 20 : 26;
  const ry = size === 'small' ? 7 : size === 'med' ? 10 : 12;
  const w = rx * 2 + 8;
  const h = ry * 2 + 8;
  const cx = w / 2;
  const cy = h / 2;
  const { canvas, ctx } = makeCanvas(w, h);
  // Outer damp rim
  pxEllipse(ctx, cx, cy, rx + 2, ry + 1, 'rgba(62, 54, 46, 0.34)');
  // Deep water body
  pxEllipse(ctx, cx, cy, rx, ry, 'rgba(66, 110, 132, 0.78)');
  // Inner reflected sky
  pxEllipse(ctx, cx - 2, cy - 1, rx - 4, ry - 3, 'rgba(138, 192, 212, 0.72)');
  // Crisp highlight streak
  px(ctx, cx - rx * 0.45, cy - 2, Math.max(5, Math.round(rx * 0.4)), 2, PALETTE.puddleShine);
  px(ctx, cx + 2, cy + 1, 4, 1, 'rgba(255, 240, 190, 0.65)');
  return { canvas, w, h, rx, ry };
}
