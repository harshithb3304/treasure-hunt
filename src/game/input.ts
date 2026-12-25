/** Tracks held keys and mouse movement. */
export class Input {
  private readonly held = new Set<string>();
  private readonly pressed = new Set<string>();
  private lookX = 0;
  private lookY = 0;
  /** Mouse look only applies while playing. */
  enabled = false;

  constructor(canvas: HTMLCanvasElement) {
    addEventListener('keydown', (event) => {
      if (!this.enabled) return;
      if (event.code === 'Space') event.preventDefault();
      if (!event.repeat) this.pressed.add(event.code);
      this.held.add(event.code);
    });
    addEventListener('keyup', (event) => this.held.delete(event.code));
    addEventListener('blur', () => this.held.clear());

    canvas.addEventListener('mousedown', () => this.captureMouse(canvas));
    addEventListener('mousemove', (event) => {
      // Dragging still works where the browser will not capture the cursor.
      const looking = document.pointerLockElement === canvas || event.buttons === 1;
      if (!this.enabled || !looking) return;
      this.lookX += event.movementX;
      this.lookY += event.movementY;
    });
  }

  captureMouse(canvas: HTMLCanvasElement): void {
    if (!this.enabled || document.pointerLockElement === canvas) return;
    Promise.resolve(canvas.requestPointerLock()).catch(() => undefined);
  }

  /** Ignores the keyboard and mouse, letting go of anything still held. */
  disable(): void {
    this.enabled = false;
    this.held.clear();
    this.pressed.clear();
  }

  isHeld(...codes: string[]): boolean {
    return codes.some((code) => this.held.has(code));
  }

  /** True once per key press. */
  wasPressed(code: string): boolean {
    return this.pressed.delete(code);
  }

  takeLook(): { x: number; y: number } {
    const look = { x: this.lookX, y: this.lookY };
    this.lookX = this.lookY = 0;
    return look;
  }

  endFrame(): void {
    this.pressed.clear();
  }
}
