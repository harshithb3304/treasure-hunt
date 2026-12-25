import RAPIER from '@dimforge/rapier3d-compat';
import * as THREE from 'three';
import type { Obstacle } from '../world/plants';
import { heightAt, type Terrain } from '../world/terrain';

export const STEP = 1 / 60;
const GRAVITY = 18;
/** How far below ground something may be before it counts as having slipped through. */
const SINK_LIMIT = 0.2;

/** A mesh driven by the physics simulation. */
export interface Prop {
  mesh: THREE.Object3D;
  body: RAPIER.RigidBody;
  /** Rough half height, used to work out how much is under water. */
  size: number;
  previous: { position: THREE.Vector3; rotation: THREE.Quaternion };
}

export interface PropOptions {
  density?: number;
  friction?: number;
  bounce?: number;
  upright?: boolean;
  velocity?: THREE.Vector3;
  spin?: THREE.Vector3;
}

export class Physics {
  readonly world: RAPIER.World;
  private readonly props: Prop[] = [];

  private constructor() {
    this.world = new RAPIER.World({ x: 0, y: -GRAVITY, z: 0 });
    this.world.timestep = STEP;
  }

  static async create(): Promise<Physics> {
    await RAPIER.init();
    return new Physics();
  }

  addTerrain({ vertices, indices }: Terrain): void {
    const shape = RAPIER.ColliderDesc.trimesh(vertices, indices, RAPIER.TriMeshFlags.FIX_INTERNAL_EDGES);
    this.world.createCollider(shape.setFriction(0.9));
  }

  addObstacles(obstacles: Obstacle[]): void {
    const vertex = new THREE.Vector3();
    for (const o of obstacles) {
      if (o.kind === 'trunk') {
        const shape = RAPIER.ColliderDesc.cylinder(o.height / 2, o.radius);
        this.world.createCollider(shape.setTranslation(o.x, o.y + o.height / 2, o.z));
        continue;
      }
      const points = new Float32Array(o.points.length);
      for (let i = 0; i < points.length; i += 3) {
        vertex.fromArray(o.points, i).applyMatrix4(o.matrix).toArray(points, i);
      }
      const hull = RAPIER.ColliderDesc.convexHull(points);
      if (hull) this.world.createCollider(hull);
    }
  }

  /** Adds an immovable collider matching a mesh exactly, wherever it sits in the scene. */
  addStatic(mesh: THREE.Mesh): void {
    mesh.updateWorldMatrix(true, false);
    const geometry = mesh.geometry.clone().applyMatrix4(mesh.matrixWorld);
    const vertices = new Float32Array(geometry.attributes.position.array);
    const indices = geometry.index
      ? new Uint32Array(geometry.index.array)
      : Uint32Array.from({ length: vertices.length / 3 }, (_, i) => i);
    this.world.createCollider(RAPIER.ColliderDesc.trimesh(vertices, indices));
  }

  /** Adds a moving object. The mesh's current position becomes its starting point. */
  addProp(mesh: THREE.Object3D, shape: RAPIER.ColliderDesc, size: number, options: PropOptions = {}): Prop {
    const { density = 0.5, friction = 0.7, bounce = 0.1, upright = false, velocity, spin } = options;
    const desc = RAPIER.RigidBodyDesc.dynamic()
      .setTranslation(mesh.position.x, mesh.position.y, mesh.position.z)
      .setRotation(mesh.quaternion)
      .setAngularDamping(0.6)
      .setCcdEnabled(true);
    if (upright) desc.enabledRotations(false, true, false);
    const body = this.world.createRigidBody(desc);
    this.world.createCollider(shape.setDensity(density).setFriction(friction).setRestitution(bounce), body);
    if (velocity) body.setLinvel(velocity, true);
    if (spin) body.setAngvel(spin, true);
    const prop: Prop = {
      mesh,
      body,
      size,
      previous: { position: mesh.position.clone(), rotation: mesh.quaternion.clone() },
    };
    this.props.push(prop);
    return prop;
  }

  /** Puts a prop somewhere else, at rest. */
  moveProp(prop: Prop, position: THREE.Vector3): void {
    prop.body.setTranslation(position, true);
    prop.body.setRotation({ x: 0, y: 0, z: 0, w: 1 }, true);
    prop.body.setLinvel({ x: 0, y: 0, z: 0 }, true);
    prop.body.setAngvel({ x: 0, y: 0, z: 0 }, true);
    prop.previous.position.copy(position);
    prop.previous.rotation.identity();
  }

  step(): void {
    for (const { body, size, previous } of this.props) {
      previous.position.copy(body.translation());
      previous.rotation.copy(body.rotation());
      if (body.isSleeping()) continue;
      const submerged = THREE.MathUtils.clamp((size - body.translation().y) / (size * 2), 0, 1);
      if (submerged > 0) {
        const lift = body.mass() * GRAVITY * 1.7 * submerged * STEP;
        body.applyImpulse({ x: 0, y: lift, z: 0 }, true);
      }
      body.setLinearDamping(submerged * 2.5);
    }
    this.world.step();
    this.rescueSunkProps();
  }

  /** Small, fast things such as coins can be squeezed through the ground. Put them back on top. */
  private rescueSunkProps(): void {
    for (const prop of this.props) {
      if (prop.body.isSleeping()) continue;
      const { x, y, z } = prop.body.translation();
      const ground = heightAt(x, z);
      if (y < ground - SINK_LIMIT) this.moveProp(prop, new THREE.Vector3(x, ground + prop.size, z));
    }
  }

  /** Moves meshes to match their bodies, blending between steps for smooth motion. */
  sync(blend: number): void {
    for (const { mesh, body, previous } of this.props) {
      mesh.position.copy(body.translation());
      mesh.quaternion.copy(body.rotation());
      mesh.position.lerpVectors(previous.position, mesh.position, blend);
      mesh.quaternion.slerpQuaternions(previous.rotation, mesh.quaternion.clone(), blend);
    }
  }
}
