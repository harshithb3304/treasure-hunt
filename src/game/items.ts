import * as THREE from 'three';
import { cylinder, merge, part, shadowed, solid } from '../world/build';
import { isClear } from '../world/layout';
import { createRandom } from '../world/noise';
import type { Obstacle } from '../world/plants';
import { heightAt, normalAt } from '../world/terrain';
import { coinGeometry, GOLD } from './treasure';

/** A floating map piece. */
export function createScroll(): THREE.Group {
  const scroll = new THREE.Group();
  const paper = new THREE.Mesh(
    merge([
      part(cylinder(0.1, 0.1, 0.62, 12), '#f3deb0', { turn: [0, 0, Math.PI / 2] }),
      part(cylinder(0.065, 0.065, 0.66, 10), '#c9a86e', { turn: [0, 0, Math.PI / 2] }),
      part(cylinder(0.112, 0.112, 0.1, 12), '#c0392b', { turn: [0, 0, Math.PI / 2] }),
    ]),
    solid({ emissive: '#6b4a14', emissiveIntensity: 0.6 }),
  );
  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(0.5, 0.012, 6, 40),
    new THREE.MeshBasicMaterial({ color: new THREE.Color('#ffd76a').multiplyScalar(1.6) }),
  );
  ring.rotation.x = Math.PI / 2;
  scroll.add(shadowed(paper), ring);
  return scroll;
}

/** The pillar of light that shows the next goal. */
export function createBeam(): THREE.Mesh<THREE.CylinderGeometry, THREE.ShaderMaterial> {
  const geometry = new THREE.CylinderGeometry(0.7, 0.7, 70, 24, 1, true);
  geometry.translate(0, 35, 0);
  const beam = new THREE.Mesh(
    geometry,
    new THREE.ShaderMaterial({
      uniforms: { uOpacity: { value: 0 } },
      vertexShader:
        'varying float vUp; void main() { vUp = uv.y; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader:
        'uniform float uOpacity; varying float vUp; void main() { gl_FragColor = vec4(1.3, 0.42, 0.02, (1.0 - vUp * vUp) * uOpacity); }',
      transparent: true,
      depthWrite: false,
    }),
  );
  beam.renderOrder = 2; // Drawn after the sea.
  beam.visible = false;
  return beam;
}

/** Picks open, walkable spots for the bonus coins. */
function coinSpots(count: number, obstacles: Obstacle[]): THREE.Vector3[] {
  const random = createRandom(4242);
  const blocked = obstacles.map((o) =>
    o.kind === 'trunk' ? [o.x, o.z] : [o.matrix.elements[12], o.matrix.elements[14]],
  );
  const spots: THREE.Vector3[] = [];
  while (spots.length < count) {
    const x = random() * 150 - 75;
    const z = random() * 150 - 75;
    const y = heightAt(x, z);
    if (y < 0.7 || normalAt(x, z).y < 0.88 || !isClear(x, z, 1)) continue;
    if (blocked.some(([bx, bz]) => Math.hypot(bx - x, bz - z) < 2.6)) continue;
    if (spots.some((s) => Math.hypot(s.x - x, s.z - z) < 13)) continue;
    spots.push(new THREE.Vector3(x, y + 0.75, z));
  }
  return spots;
}

export function createCoins(count: number, obstacles: Obstacle[]): THREE.Mesh[] {
  return coinSpots(count, obstacles).map((spot) => {
    const coin = new THREE.Mesh(coinGeometry, GOLD);
    coin.position.copy(spot);
    coin.scale.setScalar(2.6);
    coin.castShadow = true;
    return coin;
  });
}
