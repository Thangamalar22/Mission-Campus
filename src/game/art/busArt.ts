import { PALETTE } from './palette';
import { isoToScreenFloat } from './iso';
import { makeCanvas, poly, px, pxEllipse, pxLine } from './pixelUtils';

/**
 * Generates an isometric 2:1 cream-and-teal town bus texture.
 * Bus travels from top-right (+u) toward bottom-left (-u), showing BOTH:
 *   - front face (-u, facing down-left with windshield, LED route box, headlights)
 *   - long side face (+v, facing down-right with windows, cream/teal livery, wheels)
 */
export const BUS_TEX_W = 200;
export const BUS_TEX_H = 148;
/** Local origin inside the bus texture corresponding to iso center (u=0, v=0, z=0) */
export const BUS_ANCHOR_X = 98;
export const BUS_ANCHOR_Y = 98;

export interface BusDrawOptions {
  routeCode: string;
  destinationLabel: string;
  accentColor: string;
  doorOpen: boolean;
  headlightsOn: boolean;
  wheelPhase: number;
}

export function buildBusCanvas(opts: BusDrawOptions): HTMLCanvasElement {
  const { canvas, ctx } = makeCanvas(BUS_TEX_W, BUS_TEX_H);

  // Local 2:1 iso helper centered at BUS_ANCHOR
  const pt = (u: number, v: number, z = 0) => ({
    x: BUS_ANCHOR_X + (u + v),
    y: BUS_ANCHOR_Y - u * 0.5 + v * 0.5 - z
  });
  void isoToScreenFloat;

  const u0 = -60; // front nose
  const u1 = 60;  // rear end
  const v0 = -20; // curb side (-v)
  const v1 = 20;  // camera side (+v)
  const zBase = 7;
  const zBelt = 22;
  const zRoof = 49;

  // 1. Soft dark contact shadow underneath the bus
  poly(
    ctx,
    [pt(u0 - 6, v0 - 2, 0), pt(u1 + 4, v0 - 2, 0), pt(u1 + 4, v1 + 6, 0), pt(u0 - 6, v1 + 6, 0)],
    'rgba(22, 18, 16, 0.42)'
  );

  // 2. Warm headlight cones when headlightsOn (projecting forward-left along -u)
  if (opts.headlightsOn) {
    const beam1 = [
      pt(u0 - 1, -13, 10),
      pt(u0 - 54, -28, 0),
      pt(u0 - 54, -2, 0),
      pt(u0 - 1, -8, 10)
    ];
    const beam2 = [
      pt(u0 - 1, 9, 10),
      pt(u0 - 54, -4, 0),
      pt(u0 - 54, 24, 0),
      pt(u0 - 1, 14, 10)
    ];
    poly(ctx, beam1, 'rgba(255, 232, 150, 0.16)');
    poly(ctx, beam2, 'rgba(255, 232, 150, 0.16)');
  }

  // 3. Lower chassis shadow edge (wheel axle area)
  poly(
    ctx,
    [pt(u0 + 2, v1, 2), pt(u1 - 2, v1, 2), pt(u1 - 2, v1, zBase + 1), pt(u0 + 2, v1, zBase + 1)],
    '#202226'
  );

  // 4. Side body (+v face, facing down-right)
  // Teal lower panel
  poly(
    ctx,
    [pt(u0, v1, zBase), pt(u1, v1, zBase), pt(u1, v1, zBelt), pt(u0, v1, zBelt)],
    opts.accentColor,
    PALETTE.ink
  );
  // Dark teal lower skirt trim
  poly(
    ctx,
    [pt(u0, v1, zBase), pt(u1, v1, zBase), pt(u1, v1, zBase + 4), pt(u0, v1, zBase + 4)],
    PALETTE.tealDeep
  );
  // Signature cream center beltline stripe
  poly(
    ctx,
    [pt(u0, v1, zBelt), pt(u1, v1, zBelt), pt(u1, v1, zBelt + 4), pt(u0, v1, zBelt + 4)],
    PALETTE.cream,
    PALETTE.ink
  );
  // Upper cream window section
  poly(
    ctx,
    [pt(u0, v1, zBelt + 4), pt(u1, v1, zBelt + 4), pt(u1, v1, zRoof - 4), pt(u0, v1, zRoof - 4)],
    PALETTE.cream,
    PALETTE.ink
  );
  // Teal upper fascia trim band
  poly(
    ctx,
    [pt(u0, v1, zRoof - 4), pt(u1, v1, zRoof - 4), pt(u1, v1, zRoof), pt(u0, v1, zRoof)],
    opts.accentColor,
    PALETTE.ink
  );

  // Side accent pinstripe
  const psA = pt(u0 + 2, v1, zBase + 8);
  const psB = pt(u1 - 2, v1, zBase + 8);
  pxLine(ctx, psA.x, psA.y, psB.x, psB.y, PALETTE.creamMid);

  // Subtle side door / panel seams (passenger view side)
  for (let u = -42; u <= 42; u += 21) {
    const p1 = pt(u, v1, zBase + 4);
    const p2 = pt(u, v1, zBelt);
    pxLine(ctx, p1.x, p1.y, p2.x, p2.y, 'rgba(19, 58, 58, 0.35)');
  }

  // Side passenger windows (5 wide windows + rear narrow window)
  const winStarts = [-52, -32, -12, 8, 28, 46];
  const winWidths = [16, 16, 16, 16, 14, 10];
  winStarts.forEach((wu, idx) => {
    const ww = winWidths[idx];
    // Dark window frame
    poly(
      ctx,
      [pt(wu, v1, zBelt + 6), pt(wu + ww, v1, zBelt + 6), pt(wu + ww, v1, zRoof - 6), pt(wu, v1, zRoof - 6)],
      PALETTE.ink
    );
    // Warm lit interior glass
    poly(
      ctx,
      [
        pt(wu + 1, v1, zBelt + 7),
        pt(wu + ww - 1, v1, zBelt + 7),
        pt(wu + ww - 1, v1, zRoof - 7),
        pt(wu + 1, v1, zRoof - 7)
      ],
      '#3a6168'
    );
    // Upper sky sheen inside window
    poly(
      ctx,
      [
        pt(wu + 1, v1, zRoof - 11),
        pt(wu + ww - 1, v1, zRoof - 11),
        pt(wu + ww - 1, v1, zRoof - 7),
        pt(wu + 1, v1, zRoof - 7)
      ],
      '#7fa8b0'
    );
    // Diagonal reflection streak
    const r0 = pt(wu + 3, v1, zBelt + 8);
    const r1 = pt(wu + 6, v1, zRoof - 8);
    pxLine(ctx, r0.x, r0.y, r1.x, r1.y, '#cfe5e8');
    // Subtle silhouette of a seated passenger in 2 windows
    if (idx === 1 || idx === 3) {
      const sh = pt(wu + ww * 0.5, v1, zBelt + 12);
      px(ctx, sh.x - 2, sh.y - 3, 5, 5, '#2b3d42');
      px(ctx, sh.x - 1, sh.y - 6, 3, 3, '#2b3d42');
    }
    // Warm seat back glow
    poly(
      ctx,
      [
        pt(wu + 2, v1, zBelt + 7),
        pt(wu + 6, v1, zBelt + 7),
        pt(wu + 6, v1, zBelt + 11),
        pt(wu + 2, v1, zBelt + 11)
      ],
      '#d9a959'
    );
  });

  // Side amber indicator & destination strip
  const ind = pt(-46, v1, zBase + 6);
  px(ctx, ind.x - 1, ind.y, 3, 2, PALETTE.ochreLight);
  const tail = pt(56, v1, zBase + 8);
  px(ctx, tail.x - 1, tail.y - 1, 3, 4, PALETTE.coral);

  // Side destination badge box (between wheels in teal panel)
  poly(
    ctx,
    [pt(-16, v1, zBase + 9), pt(18, v1, zBase + 9), pt(18, v1, zBase + 15), pt(-16, v1, zBase + 15)],
    PALETTE.creamDark,
    PALETTE.ink
  );
  // Paint mini destination text angled subtly along side panel
  ctx.save();
  const dp = pt(-12, v1, zBase + 13);
  ctx.translate(Math.round(dp.x), Math.round(dp.y));
  ctx.transform(1, -0.5, 0, 1, 0, 0);
  ctx.fillStyle = PALETTE.ink;
  ctx.font = 'bold 6px "Courier New", monospace';
  ctx.fillText(opts.routeCode, 0, 3);
  ctx.restore();

  // 5. Front face (-u face, facing down-left toward camera!)
  // Teal lower panel
  poly(
    ctx,
    [pt(u0, v0, zBase), pt(u0, v1, zBase), pt(u0, v1, zBelt), pt(u0, v0, zBelt)],
    opts.accentColor,
    PALETTE.ink
  );
  // Slightly shaded cream stripe on front
  poly(
    ctx,
    [pt(u0, v0, zBelt), pt(u0, v1, zBelt), pt(u0, v1, zBelt + 4), pt(u0, v0, zBelt + 4)],
    PALETTE.creamMid,
    PALETTE.ink
  );
  // Upper front windshield frame
  poly(
    ctx,
    [pt(u0, v0, zBelt + 4), pt(u0, v1, zBelt + 4), pt(u0, v1, zRoof - 4), pt(u0, v0, zRoof - 4)],
    PALETTE.creamMid,
    PALETTE.ink
  );
  // Front roof brow
  poly(
    ctx,
    [pt(u0, v0, zRoof - 4), pt(u0, v1, zRoof - 4), pt(u0, v1, zRoof), pt(u0, v0, zRoof)],
    PALETTE.tealDark,
    PALETTE.ink
  );

  // Big front windshield
  poly(
    ctx,
    [
      pt(u0, v0 + 2, zBelt + 6),
      pt(u0, v1 - 2, zBelt + 6),
      pt(u0, v1 - 2, zRoof - 11),
      pt(u0, v0 + 2, zRoof - 11)
    ],
    PALETTE.ink
  );
  poly(
    ctx,
    [
      pt(u0, v0 + 3, zBelt + 7),
      pt(u0, v1 - 3, zBelt + 7),
      pt(u0, v1 - 3, zRoof - 12),
      pt(u0, v0 + 3, zRoof - 12)
    ],
    '#2f525c'
  );
  // Windshield sheen
  poly(
    ctx,
    [
      pt(u0, v0 + 5, zBelt + 8),
      pt(u0, v0 + 13, zBelt + 8),
      pt(u0, v0 + 19, zRoof - 12),
      pt(u0, v0 + 11, zRoof - 12)
    ],
    '#8db5bd'
  );
  // Driver silhouette inside windshield
  const drv = pt(u0, v0 + 11, zBelt + 12);
  px(ctx, drv.x - 3, drv.y - 2, 7, 5, '#1f2d32');
  px(ctx, drv.x - 2, drv.y - 6, 4, 4, '#c78c62');
  px(ctx, drv.x - 3, drv.y - 8, 6, 2, PALETTE.tealDark); // cap
  // Windshield wipers
  const w1a = pt(u0, v0 + 6, zBelt + 7);
  const w1b = pt(u0, v0 + 14, zBelt + 12);
  pxLine(ctx, w1a.x, w1a.y, w1b.x, w1b.y, PALETTE.ink);
  const w2a = pt(u0, v1 - 14, zBelt + 7);
  const w2b = pt(u0, v1 - 6, zBelt + 12);
  pxLine(ctx, w2a.x, w2a.y, w2b.x, w2b.y, PALETTE.ink);

  // Dark amber LED route display board above windshield!
  poly(
    ctx,
    [
      pt(u0, v0 + 3, zRoof - 10),
      pt(u0, v1 - 3, zRoof - 10),
      pt(u0, v1 - 3, zRoof - 4),
      pt(u0, v0 + 3, zRoof - 4)
    ],
    '#1b1a18',
    PALETTE.ink
  );
  ctx.save();
  const ledPos = pt(u0, v0 + 6, zRoof - 6);
  ctx.translate(Math.round(ledPos.x), Math.round(ledPos.y));
  ctx.transform(1, 0.5, 0, 1, 0, 0);
  ctx.fillStyle = '#ffd15c';
  ctx.font = 'bold 6px "Courier New", monospace';
  ctx.fillText(opts.routeCode, 1, 1);
  ctx.restore();

  // Front radiator grille
  poly(
    ctx,
    [pt(u0, -8, zBase + 3), pt(u0, 8, zBase + 3), pt(u0, 8, zBase + 9), pt(u0, -8, zBase + 9)],
    '#24262b',
    PALETTE.ink
  );
  for (let gz = zBase + 5; gz <= zBase + 8; gz += 2) {
    const ga = pt(u0, -7, gz);
    const gb = pt(u0, 7, gz);
    pxLine(ctx, ga.x, ga.y, gb.x, gb.y, '#6f7782');
  }

  // Front bumper
  poly(
    ctx,
    [pt(u0 - 2, v0, zBase - 1), pt(u0 - 2, v1, zBase - 1), pt(u0 - 2, v1, zBase + 2), pt(u0 - 2, v0, zBase + 2)],
    '#c8d0d6',
    PALETTE.ink
  );

  // Round glowing headlights
  const hl1 = pt(u0, v0 + 5, zBase + 6);
  const hl2 = pt(u0, v1 - 5, zBase + 6);
  [hl1, hl2].forEach((hl) => {
    pxEllipse(ctx, hl.x, hl.y, 4, 3, PALETTE.ink);
    pxEllipse(ctx, hl.x, hl.y, 3, 2, opts.headlightsOn ? '#fff6cc' : '#b8c0c4');
    if (opts.headlightsOn) {
      px(ctx, hl.x - 1, hl.y - 1, 2, 2, '#ffffff');
    }
  });
  // Blinking orange corner indicators
  const b1 = pt(u0, v0 + 4, zBase + 3);
  const b2 = pt(u0, v1 - 4, zBase + 3);
  px(ctx, b1.x - 1, b1.y, 2, 2, PALETTE.ochreLight);
  px(ctx, b2.x - 1, b2.y, 2, 2, PALETTE.ochreLight);

  // Side wing mirror
  const mirBase = pt(u0 + 1, v1, zBelt + 12);
  pxLine(ctx, mirBase.x, mirBase.y, mirBase.x + 3, mirBase.y + 1, PALETTE.ink);
  px(ctx, mirBase.x + 2, mirBase.y - 2, 3, 6, PALETTE.ink);
  px(ctx, mirBase.x + 3, mirBase.y - 1, 1, 4, PALETTE.glassLight);

  // 6. Roof (cream rounded top with vents & AC unit)
  poly(
    ctx,
    [pt(u0, v0, zRoof), pt(u1, v0, zRoof), pt(u1, v1, zRoof), pt(u0, v1, zRoof)],
    PALETTE.cream,
    PALETTE.ink
  );
  // Subtle roof edge highlight
  const rh0 = pt(u0 + 3, v0 + 3, zRoof);
  const rh1 = pt(u1 - 3, v0 + 3, zRoof);
  pxLine(ctx, rh0.x, rh0.y, rh1.x, rh1.y, '#fff8e8');

  // Roof AC pod
  poly(
    ctx,
    [pt(-14, -10, zRoof + 4), pt(18, -10, zRoof + 4), pt(18, 10, zRoof + 4), pt(-14, 10, zRoof + 4)],
    PALETTE.creamMid,
    PALETTE.ink
  );
  poly(
    ctx,
    [pt(-14, 10, zRoof), pt(18, 10, zRoof), pt(18, 10, zRoof + 4), pt(-14, 10, zRoof + 4)],
    PALETTE.creamDark,
    PALETTE.ink
  );
  poly(
    ctx,
    [pt(-14, -10, zRoof), pt(-14, 10, zRoof), pt(-14, 10, zRoof + 4), pt(-14, -10, zRoof + 4)],
    PALETTE.creamDeep,
    PALETTE.ink
  );
  // AC grille slats
  for (let au = -8; au <= 12; au += 5) {
    const a1 = pt(au, -6, zRoof + 4);
    const a2 = pt(au, 6, zRoof + 4);
    pxLine(ctx, a1.x, a1.y, a2.x, a2.y, '#8d8270');
  }

  // Front roof hatch
  poly(
    ctx,
    [pt(-44, -7, zRoof + 2), pt(-28, -7, zRoof + 2), pt(-28, 7, zRoof + 2), pt(-44, 7, zRoof + 2)],
    PALETTE.creamDark,
    PALETTE.ink
  );
  // Rear roof hatch
  poly(
    ctx,
    [pt(30, -7, zRoof + 2), pt(46, -7, zRoof + 2), pt(46, 7, zRoof + 2), pt(30, 7, zRoof + 2)],
    PALETTE.creamDark,
    PALETTE.ink
  );

  // 7. Side rubber wheels with hubcaps (rotating hub spoke ticks)
  const wheelUs = [-34, 32];
  wheelUs.forEach((wu) => {
    const wc = pt(wu, v1, zBase - 1);
    // Dark wheel arch cutout
    pxEllipse(ctx, wc.x, wc.y - 2, 10, 9, PALETTE.ink);
    // Rubber tire
    pxEllipse(ctx, wc.x, wc.y, 9, 8, '#232428');
    pxEllipse(ctx, wc.x, wc.y, 7, 6, '#383b42');
    // Cream/silver rim
    pxEllipse(ctx, wc.x, wc.y, 4, 4, PALETTE.creamMid);
    // Teal center cap
    pxEllipse(ctx, wc.x, wc.y, 2, 2, opts.accentColor);
    // Rotating spoke pixel
    const sx = Math.round(Math.cos(opts.wheelPhase) * 3);
    const sy = Math.round(Math.sin(opts.wheelPhase) * 2.5);
    px(ctx, wc.x + sx, wc.y + sy, 1, 1, PALETTE.ink);
    px(ctx, wc.x - sx, wc.y - sy, 1, 1, PALETTE.ink);
  });

  // 8. When doors are open at the bus stop, draw a warm golden curb-side boarding glow!
  if (opts.doorOpen) {
    const glow = [
      pt(-44, v0 - 2, 1),
      pt(-20, v0 - 2, 1),
      pt(-20, v0 - 16, 0),
      pt(-44, v0 - 16, 0)
    ];
    poly(ctx, glow, 'rgba(255, 226, 125, 0.35)');
  }

  return canvas;
}
