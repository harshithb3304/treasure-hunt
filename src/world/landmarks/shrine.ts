import RAPIER from '@dimforge/rapier3d-compat';
import * as THREE from 'three';
import type { Physics, Prop } from '../../game/physics';
import { box, cylinder, merge, part, shadowed, solid } from '../build';
import { STONES } from '../layout';
import { createRandom } from '../noise';
import { addSolid } from './props';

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
  private readonly runes = new THREE.MeshStandardMaterial({
    color: '#4a5a5c',
    emissive: '#38f0d0',
    emissiveIntensity: 0.12,
  });
  private strayTime = 0;
  private rise = 0;

  constructor(
    scene: THREE.Scene,
    private readonly physics: Physics,
  ) {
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
            at: [Math.cos(a) * inner, 1.1 + m * 0.42, Math.sin(a) * inner],
            turn: [0, Math.PI / 2 - a, i % 2 ? 0.5 : 0],
          }),
        );
      }
    }
    addSolid(circle, physics, stones, solid({ roughness: 1 }));
    circle.add(new THREE.Mesh(merge(marks), this.runes));
    circle.add(
      new THREE.Mesh(
        merge([
          part(new THREE.RingGeometry(1.15, 1.4, 32).rotateX(-Math.PI / 2), '#ffffff', {
            at: [0, 0.03, 3.6],
          }),
        ]),
        this.runes,
      ),
    );

    this.plateMesh = shadowed(
      new THREE.Mesh(merge([part(cylinder(1.05, 1.1, 0.16, 24), '#a9a48f')]), solid()),
    );
    this.plateMesh.position.copy(this.plate).y += 0.03;
    scene.add(this.plateMesh);

    this.altar = shadowed(
      new THREE.Mesh(
        merge([
          part(box(1.3, 0.25, 1.3), '#8d8f88', { at: [0, 0.12, 0] }),
          part(cylinder(0.42, 0.55, 0.8, 8), '#9a9b91', { at: [0, 0.62, 0] }),
          part(box(1.05, 0.18, 1.05), '#8d8f88', { at: [0, 1.08, 0] }),
        ]),
        solid({ roughness: 1 }),
      ),
    );
    this.altar.position.set(STONES.x, STONES.height - 1.4, STONES.z - 0.5);
    scene.add(this.altar);
    this.altarBody = physics.world.createRigidBody(
      RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(
        this.altar.position.x,
        this.altar.position.y,
        this.altar.position.z,
      ),
    );
    physics.world.createCollider(
      RAPIER.ColliderDesc.cuboid(0.55, 0.58, 0.55).setTranslation(0, 0.58, 0),
      this.altarBody,
    );

    const block = shadowed(
      new THREE.Mesh(
        merge([
          part(box(1.14, 1.14, 1.14), '#b0a78c'),
          part(box(1.2, 0.16, 1.2), '#968d74', { at: [0, 0.52, 0] }),
          part(box(1.2, 0.16, 1.2), '#968d74', { at: [0, -0.52, 0] }),
        ]),
        solid({ roughness: 1 }),
      ),
    );
    const blockRunes = new THREE.Mesh(
      merge(
        [0, 1, 2, 3].map((i) =>
          part(box(0.4, 0.4, 0.03), '#ffffff', {
            at: [Math.sin((i * Math.PI) / 2) * 0.575, 0, Math.cos((i * Math.PI) / 2) * 0.575],
            turn: [0, (i * Math.PI) / 2, 0],
          }),
        ),
      ),
      this.runes,
    );
    block.add(blockRunes);
    block.position.copy(this.home);
    scene.add(block);
    this.block = physics.addProp(block, RAPIER.ColliderDesc.cuboid(0.6, 0.6, 0.6), 0.6, {
      density: 0.9,
      friction: 0.6,
      upright: true,
    });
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
    this.runes.emissiveIntensity = this.solved
      ? 1.9 + Math.sin(time * 2.5) * 0.4
      : 0.3 + Math.sin(time * 1.5) * 0.15;
  }
}
