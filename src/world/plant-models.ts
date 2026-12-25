import * as THREE from 'three';
import { cylinder, merge, part } from './build';

export const PALM_HEIGHT = 7;

/** Sideways lean of the trunk at a given fraction of its height. */
export const lean = (t: number) => 1.5 * t * t;

function createFrond(): THREE.BufferGeometry {
  const positions: number[] = [];
  const length = 3.4;
  const spine = (t: number) => new THREE.Vector3(t * length * (1 - 0.12 * t), 0.75 * t - 2.3 * t * t, 0);
  const steps = 15;
  for (let i = 0; i < steps; i++) {
    const a = spine(i / steps);
    const b = spine((i + 0.95) / steps);
    const t = (i + 0.5) / steps;
    const width = 0.85 * Math.sin(Math.PI * Math.min(1, t * 0.88 + 0.12)) + 0.1;
    for (const side of [-1, 1]) {
      const tip = [b.x + 0.35, b.y - width * 0.42, side * width];
      const [p, q] = side > 0 ? [a, b] : [b, a];
      positions.push(p.x, p.y, p.z, ...tip, q.x, q.y, q.z);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  return geometry;
}

export function createPalmTrunk(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const segments = 13;
  for (let i = 0; i < segments; i++) {
    const t = i / segments;
    const width = 0.27 - 0.12 * t;
    parts.push(
      part(
        cylinder(width * 1.14, width * 0.92, PALM_HEIGHT / segments + 0.04, 8),
        i % 2 ? '#93704a' : '#a58159',
        {
          at: [lean(t + 0.5 / segments), (t + 0.5 / segments) * PALM_HEIGHT, 0],
          turn: [0, 0, -Math.atan((2 * 1.5 * t) / PALM_HEIGHT)],
        },
      ),
    );
  }
  return merge(parts);
}

export function createPalmCrown(): THREE.BufferGeometry {
  const frond = createFrond();
  const greens = ['#4f9a35', '#5fae3f', '#3f8a33'];
  const parts: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 11; i++) {
    parts.push(
      part(frond, greens[i % 3], {
        turn: [0, (i / 11) * Math.PI * 2, i % 2 ? 0.3 : 0],
        scale: i % 2 ? 0.85 : 1,
      }),
    );
  }
  for (let i = 0; i < 4; i++) {
    const a = i * 1.7;
    parts.push(
      part(new THREE.IcosahedronGeometry(0.17, 1), '#5b3a1e', {
        at: [Math.cos(a) * 0.24, -0.2, Math.sin(a) * 0.24],
      }),
    );
  }
  return merge(parts);
}

export function createBush(): THREE.BufferGeometry {
  const leaf = new THREE.ConeGeometry(0.16, 1.1, 4);
  leaf.translate(0, 0.55, 0);
  const parts: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 16; i++) {
    parts.push(
      part(leaf, i % 3 ? '#4c9440' : '#77b54a', {
        turn: [0.35 + (i % 4) * 0.24, i * 2.4, 0],
        scale: [1, 0.75 + (i % 3) * 0.2, 0.35],
      }),
    );
  }
  return merge(parts);
}

export function createGrassTuft(): THREE.BufferGeometry {
  const blade = new THREE.BufferGeometry();
  blade.setAttribute(
    'position',
    new THREE.Float32BufferAttribute([-0.035, 0, 0, 0.035, 0, 0, 0.05, 0.5, 0.08], 3),
  );
  const parts: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 6; i++) {
    const a = i * 1.1;
    parts.push(
      part(blade, i % 2 ? '#7fb544' : '#5c9a38', {
        at: [Math.cos(a) * 0.12, 0, Math.sin(a) * 0.12],
        turn: [0, a, 0],
        scale: 0.7 + (i % 3) * 0.25,
      }),
    );
  }
  const merged = merge(parts);
  // Upward normals let grass catch the same light as the ground beneath it.
  const normals = merged.attributes.normal;
  for (let i = 0; i < normals.count; i++) normals.setXYZ(i, 0, 1, 0);
  return merged;
}

export function createFlower(color: string): THREE.BufferGeometry {
  const parts = [part(cylinder(0.015, 0.02, 0.4, 4), '#4c8a35', { at: [0, 0.2, 0] })];
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    parts.push(
      part(new THREE.IcosahedronGeometry(0.07, 0), color, {
        at: [Math.cos(a) * 0.08, 0.41, Math.sin(a) * 0.08],
        scale: [1, 0.35, 1],
      }),
    );
  }
  parts.push(part(new THREE.IcosahedronGeometry(0.045, 0), '#ffd84a', { at: [0, 0.43, 0] }));
  return merge(parts);
}
