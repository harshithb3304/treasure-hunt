import * as THREE from 'three';
import type { Physics } from '../../game/physics';
import { box, cylinder, merge, part, shadowed, solid } from '../build';
import { WRECK } from '../layout';
import { createRandom } from '../noise';
import { type Hull, hullPlanks, hullPoint } from './hull';
import { addBarrel, addCrate, addSolid, DARK_WOOD, PALE_WOOD } from './props';

/** The broken ship on the west beach. Returns where its map piece floats. */
export function buildWreck(scene: THREE.Scene, physics: Physics): THREE.Vector3 {
  const random = createRandom(77);
  const wreck = new THREE.Group();
  wreck.position.set(WRECK.x, WRECK.height - 0.75, WRECK.z);
  wreck.rotation.set(0.04, -0.15, 0.1);
  scene.add(wreck);

  // The side facing inland (+X) has a hole big enough to walk through.
  const inHole = (side: number, s: number) => side > 0 && s > -0.36 && s < 0.26;
  const hull: Hull = {
    length: 15,
    width: 2.9,
    height: 3.4,
    rows: 8,
    columns: 18,
    colors: [DARK_WOOD, '#6e4d2e', '#573b22', '#7a583a'],
    missing: (side, row, column) => {
      const s = ((column + 0.5) / 18) * 2 - 1;
      return inHole(side, s) || (row > 2 && random() < 0.17);
    },
  };
  const parts = hullPlanks(hull);
  for (let i = 0; i <= 12; i++) {
    const s = (i / 12) * 1.84 - 0.92;
    for (const side of [-1, 1]) {
      if (inHole(side, s)) continue;
      const curve = new THREE.CatmullRomCurve3(
        [0, 0.25, 0.5, 0.75, 1, 1.06].map((t) =>
          hullPoint(hull, side, s, t).multiply(new THREE.Vector3(0.98, 1, 1)),
        ),
      );
      parts.push(part(new THREE.TubeGeometry(curve, 8, 0.1, 5), PALE_WOOD));
    }
  }
  parts.push(
    part(cylinder(0.2, 0.26, 4.6, 9), PALE_WOOD, { at: [-0.4, 2.4, -3.2], turn: [0.12, 0, 0.22] }),
    part(box(0.35, 0.9, 0.35), DARK_WOOD, { at: [0, 1.2, 7.5], turn: [-0.5, 0, 0] }),
    part(cylinder(0.07, 0.16, 3.6, 7), PALE_WOOD, { at: [0, 4.5, 8.8], turn: [1.15, 0, 0] }),
  );
  addSolid(wreck, physics, parts, solid({ side: THREE.DoubleSide }));

  // Fallen mast with a torn sail draped over the sand.
  const mast = new THREE.Group();
  mast.position.set(WRECK.x + 5.5, WRECK.height + 0.2, WRECK.z - 5.5);
  mast.rotation.y = 0.9;
  scene.add(mast);
  addSolid(mast, physics, [
    part(cylinder(0.13, 0.22, 7, 9), PALE_WOOD, { turn: [Math.PI / 2, 0, 0] }),
    part(cylinder(0.08, 0.08, 3.6, 7), PALE_WOOD, { at: [0, 0.12, 1.6], turn: [0, 0, Math.PI / 2] }),
  ]);
  const sail = new THREE.PlaneGeometry(3.2, 3, 8, 8);
  sail.rotateX(-Math.PI / 2);
  const p = sail.attributes.position;
  for (let i = 0; i < p.count; i++) {
    p.setY(i, 0.02 + Math.abs(Math.sin(p.getX(i) * 2.2 + p.getZ(i)) * 0.16) + random() * 0.05);
  }
  mast.add(
    shadowed(
      new THREE.Mesh(
        merge([part(sail, '#ece2cb', { at: [0, -0.15, 0] })]),
        solid({ side: THREE.DoubleSide }),
      ),
    ),
  );

  // Cargo spilled across the opening: push through it to get inside.
  const ground = WRECK.height;
  const x = WRECK.x + 3.6;
  addCrate(scene, physics, x, ground + 0.5, WRECK.z - 1.3, 1, 0.1);
  addCrate(scene, physics, x + 0.1, ground + 0.5, WRECK.z - 0.1, 1, -0.1);
  addCrate(scene, physics, x, ground + 1.4, WRECK.z - 0.7, 0.8, 0.4);
  addBarrel(scene, physics, x + 0.2, ground + 0.5, WRECK.z + 1);
  addBarrel(scene, physics, x + 1.7, ground + 0.42, WRECK.z + 2.4, true);
  addBarrel(scene, physics, x + 1.9, ground + 0.5, WRECK.z - 2.8);
  return new THREE.Vector3(WRECK.x - 0.6, WRECK.height + 1.05, WRECK.z);
}
