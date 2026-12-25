import * as THREE from 'three';
import type { Physics } from '../../game/physics';
import { box, cylinder, part, rock, solid } from '../build';
import { CAMP, SPAWN } from '../layout';
import { heightAt } from '../terrain';
import { hullPlanks } from './hull';
import { addBarrel, addCrate, addSolid, DARK_WOOD, PALE_WOOD, WOOD } from './props';

/** Where the explorer lands: a tent, a campfire and the rowboat. */
export function buildCamp(
  scene: THREE.Scene,
  physics: Physics,
): { spot: THREE.Vector3; update(time: number): void } {
  const camp = new THREE.Group();
  camp.position.set(CAMP.x, CAMP.height, CAMP.z);
  scene.add(camp);

  // Canvas tent: two sloped sides, a closed back and an open front.
  const cloth = new THREE.BufferGeometry();
  const [w, h, d] = [1.7, 2.3, 1.9];
  const roof = [
    -w,
    0,
    -d,
    -w,
    0,
    d,
    0,
    h,
    d,
    -w,
    0,
    -d,
    0,
    h,
    d,
    0,
    h,
    -d,
    w,
    0,
    d,
    w,
    0,
    -d,
    0,
    h,
    -d,
    w,
    0,
    d,
    0,
    h,
    -d,
    0,
    h,
    d,
  ];
  const back = [-w, 0, -d, 0, h, -d, w, 0, -d];
  const flaps = [-w, 0, d, 0, h, d, -1.15, 0, d + 0.35, w, 0, d, 1.15, 0, d + 0.35, 0, h, d];
  cloth.setAttribute('position', new THREE.Float32BufferAttribute([...roof, ...back, ...flaps], 3));
  const tentTurn: [number, number, number] = [0, 0.5, 0];
  const tentAt: [number, number, number] = [-3.3, 0, -2.6];
  const tent = addSolid(
    camp,
    physics,
    [part(cloth, '#e9d9b4', { at: tentAt, turn: tentTurn })],
    solid({ side: THREE.DoubleSide }),
  );
  tent.receiveShadow = false;
  const place = (x: number, y: number, z: number): [number, number, number] => {
    const p = new THREE.Vector3(x, y, z).applyEuler(new THREE.Euler(...tentTurn));
    return [p.x + tentAt[0], p.y, p.z + tentAt[2]];
  };
  addSolid(camp, physics, [
    part(cylinder(0.05, 0.06, h + 0.3, 6), DARK_WOOD, { at: place(0, h / 2 + 0.1, d) }),
    part(cylinder(0.05, 0.06, h + 0.3, 6), DARK_WOOD, { at: place(0, h / 2 + 0.1, -d) }),
    part(box(1, 0.16, 2.6), '#b5483a', { at: place(-0.5, 0.08, -0.3), turn: tentTurn }),
    part(box(0.7, 0.14, 0.45), '#f3ead6', { at: place(-0.5, 0.2, -1.2), turn: tentTurn }),
  ]);

  // Campfire with seats and the stump that holds the first map piece.
  const parts: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2;
    parts.push(
      part(rock(i, 1), '#77706a', { at: [Math.cos(a) * 0.75, 0.05, Math.sin(a) * 0.75], scale: 0.2 }),
    );
  }
  for (let i = 0; i < 5; i++)
    parts.push(part(cylinder(0.06, 0.08, 1, 6), '#3a2618', { at: [0, 0.22, 0], turn: [1.1, i * 1.26, 0] }));
  parts.push(
    part(cylinder(0.27, 0.27, 2, 9), WOOD, { at: [0.3, 0.25, -2.2], turn: [0, 0.15, Math.PI / 2] }),
    part(cylinder(0.27, 0.27, 1.8, 9), WOOD, { at: [2.3, 0.25, 0.5], turn: [Math.PI / 2, 0, 0.1] }),
    part(cylinder(0.4, 0.5, 0.6, 10), DARK_WOOD, { at: [-1.7, 0.3, 1.5] }),
    part(cylinder(0.37, 0.4, 0.04, 10), '#d3b083', { at: [-1.7, 0.62, 1.5] }),
  );
  addSolid(camp, physics, parts);

  const flames: THREE.Mesh[] = [];
  for (const [color, size] of [
    ['#ff5a12', 0.42],
    ['#ff9a1f', 0.3],
    ['#ffe27a', 0.17],
  ] as const) {
    const cone = new THREE.ConeGeometry(size, size * 3, 7);
    cone.translate(0, size * 1.5, 0);
    const flame = new THREE.Mesh(
      cone,
      new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(1.7) }),
    );
    flame.position.y = 0.12;
    flames.push(flame);
    camp.add(flame);
  }
  const glow = new THREE.PointLight('#ff8a3a', 14, 12);
  glow.position.y = 1;
  camp.add(glow);

  addCrate(scene, physics, CAMP.x + 3.6, CAMP.height + 0.5, CAMP.z - 2.8, 1, 0.3);
  addCrate(scene, physics, CAMP.x + 3.5, CAMP.height + 1.35, CAMP.z - 2.8, 0.7, 0.8);
  addBarrel(scene, physics, CAMP.x + 4.6, CAMP.height + 0.5, CAMP.z - 1.7);

  // The rowboat the player arrived in.
  const boatX = SPAWN.x + 5;
  const boatZ = SPAWN.z + 5;
  const boat = new THREE.Group();
  boat.position.set(boatX, heightAt(boatX, boatZ) - 0.12, boatZ);
  boat.rotation.set(0.05, 0.35, 0.09);
  scene.add(boat);
  addSolid(
    boat,
    physics,
    [
      ...hullPlanks({
        length: 4.2,
        width: 0.85,
        height: 0.85,
        rows: 4,
        columns: 10,
        colors: ['#3f7f8c', '#4b8f9b', '#e8dcc0'],
      }),
      part(box(1.4, 0.06, 0.32), PALE_WOOD, { at: [0, 0.55, 0.5] }),
      part(box(1.3, 0.06, 0.32), PALE_WOOD, { at: [0, 0.55, -0.8] }),
      part(cylinder(0.03, 0.03, 2.6, 6), PALE_WOOD, { at: [0.35, 0.66, 0], turn: [Math.PI / 2, 0, 0.1] }),
      part(box(0.16, 0.03, 0.5), PALE_WOOD, { at: [0.3, 0.66, 1.45] }),
    ],
    solid({ side: THREE.DoubleSide }),
  );

  return {
    spot: new THREE.Vector3(CAMP.x - 1.7, CAMP.height + 1.15, CAMP.z + 1.5),
    update(time) {
      flames.forEach((flame, i) => {
        const flicker = Math.sin(time * (9 + i * 3) + i) * 0.14 + Math.sin(time * 17 + i * 2) * 0.08;
        flame.scale.set(1 - flicker * 0.5, 1 + flicker, 1 - flicker * 0.5);
        flame.rotation.y = time * (1 + i);
      });
      glow.intensity = 14 + Math.sin(time * 11) * 3 + Math.sin(time * 23) * 2;
    },
  };
}
