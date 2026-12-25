import type * as THREE from 'three';
import type { Physics } from '../../game/physics';
import { buildCamp } from './camp';
import { buildLighthouse } from './lighthouse';
import { Shrine } from './shrine';
import { buildWreck } from './wreck';

export interface Landmarks {
  /** Where each map piece floats, in hunt order. */
  pieceSpots: THREE.Vector3[];
  shrine: Shrine;
  update(dt: number, time: number): void;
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
