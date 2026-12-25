import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { noise } from './noise';

/** Helpers for sculpting models out of simple coloured shapes. */

export interface Placement {
  at?: [number, number, number];
  turn?: [number, number, number];
  scale?: [number, number, number] | number;
}

/** Bakes a colour and position into a shape so many can be merged into one mesh. */
export function part(
  geometry: THREE.BufferGeometry,
  color: THREE.ColorRepresentation,
  { at = [0, 0, 0], turn = [0, 0, 0], scale = 1 }: Placement = {},
): THREE.BufferGeometry {
  const flat = geometry.index ? geometry.toNonIndexed() : geometry.clone();
  for (const name of Object.keys(flat.attributes)) {
    if (name !== 'position') flat.deleteAttribute(name);
  }
  const size =
    typeof scale === 'number' ? new THREE.Vector3(scale, scale, scale) : new THREE.Vector3(...scale);
  flat.applyMatrix4(
    new THREE.Matrix4().compose(
      new THREE.Vector3(...at),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(...turn)),
      size,
    ),
  );
  const count = flat.attributes.position.count;
  const colors = new Float32Array(count * 3);
  const tint = new THREE.Color(color);
  for (let i = 0; i < count; i++) tint.toArray(colors, i * 3);
  flat.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return flat;
}

export function merge(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const merged = mergeGeometries(parts);
  merged.computeVertexNormals();
  return merged;
}

export function box(w: number, h: number, d: number): THREE.BoxGeometry {
  return new THREE.BoxGeometry(w, h, d);
}

export function cylinder(top: number, bottom: number, height: number, sides = 10): THREE.CylinderGeometry {
  return new THREE.CylinderGeometry(top, bottom, height, sides);
}

/** A lumpy boulder about one metre in radius. */
export function rock(seed: number, detail = 2): THREE.BufferGeometry {
  const geometry = new THREE.IcosahedronGeometry(1, detail);
  const p = geometry.attributes.position;
  const v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const lump = noise(v.x * 1.4 + seed * 7.3, v.y * 1.4 + v.z * 1.9 + seed);
    v.multiplyScalar(1 + lump * 0.28);
    v.y *= 0.78;
    p.setXYZ(i, v.x, v.y, v.z);
  }
  return geometry;
}

export function solid(options: THREE.MeshStandardMaterialParameters = {}): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, ...options });
}

export function shadowed<T extends THREE.Object3D>(object: T): T {
  object.traverse((child) => {
    child.castShadow = true;
    child.receiveShadow = true;
  });
  return object;
}

const windTime = { value: 0 };

export function updateWind(time: number): void {
  windTime.value = time;
}

/** Makes an instanced plant sway, more so further from its root. */
export function addWind(material: THREE.Material, strength: number): void {
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uWind = windTime;
    shader.vertexShader = `uniform float uWind;\n${shader.vertexShader}`.replace(
      '#include <begin_vertex>',
      /* glsl */ `
        #include <begin_vertex>
        float phase = instanceMatrix[3].x * 0.35 + instanceMatrix[3].z * 0.27;
        float reach = dot(position, position) * ${strength.toFixed(5)};
        transformed.x += sin(uWind * 1.7 + phase + position.y) * reach;
        transformed.z += cos(uWind * 1.3 + phase + position.x) * reach * 0.7;
      `,
    );
  };
  material.customProgramCacheKey = () => `wind-${strength}`;
}
