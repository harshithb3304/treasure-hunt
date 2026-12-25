import * as THREE from 'three';
import { cylinder, merge, part, shadowed, solid } from '../world/build';
import type { Landmarks } from '../world/landmarks';
import { isClear, TREASURE_SITES } from '../world/layout';
import { createRandom } from '../world/noise';
import type { Obstacle } from '../world/plants';
import { heightAt, normalAt } from '../world/terrain';
import type { Input } from './input';
import type { Physics } from './physics';
import type { Player } from './player';
import type { Sound } from './sound';
import { coinGeometry, GOLD, Treasure } from './treasure';
import type { UI } from './ui';

const CLUES = [
  ['The first scrap', 'Where embers glow and canvas sways, I rested on my landing days. Search the stump beside the flame, and there begin the captain\'s game.'],
  ['The second scrap', 'West, where the sun goes down to drown, my proud old ship lies broken down. Shoulder the cargo from her side and see what in her ribs I hide.'],
  ['The third scrap', 'On the island\'s crown the Elders stand, a ring of stone above the sand. Their altar sleeps beneath your feet till heavy block and round plate meet.'],
  ['The last scrap', 'North and east, in red and white, the Watcher once kept ships from night. Climb the stair that winds outside; where it ends, my scrap will bide.'],
  ['X marks the spot', 'Four scraps make a map made whole. Open it (M), find the red X, then hold E and dig for gold!'],
] as const;

const PIECES = 4;
const COINS = 24;
const REACH = 2.2;
const DIG_SECONDS = 2.8;
const BEAM_SECONDS = 9;

function createScroll(): THREE.Group {
  const scroll = new THREE.Group();
  const paper = new THREE.Mesh(
    merge([
      part(cylinder(0.1, 0.1, 0.62, 12), '#f3deb0', { turn: [0, 0, Math.PI / 2] }),
      part(cylinder(0.065, 0.065, 0.66, 10), '#c9a86e', { turn: [0, 0, Math.PI / 2] }),
      part(cylinder(0.112, 0.112, 0.1, 12), '#c0392b', { turn: [0, 0, Math.PI / 2] }),
    ]),
    solid({ emissive: '#6b4a14', emissiveIntensity: 0.6 }),
  );
  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(0.5, 0.012, 6, 40),
    new THREE.MeshBasicMaterial({ color: new THREE.Color('#ffd76a').multiplyScalar(1.6) }),
  );
  ring.rotation.x = Math.PI / 2;
  scroll.add(shadowed(paper), ring);
  return scroll;
}

function createBeam(): THREE.Mesh<THREE.CylinderGeometry, THREE.ShaderMaterial> {
  const geometry = new THREE.CylinderGeometry(0.7, 0.7, 70, 24, 1, true);
  geometry.translate(0, 35, 0);
  const beam = new THREE.Mesh(geometry, new THREE.ShaderMaterial({
    uniforms: { uOpacity: { value: 0 } },
    vertexShader: 'varying float vUp; void main() { vUp = uv.y; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'uniform float uOpacity; varying float vUp; void main() { gl_FragColor = vec4(1.3, 0.42, 0.02, (1.0 - vUp * vUp) * uOpacity); }',
    transparent: true,
    depthWrite: false,
  }));
  beam.renderOrder = 2; // Drawn after the sea.
  beam.visible = false;
  return beam;
}

/** Picks open, walkable spots for the bonus coins. */
function coinSpots(obstacles: Obstacle[]): THREE.Vector3[] {
  const random = createRandom(4242);
  const blocked = obstacles.map((o) => (o.kind === 'trunk' ? [o.x, o.z] : [o.matrix.elements[12], o.matrix.elements[14]]));
  const spots: THREE.Vector3[] = [];
  while (spots.length < COINS) {
    const x = random() * 150 - 75;
    const z = random() * 150 - 75;
    const y = heightAt(x, z);
    if (y < 0.7 || normalAt(x, z).y < 0.88 || !isClear(x, z, 1)) continue;
    if (blocked.some(([bx, bz]) => Math.hypot(bx - x, bz - z) < 2.6)) continue;
    if (spots.some((s) => Math.hypot(s.x - x, s.z - z) < 13)) continue;
    spots.push(new THREE.Vector3(x, y + 0.75, z));
  }
  return spots;
}

/** Runs the story: four map pieces in order, then the dig. */
export class Hunt {
  readonly treasure: Treasure;
  pieces = 0;
  coins = 0;
  elapsed = 0;
  finished = false;
  onWin: () => void = () => undefined;

  private readonly scrolls: THREE.Group[];
  private readonly coinMeshes: THREE.Mesh[];
  private readonly beam = createBeam();
  private beamTime = 0;
  private digTime = 0;
  private digSoundTime = 0;
  private winDelay = 0;

  constructor(
    scene: THREE.Scene,
    physics: Physics,
    obstacles: Obstacle[],
    private readonly landmarks: Landmarks,
    private readonly player: Player,
    private readonly ui: UI,
    private readonly sound: Sound,
  ) {
    this.treasure = new Treasure(scene, physics, TREASURE_SITES[Math.floor(Math.random() * TREASURE_SITES.length)]);
    this.scrolls = landmarks.pieceSpots.map((spot, i) => {
      const scroll = createScroll();
      scroll.position.copy(spot);
      scroll.visible = i === 0;
      return scroll;
    });
    this.coinMeshes = coinSpots(obstacles).map((spot) => {
      const coin = new THREE.Mesh(coinGeometry, GOLD);
      coin.position.copy(spot);
      coin.scale.setScalar(2.6);
      coin.castShadow = true;
      return coin;
    });
    scene.add(...this.scrolls, ...this.coinMeshes, this.beam);

    landmarks.shrine.onSolved = () => {
      sound.rumble();
      ui.toast('The altar stirs beneath the Elders...');
      this.refreshScrolls();
    };
    landmarks.shrine.onReset = () => ui.toast('The block returns to where it began. Try again.');
  }

  begin(): void {
    this.showClue();
    this.ui.setCounters(0, 0, COINS);
  }

  private showClue(): void {
    const [title, text] = CLUES[this.pieces];
    this.ui.setClue(title, text);
  }

  private get goal(): THREE.Vector3 {
    if (this.pieces === PIECES) return this.treasure.position;
    const { shrine, pieceSpots } = this.landmarks;
    return this.pieces === 2 && !shrine.solved ? shrine.plate : pieceSpots[this.pieces];
  }

  private refreshScrolls(): void {
    this.scrolls.forEach((scroll, i) => {
      scroll.visible = i === this.pieces && (i !== 2 || this.landmarks.shrine.solved);
    });
  }

  update(dt: number, time: number, input: Input): void {
    if (!this.finished) this.elapsed += dt;
    this.animateItems(dt, time);
    this.collectCoins();
    this.updateBeam(dt, input);
    this.treasure.update(dt);
    const altarTop = this.landmarks.shrine.risingUnder(this.player.position);
    if (altarTop !== null) this.player.liftTo(altarTop + 0.08);
    if (this.finished) this.finish(dt);
    else if (this.pieces < PIECES) this.updateSearch(input);
    else this.updateDig(dt, input);
  }

  private animateItems(dt: number, time: number): void {
    for (const scroll of this.scrolls) {
      scroll.rotation.y += dt * 1.2;
      scroll.children[0].position.y = Math.sin(time * 2.2) * 0.07;
    }
    this.coinMeshes.forEach((coin, i) => coin.rotation.set(Math.PI / 2, 0, time * 2 + i));
  }

  private collectCoins(): void {
    const { position } = this.player;
    for (const coin of this.coinMeshes) {
      if (!coin.visible) continue;
      if (Math.hypot(coin.position.x - position.x, coin.position.z - position.z) > 1 || Math.abs(coin.position.y - position.y - 0.75) > 1.6) continue;
      coin.visible = false;
      this.coins++;
      this.sound.coin();
      this.ui.setCounters(this.pieces, this.coins, COINS);
    }
  }

  private updateBeam(dt: number, input: Input): void {
    if (input.wasPressed('KeyH') && !this.finished) this.beamTime = BEAM_SECONDS;
    this.beamTime = Math.max(0, this.beamTime - dt);
    this.beam.visible = this.beamTime > 0;
    this.beam.position.copy(this.goal);
    this.beam.position.y -= 1;
    this.beam.material.uniforms.uOpacity.value = Math.min(1, this.beamTime) * 0.85;
  }

  private isNear(point: THREE.Vector3): boolean {
    const chest = this.player.position.clone();
    chest.y += 1;
    return chest.distanceTo(point) < REACH;
  }

  private updateSearch(input: Input): void {
    const scroll = this.scrolls[this.pieces];
    const near = scroll.visible && this.isNear(scroll.position);
    this.ui.setPrompt(near ? 'E  Take the map piece' : null);
    if (!near || !input.wasPressed('KeyE')) return;

    this.pieces++;
    this.beamTime = 0;
    this.refreshScrolls();
    this.sound.piece();
    this.showClue();
    this.ui.setPrompt(null);
    this.ui.setCounters(this.pieces, this.coins, COINS);
    if (this.pieces === PIECES) {
      this.treasure.reveal();
      this.ui.toast('The map is complete! Press M to read it.');
    } else {
      this.ui.toast(`Map piece ${this.pieces} of ${PIECES} found`);
    }
  }

  private updateDig(dt: number, input: Input): void {
    const { player, treasure } = this;
    // Measured flat, so digging from the uphill side works too.
    const { x, y, z } = treasure.position;
    const near = Math.hypot(player.position.x - x, player.position.z - z) < REACH && Math.abs(player.position.y - y) < REACH;
    player.digSite = near && input.isHeld('KeyE') ? treasure.position : null;
    if (player.digSite) {
      this.digTime += dt;
      this.digSoundTime -= dt;
      if (this.digSoundTime <= 0) {
        this.sound.dig();
        this.digSoundTime = 0.45;
      }
      treasure.setProgress(Math.min(1, this.digTime / DIG_SECONDS));
    }
    this.ui.setPrompt(near ? 'Hold E  Dig' : null, treasure.digProgress);
    if (this.digTime < DIG_SECONDS) return;
    player.digSite = null;
    this.finished = true;
    input.disable();
    this.ui.closeMap();
    this.ui.setPrompt(null);
    this.sound.fanfare();
    treasure.open(player.position);
  }

  private finish(dt: number): void {
    const before = this.winDelay;
    this.winDelay += dt;
    if (before < 4.5 && this.winDelay >= 4.5) this.onWin();
  }

  get totalCoins(): number {
    return COINS;
  }
}
