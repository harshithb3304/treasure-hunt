import * as THREE from 'three';
import { updateWind } from './world/build';
import { createPlants } from './world/plants';
import { createSea } from './world/sea';
import { createSky } from './world/sky';
import { createTerrain } from './world/terrain';

const canvas = document.querySelector<HTMLCanvasElement>('#scene')!;
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.toneMapping = THREE.ACESFilmicToneMapping;

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(55, 1, 0.1, 1500);
const sky = createSky(scene, renderer);
const sea = createSea();
scene.add(createTerrain().mesh, createPlants().group, sea.mesh);

function resize(): void {
  renderer.setSize(innerWidth, innerHeight, false);
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
}
addEventListener('resize', resize);
resize();

renderer.setAnimationLoop((now) => {
  const time = now / 1000;
  camera.position.set(Math.sin(time * 0.05) * 120, 42, Math.cos(time * 0.05) * 120);
  camera.lookAt(0, 4, 0);
  updateWind(time);
  sea.update(time);
  sky.update(time, new THREE.Vector3(), camera);
  renderer.render(scene, camera);
});
