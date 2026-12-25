import * as THREE from 'three';
import type { Physics } from '../../game/physics';
import { box, cylinder, merge, part, shadowed, solid } from '../build';
import { LIGHTHOUSE } from '../layout';
import { addSolid, DARK_WOOD } from './props';

/** The striped tower, with a climbable staircase winding up the outside. */
export function buildLighthouse(
  scene: THREE.Scene,
  physics: Physics,
): { spot: THREE.Vector3; update(time: number): void } {
  const tower = new THREE.Group();
  tower.position.set(LIGHTHOUSE.x, LIGHTHOUSE.height, LIGHTHOUSE.z);
  scene.add(tower);

  const parts: THREE.BufferGeometry[] = [part(cylinder(2.9, 3.1, 0.5, 24), '#8b867c', { at: [0, 0, 0] })];
  const bands = 7;
  for (let i = 0; i < bands; i++) {
    const radius = (n: number) => 2.55 - n * 0.06;
    parts.push(
      part(cylinder(radius(i + 1), radius(i), 2, 24), i % 2 ? '#c94a3b' : '#f5efe2', {
        at: [0, i * 2 + 1, 0],
      }),
    );
  }
  parts.push(
    part(cylinder(2.9, 2.5, 0.4, 24), '#4a4d52', { at: [0, 14.2, 0] }),
    part(cylinder(1.5, 1.5, 0.5, 16), '#f5efe2', { at: [0, 14.6, 0] }),
    part(new THREE.ConeGeometry(2, 1.5, 16), '#c94a3b', { at: [0, 17.4, 0] }),
    part(new THREE.IcosahedronGeometry(0.2, 1), '#e3b84a', { at: [0, 18.3, 0] }),
  );
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    parts.push(
      part(cylinder(0.05, 0.05, 1.9, 5), '#4a4d52', { at: [Math.cos(a) * 1.45, 15.75, Math.sin(a) * 1.45] }),
    );
    parts.push(
      part(cylinder(0.04, 0.04, 0.9, 5), '#4a4d52', { at: [Math.cos(a) * 2.75, 14.8, Math.sin(a) * 2.75] }),
    );
  }
  parts.push(
    part(new THREE.TorusGeometry(2.75, 0.045, 5, 32).rotateX(Math.PI / 2), '#4a4d52', { at: [0, 15.25, 0] }),
  );

  // An outside staircase winds up to a small landing with the map piece.
  const start = Math.atan2(-LIGHTHOUSE.z, -LIGHTHOUSE.x);
  const steps = 30;
  const landing = 3;
  let spot = new THREE.Vector3();
  for (let i = 0; i < steps + landing; i++) {
    const a = start + i * 0.42;
    const top = Math.min(i + 1, steps) * 0.3;
    const [cos, sin] = [Math.cos(a), Math.sin(a)];
    parts.push(
      part(box(2, 0.28, 1.72), i % 2 ? '#a89f90' : '#b7ae9e', {
        at: [cos * 3.3, top - 0.14, sin * 3.3],
        turn: [0, -a, 0],
      }),
    );
    parts.push(part(cylinder(0.035, 0.035, 0.95, 5), '#4a4d52', { at: [cos * 4.2, top + 0.47, sin * 4.2] }));
    if (i > 0) {
      const b = a - 0.42;
      const lower = Math.min(i, steps) * 0.3;
      const from = new THREE.Vector3(Math.cos(b) * 4.2, lower + 0.93, Math.sin(b) * 4.2);
      const to = new THREE.Vector3(cos * 4.2, top + 0.93, sin * 4.2);
      parts.push(part(new THREE.TubeGeometry(new THREE.LineCurve3(from, to), 1, 0.04, 5), '#4a4d52'));
    }
    if (i === steps + landing - 1) spot = new THREE.Vector3(cos * 3.4, top + 1.05, sin * 3.4);
  }
  addSolid(tower, physics, parts);

  const door = start - 0.42;
  tower.add(
    shadowed(
      new THREE.Mesh(
        merge([
          part(box(0.2, 2, 1.1), DARK_WOOD, {
            at: [Math.cos(door) * 2.55, 1.2, Math.sin(door) * 2.55],
            turn: [0, -door, 0],
          }),
          part(new THREE.IcosahedronGeometry(0.06, 1), '#e3b84a', {
            at: [Math.cos(door - 0.13) * 2.68, 1.15, Math.sin(door - 0.13) * 2.68],
          }),
        ]),
        solid(),
      ),
    ),
  );

  const lamp = new THREE.Mesh(
    new THREE.IcosahedronGeometry(0.55, 2),
    new THREE.MeshBasicMaterial({ color: new THREE.Color('#fff0b8').multiplyScalar(2.2) }),
  );
  lamp.position.y = 15.8;
  tower.add(lamp);
  const beams = new THREE.Group();
  beams.position.y = 15.8;
  for (const side of [-1, 1]) {
    const cone = new THREE.CylinderGeometry(0.35, 3, 34, 20, 1, true);
    cone.translate(0, -17, 0);
    cone.rotateZ((side * Math.PI) / 2);
    // Fades to nothing at the far end, so the beam has no visible edge.
    const p = cone.attributes.position;
    const fade = Float32Array.from(
      { length: p.count * 3 },
      (_, i) => (1 - Math.abs(p.getX(Math.floor(i / 3))) / 34) * 0.16,
    );
    cone.setAttribute('color', new THREE.BufferAttribute(fade, 3));
    const beam = new THREE.Mesh(
      cone,
      new THREE.MeshBasicMaterial({
        color: '#fff3c4',
        vertexColors: true,
        transparent: true,
        depthWrite: false,
        fog: false,
        blending: THREE.AdditiveBlending,
      }),
    );
    beam.renderOrder = 2; // Drawn after the sea.
    beams.add(beam);
  }
  tower.add(beams);
  return { spot: spot.add(tower.position), update: (time) => void (beams.rotation.y = time * 0.5) };
}
