/** Where everything sits on the island. Units are metres, sea level is y = 0. */

export interface Pad {
  x: number;
  z: number;
  /** Ground height of the flat area. */
  height: number;
  /** Radius that is completely flat. */
  radius: number;
  /** Distance over which it blends back into the natural terrain. */
  blend: number;
}

export const SPAWN = { x: 9, z: 62 };

export const CAMP: Pad = { x: 10, z: 50, height: 2.6, radius: 6, blend: 9 };
export const WRECK: Pad = { x: -55, z: 22, height: 0.9, radius: 8, blend: 9 };
export const STONES: Pad = { x: -12, z: -20, height: 16, radius: 9.5, blend: 9 };
export const LIGHTHOUSE: Pad = { x: 50, z: -32, height: 6, radius: 6, blend: 15 };

export const PADS: Pad[] = [CAMP, WRECK, STONES, LIGHTHOUSE];

/** The chest is buried at one of these, chosen at random each game. */
export const TREASURE_SITES = [
  { x: 42, z: 26 },
  { x: -38, z: -44 },
  { x: 16, z: -56 },
  { x: -24, z: 46 },
];

/** True when a spot is free for scattered plants and rocks. */
export function isClear(x: number, z: number, margin: number): boolean {
  if (Math.hypot(x - SPAWN.x, z - SPAWN.z) < 4 + margin) return false;
  if (PADS.some((p) => Math.hypot(x - p.x, z - p.z) < p.radius + margin)) return false;
  return TREASURE_SITES.every((s) => Math.hypot(x - s.x, z - s.z) > Math.max(1.8, 3 + margin));
}
