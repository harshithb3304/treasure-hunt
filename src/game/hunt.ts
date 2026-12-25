import * as THREE from 'three';
import type { Landmarks } from '../world/landmarks';
import { TREASURE_SITES } from '../world/layout';
import type { Obstacle } from '../world/plants';
import { CLUES } from './clues';
import type { Input } from './input';
import { createBeam, createCoins, createScroll } from './items';
import type { Physics } from './physics';
import type { Player } from './player';
import type { Sound } from './sound';
import { Treasure } from './treasure';
import type { UI } from './ui';

const PIECES = 4;
export const COINS = 24;
const REACH = 2.2;
const DIG_SECONDS = 2.8;
const BEAM_SECONDS = 9;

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
    this.treasure = new Treasure(
      scene,
      physics,
      TREASURE_SITES[Math.floor(Math.random() * TREASURE_SITES.length)],
    );
    this.scrolls = landmarks.pieceSpots.map((spot, i) => {
      const scroll = createScroll();
      scroll.position.copy(spot);
      scroll.visible = i === 0;
      return scroll;
    });
    this.coinMeshes = createCoins(COINS, obstacles);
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
      if (
        Math.hypot(coin.position.x - position.x, coin.position.z - position.z) > 1 ||
        Math.abs(coin.position.y - position.y - 0.75) > 1.6
      )
        continue;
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
    const near =
      Math.hypot(player.position.x - x, player.position.z - z) < REACH &&
      Math.abs(player.position.y - y) < REACH;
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
}
