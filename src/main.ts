import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { Hunt } from './game/hunt';
import { Input } from './game/input';
import { IslandMap } from './game/map';
import { Physics, STEP } from './game/physics';
import { Player } from './game/player';
import { Sound } from './game/sound';
import { UI } from './game/ui';
import { updateWind } from './world/build';
import { createLandmarks } from './world/landmarks';
import { SPAWN } from './world/layout';
import { createPlants } from './world/plants';
import { createSea } from './world/sea';
import { createSky } from './world/sky';
import { createTerrain, heightAt } from './world/terrain';

const BEST_TIME_KEY = 'treasure-hunt-best';
const FLY_IN_SECONDS = 2;

const ui = new UI();
const canvas = document.querySelector<HTMLCanvasElement>('#scene')!;
const renderer = createRenderer();
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.75));
renderer.shadowMap.enabled = true;
renderer.toneMapping = THREE.ACESFilmicToneMapping;

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(55, 1, 0.1, 1500);
const target = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4 });
const composer = new EffectComposer(renderer, target);
composer.addPass(new RenderPass(scene, camera));
composer.addPass(new UnrealBloomPass(new THREE.Vector2(1, 1), 0.3, 0.5, 1));
composer.addPass(new OutputPass());

const input = new Input(canvas);
const sound = new Sound();
const map = new IslandMap(ui.mapCanvas);

const physics = await Physics.create();
const sky = createSky(scene, renderer);
const sea = createSea();
const terrain = createTerrain();
const { group: plants, obstacles } = createPlants();
scene.add(terrain.mesh, plants, sea.mesh);
physics.addTerrain(terrain);
physics.addObstacles(obstacles);

const landmarks = createLandmarks(scene, physics);
const player = new Player(physics, new THREE.Vector3(SPAWN.x, heightAt(SPAWN.x, SPAWN.z) + 0.1, SPAWN.z));
scene.add(player.explorer.group);
const hunt = new Hunt(scene, physics, obstacles, landmarks, player, ui, sound);

player.onStep = () => sound.footstep();
player.onSplash = () => sound.splash();

let playing = false;
let flyIn = 0;
const flyFrom = new THREE.Vector3();
const flyAngle = new THREE.Quaternion();

ui.startButton.addEventListener('click', () => {
  playing = true;
  flyFrom.copy(camera.position);
  flyAngle.copy(camera.quaternion);
  input.enabled = true;
  input.captureMouse(canvas);
  ui.startButton.blur();
  sound.start();
  ui.showGame();
  hunt.begin();
});
ui.againButton.addEventListener('click', () => location.reload());

hunt.onWin = () => {
  const best = readBest();
  const isBest = best === null || hunt.elapsed < best;
  if (isBest) saveBest(hunt.elapsed);
  document.exitPointerLock();
  ui.showWin(hunt.elapsed, hunt.coins, hunt.totalCoins, isBest);
};

function createRenderer(): THREE.WebGLRenderer {
  try {
    return new THREE.WebGLRenderer({ canvas, powerPreference: 'high-performance' });
  } catch (error) {
    ui.showFailure();
    throw error;
  }
}

// Browsers can block storage entirely. The game still works, it just forgets the best time.
function readBest(): number | null {
  try {
    const saved = Number(localStorage.getItem(BEST_TIME_KEY));
    return saved > 0 ? saved : null;
  } catch {
    return null;
  }
}

function saveBest(seconds: number): void {
  try {
    localStorage.setItem(BEST_TIME_KEY, String(seconds));
  } catch {
    // Nothing to do: storage is unavailable.
  }
}

function resize(): void {
  renderer.setSize(innerWidth, innerHeight, false);
  composer.setPixelRatio(renderer.getPixelRatio());
  composer.setSize(innerWidth, innerHeight);
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
}
addEventListener('resize', resize);
resize();

function handleKeys(): void {
  if (input.wasPressed('Space')) player.queueJump();
  if (input.wasPressed('KeyN')) ui.toast(sound.toggleMute() ? 'Sound off' : 'Sound on');
  if (input.wasPressed('KeyM') && !hunt.finished) ui.toggleMap();
}

function moveCamera(dt: number, time: number): void {
  if (!playing) {
    const angle = 0.5 + time * 0.04;
    camera.position.set(Math.sin(angle) * 98, 26, Math.cos(angle) * 98);
    camera.lookAt(0, 7, 0);
    return;
  }
  if (hunt.finished) {
    admireTreasure(dt);
    return;
  }
  player.placeCamera(camera, dt);
  if (flyIn < 1) {
    flyIn = Math.min(1, flyIn + dt / FLY_IN_SECONDS);
    const t = 1 - THREE.MathUtils.smootherstep(flyIn, 0, 1);
    camera.position.lerp(flyFrom, t);
    camera.quaternion.slerp(flyAngle, t);
  }
}

/** Glides round to a low view of the open chest with the explorer beside it. */
function admireTreasure(dt: number): void {
  const { position } = hunt.treasure;
  const angle = Math.atan2(player.position.x - position.x, player.position.z - position.z) + 0.85;
  const view = new THREE.Vector3(position.x + Math.sin(angle) * 4.6, 0, position.z + Math.cos(angle) * 4.6);
  view.y = Math.max(position.y, heightAt(view.x, view.z)) + 2.3;
  const ease = 1 - Math.exp(-2.5 * dt);
  camera.position.lerp(view, ease);
  const aim = new THREE.Matrix4().lookAt(camera.position, position.clone().setY(position.y + 0.1), camera.up);
  camera.quaternion.slerp(new THREE.Quaternion().setFromRotationMatrix(aim), ease * 1.6);
}

let last = performance.now();
let pending = 0;
let time = 0;

function update(dt: number): void {
  time += dt;
  if (playing) {
    const look = input.takeLook();
    player.look(look.x, look.y);
    handleKeys();
    hunt.update(dt, time, input);
  }
  pending += dt;
  while (pending >= STEP) {
    if (playing) player.step(input);
    physics.step();
    pending -= STEP;
  }
  physics.sync(pending / STEP);
  player.render(dt, time, pending / STEP);
  landmarks.update(dt, time);
  moveCamera(dt, time);
  updateWind(time);
  sea.update(time);
  sky.update(time, playing ? player.position : new THREE.Vector3(), camera);
  if (playing) {
    ui.setTime(hunt.elapsed);
    ui.setCompass(player.yaw);
    if (ui.mapOpen) map.draw(hunt.pieces, player.position, player.yaw, hunt.pieces === 4 ? hunt.treasure.position : null);
  }
  input.endFrame();
}

renderer.setAnimationLoop((now) => {
  // Long pauses, such as a hidden tab, should not make the game leap forward.
  update(Math.min(0.1, (now - last) / 1000));
  last = now;
  composer.render();
});
ui.setReady(readBest());

// Lets automated play-throughs read the game state while developing.
if (import.meta.env.DEV) Object.assign(window, { game: { player, hunt, landmarks, physics, renderer, camera } });
