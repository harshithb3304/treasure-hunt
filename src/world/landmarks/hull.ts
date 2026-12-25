import * as THREE from 'three';
import { part } from '../build';

export interface Hull {
  length: number;
  width: number;
  height: number;
  rows: number;
  columns: number;
  colors: string[];
  /** Decides which planks have rotted away. */
  missing?: (side: number, row: number, column: number) => boolean;
}

/** Point on a hull running along Z. `s` goes stern to bow (-1..1), `t` keel to rail (0..1). */
export function hullPoint(hull: Hull, side: number, s: number, t: number): THREE.Vector3 {
  const width = hull.width * (1 - Math.abs(s) ** 2.6) + 0.04;
  const angle = (t * Math.PI) / 2;
  return new THREE.Vector3(
    side * width * Math.sin(angle) ** 0.75,
    hull.height * (1 + 0.3 * s * s) * (1 - Math.cos(angle)) + 0.25 * s * s * hull.height,
    s * hull.length * 0.5 * (1 + 0.06 * t),
  );
}

export function hullPlanks(hull: Hull): THREE.BufferGeometry[] {
  const parts: THREE.BufferGeometry[] = [];
  for (const side of [-1, 1]) {
    for (let row = 0; row < hull.rows; row++) {
      for (let column = 0; column < hull.columns; column++) {
        if (hull.missing?.(side, row, column)) continue;
        const s0 = (column / hull.columns) * 2 - 1;
        const s1 = ((column + 1) / hull.columns) * 2 - 1;
        const t0 = row / hull.rows;
        const t1 = (row + 0.94) / hull.rows;
        const [a, b, c, d] = [
          hullPoint(hull, side, s0, t0),
          hullPoint(hull, side, s1, t0),
          hullPoint(hull, side, s1, t1),
          hullPoint(hull, side, s0, t1),
        ];
        const quad = new THREE.BufferGeometry();
        const corners = side > 0 ? [a, d, c, a, c, b] : [a, b, c, a, c, d];
        quad.setAttribute(
          'position',
          new THREE.Float32BufferAttribute(
            corners.flatMap((p) => p.toArray()),
            3,
          ),
        );
        parts.push(part(quad, hull.colors[(row * 5 + Math.floor(column / 3)) % hull.colors.length]));
      }
    }
  }
  return parts;
}
