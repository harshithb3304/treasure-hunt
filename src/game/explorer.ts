import * as THREE from 'three';
import { box, cylinder, merge, part, shadowed, solid } from '../world/build';

const SKIN = '#e0a878';
const SHIRT = '#f1e6cf';
const VEST = '#8a4b2d';
const TROUSERS = '#4d5a43';
const LEATHER = '#5a3820';
const HAT = '#a97c4a';
const RED = '#c8402f';

function limb(parts: THREE.BufferGeometry[], pivot: [number, number, number]): THREE.Group {
  const group = new THREE.Group();
  group.add(new THREE.Mesh(merge(parts), solid()));
  group.position.set(...pivot);
  return group;
}

function createShovel(): THREE.Mesh {
  return new THREE.Mesh(
    merge([
      part(cylinder(0.025, 0.025, 1, 6), '#a9793f'),
      part(box(0.2, 0.04, 0.04), '#a9793f', { at: [0, 0.5, 0] }),
      part(box(0.2, 0.28, 0.03), '#8d979c', { at: [0, -0.6, 0] }),
    ]),
    solid({ roughness: 0.5 }),
  );
}

/** The player's character. Its origin is at the feet and it faces +Z. */
export class Explorer {
  readonly group = new THREE.Group();
  private readonly body = new THREE.Group();
  private readonly leftArm: THREE.Group;
  private readonly rightArm: THREE.Group;
  private readonly leftLeg: THREE.Group;
  private readonly rightLeg: THREE.Group;
  private readonly packedShovel = createShovel();
  private readonly heldShovel = createShovel();
  private stride = 0;

  constructor() {
    const ball = new THREE.IcosahedronGeometry(1, 2);
    const torso = merge([
      part(new THREE.CapsuleGeometry(0.21, 0.28, 4, 10), SHIRT, { at: [0, 1.02, 0], scale: [1, 1, 0.78] }),
      part(cylinder(0.235, 0.225, 0.4, 10), VEST, { at: [0, 1, -0.012], scale: [1, 1, 0.8] }),
      part(box(0.13, 0.42, 0.1), SHIRT, { at: [0, 1.01, 0.15] }),
      part(cylinder(0.225, 0.225, 0.07, 10), LEATHER, { at: [0, 0.8, 0], scale: [1, 1, 0.82] }),
      part(box(0.09, 0.08, 0.04), '#e3b84a', { at: [0, 0.8, 0.185] }),
      part(cylinder(0.12, 0.17, 0.1, 9), RED, { at: [0, 1.29, 0] }),
      part(box(0.32, 0.38, 0.18), LEATHER, { at: [0, 1.03, -0.27] }),
      part(cylinder(0.08, 0.08, 0.42, 8), '#7f9a5b', { at: [0, 1.28, -0.27], turn: [0, 0, Math.PI / 2] }),
      part(ball, SKIN, { at: [0, 1.48, 0.01], scale: [0.165, 0.18, 0.165] }),
      part(ball, '#3b2618', { at: [0, 1.51, -0.035], scale: [0.172, 0.16, 0.15] }),
      part(ball, SKIN, { at: [0, 1.465, 0.175], scale: 0.028 }),
      part(ball, '#22150e', { at: [-0.06, 1.5, 0.16], scale: 0.019 }),
      part(ball, '#22150e', { at: [0.06, 1.5, 0.16], scale: 0.019 }),
      part(cylinder(0.34, 0.33, 0.03, 16), HAT, { at: [0, 1.585, 0], turn: [-0.08, 0, 0] }),
      part(cylinder(0.145, 0.185, 0.17, 12), HAT, { at: [0, 1.67, -0.01], turn: [-0.08, 0, 0] }),
      part(cylinder(0.188, 0.19, 0.045, 12), RED, { at: [0, 1.61, -0.003], turn: [-0.08, 0, 0] }),
    ]);
    this.body.add(new THREE.Mesh(torso, solid()));

    const arm = [
      part(new THREE.CapsuleGeometry(0.066, 0.2, 3, 8), SHIRT, { at: [0, -0.13, 0] }),
      part(new THREE.CapsuleGeometry(0.052, 0.18, 3, 8), SKIN, { at: [0, -0.36, 0.02] }),
      part(ball, SKIN, { at: [0, -0.5, 0.03], scale: 0.065 }),
    ];
    const leg = [
      part(new THREE.CapsuleGeometry(0.093, 0.34, 3, 8), TROUSERS, { at: [0, -0.25, 0] }),
      part(cylinder(0.1, 0.095, 0.26, 9), LEATHER, { at: [0, -0.59, 0] }),
      part(box(0.17, 0.1, 0.29), LEATHER, { at: [0, -0.71, 0.05] }),
    ];
    this.leftArm = limb(arm, [0.28, 1.2, 0]);
    this.rightArm = limb(arm, [-0.28, 1.2, 0]);
    this.leftLeg = limb(leg, [0.11, 0.76, 0]);
    this.rightLeg = limb(leg, [-0.11, 0.76, 0]);

    this.packedShovel.position.set(0.05, 1.12, -0.4);
    this.packedShovel.rotation.z = 0.5;
    this.heldShovel.position.set(0.24, -0.62, 0.12);
    this.heldShovel.rotation.set(0.3, 0, 0.35);
    this.heldShovel.visible = false;
    this.rightArm.add(this.heldShovel);

    this.body.add(this.leftArm, this.rightArm, this.packedShovel);
    this.group.add(this.body, this.leftLeg, this.rightLeg);
    shadowed(this.group);
  }

  /** Returns true on the frames a foot lands, so the caller can play a sound. */
  animate(
    dt: number,
    time: number,
    pose: { speed: number; airborne: boolean; swimming: boolean; digging: boolean },
  ): boolean {
    const { speed, airborne, swimming, digging } = pose;
    const before = Math.floor(this.stride / Math.PI);
    this.stride += dt * (swimming ? 6 : speed * 2.1);
    const stepped = Math.floor(this.stride / Math.PI) !== before && speed > 0.6 && !airborne && !swimming;

    const swing = Math.sin(this.stride) * Math.min(1, speed / 5) * 0.95;
    let legs = [swing, -swing];
    let arms = [-swing * 0.8, swing * 0.8];
    let tilt = Math.min(0.14, speed * 0.018);
    if (airborne) {
      legs = [-0.55, 0.35];
      arms = [-1, -0.8];
    }
    if (swimming) {
      legs = [Math.sin(this.stride) * 0.4, -Math.sin(this.stride) * 0.4];
      arms = [-1.6 + Math.sin(this.stride) * 0.7, -1.6 - Math.sin(this.stride) * 0.7];
      tilt = 0.35;
    }
    if (digging) {
      const scoop = Math.sin(time * 7);
      arms = [-0.95 + scoop * 0.4, -0.95 + scoop * 0.4];
      legs = [-0.3, 0.3];
      tilt = 0.38 + scoop * 0.16;
    }
    const ease = 1 - Math.exp(-14 * dt);
    const turn = (part: THREE.Object3D, angle: number) =>
      (part.rotation.x += (angle - part.rotation.x) * ease);
    turn(this.leftLeg, legs[0]);
    turn(this.rightLeg, legs[1]);
    turn(this.leftArm, arms[0]);
    turn(this.rightArm, arms[1]);
    turn(this.body, tilt);
    this.body.position.y =
      Math.abs(Math.cos(this.stride)) * Math.min(1, speed / 6) * 0.05 + Math.sin(time * 2) * 0.006;
    this.heldShovel.visible = digging;
    this.packedShovel.visible = !digging;
    return stepped;
  }
}
