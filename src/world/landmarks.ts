import RAPIER from '@dimforge/rapier3d-compat';
import * as THREE from 'three';
import type { Physics, Prop } from '../game/physics';
import { box, cylinder, merge, part, rock, shadowed, solid } from './build';
import { CAMP, LIGHTHOUSE, SPAWN, STONES, WRECK } from './layout';
import { createRandom } from './noise';
import { heightAt } from './terrain';

const WOOD = '#8a6239';
const DARK_WOOD = '#5f4227';
const PALE_WOOD = '#b08a5c';

export interface Landmarks {
  /** Where each map piece floats, in hunt order. */
  pieceSpots: THREE.Vector3[];
  shrine: Shrine;
  update(dt: number, time: number): void;
}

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
    parts.push(part(box(0.09, size * 1.15, 0.03), WOOD, { at: [0, 0, side * size * 0.48], turn: [0, 0, 0.78] }));
    parts.push(part(box(0.03, size * 1.15, 0.09), WOOD, { at: [side * size * 0.48, 0, 0], turn: [0.78, 0, 0] }));
  }
  return shadowed(new THREE.Mesh(merge(parts), solid()));
}

function createBarrel(): THREE.Mesh {
  const profile = [[0, -0.5], [0.3, -0.5], [0.37, -0.25], [0.4, 0], [0.37, 0.25], [0.3, 0.5], [0, 0.5]];
  const shape = new THREE.LatheGeometry(profile.map(([x, y]) => new THREE.Vector2(x, y)), 14);
  const parts = [part(shape, WOOD)];
  for (const [y, r] of [[-0.3, 0.375], [0.3, 0.375], [0, 0.41]]) parts.push(part(cylinder(r, r, 0.06, 14), '#4a4a4c', { at: [0, y, 0] }));
  return shadowed(new THREE.Mesh(merge(parts), solid()));
}

function addCrate(scene: THREE.Scene, physics: Physics, x: number, y: number, z: number, size = 1, turn = 0): void {
  const crate = createCrate(size);
  crate.position.set(x, y, z);
  crate.rotation.y = turn;
  scene.add(crate);
  physics.addProp(crate, RAPIER.ColliderDesc.cuboid(size / 2, size / 2, size / 2), size / 2);
}

function addBarrel(scene: THREE.Scene, physics: Physics, x: number, y: number, z: number, lying = false): void {
  const barrel = createBarrel();
  barrel.position.set(x, y, z);
  if (lying) barrel.rotation.x = Math.PI / 2;
  scene.add(barrel);
  physics.addProp(barrel, RAPIER.ColliderDesc.cylinder(0.5, 0.39), 0.45);
}

/** Adds a mesh that is also solid. */
function addSolid(parent: THREE.Object3D, physics: Physics, parts: THREE.BufferGeometry[], material = solid()): THREE.Mesh {
  const mesh = shadowed(new THREE.Mesh(merge(parts), material));
  parent.add(mesh);
  physics.addStatic(mesh);
  return mesh;
}

function buildCamp(scene: THREE.Scene, physics: Physics): { spot: THREE.Vector3; update(time: number): void } {
  const camp = new THREE.Group();
  camp.position.set(CAMP.x, CAMP.height, CAMP.z);
  scene.add(camp);

  // Canvas tent: two sloped sides, a closed back and an open front.
  const cloth = new THREE.BufferGeometry();
  const [w, h, d] = [1.7, 2.3, 1.9];
  const roof = [-w, 0, -d, -w, 0, d, 0, h, d, -w, 0, -d, 0, h, d, 0, h, -d, w, 0, d, w, 0, -d, 0, h, -d, w, 0, d, 0, h, -d, 0, h, d];
  const back = [-w, 0, -d, 0, h, -d, w, 0, -d];
  const flaps = [-w, 0, d, 0, h, d, -1.15, 0, d + 0.35, w, 0, d, 1.15, 0, d + 0.35, 0, h, d];
  cloth.setAttribute('position', new THREE.Float32BufferAttribute([...roof, ...back, ...flaps], 3));
  const tentTurn: [number, number, number] = [0, 0.5, 0];
  const tentAt: [number, number, number] = [-3.3, 0, -2.6];
  const tent = addSolid(camp, physics, [part(cloth, '#e9d9b4', { at: tentAt, turn: tentTurn })], solid({ side: THREE.DoubleSide }));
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
    parts.push(part(rock(i, 1), '#77706a', { at: [Math.cos(a) * 0.75, 0.05, Math.sin(a) * 0.75], scale: 0.2 }));
  }
  for (let i = 0; i < 5; i++) parts.push(part(cylinder(0.06, 0.08, 1, 6), '#3a2618', { at: [0, 0.22, 0], turn: [1.1, i * 1.26, 0] }));
  parts.push(
    part(cylinder(0.27, 0.27, 2, 9), WOOD, { at: [0.3, 0.25, -2.2], turn: [0, 0.15, Math.PI / 2] }),
    part(cylinder(0.27, 0.27, 1.8, 9), WOOD, { at: [2.3, 0.25, 0.5], turn: [Math.PI / 2, 0, 0.1] }),
    part(cylinder(0.4, 0.5, 0.6, 10), DARK_WOOD, { at: [-1.7, 0.3, 1.5] }),
    part(cylinder(0.37, 0.4, 0.04, 10), '#d3b083', { at: [-1.7, 0.62, 1.5] }),
  );
  addSolid(camp, physics, parts);

  const flames: THREE.Mesh[] = [];
  for (const [color, size] of [['#ff5a12', 0.42], ['#ff9a1f', 0.3], ['#ffe27a', 0.17]] as const) {
    const cone = new THREE.ConeGeometry(size, size * 3, 7);
    cone.translate(0, size * 1.5, 0);
    const flame = new THREE.Mesh(cone, new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(1.7) }));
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
  addSolid(boat, physics, [
    ...hullPlanks({ length: 4.2, width: 0.85, height: 0.85, rows: 4, columns: 10, colors: ['#3f7f8c', '#4b8f9b', '#e8dcc0'] }),
    part(box(1.4, 0.06, 0.32), PALE_WOOD, { at: [0, 0.55, 0.5] }),
    part(box(1.3, 0.06, 0.32), PALE_WOOD, { at: [0, 0.55, -0.8] }),
    part(cylinder(0.03, 0.03, 2.6, 6), PALE_WOOD, { at: [0.35, 0.66, 0], turn: [Math.PI / 2, 0, 0.1] }),
    part(box(0.16, 0.03, 0.5), PALE_WOOD, { at: [0.3, 0.66, 1.45] }),
  ], solid({ side: THREE.DoubleSide }));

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

interface Hull {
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
function hullPoint(hull: Hull, side: number, s: number, t: number): THREE.Vector3 {
  const width = hull.width * (1 - Math.abs(s) ** 2.6) + 0.04;
  const angle = (t * Math.PI) / 2;
  return new THREE.Vector3(
    side * width * Math.sin(angle) ** 0.75,
    hull.height * (1 + 0.3 * s * s) * (1 - Math.cos(angle)) + 0.25 * s * s * hull.height,
    s * hull.length * 0.5 * (1 + 0.06 * t),
  );
}

function hullPlanks(hull: Hull): THREE.BufferGeometry[] {
  const parts: THREE.BufferGeometry[] = [];
  for (const side of [-1, 1]) {
    for (let row = 0; row < hull.rows; row++) {
      for (let column = 0; column < hull.columns; column++) {
        if (hull.missing?.(side, row, column)) continue;
        const s0 = (column / hull.columns) * 2 - 1;
        const s1 = ((column + 1) / hull.columns) * 2 - 1;
        const t0 = row / hull.rows;
        const t1 = (row + 0.94) / hull.rows;
        const [a, b, c, d] = [hullPoint(hull, side, s0, t0), hullPoint(hull, side, s1, t0), hullPoint(hull, side, s1, t1), hullPoint(hull, side, s0, t1)];
        const quad = new THREE.BufferGeometry();
        const corners = side > 0 ? [a, d, c, a, c, b] : [a, b, c, a, c, d];
        quad.setAttribute('position', new THREE.Float32BufferAttribute(corners.flatMap((p) => p.toArray()), 3));
        parts.push(part(quad, hull.colors[(row * 5 + Math.floor(column / 3)) % hull.colors.length]));
      }
    }
  }
  return parts;
}

function buildWreck(scene: THREE.Scene, physics: Physics): THREE.Vector3 {
  const random = createRandom(77);
  const wreck = new THREE.Group();
  wreck.position.set(WRECK.x, WRECK.height - 0.75, WRECK.z);
  wreck.rotation.set(0.04, -0.15, 0.1);
  scene.add(wreck);

  // The side facing inland (+X) has a hole big enough to walk through.
  const inHole = (side: number, s: number) => side > 0 && s > -0.36 && s < 0.26;
  const hull: Hull = {
    length: 15, width: 2.9, height: 3.4, rows: 8, columns: 18, colors: [DARK_WOOD, '#6e4d2e', '#573b22', '#7a583a'],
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
        [0, 0.25, 0.5, 0.75, 1, 1.06].map((t) => hullPoint(hull, side, s, t).multiply(new THREE.Vector3(0.98, 1, 1))),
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
  mast.add(shadowed(new THREE.Mesh(merge([part(sail, '#ece2cb', { at: [0, -0.15, 0] })]), solid({ side: THREE.DoubleSide }))));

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

/** The stone circle puzzle: weigh down the plate and the altar rises. */
export class Shrine {
  readonly plate = new THREE.Vector3(STONES.x, STONES.height, STONES.z + 3.6);
  readonly pieceSpot = new THREE.Vector3(STONES.x, STONES.height + 1.75, STONES.z - 0.5);
  solved = false;
  onSolved: () => void = () => undefined;
  onReset: () => void = () => undefined;

  private readonly home = new THREE.Vector3(STONES.x - 3.8, STONES.height + 0.62, STONES.z + 3.6);
  private readonly block: Prop;
  private readonly plateMesh: THREE.Mesh;
  private readonly altar: THREE.Mesh;
  private readonly altarBody: RAPIER.RigidBody;
  private readonly runes = new THREE.MeshStandardMaterial({ color: '#4a5a5c', emissive: '#38f0d0', emissiveIntensity: 0.12 });
  private strayTime = 0;
  private rise = 0;

  constructor(scene: THREE.Scene, private readonly physics: Physics) {
    const circle = new THREE.Group();
    circle.position.set(STONES.x, STONES.height, STONES.z);
    scene.add(circle);
    const stones: THREE.BufferGeometry[] = [];
    const marks: THREE.BufferGeometry[] = [];
    const random = createRandom(9);
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 2 + 0.2;
      const height = 3 + random() * 1.3;
      const at: [number, number, number] = [Math.cos(a) * 7.6, height / 2 - 0.3, Math.sin(a) * 7.6];
      const turn: [number, number, number] = [0, Math.PI / 2 - a, (random() - 0.5) * 0.14];
      const slab = box(1.35, height, 0.75);
      const p = slab.attributes.position;
      for (let v = 0; v < p.count; v++) if (p.getY(v) > 0) p.setX(v, p.getX(v) * 0.72);
      stones.push(part(slab, ['#8d8f88', '#7f827c', '#999a90'][i % 3], { at, turn }));
      const inner = 7.6 - 0.385;
      for (let m = 0; m < 3; m++) {
        marks.push(
          part(box(m % 2 ? 0.34 : 0.1, 0.09 + (m % 2 ? 0 : 0.22), 0.05), '#ffffff', {
            at: [Math.cos(a) * inner, 1.1 + m * 0.42, Math.sin(a) * inner], turn: [0, Math.PI / 2 - a, i % 2 ? 0.5 : 0],
          }),
        );
      }
    }
    addSolid(circle, physics, stones, solid({ roughness: 1 }));
    circle.add(new THREE.Mesh(merge(marks), this.runes));
    circle.add(new THREE.Mesh(
      merge([part(new THREE.RingGeometry(1.15, 1.4, 32).rotateX(-Math.PI / 2), '#ffffff', { at: [0, 0.03, 3.6] })]),
      this.runes,
    ));

    this.plateMesh = shadowed(new THREE.Mesh(merge([part(cylinder(1.05, 1.1, 0.16, 24), '#a9a48f')]), solid()));
    this.plateMesh.position.copy(this.plate).y += 0.03;
    scene.add(this.plateMesh);

    this.altar = shadowed(new THREE.Mesh(
      merge([
        part(box(1.3, 0.25, 1.3), '#8d8f88', { at: [0, 0.12, 0] }),
        part(cylinder(0.42, 0.55, 0.8, 8), '#9a9b91', { at: [0, 0.62, 0] }),
        part(box(1.05, 0.18, 1.05), '#8d8f88', { at: [0, 1.08, 0] }),
      ]),
      solid({ roughness: 1 }),
    ));
    this.altar.position.set(STONES.x, STONES.height - 1.4, STONES.z - 0.5);
    scene.add(this.altar);
    this.altarBody = physics.world.createRigidBody(
      RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(this.altar.position.x, this.altar.position.y, this.altar.position.z),
    );
    physics.world.createCollider(RAPIER.ColliderDesc.cuboid(0.55, 0.58, 0.55).setTranslation(0, 0.58, 0), this.altarBody);

    const block = shadowed(new THREE.Mesh(
      merge([
        part(box(1.14, 1.14, 1.14), '#b0a78c'),
        part(box(1.2, 0.16, 1.2), '#968d74', { at: [0, 0.52, 0] }),
        part(box(1.2, 0.16, 1.2), '#968d74', { at: [0, -0.52, 0] }),
      ]),
      solid({ roughness: 1 }),
    ));
    const blockRunes = new THREE.Mesh(
      merge([0, 1, 2, 3].map((i) => part(box(0.4, 0.4, 0.03), '#ffffff', {
        at: [Math.sin((i * Math.PI) / 2) * 0.575, 0, Math.cos((i * Math.PI) / 2) * 0.575],
        turn: [0, (i * Math.PI) / 2, 0],
      }))),
      this.runes,
    );
    block.add(blockRunes);
    block.position.copy(this.home);
    scene.add(block);
    this.block = physics.addProp(block, RAPIER.ColliderDesc.cuboid(0.6, 0.6, 0.6), 0.6, { density: 0.9, friction: 0.6, upright: true });
  }

  /** Height of the altar's top while it is rising beneath this point, otherwise null. */
  risingUnder(point: THREE.Vector3): number | null {
    if (!this.solved || this.rise >= 1) return null;
    const { x, y, z } = this.altar.position;
    return Math.max(Math.abs(point.x - x), Math.abs(point.z - z)) < 0.95 ? y + 1.17 : null;
  }

  update(dt: number, time: number): void {
    const at = this.block.body.translation();
    if (!this.solved) {
      if (Math.hypot(at.x - this.plate.x, at.z - this.plate.z) < 0.8) {
        this.solved = true;
        this.block.body.setBodyType(RAPIER.RigidBodyType.Fixed, true);
        this.onSolved();
      }
      // A block wedged against the outer stones could never be freed, so it goes home.
      const stray = Math.hypot(at.x - STONES.x, at.z - STONES.z) > 5.9;
      this.strayTime = stray ? this.strayTime + dt : 0;
      if (this.strayTime > 2) {
        this.strayTime = 0;
        this.physics.moveProp(this.block, this.home);
        this.onReset();
      }
    } else if (this.rise < 1) {
      this.rise = Math.min(1, this.rise + dt / 2.2);
      const y = STONES.height - 1.4 + 1.4 * this.rise;
      this.altar.position.y = y;
      this.altarBody.setNextKinematicTranslation({ x: this.altar.position.x, y, z: this.altar.position.z });
      // Moving platforms grip the player's feet, so stop being one once in place.
      if (this.rise === 1) {
        this.altarBody.setBodyType(RAPIER.RigidBodyType.Fixed, true);
        this.altarBody.setTranslation({ x: this.altar.position.x, y, z: this.altar.position.z }, true);
      }
      this.plateMesh.position.y = STONES.height + 0.03 - 0.06 * this.rise;
    }
    this.runes.emissiveIntensity = this.solved ? 1.9 + Math.sin(time * 2.5) * 0.4 : 0.3 + Math.sin(time * 1.5) * 0.15;
  }
}

function buildLighthouse(scene: THREE.Scene, physics: Physics): { spot: THREE.Vector3; update(time: number): void } {
  const tower = new THREE.Group();
  tower.position.set(LIGHTHOUSE.x, LIGHTHOUSE.height, LIGHTHOUSE.z);
  scene.add(tower);

  const parts: THREE.BufferGeometry[] = [part(cylinder(2.9, 3.1, 0.5, 24), '#8b867c', { at: [0, 0, 0] })];
  const bands = 7;
  for (let i = 0; i < bands; i++) {
    const radius = (n: number) => 2.55 - n * 0.06;
    parts.push(part(cylinder(radius(i + 1), radius(i), 2, 24), i % 2 ? '#c94a3b' : '#f5efe2', { at: [0, i * 2 + 1, 0] }));
  }
  parts.push(
    part(cylinder(2.9, 2.5, 0.4, 24), '#4a4d52', { at: [0, 14.2, 0] }),
    part(cylinder(1.5, 1.5, 0.5, 16), '#f5efe2', { at: [0, 14.6, 0] }),
    part(new THREE.ConeGeometry(2, 1.5, 16), '#c94a3b', { at: [0, 17.4, 0] }),
    part(new THREE.IcosahedronGeometry(0.2, 1), '#e3b84a', { at: [0, 18.3, 0] }),
  );
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    parts.push(part(cylinder(0.05, 0.05, 1.9, 5), '#4a4d52', { at: [Math.cos(a) * 1.45, 15.75, Math.sin(a) * 1.45] }));
    parts.push(part(cylinder(0.04, 0.04, 0.9, 5), '#4a4d52', { at: [Math.cos(a) * 2.75, 14.8, Math.sin(a) * 2.75] }));
  }
  parts.push(part(new THREE.TorusGeometry(2.75, 0.045, 5, 32).rotateX(Math.PI / 2), '#4a4d52', { at: [0, 15.25, 0] }));

  // An outside staircase winds up to a small landing with the map piece.
  const start = Math.atan2(-LIGHTHOUSE.z, -LIGHTHOUSE.x);
  const steps = 30;
  const landing = 3;
  let spot = new THREE.Vector3();
  for (let i = 0; i < steps + landing; i++) {
    const a = start + i * 0.42;
    const top = Math.min(i + 1, steps) * 0.3;
    const [cos, sin] = [Math.cos(a), Math.sin(a)];
    parts.push(part(box(2, 0.28, 1.72), i % 2 ? '#a89f90' : '#b7ae9e', { at: [cos * 3.3, top - 0.14, sin * 3.3], turn: [0, -a, 0] }));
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
  tower.add(shadowed(new THREE.Mesh(
    merge([
      part(box(0.2, 2, 1.1), DARK_WOOD, { at: [Math.cos(door) * 2.55, 1.2, Math.sin(door) * 2.55], turn: [0, -door, 0] }),
      part(new THREE.IcosahedronGeometry(0.06, 1), '#e3b84a', { at: [Math.cos(door - 0.13) * 2.68, 1.15, Math.sin(door - 0.13) * 2.68] }),
    ]),
    solid(),
  )));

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
    const fade = Float32Array.from({ length: p.count * 3 }, (_, i) => (1 - Math.abs(p.getX(Math.floor(i / 3))) / 34) * 0.16);
    cone.setAttribute('color', new THREE.BufferAttribute(fade, 3));
    const beam = new THREE.Mesh(cone, new THREE.MeshBasicMaterial({
      color: '#fff3c4', vertexColors: true, transparent: true, depthWrite: false, fog: false, blending: THREE.AdditiveBlending,
    }));
    beam.renderOrder = 2; // Drawn after the sea.
    beams.add(beam);
  }
  tower.add(beams);
  return { spot: spot.add(tower.position), update: (time) => void (beams.rotation.y = time * 0.5) };
}

export function createLandmarks(scene: THREE.Scene, physics: Physics): Landmarks {
  const camp = buildCamp(scene, physics);
  const wreckSpot = buildWreck(scene, physics);
  const shrine = new Shrine(scene, physics);
  const lighthouse = buildLighthouse(scene, physics);
  return {
    pieceSpots: [camp.spot, wreckSpot, shrine.pieceSpot, lighthouse.spot],
    shrine,
    update(dt, time) {
      camp.update(time);
      shrine.update(dt, time);
      lighthouse.update(time);
    },
  };
}
