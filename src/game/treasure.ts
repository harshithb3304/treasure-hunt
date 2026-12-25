import RAPIER from '@dimforge/rapier3d-compat';
import * as THREE from 'three';
import { box, cylinder, merge, part, rock, shadowed, solid } from '../world/build';
import { heightAt } from '../world/terrain';
import type { Physics } from './physics';

export const GOLD = new THREE.MeshStandardMaterial({
  color: '#ffb52e',
  metalness: 0.85,
  roughness: 0.3,
  emissive: '#a85a00',
  emissiveIntensity: 0.45,
});
const COIN_BURST = 70;
const GEMS = ['#e8364f', '#2fbf71', '#3f7cf0', '#b14be0'];

/** The X on the sand, and the chest underneath it. */
export class Treasure {
  readonly position: THREE.Vector3;
  opened = false;
  private readonly cross: THREE.Mesh;
  private readonly mound: THREE.Mesh;
  private readonly chest = new THREE.Group();
  private readonly lid = new THREE.Group();
  private readonly light = new THREE.PointLight('#ffcf5a', 0, 14);
  private progress = 0;
  private openTime = -1;
  private burst = 0;

  constructor(
    private readonly scene: THREE.Scene,
    private readonly physics: Physics,
    site: { x: number; z: number },
  ) {
    this.position = new THREE.Vector3(site.x, heightAt(site.x, site.z), site.z);

    this.cross = shadowed(
      new THREE.Mesh(
        merge([
          part(box(2.4, 0.12, 0.38), '#c23a2b', { at: [0, 0.08, 0], turn: [0, 0.78, 0] }),
          part(box(2.4, 0.12, 0.38), '#d4483a', { at: [0, 0.12, 0], turn: [0, -0.78, 0] }),
        ]),
        solid(),
      ),
    );
    this.cross.position.copy(this.position);
    this.cross.visible = false;

    const clods: THREE.BufferGeometry[] = [];
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2;
      clods.push(
        part(rock(i, 1), i % 2 ? '#c8a36a' : '#b18d58', {
          at: [Math.cos(a) * 1.35, 0, Math.sin(a) * 1.15],
          scale: [0.45, 0.35, 0.45],
        }),
      );
    }
    clods.push(
      part(new THREE.CircleGeometry(1.3, 20).rotateX(-Math.PI / 2), '#6e5232', { at: [0, 0.14, 0] }),
    );
    this.mound = shadowed(new THREE.Mesh(merge(clods), solid({ roughness: 1 })));
    this.mound.position.copy(this.position);
    this.mound.visible = false;

    this.buildChest();
    this.chest.position.copy(this.position);
    this.chest.visible = false;
    // Always in the scene but dark: adding a light mid-game would rebuild every material and stutter.
    this.light.position.copy(this.position).y += 1.5;
    scene.add(this.cross, this.mound, this.chest, this.light);
  }

  private buildChest(): void {
    const wood = solid({ roughness: 0.7 });
    const planks: THREE.BufferGeometry[] = [];
    for (let i = 0; i < 3; i++) {
      const y = 0.12 + i * 0.22;
      const color = i % 2 ? '#7d4a26' : '#8d562e';
      planks.push(
        part(box(1.4, 0.21, 0.08), color, { at: [0, y, 0.41] }),
        part(box(1.4, 0.21, 0.08), color, { at: [0, y, -0.41] }),
        part(box(0.08, 0.21, 0.8), color, { at: [0.67, y, 0] }),
        part(box(0.08, 0.21, 0.8), color, { at: [-0.67, y, 0] }),
      );
    }
    planks.push(part(box(1.36, 0.08, 0.84), '#5a341a', { at: [0, 0.05, 0] }));
    const trim: THREE.BufferGeometry[] = [];
    for (const x of [-0.7, 0.7])
      for (const z of [-0.44, 0.44]) trim.push(part(box(0.1, 0.7, 0.1), GOLD.color, { at: [x, 0.34, z] }));
    trim.push(
      part(box(1.5, 0.07, 0.06), GOLD.color, { at: [0, 0.66, 0.45] }),
      part(box(0.26, 0.3, 0.07), GOLD.color, { at: [0, 0.55, 0.47] }),
    );

    // Heaped coins that show once the lid is up.
    const heap = new THREE.SphereGeometry(0.6, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2);
    trim.push(part(heap, GOLD.color, { at: [0, 0.42, 0], scale: [1.02, 0.42, 0.6] }));
    this.chest.add(new THREE.Mesh(merge(planks), wood), new THREE.Mesh(merge(trim), GOLD));

    const dome = new THREE.CylinderGeometry(0.46, 0.46, 1.42, 12, 1, false, 0, Math.PI);
    dome.rotateZ(Math.PI / 2);
    const lidWood = new THREE.Mesh(
      merge([part(dome, '#8d562e', { at: [0, 0, 0.44], scale: [1, 0.8, 1] })]),
      solid({ side: THREE.DoubleSide }),
    );
    const bands = [-0.62, 0, 0.62].map((x) => {
      const band = new THREE.CylinderGeometry(0.485, 0.485, 0.1, 12, 1, false, 0, Math.PI);
      band.rotateZ(Math.PI / 2);
      return part(band, GOLD.color, { at: [x, 0, 0.44], scale: [1, 0.8, 1] });
    });
    this.lid.add(lidWood, new THREE.Mesh(merge(bands), GOLD));
    this.lid.position.set(0, 0.7, -0.44);
    this.chest.add(this.lid);
    shadowed(this.chest);
    // The lid is a thin shell, which would otherwise shade itself in stripes.
    lidWood.receiveShadow = false;
  }

  reveal(): void {
    this.cross.visible = true;
  }

  /** Shows how far digging has got, from 0 to 1. */
  setProgress(progress: number): void {
    this.progress = progress;
    this.cross.visible = progress < 0.25;
    this.mound.visible = progress > 0.05;
    this.mound.scale.setScalar(0.5 + progress * 0.5);
    this.chest.visible = progress > 0.3;
    this.chest.position.y = this.position.y - 1.2 + Math.max(0, progress - 0.3) * 1.5;
  }

  open(facing: THREE.Vector3): void {
    this.opened = true;
    this.openTime = 0;
    this.chest.rotation.y = Math.atan2(facing.x - this.position.x, facing.z - this.position.z);
    const turn = new THREE.Quaternion().setFromAxisAngle(THREE.Object3D.DEFAULT_UP, this.chest.rotation.y);
    this.physics.world.createCollider(
      RAPIER.ColliderDesc.cuboid(0.75, 0.38, 0.48)
        .setTranslation(this.position.x, this.position.y + 0.45, this.position.z)
        .setRotation(turn),
    );
  }

  update(dt: number): void {
    if (this.openTime < 0) return;
    this.openTime += dt;
    const settle = Math.min(1, this.openTime / 0.6);
    this.chest.position.y = this.position.y - 0.15 + settle * 0.23;
    const t = THREE.MathUtils.clamp((this.openTime - 0.7) / 0.8, 0, 1);
    this.lid.rotation.x = -1.9 * (1 - (1 - t) ** 3);
    this.light.intensity = t * 16;
    while (t > 0.35 && this.burst < COIN_BURST && this.burst < (this.openTime - 0.9) * 55) this.throwLoot();
  }

  private throwLoot(): void {
    const isGem = this.burst % 6 === 5;
    const mesh = isGem
      ? new THREE.Mesh(
          new THREE.OctahedronGeometry(0.1),
          new THREE.MeshStandardMaterial({
            color: GEMS[this.burst % GEMS.length],
            roughness: 0.08,
            metalness: 0.2,
            flatShading: true,
          }),
        )
      : new THREE.Mesh(coinGeometry, GOLD);
    mesh.castShadow = true;
    const angle = Math.random() * Math.PI * 2;
    const speed = 1 + Math.random() * 2.2;
    mesh.position
      .copy(this.position)
      .add(new THREE.Vector3(Math.cos(angle) * 0.3, 1.25, Math.sin(angle) * 0.2));
    this.scene.add(mesh);
    const shape = isGem ? RAPIER.ColliderDesc.ball(0.08) : RAPIER.ColliderDesc.cylinder(0.03, 0.11);
    this.physics.addProp(mesh, shape, 0.05, {
      density: 4,
      bounce: 0.35,
      velocity: new THREE.Vector3(Math.cos(angle) * speed, 6 + Math.random() * 3, Math.sin(angle) * speed),
      spin: new THREE.Vector3(Math.random() * 20 - 10, Math.random() * 20 - 10, Math.random() * 20 - 10),
    });
    this.burst++;
  }

  get digProgress(): number {
    return this.progress;
  }
}

export const coinGeometry = merge([
  part(cylinder(0.11, 0.11, 0.024, 18), '#fff'),
  part(cylinder(0.075, 0.075, 0.034, 6), '#fff'),
]);
