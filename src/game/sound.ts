/** Every sound is synthesised, so there are no audio files to load. */
export class Sound {
  private context: AudioContext | null = null;
  private output!: GainNode;
  private noise!: AudioBuffer;
  private muted = false;

  /** Browsers only allow audio after a click, so this runs when the game starts. */
  start(): void {
    if (this.context) return;
    const context = new AudioContext();
    this.context = context;
    this.output = context.createGain();
    this.output.gain.value = 0.6;
    this.output.connect(context.destination);
    this.noise = context.createBuffer(1, context.sampleRate * 2, context.sampleRate);
    const samples = this.noise.getChannelData(0);
    for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
    this.playWaves(context, 0.11, 0.1);
    this.playWaves(context, 0.07, 0.077);
  }

  toggleMute(): boolean {
    this.muted = !this.muted;
    if (this.context) this.output.gain.setTargetAtTime(this.muted ? 0 : 0.6, this.context.currentTime, 0.05);
    return this.muted;
  }

  private playWaves(context: AudioContext, volume: number, rate: number): void {
    const source = context.createBufferSource();
    source.buffer = this.noise;
    source.loop = true;
    const filter = context.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 520;
    const gain = context.createGain();
    gain.gain.value = volume;
    const swell = context.createOscillator();
    swell.frequency.value = rate;
    const depth = context.createGain();
    depth.gain.value = volume * 0.75;
    swell.connect(depth).connect(gain.gain);
    source.connect(filter).connect(gain).connect(this.output);
    source.start();
    swell.start();
  }

  private burst(frequency: number, length: number, volume: number): void {
    if (!this.context) return;
    const now = this.context.currentTime;
    const source = this.context.createBufferSource();
    source.buffer = this.noise;
    const filter = this.context.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = frequency;
    const gain = this.context.createGain();
    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + length);
    source.connect(filter).connect(gain).connect(this.output);
    source.start(now, Math.random());
    source.stop(now + length);
  }

  private note(
    frequency: number,
    delay: number,
    length: number,
    volume: number,
    type: OscillatorType = 'triangle',
  ): void {
    if (!this.context) return;
    const now = this.context.currentTime + delay;
    const oscillator = this.context.createOscillator();
    oscillator.type = type;
    oscillator.frequency.value = frequency;
    const gain = this.context.createGain();
    gain.gain.setValueAtTime(0, now);
    gain.gain.linearRampToValueAtTime(volume, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.001, now + length);
    oscillator.connect(gain).connect(this.output);
    oscillator.start(now);
    oscillator.stop(now + length);
  }

  footstep(): void {
    this.burst(700 + Math.random() * 400, 0.09, 0.16);
  }

  splash(): void {
    this.burst(900, 0.5, 0.5);
  }

  dig(): void {
    this.burst(420 + Math.random() * 200, 0.22, 0.6);
  }

  coin(): void {
    this.note(988, 0, 0.12, 0.14, 'square');
    this.note(1319, 0.07, 0.35, 0.14, 'square');
  }

  piece(): void {
    [523, 659, 784, 1047].forEach((f, i) => this.note(f, i * 0.09, 0.7, 0.25));
  }

  rumble(): void {
    this.burst(90, 2.2, 1.6);
    [196, 294, 392].forEach((f, i) => this.note(f, 0.3 + i * 0.25, 1.8, 0.2, 'sine'));
  }

  fanfare(): void {
    const tune = [523, 523, 523, 698, 880, 784, 698, 880, 1047];
    const beats = [0, 0.14, 0.28, 0.42, 0.72, 1.02, 1.16, 1.3, 1.6];
    tune.forEach((f, i) => {
      this.note(f, beats[i], 0.6, 0.26);
      this.note(f / 2, beats[i], 0.6, 0.16, 'sawtooth');
    });
  }
}
