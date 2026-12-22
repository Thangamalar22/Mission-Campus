import { isoToScreenFloat } from './iso';

/** Create an offscreen 2D canvas with smoothing disabled for crisp pixel art. */
export function makeCanvas(width: number, height: number): {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
} {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;
  return { canvas, ctx };
}

/** Fill a single integer pixel rectangle. */
export function px(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  color: string
): void {
  ctx.fillStyle = color;
  ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
}

/** Draw a polygon through screen points, rounded to integer pixels. */
export function poly(
  ctx: CanvasRenderingContext2D,
  pts: Array<{ x: number; y: number }>,
  fill?: string,
  stroke?: string,
  lineWidth = 1
): void {
  if (pts.length === 0) return;
  ctx.beginPath();
  ctx.moveTo(Math.round(pts[0].x), Math.round(pts[0].y));
  for (let i = 1; i < pts.length; i++) {
    ctx.lineTo(Math.round(pts[i].x), Math.round(pts[i].y));
  }
  ctx.closePath();
  if (fill) {
    ctx.fillStyle = fill;
    ctx.fill();
  }
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = lineWidth;
    ctx.stroke();
  }
}

/** Draw a horizontal isometric quad lying flat at height z. */
export function isoQuad(
  ctx: CanvasRenderingContext2D,
  u0: number,
  v0: number,
  u1: number,
  v1: number,
  z: number,
  fill?: string,
  stroke?: string
): void {
  poly(
    ctx,
    [
      isoToScreenFloat(u0, v0, z),
      isoToScreenFloat(u1, v0, z),
      isoToScreenFloat(u1, v1, z),
      isoToScreenFloat(u0, v1, z)
    ],
    fill,
    stroke
  );
}

/** Draw an isometric wall facing +v (front-right, toward the viewer). */
export function isoFaceV(
  ctx: CanvasRenderingContext2D,
  u0: number,
  u1: number,
  v: number,
  z0: number,
  z1: number,
  fill?: string,
  stroke?: string
): void {
  poly(
    ctx,
    [
      isoToScreenFloat(u0, v, z0),
      isoToScreenFloat(u1, v, z0),
      isoToScreenFloat(u1, v, z1),
      isoToScreenFloat(u0, v, z1)
    ],
    fill,
    stroke
  );
}

/** Draw an isometric wall facing -u (front-left, toward the viewer). */
export function isoFaceU(
  ctx: CanvasRenderingContext2D,
  u: number,
  v0: number,
  v1: number,
  z0: number,
  z1: number,
  fill?: string,
  stroke?: string
): void {
  poly(
    ctx,
    [
      isoToScreenFloat(u, v0, z0),
      isoToScreenFloat(u, v1, z0),
      isoToScreenFloat(u, v1, z1),
      isoToScreenFloat(u, v0, z1)
    ],
    fill,
    stroke
  );
}

/** Draw a crisp integer-aligned pixel line using Bresenham's algorithm. */
export function pxLine(
  ctx: CanvasRenderingContext2D,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  color: string,
  thickness = 1
): void {
  let ax = Math.round(x0);
  let ay = Math.round(y0);
  const bx = Math.round(x1);
  const by = Math.round(y1);
  const dx = Math.abs(bx - ax);
  const dy = -Math.abs(by - ay);
  const sx = ax < bx ? 1 : -1;
  const sy = ay < by ? 1 : -1;
  let err = dx + dy;
  ctx.fillStyle = color;
  for (;;) {
    ctx.fillRect(ax, ay, thickness, thickness);
    if (ax === bx && ay === by) break;
    const e2 = 2 * err;
    if (e2 >= dy) {
      err += dy;
      ax += sx;
    }
    if (e2 <= dx) {
      err += dx;
      ay += sy;
    }
  }
}

/** Draw a crisp pixel ellipse centered at (cx, cy). */
export function pxEllipse(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  color: string
): void {
  ctx.fillStyle = color;
  const rxi = Math.round(rx);
  const ryi = Math.round(ry);
  for (let dy = -ryi; dy <= ryi; dy++) {
    const t = 1 - (dy * dy) / (ryi * ryi + 0.001);
    if (t < 0) continue;
    const hw = Math.round(rxi * Math.sqrt(t));
    ctx.fillRect(Math.round(cx - hw), Math.round(cy + dy), hw * 2 + 1, 1);
  }
}

/** Draw a clean pixel box outline for a 3D isometric cuboid (u0..u1, v0..v1, z0..z1). */
export function isoBox(
  ctx: CanvasRenderingContext2D,
  u0: number,
  u1: number,
  v0: number,
  v1: number,
  z0: number,
  z1: number,
  colors: {
    top: string;
    frontV: string; // facing +v (down-right)
    frontU: string; // facing -u (down-left)
    outline?: string;
  }
): void {
  // Draw back-most visible sides first, then top
  isoFaceU(ctx, u0, v0, v1, z0, z1, colors.frontU, colors.outline);
  isoFaceV(ctx, u0, u1, v1, z0, z1, colors.frontV, colors.outline);
  isoQuad(ctx, u0, v0, u1, v1, z1, colors.top, colors.outline);
}

/** Subtle deterministic hash for cobblestone / brick color variation. */
export function tileHash(a: number, b: number, seed = 13): number {
  let n = Math.imul(a, 374761393) + Math.imul(b, 668265263) + Math.imul(seed, 1442695041);
  n = (n ^ (n >>> 13)) >>> 0;
  n = Math.imul(n, 1274126177) >>> 0;
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}
