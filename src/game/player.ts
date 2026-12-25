import RAPIER from '@dimforge/rapier3d-compat';
import * as THREE from 'three';
import { Explorer } from './explorer';
import type { Input } from './input';
import { STEP, type Physics } from './physics';

const RADIUS = 0.32;
const HALF_HEIGHT = 0.52;
const SKIN = 0.02;
/** From the feet to the middle of the capsule. */
const CENTRE = RADIUS + HALF_HEIGHT + SKIN;

const WALK_SPEED = 4.6;
const RUN_SPEED = 8;
const SWIM_SPEED = 3;
const JUMP_SPEED = 8;
const GRAVITY = 21;
/** Grace period for jumping just after leaving a ledge. */
const COYOTE_TIME = 0.12;
const SWIM_DEPTH = -1.15;
const SEA_LIMIT = 112;
const DIG_DISTANCE = 1.45;
const PUSH_SPEED = 2.4;
const PUSH_IMPULSE = 90;

export class Player {
  readonly explorer = new Explorer();
  /** Position of the feet, smoothed for rendering. */
  readonly position = new THREE.Vector3();
  yaw = 0;
  pitch = 0.22;
  swimming = false;
  /** The spot being dug, or null when not digging. */
  digSite: THREE.Vector3 | null = null;
  onStep: () => void = () => undefined;
  onSplash: () => void = () => undefined;

  private readonly body: RAPIER.RigidBody;
  private readonly collider: RAPIER.Collider;
  private readonly controller: RAPIER.KinematicCharacterController;
  private readonly previous = new THREE.Vector3();
  private readonly current = new THREE.Vector3();
  private readonly velocity = new THREE.Vector3();
  private airTime = 0;
  private jumpQueued = 0;
  private facing = Math.PI;
  private cameraDistance = 5.5;

  constructor(
    private readonly physics: Physics,
    start: THREE.Vector3,
  ) {
    this.current.copy(start);
    this.previous.copy(start);
    this.position.copy(start);
    const { world } = physics;
    this.body = world.createRigidBody(
      RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(start.x, start.y + CENTRE, start.z),
    );
    this.collider = world.createCollider(RAPIER.ColliderDesc.capsule(HALF_HEIGHT, RADIUS), this.body);
    this.controller = world.createCharacterController(SKIN);
    this.controller.enableAutostep(0.42, 0.15, false);
    this.controller.enableSnapToGround(0.4);
    this.controller.setMaxSlopeClimbAngle(THREE.MathUtils.degToRad(50));
    this.controller.setMinSlopeSlideAngle(THREE.MathUtils.degToRad(58));
  }

  /** Raises the player if their feet are below a height, such as on a rising platform. */
  liftTo(height: number): void {
    if (this.current.y < height) this.current.y = height;
  }

  look(x: number, y: number): void {
    this.yaw -= x * 0.0024;
    this.pitch = THREE.MathUtils.clamp(this.pitch + y * 0.002, -0.45, 1.2);
  }

  queueJump(): void {
    this.jumpQueued = 0.12;
  }

  step(input: Input): void {
    this.previous.copy(this.current);
    this.updateVelocity(input);

    const wanted = this.velocity.clone().multiplyScalar(STEP);
    this.controller.computeColliderMovement(this.collider, wanted);
    this.pushProps();
    this.current.add(this.controller.computedMovement() as THREE.Vector3);

    const grounded = this.controller.computedGrounded();
    if (grounded) {
      this.airTime = 0;
      if (this.velocity.y < 0) this.velocity.y = -1;
    } else {
      this.airTime += STEP;
      // Bumping a ceiling should not leave the player hanging in the air.
      if (this.velocity.y > 0 && this.controller.computedMovement().y < wanted.y * 0.2) this.velocity.y = 0;
    }
    this.body.setNextKinematicTranslation({
      x: this.current.x,
      y: this.current.y + CENTRE,
      z: this.current.z,
    });
  }

  private updateVelocity(input: Input): void {
    const forward = Number(input.isHeld('KeyW', 'ArrowUp')) - Number(input.isHeld('KeyS', 'ArrowDown'));
    const right = Number(input.isHeld('KeyD', 'ArrowRight')) - Number(input.isHeld('KeyA', 'ArrowLeft'));
    const wasSwimming = this.swimming;
    this.swimming = this.current.y < SWIM_DEPTH + 0.1;
    if (this.swimming && !wasSwimming) this.onSplash();

    let speed = input.isHeld('ShiftLeft', 'ShiftRight') ? RUN_SPEED : WALK_SPEED;
    if (this.swimming) speed = SWIM_SPEED;
    else if (this.current.y < -0.3) speed *= 0.6;
    if (this.digSite) speed = 0;

    const wanted = new THREE.Vector3(right, 0, -forward);
    if (wanted.lengthSq() > 0)
      wanted.normalize().multiplyScalar(speed).applyAxisAngle(THREE.Object3D.DEFAULT_UP, this.yaw);

    // Step back from the hole so the chest has room to come up.
    if (this.digSite) {
      const away = new THREE.Vector3().subVectors(this.current, this.digSite).setY(0);
      if (away.lengthSq() < 0.01) away.set(Math.sin(this.yaw), 0, Math.cos(this.yaw));
      if (away.length() < DIG_DISTANCE) wanted.copy(away.normalize().multiplyScalar(1.8));
    }

    // The current carries anyone who swims too far back towards the island.
    const distance = Math.hypot(this.current.x, this.current.z);
    if (distance > SEA_LIMIT) {
      const pull = Math.min(8, distance - SEA_LIMIT + 1);
      wanted.x -= (this.current.x / distance) * pull;
      wanted.z -= (this.current.z / distance) * pull;
    }

    const grip = 1 - Math.exp(-(this.airTime > 0.05 ? 4 : 13) * STEP);
    this.velocity.x += (wanted.x - this.velocity.x) * grip;
    this.velocity.z += (wanted.z - this.velocity.z) * grip;

    this.jumpQueued -= STEP;
    if (this.jumpQueued > 0 && !this.digSite && (this.airTime < COYOTE_TIME || this.swimming)) {
      this.velocity.y = this.swimming ? 5 : JUMP_SPEED;
      this.jumpQueued = 0;
      this.airTime = COYOTE_TIME;
    } else if (this.swimming && this.velocity.y < 2) {
      this.velocity.y += ((SWIM_DEPTH - this.current.y) * 5 - this.velocity.y) * 0.15;
    } else {
      this.velocity.y = Math.max(-35, this.velocity.y - GRAVITY * STEP);
    }
  }

  /** Shoves crates and barrels the player walks into. */
  private pushProps(): void {
    for (let i = 0; i < this.controller.numComputedCollisions(); i++) {
      const hit = this.controller.computedCollision(i);
      const body = hit?.collider?.parent();
      if (!hit || !body?.isDynamic()) continue;
      const push = new THREE.Vector3(hit.normal1.x, 0, hit.normal1.z);
      if (push.length() < 0.5) continue;
      push.normalize();
      let speed = push.x * this.velocity.x + push.z * this.velocity.z;
      if (speed < 0) {
        push.negate();
        speed = -speed;
      }
      const moving = body.linvel();
      const missing = Math.min(speed, PUSH_SPEED) - (moving.x * push.x + moving.z * push.z);
      if (missing > 0)
        body.applyImpulse(push.multiplyScalar(Math.min(missing * body.mass(), PUSH_IMPULSE)), true);
    }
  }

  /** Updates the character model. Runs once per rendered frame. */
  render(dt: number, time: number, blend: number): void {
    this.position.lerpVectors(this.previous, this.current, blend);
    const speed = Math.hypot(this.velocity.x, this.velocity.z);
    if (this.digSite) this.face(this.digSite);
    else if (speed > 0.4) this.facing = Math.atan2(this.velocity.x, this.velocity.z);
    const { group } = this.explorer;
    const turn = Math.atan2(
      Math.sin(this.facing - group.rotation.y),
      Math.cos(this.facing - group.rotation.y),
    );
    group.rotation.y += turn * (1 - Math.exp(-12 * dt));
    group.position.copy(this.position);
    const stepped = this.explorer.animate(dt, time, {
      speed,
      airborne: this.airTime > 0.15,
      swimming: this.swimming,
      digging: this.digSite !== null,
    });
    if (stepped) this.onStep();
  }

  /** Turns the character to look at a point. */
  private face(point: THREE.Vector3): void {
    this.facing = Math.atan2(point.x - this.current.x, point.z - this.current.z);
  }

  placeCamera(camera: THREE.PerspectiveCamera, dt: number): void {
    const focus = this.position.clone();
    focus.y += 1.55;
    const back = new THREE.Vector3(
      Math.sin(this.yaw) * Math.cos(this.pitch),
      Math.sin(this.pitch),
      Math.cos(this.yaw) * Math.cos(this.pitch),
    );
    // Pull the camera in when something solid is in the way.
    const hit = this.physics.world.castShape(
      focus,
      { x: 0, y: 0, z: 0, w: 1 },
      back,
      new RAPIER.Ball(0.22),
      0,
      5.5,
      true,
      RAPIER.QueryFilterFlags.EXCLUDE_DYNAMIC,
      undefined,
      this.collider,
    );
    const room = Math.max(0.8, hit ? hit.time_of_impact : 5.5);
    this.cameraDistance =
      room < this.cameraDistance
        ? room
        : this.cameraDistance + (room - this.cameraDistance) * (1 - Math.exp(-5 * dt));
    camera.position.copy(focus).addScaledVector(back, this.cameraDistance);
    camera.position.y = Math.max(camera.position.y, 0.35);
    camera.lookAt(focus);
  }
}
