import RAPIER from '@dimforge/rapier3d-compat';
import * as THREE from 'three';
import type { Physics } from '../../game/physics';
import { box, cylinder, merge, part, shadowed, solid } from '../build';

export const WOOD = '#8a6239';
export const DARK_WOOD = '#5f4227';
export const PALE_WOOD = '#b08a5c';

function createCrate(size: number): THREE.Mesh {
  const parts = [part(box(size * 0.94, size * 0.94, size * 0.94), PALE_WOOD)];
  const edge = size / 2 - 0.05;
  for (const a of [-edge, edge]) {
    for (const b of [-edge, edge]) {
      parts.push(
        part(box(size, 0.1, 0.1), WOOD, { at: [0, a, b] }),
        part(box(0.1, size, 0.1), WOOD, { at: [a, 0, b] }),
        part(box(0.1, 0.1, size), WOOD, { at: [a, b, 0] }),
      );
    }
  }
  for (const side of [-1, 1]) {
    parts.push(
      part(box(0.09, size * 1.15, 0.03), WOOD, { at: [0, 0, side * size * 0.48], turn: [0, 0, 0.78] }),
    );
    parts.push(
      part(box(0.03, size * 1.15, 0.09), WOOD, { at: [side * size * 0.48, 0, 0], turn: [0.78, 0, 0] }),
    );
  }
  return shadowed(new THREE.Mesh(merge(parts), solid()));
}

function createBarrel(): THREE.Mesh {
  const profile = [
    [0, -0.5],
    [0.3, -0.5],
    [0.37, -0.25],
    [0.4, 0],
    [0.37, 0.25],
    [0.3, 0.5],
    [0, 0.5],
  ];
  const shape = new THREE.LatheGeometry(
    profile.map(([x, y]) => new THREE.Vector2(x, y)),
    14,
  );
  const parts = [part(shape, WOOD)];
  for (const [y, r] of [
    [-0.3, 0.375],
    [0.3, 0.375],
    [0, 0.41],
  ])
    parts.push(part(cylinder(r, r, 0.06, 14), '#4a4a4c', { at: [0, y, 0] }));
  return shadowed(new THREE.Mesh(merge(parts), solid()));
}

export function addCrate(
  scene: THREE.Scene,
  physics: Physics,
  x: number,
  y: number,
  z: number,
  size = 1,
  turn = 0,
): void {
  const crate = createCrate(size);
  crate.position.set(x, y, z);
  crate.rotation.y = turn;
  scene.add(crate);
  physics.addProp(crate, RAPIER.ColliderDesc.cuboid(size / 2, size / 2, size / 2), size / 2);
}

export function addBarrel(
  scene: THREE.Scene,
  physics: Physics,
  x: number,
  y: number,
  z: number,
  lying = false,
): void {
  const barrel = createBarrel();
  barrel.position.set(x, y, z);
  if (lying) barrel.rotation.x = Math.PI / 2;
  scene.add(barrel);
  physics.addProp(barrel, RAPIER.ColliderDesc.cylinder(0.5, 0.39), 0.45);
}

/** Adds a mesh that is also solid. */
export function addSolid(
  parent: THREE.Object3D,
  physics: Physics,
  parts: THREE.BufferGeometry[],
  material = solid(),
): THREE.Mesh {
  const mesh = shadowed(new THREE.Mesh(merge(parts), material));
  parent.add(mesh);
  physics.addStatic(mesh);
  return mesh;
}
