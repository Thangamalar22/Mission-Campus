export const GAME_WIDTH = 640;
export const GAME_HEIGHT = 360;

/** Origin of the 2:1 isometric coordinate grid inside the 640x360 world */
export const ISO_OX = 266;
export const ISO_OY = 196;

export interface IsoPoint {
  u: number; // Along the street: negative = bottom-left, positive = top-right
  v: number; // Depth across street: negative = shops, positive = sidewalk -> road
  z?: number; // Height above ground in pixels
}

export interface ScreenPoint {
  x: number;
  y: number;
}

/**
 * Exact 2:1 isometric projection:
 *   +u goes up-right   (+2px, -1px)
 *   +v goes down-right (+2px, +1px)
 *   +z goes straight up (0px, -1px)
 */
export function isoToScreen(u: number, v: number, z = 0): ScreenPoint {
  return {
    x: Math.round(ISO_OX + u + v),
    y: Math.round(ISO_OY - u * 0.5 + v * 0.5 - z)
  };
}

export function isoToScreenFloat(u: number, v: number, z = 0): ScreenPoint {
  return {
    x: ISO_OX + u + v,
    y: ISO_OY - u * 0.5 + v * 0.5 - z
  };
}

export function screenToIso(x: number, y: number): { u: number; v: number } {
  const dx = x - ISO_OX;
  const dy = y - ISO_OY;
  return {
    u: dx * 0.5 - dy,
    v: dx * 0.5 + dy
  };
}

/** Sort key for depth ordering in 2:1 iso where +v and -u are closer to the viewer */
export function isoDepth(u: number, v: number, bias = 0): number {
  return v - u * 0.5 + bias;
}

/** Sidewalk walkable bounds (in isometric coordinates) */
export const SIDEWALK_BOUNDS = {
  uMin: -215,
  uMax: 235,
  vMin: -12,
  vMax: 51
};

export const SHELTER_ZONE = {
  uMin: -40,
  uMax: 42,
  vMin: 2,
  vMax: 36
};

export const TIMETABLE_POS = { u: -28, v: 8 };
export const BUS_STOP_POLE_POS = { u: -54, v: 46 };
export const BUS_ROAD_V = 92;
export const BUS_STOP_U = 12;
