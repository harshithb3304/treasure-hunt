import * as THREE from 'three';
import { PADS } from './layout';
import { fbm, lerp, noise, smoothstep } from './noise';

export const WORLD_SIZE = 280;
const SEGMENTS = 220;

function naturalHeight(x: number, z: number): number {
  const angle = Math.atan2(z, x);
  const shore = 78 + 13 * fbm(Math.cos(angle) * 1.7 + 5, Math.sin(angle) * 1.7 + 5);
  const d = Math.hypot(x, z) / shore;

  const beach = lerp(-7, 2.3, 1 - smoothstep(0.72, 1.3, d));
  const inland = (1 - smoothstep(0.35, 0.82, d)) * (2.6 + 5 * fbm(x * 0.028, z * 0.028));
  const hill = 13 * Math.exp(-((x + 12) ** 2 + (z + 20) ** 2) / (2 * 19 ** 2));
  const bumps = 0.25 * noise(x * 0.18, z * 0.18) * (1 - smoothstep(0.7, 0.9, d));
  return beach + inland + hill + bumps;
}

/** Ground height at any point, including the flat areas under landmarks. */
export function heightAt(x: number, z: number): number {
  let height = naturalHeight(x, z);
  for (const pad of PADS) {
    const distance = Math.hypot(x - pad.x, z - pad.z);
    height = lerp(height, pad.height, 1 - smoothstep(pad.radius, pad.radius + pad.blend, distance));
  }
  return height;
}

export function normalAt(x: number, z: number): THREE.Vector3 {
  const e = 0.6;
  return new THREE.Vector3(
    heightAt(x - e, z) - heightAt(x + e, z),
    2 * e,
    heightAt(x, z - e) - heightAt(x, z + e),
  ).normalize();
}

const SAND = new THREE.Color('#ecd29a');
const WET_SAND = new THREE.Color('#b8945f');
const SEABED = new THREE.Color('#8f8a62');
const GRASS = new THREE.Color('#6fa03a');
const DEEP_GRASS = new THREE.Color('#3f7a30');
const ROCK = new THREE.Color('#8b8073');

function groundColor(x: number, y: number, z: number, slope: number, out: THREE.Color): void {
  const patch = noise(x * 0.12, z * 0.12);
  out.copy(SEABED).lerp(WET_SAND, smoothstep(-3, -0.2, y));
  out.lerp(SAND, smoothstep(0.15, 0.9, y));
  const grass = smoothstep(2.2, 3.1, y + patch * 0.5);
  out.lerp(GRASS, grass);
  out.lerp(DEEP_GRASS, grass * smoothstep(-0.3, 0.7, patch));
  out.lerp(ROCK, smoothstep(0.2, 0.36, slope) * smoothstep(1.5, 3, y));
  out.multiplyScalar(0.94 + 0.12 * noise(x * 3.1, z * 3.1));
}

export interface Terrain {
  mesh: THREE.Mesh;
  vertices: Float32Array;
  indices: Uint32Array;
}

export function createTerrain(): Terrain {
  const grid = new THREE.PlaneGeometry(WORLD_SIZE, WORLD_SIZE, SEGMENTS, SEGMENTS);
  grid.rotateX(-Math.PI / 2);
  const position = grid.attributes.position;
  for (let i = 0; i < position.count; i++) {
    position.setY(i, heightAt(position.getX(i), position.getZ(i)));
  }
  const vertices = new Float32Array(position.array);
  const indices = new Uint32Array(grid.index!.array);

  // One colour per triangle gives the crisp low-poly look.
  const faceted = grid.toNonIndexed();
  faceted.computeVertexNormals();
  const p = faceted.attributes.position;
  const n = faceted.attributes.normal;
  const colors = new Float32Array(p.count * 3);
  const color = new THREE.Color();
  for (let i = 0; i < p.count; i += 3) {
    const x = (p.getX(i) + p.getX(i + 1) + p.getX(i + 2)) / 3;
    const y = (p.getY(i) + p.getY(i + 1) + p.getY(i + 2)) / 3;
    const z = (p.getZ(i) + p.getZ(i + 1) + p.getZ(i + 2)) / 3;
    groundColor(x, y, z, 1 - n.getY(i), color);
    for (let v = 0; v < 3; v++) color.toArray(colors, (i + v) * 3);
  }
  faceted.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  faceted.deleteAttribute('uv');

  const mesh = new THREE.Mesh(
    faceted,
    new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 }),
  );
  mesh.receiveShadow = true;
  mesh.castShadow = true;
  return { mesh, vertices, indices };
}
