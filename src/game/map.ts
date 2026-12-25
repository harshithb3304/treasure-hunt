import type * as THREE from 'three';
import { CAMP, LIGHTHOUSE, STONES, WRECK } from '../world/layout';
import { heightAt } from '../world/terrain';

const SIZE = 640;
/** Metres of the world shown across the map. */
const SPAN = 200;

const toMap = (metres: number) => (metres / SPAN + 0.5) * SIZE;

/** The captain's map. Each piece found fills in one quarter. */
export class IslandMap {
  private readonly context: CanvasRenderingContext2D;
  private readonly chart = document.createElement('canvas');

  constructor(canvas: HTMLCanvasElement) {
    canvas.width = canvas.height = this.chart.width = this.chart.height = SIZE;
    this.context = canvas.getContext('2d')!;
    this.drawChart(this.chart.getContext('2d')!);
  }

  private drawChart(c: CanvasRenderingContext2D): void {
    const image = c.createImageData(SIZE, SIZE);
    const heights = new Float32Array(SIZE * SIZE);
    for (let py = 0; py < SIZE; py++) {
      for (let px = 0; px < SIZE; px++) {
        heights[py * SIZE + px] = heightAt((px / SIZE - 0.5) * SPAN, (py / SIZE - 0.5) * SPAN);
      }
    }
    for (let i = 0; i < heights.length; i++) {
      const h = heights[i];
      const right = heights[i + 1] ?? h;
      const below = heights[i + SIZE] ?? h;
      let ink = 0;
      if (h > 0 !== right > 0 || h > 0 !== below > 0) ink = 0.95;
      else if (
        h > 3 &&
        (Math.floor(h / 3) !== Math.floor(right / 3) || Math.floor(h / 3) !== Math.floor(below / 3))
      )
        ink = 0.3;
      else if (h < 0 && h > -2.4 && (h * 1.7) % 1 > -0.16) ink = 0.2;
      const land = h > 0 ? 1 : 0;
      const shade = land * Math.max(-14, Math.min(14, (h - right) * 60));
      const base = land ? [226, 196, 138] : [205, 184, 142];
      for (let k = 0; k < 3; k++)
        image.data[i * 4 + k] = (base[k] + shade) * (1 - ink) + [84, 52, 26][k] * ink;
      image.data[i * 4 + 3] = 255;
    }
    c.putImageData(image, 0, 0);

    c.fillStyle = '#54341a';
    c.font = 'italic 21px "Palatino Linotype", Palatino, Georgia, serif';
    c.textAlign = 'center';
    for (const [label, pad] of [
      ['Old Camp', CAMP],
      ['The Wreck', WRECK],
      ['The Elders', STONES],
      ['The Watcher', LIGHTHOUSE],
    ] as const) {
      c.beginPath();
      c.arc(toMap(pad.x), toMap(pad.z), 5, 0, Math.PI * 2);
      c.fill();
      c.fillText(label, toMap(pad.x), toMap(pad.z) - 13);
    }
    c.font = 'bold 24px "Palatino Linotype", Palatino, Georgia, serif';
    c.fillText('N', 588, 40);
    c.beginPath();
    c.moveTo(588, 48);
    c.lineTo(597, 82);
    c.lineTo(588, 74);
    c.lineTo(579, 82);
    c.fill();
  }

  draw(
    pieces: number,
    player: THREE.Vector3,
    heading: number,
    treasure: { x: number; z: number } | null,
  ): void {
    const c = this.context;
    c.drawImage(this.chart, 0, 0);
    // Quarters fill in the order the pieces are found.
    const quarters = [
      [1, 1],
      [0, 1],
      [0, 0],
      [1, 0],
    ];
    quarters.slice(pieces).forEach(([qx, qy], i) => {
      c.fillStyle = '#3d2a1a';
      c.fillRect((qx * SIZE) / 2, (qy * SIZE) / 2, SIZE / 2, SIZE / 2);
      c.fillStyle = '#8f6e48';
      c.font = 'italic 24px "Palatino Linotype", Palatino, Georgia, serif';
      c.textAlign = 'center';
      c.fillText(i === 0 ? 'Next piece' : 'Missing', (qx + 0.5) * (SIZE / 2), (qy + 0.5) * (SIZE / 2));
    });

    if (treasure) {
      const x = toMap(treasure.x);
      const y = toMap(treasure.z);
      c.strokeStyle = '#b3261a';
      c.lineWidth = 8;
      c.lineCap = 'round';
      c.beginPath();
      c.moveTo(x - 13, y - 13);
      c.lineTo(x + 13, y + 13);
      c.moveTo(x + 13, y - 13);
      c.lineTo(x - 13, y + 13);
      c.stroke();
    }

    c.save();
    c.translate(toMap(player.x), toMap(player.z));
    c.rotate(-heading);
    c.fillStyle = '#1d6f86';
    c.strokeStyle = '#fff4d8';
    c.lineWidth = 2.5;
    c.beginPath();
    c.moveTo(0, -13);
    c.lineTo(9, 10);
    c.lineTo(0, 5);
    c.lineTo(-9, 10);
    c.closePath();
    c.fill();
    c.stroke();
    c.restore();
  }
}
