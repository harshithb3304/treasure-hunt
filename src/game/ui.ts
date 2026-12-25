function get<T extends HTMLElement>(id: string): T {
  const element = document.getElementById(id);
  if (!element) throw new Error(`Missing #${id} in index.html`);
  return element as T;
}

export function formatTime(seconds: number): string {
  const whole = Math.floor(seconds);
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, '0')}`;
}

const COMPASS: [string, number][] = [
  ['N', 0],
  ['NE', 45],
  ['E', 90],
  ['SE', 135],
  ['S', 180],
  ['SW', 225],
  ['W', 270],
  ['NW', 315],
];

/** Everything drawn over the game: clue, counters, compass, prompts and menus. */
export class UI {
  readonly startButton = get<HTMLButtonElement>('start');
  readonly againButton = get<HTMLButtonElement>('again');
  readonly mapCanvas = get<HTMLCanvasElement>('map');
  private readonly marks: HTMLElement[];
  private toastTimer = 0;

  constructor() {
    const strip = get('compass');
    this.marks = COMPASS.map(([label]) => {
      const mark = document.createElement('span');
      mark.textContent = label;
      if (label.length === 1) mark.className = 'main';
      strip.append(mark);
      return mark;
    });
  }

  setReady(best: number | null): void {
    this.startButton.disabled = false;
    this.startButton.textContent = 'Begin the hunt';
    if (best !== null) get('best').textContent = `Your best time: ${formatTime(best)}`;
  }

  showFailure(): void {
    this.startButton.textContent = 'This browser cannot run the game';
    get('best').textContent = 'It needs WebGL 2. Try an up-to-date Chrome, Edge, Firefox or Safari.';
  }

  showGame(): void {
    document.body.classList.add('playing');
  }

  setClue(title: string, text: string): void {
    get('clue-title').textContent = title;
    get('clue-text').textContent = text;
    const clue = get('clue');
    clue.classList.remove('fresh');
    void clue.offsetWidth; // Restarts the animation.
    clue.classList.add('fresh');
  }

  setCounters(pieces: number, coins: number, totalCoins: number): void {
    get('pieces').textContent = `${pieces}/4`;
    get('coins').textContent = `${coins}/${totalCoins}`;
  }

  setTime(seconds: number): void {
    get('time').textContent = formatTime(seconds);
  }

  /** `yaw` is the camera heading in radians, 0 facing north. */
  setCompass(yaw: number): void {
    const heading = (-yaw * 180) / Math.PI;
    COMPASS.forEach(([, angle], i) => {
      const offset = ((((angle - heading) % 360) + 540) % 360) - 180;
      const mark = this.marks[i];
      mark.style.transform = `translateX(${offset * 2}px) translateX(-50%)`;
      mark.style.opacity = String(Math.max(0, 1 - Math.abs(offset) / 75));
    });
  }

  setPrompt(text: string | null, progress = 0): void {
    const prompt = get('prompt');
    prompt.classList.toggle('visible', text !== null);
    if (text !== null) get('prompt-text').textContent = text;
    get('prompt-bar').style.transform = `scaleX(${progress})`;
  }

  toast(text: string): void {
    const toast = get('toast');
    toast.textContent = text;
    toast.classList.add('visible');
    clearTimeout(this.toastTimer);
    this.toastTimer = window.setTimeout(() => toast.classList.remove('visible'), 3600);
  }

  toggleMap(): void {
    get('map-panel').classList.toggle('visible');
  }

  closeMap(): void {
    get('map-panel').classList.remove('visible');
  }

  get mapOpen(): boolean {
    return get('map-panel').classList.contains('visible');
  }

  showWin(time: number, coins: number, totalCoins: number, isBest: boolean): void {
    get('win-time').textContent = formatTime(time);
    get('win-coins').textContent = `${coins} of ${totalCoins}`;
    get('win-best').textContent = isBest ? 'A new best time!' : '';
    document.body.classList.add('won');
  }
}
