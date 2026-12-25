import * as THREE from 'three';
import { addWind, cylinder, merge, part, rock, solid } from './build';
import { isClear } from './layout';
import { createRandom, noise } from './noise';
import { heightAt, normalAt } from './terrain';

/** Something solid the player and crates should bump into. */
export type Obstacle =
  | { kind: 'trunk'; x: number; y: number; z: number; radius: number; height: number }
  | { kind: 'rock'; points: Float32Array; matrix: THREE.Matrix4 };

const PALM_HEIGHT = 7;

/** Sideways lean of the trunk at a given fraction of its height. */
const lean = (t: number) => 1.5 * t * t;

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

function createPalmTrunk(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const segments = 13;
  for (let i = 0; i < segments; i++) {
    const t = i / segments;
    const width = 0.27 - 0.12 * t;
    parts.push(
      part(cylinder(width * 1.14, width * 0.92, PALM_HEIGHT / segments + 0.04, 8), i % 2 ? '#93704a' : '#a58159', {
        at: [lean(t + 0.5 / segments), (t + 0.5 / segments) * PALM_HEIGHT, 0],
        turn: [0, i * 0.4, -Math.atan((2 * 1.5 * t) / PALM_HEIGHT)],
      }),
    );
  }
  return merge(parts);
}

function createPalmCrown(): THREE.BufferGeometry {
  const frond = createFrond();
  const greens = ['#4f9a35', '#5fae3f', '#3f8a33'];
  const parts: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 11; i++) {
    parts.push(part(frond, greens[i % 3], { turn: [0, (i / 11) * Math.PI * 2, i % 2 ? 0.3 : 0], scale: i % 2 ? 0.85 : 1 }));
  }
  for (let i = 0; i < 4; i++) {
    const a = i * 1.7;
    parts.push(part(new THREE.IcosahedronGeometry(0.17, 1), '#5b3a1e', { at: [Math.cos(a) * 0.24, -0.2, Math.sin(a) * 0.24] }));
  }
  return merge(parts);
}

function createBush(): THREE.BufferGeometry {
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

function createGrassTuft(): THREE.BufferGeometry {
  const blade = new THREE.BufferGeometry();
  blade.setAttribute('position', new THREE.Float32BufferAttribute([-0.035, 0, 0, 0.035, 0, 0, 0.05, 0.5, 0.08], 3));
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

function createFlower(color: string): THREE.BufferGeometry {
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

interface ScatterRule {
  count: number;
  minHeight: number;
  maxHeight: number;
  maxSlope: number;
  margin: number;
  /** Minimum gap between instances. */
  spacing: number;
  scale: [number, number];
  /** Follow the slope instead of standing upright. */
  tilt?: boolean;
  sink?: number;
  clumped?: boolean;
}

function scatter(random: () => number, rule: ScatterRule): THREE.Matrix4[] {
  const result: THREE.Matrix4[] = [];
  const placed: { x: number; z: number }[] = [];
  const up = new THREE.Vector3(0, 1, 0);
  for (let tries = 0; tries < rule.count * 25 && result.length < rule.count; tries++) {
    const angle = random() * Math.PI * 2;
    const radius = Math.sqrt(random()) * 92;
    const x = Math.cos(angle) * radius;
    const z = Math.sin(angle) * radius;
    const y = heightAt(x, z);
    if (y < rule.minHeight || y > rule.maxHeight || !isClear(x, z, rule.margin)) continue;
    const normal = normalAt(x, z);
    if (1 - normal.y > rule.maxSlope) continue;
    if (rule.clumped && noise(x * 0.09 + 40, z * 0.09) < random() * 0.9 - 0.45) continue;
    if (rule.spacing > 0) {
      if (placed.some((p) => Math.hypot(p.x - x, p.z - z) < rule.spacing)) continue;
      placed.push({ x, z });
    }
    const size = rule.scale[0] + random() * (rule.scale[1] - rule.scale[0]);
    const rotation = new THREE.Quaternion().setFromAxisAngle(up, random() * Math.PI * 2);
    if (rule.tilt) rotation.premultiply(new THREE.Quaternion().setFromUnitVectors(up, normal));
    result.push(
      new THREE.Matrix4().compose(
        new THREE.Vector3(x, y - (rule.sink ?? 0.05) * size, z),
        rotation,
        new THREE.Vector3(size, size, size),
      ),
    );
  }
  return result;
}

function instances(
  geometry: THREE.BufferGeometry,
  material: THREE.Material,
  matrices: THREE.Matrix4[],
  castShadow = true,
): THREE.InstancedMesh {
  const mesh = new THREE.InstancedMesh(geometry, material, matrices.length);
  matrices.forEach((matrix, i) => mesh.setMatrixAt(i, matrix));
  mesh.castShadow = castShadow;
  mesh.receiveShadow = true;
  mesh.computeBoundingSphere();
  return mesh;
}

export function createPlants(): { group: THREE.Group; obstacles: Obstacle[] } {
  const random = createRandom(2024);
  const group = new THREE.Group();
  const obstacles: Obstacle[] = [];

  const palms = scatter(random, {
    count: 95, minHeight: 1.3, maxHeight: 9, maxSlope: 0.14, margin: 2, spacing: 4.2, scale: [0.8, 1.3], clumped: true,
  });
  const trunk = createPalmTrunk();
  const crown = createPalmCrown();
  const crownOffset = new THREE.Matrix4().makeTranslation(lean(1), PALM_HEIGHT, 0);
  const leafMaterial = solid({ side: THREE.DoubleSide, roughness: 0.6 });
  addWind(leafMaterial, 0.008);
  group.add(instances(trunk, solid(), palms));
  group.add(instances(crown, leafMaterial, palms.map((m) => m.clone().multiply(crownOffset))));
  for (const matrix of palms) {
    const e = matrix.elements;
    const scale = Math.hypot(e[0], e[1], e[2]);
    obstacles.push({ kind: 'trunk', x: e[12], y: e[13], z: e[14], radius: 0.28 * scale, height: 3.5 * scale });
  }

  for (let variant = 0; variant < 3; variant++) {
    const shape = rock(variant + 1);
    const matrices = scatter(random, {
      count: 22, minHeight: -1.5, maxHeight: 14, maxSlope: 0.4, margin: 2.5, spacing: 5, scale: [0.4, 1.7], tilt: true, sink: 0.2,
    });
    group.add(instances(merge([part(shape, ['#8f8579', '#9b9184', '#7d756b'][variant])]), solid({ roughness: 1 }), matrices));
    const points = new Float32Array(shape.attributes.position.array);
    for (const matrix of matrices) obstacles.push({ kind: 'rock', points, matrix });
  }

  const bushMaterial = solid({ side: THREE.DoubleSide });
  addWind(bushMaterial, 0.05);
  group.add(
    instances(createBush(), bushMaterial, scatter(random, {
      count: 170, minHeight: 2.6, maxHeight: 13, maxSlope: 0.22, margin: 1, spacing: 1.6, scale: [0.7, 1.5], clumped: true,
    })),
  );

  const grassMaterial = solid({ side: THREE.DoubleSide });
  addWind(grassMaterial, 0.2);
  group.add(
    instances(createGrassTuft(), grassMaterial, scatter(random, {
      count: 9000, minHeight: 2.75, maxHeight: 17, maxSlope: 0.22, margin: -4, spacing: 0, scale: [0.6, 1.4],
    }), false),
  );

  for (const color of ['#ff6f91', '#ffffff', '#ffa63d']) {
    const flowerMaterial = solid();
    addWind(flowerMaterial, 0.15);
    group.add(
      instances(createFlower(color), flowerMaterial, scatter(random, {
        count: 160, minHeight: 2.9, maxHeight: 15, maxSlope: 0.2, margin: 0, spacing: 0, scale: [0.8, 1.4], clumped: true,
      }), false),
    );
  }
  return { group, obstacles };
}
