import { GAME_HEIGHT, GAME_WIDTH } from './iso';
import { PALETTE } from './palette';
import { makeCanvas, poly, px, pxEllipse, pxLine, tileHash } from './pixelUtils';
import type { ArrivalDoorDef, DestinationConfig, WeatherConfig } from '../types';

/**
 * Generates the static background canvas for Stage 5: Arrival (Mission College entrance & courtyard).
 * Matches the warm cream / teal / terracotta pixel-art town aesthetic (`640x360`, `#2b211a` ink outlines).
 */
export function buildArrivalCanvas(
  weather: WeatherConfig,
  dest: DestinationConfig,
  doors: ArrivalDoorDef[],
  gateX: number
): HTMLCanvasElement {
  const { canvas, ctx } = makeCanvas(GAME_WIDTH, GAME_HEIGHT);

  // 1. Sky bands matched to scenario weather
  const skySets = {
    sunny: ['#7db3c7', '#9ecbd4', '#cbe1cf', '#f0e7cb'],
    overcast: ['#677c8a', '#8197a3', '#a2b2b8', '#c8cfc8'],
    stormy: ['#42525e', '#526573', '#687d8a', '#85969e']
  };
  const bands = skySets[weather.skyTint];
  bands.forEach((col, i) => px(ctx, 0, i * 44, GAME_WIDTH, 46, col));

  // Soft pixel clouds
  const cCol = weather.skyTint === 'sunny' ? '#fff7e6' : '#c7d3d9';
  const drawCloud = (cx: number, cy: number, rx: number) => {
    pxEllipse(ctx, cx, cy, rx, 9, cCol);
    pxEllipse(ctx, cx - rx * 0.45, cy + 2, rx * 0.55, 6, cCol);
    pxEllipse(ctx, cx + rx * 0.45, cy + 2, rx * 0.5, 6, cCol);
  };
  drawCloud(96, 38, 32);
  drawCloud(536, 46, 38);

  // Distant campus treeline behind buildings
  for (let tx = 20; tx < GAME_WIDTH; tx += 34) {
    pxEllipse(ctx, tx, 152, 26, 22, PALETTE.leafDeep);
    pxEllipse(ctx, tx - 3, 146, 20, 16, PALETTE.leafDark);
    pxEllipse(ctx, tx - 5, 142, 12, 10, PALETTE.leafMid);
  }

  // 2. Main Campus Brick Academic Building (right side behind courtyard: x = 286..640)
  const bLeft = 286;
  const bTop = 94;
  const bBot = 208;
  px(ctx, bLeft, bTop, GAME_WIDTH - bLeft, bBot - bTop, PALETTE.ink);
  px(ctx, bLeft + 3, bTop + 3, GAME_WIDTH - bLeft - 3, bBot - bTop - 3, '#c97d67');
  // Subtle brick courses
  for (let y = bTop + 8; y < bBot - 4; y += 8) {
    const off = ((y / 8) & 1) * 10;
    for (let x = bLeft + 6 + off; x < GAME_WIDTH - 4; x += 22) {
      if (tileHash(x, y, 31) > 0.55) {
        px(ctx, x, y, 9, 4, 'rgba(135, 76, 61, 0.45)');
      }
    }
  }
  // Stone foundation plinth & upper cream cornice
  px(ctx, bLeft + 2, bBot - 16, GAME_WIDTH - bLeft - 2, 16, '#c7b89c');
  px(ctx, bLeft + 2, bBot - 18, GAME_WIDTH - bLeft - 2, 2, PALETTE.ink);
  px(ctx, bLeft - 4, bTop - 6, GAME_WIDTH - bLeft + 6, 12, PALETTE.cream);
  px(ctx, bLeft - 4, bTop + 6, GAME_WIDTH - bLeft + 6, 3, PALETTE.ink);
  px(ctx, bLeft - 4, bTop - 6, GAME_WIDTH - bLeft + 6, 2, PALETTE.ink);
  // Terracotta tiled pitched roof strip
  poly(
    ctx,
    [
      { x: bLeft - 8, y: bTop - 6 },
      { x: GAME_WIDTH + 4, y: bTop - 6 },
      { x: GAME_WIDTH + 4, y: bTop - 28 },
      { x: bLeft + 14, y: bTop - 28 }
    ],
    PALETTE.tileRoof,
    PALETTE.ink,
    2
  );
  for (let rx = bLeft + 20; rx < GAME_WIDTH; rx += 18) {
    pxLine(ctx, rx, bTop - 27, rx - 4, bTop - 7, PALETTE.tileRoofDark, 1);
  }

  // Prominent Center-Left Campus Clock Tower showing closing time! (x = 222..294)
  px(ctx, 224, 24, 68, 186, PALETTE.ink);
  px(ctx, 227, 27, 62, 181, '#e6d6b8');
  px(ctx, 281, 27, 8, 181, '#c9b492');
  // Tower peaked slate spire
  poly(
    ctx,
    [
      { x: 218, y: 26 },
      { x: 298, y: 26 },
      { x: 258, y: 2 }
    ],
    PALETTE.tealDark,
    PALETTE.ink,
    2
  );
  // Decorative teal horizontal trim bands
  px(ctx, 224, 98, 68, 6, PALETTE.teal);
  px(ctx, 224, 152, 68, 5, PALETTE.tealDark);
  // Cream stone base
  px(ctx, 224, 190, 68, 20, '#b8a88d');
  // Big circular clock frame (actual closing-time clock face & hands are rendered dynamically in scene!)
  pxEllipse(ctx, 258, 64, 24, 24, PALETTE.ink);
  pxEllipse(ctx, 258, 64, 21, 21, PALETTE.cream);
  pxEllipse(ctx, 258, 64, 18, 18, '#fffaf0');
  // Small tick marks around dial
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    px(
      ctx,
      Math.round(258 + Math.cos(a) * 15),
      Math.round(64 + Math.sin(a) * 15),
      2,
      2,
      PALETTE.ink
    );
  }
  // Small arched tower window below clock
  px(ctx, 248, 112, 20, 32, PALETTE.ink);
  px(ctx, 250, 114, 16, 28, '#537b8c');
  px(ctx, 257, 114, 2, 28, PALETTE.cream);
  px(ctx, 250, 128, 16, 2, PALETTE.cream);

  // Upper academic windows above the three doors
  doors.forEach((d) => {
    const wx = d.x - 16;
    px(ctx, wx, 108, 32, 28, PALETTE.ink);
    px(ctx, wx + 2, 110, 28, 24, weather.rainIntensity > 0.2 ? PALETTE.windowWarm : '#6a96a6');
    px(ctx, wx + 15, 110, 2, 24, PALETTE.cream);
    px(ctx, wx + 2, 121, 28, 2, PALETTE.cream);
    px(ctx, wx - 2, 134, 36, 4, PALETTE.creamDark);
  });

  // 3. Street outside gate (left) & Campus Courtyard (right)
  // Lush lawn border top
  px(ctx, 0, 206, GAME_WIDTH, 18, PALETTE.grassA);
  for (let x = 8; x < GAME_WIDTH; x += 20) {
    px(ctx, x, 212 + (x % 6), 4, 2, PALETTE.grassB);
  }

  // Main cobbled courtyard & entrance road
  px(ctx, 0, 218, GAME_WIDTH, 142, PALETTE.cobbleB);
  for (let y = 220; y < 358; y += 12) {
    const stagger = ((y / 12) & 1) * 12;
    for (let x = -8 + stagger; x < GAME_WIDTH; x += 24) {
      const h = tileHash(x, y, 47);
      const col =
        h < 0.25
          ? PALETTE.cobbleC
          : h < 0.6
            ? PALETTE.cobbleA
            : h > 0.85
              ? PALETTE.cobbleD
              : PALETTE.cobbleB;
      px(ctx, x + 1, y + 1, 22, 10, col);
      if (h > 0.7) px(ctx, x + 2, y + 2, 4, 1, 'rgba(255,248,228,0.35)');
    }
  }
  // Subtle brick pathway stripes leading from gate straight toward the 3 doors
  px(ctx, 0, 250, GAME_WIDTH, 32, 'rgba(212, 190, 146, 0.35)');
  doors.forEach((d) => {
    px(ctx, d.x - 18, 208, 36, 46, 'rgba(232, 215, 180, 0.45)');
  });

  // Foreground bottom grass strip & low hedge curb
  px(ctx, 0, 326, GAME_WIDTH, 34, PALETTE.grassB);
  px(ctx, 0, 323, GAME_WIDTH, 5, PALETTE.curbTop);
  px(ctx, 0, 328, GAME_WIDTH, 2, PALETTE.ink);
  for (let x = 24; x < GAME_WIDTH; x += 38) {
    pxEllipse(ctx, x, 336, 18, 9, PALETTE.leafDeep);
    pxEllipse(ctx, x - 2, 334, 14, 7, PALETTE.leafDark);
    pxEllipse(ctx, x - 4, 332, 8, 4, PALETTE.leafMid);
  }

  // 4. Three Distinct Academic Doors (ADMIN, LABS, ROOM 204)
  const awningPairs: Array<[string, string]> = [
    [PALETTE.coral, PALETTE.cream],
    [PALETTE.teal, PALETTE.cream],
    [PALETTE.ochre, PALETTE.cream]
  ];
  doors.forEach((d, idx) => {
    const dx = d.x;
    // Stone doorframe arch
    px(ctx, dx - 22, 156, 44, 54, PALETTE.ink);
    px(ctx, dx - 20, 158, 40, 52, PALETTE.cream);
    // Double wooden doors
    px(ctx, dx - 16, 166, 32, 44, '#5e3d28');
    px(ctx, dx - 14, 168, 13, 40, '#784e32');
    px(ctx, dx + 1, 168, 13, 40, '#784e32');
    // Glass panes on upper half
    px(ctx, dx - 12, 173, 9, 14, weather.rainIntensity > 0.2 ? '#ffdf8c' : '#96c2cc');
    px(ctx, dx + 3, 173, 9, 14, weather.rainIntensity > 0.2 ? '#ffdf8c' : '#96c2cc');
    // Brass handles
    px(ctx, dx - 3, 192, 2, 4, PALETTE.ochreLight);
    px(ctx, dx + 1, 192, 2, 4, PALETTE.ochreLight);

    // Striped door awning
    const [a1, a2] = awningPairs[idx % awningPairs.length];
    for (let i = 0; i < 6; i++) {
      px(ctx, dx - 24 + i * 8, 148, 8, 9, i % 2 === 0 ? a1 : a2);
    }
    px(ctx, dx - 25, 147, 50, 2, PALETTE.ink);
    px(ctx, dx - 25, 157, 50, 2, PALETTE.ink);

    // Crisp cream sign plaque directly above awning
    px(ctx, dx - 27, 136, 54, 12, PALETTE.ink);
    px(ctx, dx - 25, 138, 50, 8, PALETTE.cream);
    ctx.fillStyle = PALETTE.ink;
    ctx.font = 'bold 7px "Courier New", monospace';
    ctx.textAlign = 'center';
    ctx.fillText(d.sign, dx, 145);
    ctx.textAlign = 'left';

    // Door step mat
    px(ctx, dx - 18, 209, 36, 6, '#9c6e44');
    px(ctx, dx - 18, 215, 36, 2, PALETTE.ink);
  });

  // 5. Left Boundary Brick Wall & Entrance Gate Pillars (at gateX)
  px(ctx, 0, 146, gateX - 24, 72, '#9e5c4a');
  px(ctx, 0, 144, gateX - 24, 6, PALETTE.cream);
  px(ctx, 0, 150, gateX - 24, 2, PALETTE.ink);
  px(ctx, 0, 216, gateX - 24, 3, PALETTE.ink);
  // Wrought iron fence along left wall top
  for (let fx = 10; fx < gateX - 26; fx += 12) {
    px(ctx, fx, 118, 2, 26, '#262b30');
  }
  px(ctx, 0, 122, gateX - 24, 3, '#262b30');

  // Cream & brick gatehouse pillar (north) & overhead arch banner
  px(ctx, gateX - 24, 116, 26, 108, PALETTE.ink);
  px(ctx, gateX - 22, 118, 22, 104, '#b86c58');
  px(ctx, gateX - 26, 110, 30, 10, PALETTE.cream);
  px(ctx, gateX - 26, 110, 30, 2, PALETTE.ink);
  px(ctx, gateX - 26, 120, 30, 2, PALETTE.ink);

  // Overhead arched College Name Banner stretching across the entrance!
  px(ctx, gateX - 18, 92, 62, 20, PALETTE.ink);
  px(ctx, gateX - 16, 94, 58, 16, PALETTE.teal);
  px(ctx, gateX - 16, 94, 58, 2, PALETTE.tealLight);
  ctx.fillStyle = PALETTE.cream;
  ctx.font = 'bold 8px "Courier New", monospace';
  ctx.textAlign = 'center';
  ctx.fillText(dest.shortName, gateX + 13, 105);
  ctx.textAlign = 'left';

  // Cozy Security Guard Booth beside the gate
  px(ctx, gateX - 58, 162, 36, 56, PALETTE.ink);
  px(ctx, gateX - 56, 164, 32, 52, PALETTE.cream);
  px(ctx, gateX - 56, 192, 32, 24, PALETTE.teal);
  px(ctx, gateX - 52, 168, 24, 18, PALETTE.windowWarm);
  px(ctx, gateX - 62, 156, 44, 8, PALETTE.tealDark);
  px(ctx, gateX - 62, 156, 44, 2, PALETTE.ink);
  // Visitor Register wooden podium beside guard
  px(ctx, gateX - 18, 204, 16, 18, PALETTE.ink);
  px(ctx, gateX - 16, 206, 12, 14, '#8c603d');
  px(ctx, gateX - 15, 202, 10, 5, PALETTE.cream); // open register book

  // Courtyard Directory Signboard (between gate & doors, x = 236, y = 222)
  px(ctx, 232, 200, 4, 28, '#4a3122');
  px(ctx, 260, 200, 4, 28, '#4a3122');
  px(ctx, 224, 178, 48, 26, PALETTE.ink);
  px(ctx, 226, 180, 44, 22, PALETTE.cream);
  px(ctx, 226, 180, 44, 6, PALETTE.teal);
  px(ctx, 230, 190, 32, 2, PALETTE.inkSoft);
  px(ctx, 230, 194, 26, 2, PALETTE.inkSoft);
  px(ctx, 230, 198, 30, 2, PALETTE.inkSoft);

  // Cozy wooden courtyard bench
  px(ctx, 304, 294, 4, 12, PALETTE.ink);
  px(ctx, 342, 294, 4, 12, PALETTE.ink);
  px(ctx, 298, 288, 54, 8, '#9e6a3d');
  px(ctx, 298, 288, 54, 2, PALETTE.ink);
  px(ctx, 298, 296, 54, 2, PALETTE.ink);
  px(ctx, 298, 280, 54, 6, '#b57d4d');
  px(ctx, 298, 280, 54, 2, PALETTE.ink);

  return canvas;
}

/** Draw a glossy brown pixel-art mud patch for the courtyard. */
export function buildMudPatchCanvas(rx: number, ry: number): HTMLCanvasElement {
  const w = rx * 2 + 8;
  const h = ry * 2 + 8;
  const cx = w / 2;
  const cy = h / 2;
  const { canvas, ctx } = makeCanvas(w, h);
  pxEllipse(ctx, cx, cy, rx + 2, ry + 1, 'rgba(54, 38, 26, 0.35)');
  pxEllipse(ctx, cx, cy, rx, ry, '#5e4028');
  pxEllipse(ctx, cx - 2, cy - 1, rx - 4, ry - 3, '#785334');
  // Wet sheen highlight
  px(ctx, cx - rx * 0.4, cy - 2, Math.max(6, Math.round(rx * 0.35)), 2, '#9e7856');
  px(ctx, cx + 4, cy + 2, 4, 1, '#a88464');
  return canvas;
}
