// Synthesised sound: bell shards, warden drones and corridor footsteps are
// all WebAudio oscillators, so the game ships no audio files and stays offline.

export class BellAudio {
  constructor() {
    this.context = null;
    this.enabled = true;
    this.master = null;
    this.droneNodes = null;
  }

  ensureStarted() {
    if (!this.enabled) return;
    if (!this.context) {
      const AudioCtor = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtor) return;
      this.context = new AudioCtor();
      this.master = this.context.createGain();
      this.master.gain.value = 0.5;
      this.master.connect(this.context.destination);
      this.startDrone();
    }
    if (this.context.state === "suspended") this.context.resume();
  }

  toggle() {
    this.enabled = !this.enabled;
    if (this.master) this.master.gain.value = this.enabled ? 0.5 : 0;
    if (this.enabled) this.ensureStarted();
    return this.enabled;
  }

  tone(frequency, seconds, type = "sine", volume = 0.2, slideTo = null, delay = 0) {
    if (!this.context || !this.enabled) return;
    const start = this.context.currentTime + delay;
    const oscillator = this.context.createOscillator();
    const gain = this.context.createGain();
    oscillator.type = type;
    oscillator.frequency.setValueAtTime(frequency, start);
    if (slideTo) oscillator.frequency.exponentialRampToValueAtTime(slideTo, start + seconds);
    gain.gain.setValueAtTime(0, start);
    gain.gain.linearRampToValueAtTime(volume, start + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + seconds);
    oscillator.connect(gain).connect(this.master);
    oscillator.start(start);
    oscillator.stop(start + seconds + 0.05);
  }

  bell(noteIndex = 0) {
    const scale = [523.25, 587.33, 659.25, 783.99, 880];
    const base = scale[Math.min(noteIndex, scale.length - 1)];
    this.tone(base, 1.4, "sine", 0.26);
    this.tone(base * 2.76, 0.7, "sine", 0.08);
    this.tone(base * 5.4, 0.3, "sine", 0.03);
  }

  gateOpen() {
    [392, 523.25, 659.25, 783.99].forEach((note, i) => {
      this.tone(note, 1.6, "triangle", 0.2, null, i * 0.14);
    });
  }

  keyPickup() {
    this.tone(987.77, 0.35, "triangle", 0.18);
    this.tone(1318.5, 0.5, "triangle", 0.14, null, 0.09);
  }

  doorOpen() {
    this.tone(146.83, 0.7, "sawtooth", 0.07, 98);
    this.tone(293.66, 0.4, "triangle", 0.12, null, 0.18);
  }

  portal() {
    this.tone(320, 0.55, "sine", 0.18, 1280);
    this.tone(1280, 0.4, "sine", 0.08, 640, 0.1);
  }

  trap() {
    this.tone(220, 0.35, "square", 0.1, 110);
    this.tone(466.16, 0.25, "sawtooth", 0.06, 233.08, 0.04);
  }

  caught() {
    this.tone(196, 0.9, "sawtooth", 0.16, 65.41);
    this.tone(98, 1.1, "triangle", 0.2, 49, 0.08);
  }

  freeze() {
    this.tone(1567.98, 0.8, "sine", 0.12, 2093);
    this.tone(1046.5, 0.9, "triangle", 0.08, null, 0.12);
  }

  flare() {
    this.tone(740, 0.5, "triangle", 0.14, 1480);
  }

  step(dashing) {
    this.tone(dashing ? 190 : 140, 0.06, "triangle", dashing ? 0.05 : 0.028, 90);
  }

  bump() {
    this.tone(82.41, 0.12, "sine", 0.1, 61.74);
  }

  levelClear() {
    [523.25, 659.25, 783.99, 1046.5].forEach((note, i) => {
      this.tone(note, 1.8, "sine", 0.2, null, i * 0.16);
      this.tone(note * 2, 0.8, "sine", 0.05, null, i * 0.16);
    });
  }

  gameOver() {
    [392, 329.63, 261.63, 196].forEach((note, i) => {
      this.tone(note, 1.2, "triangle", 0.16, null, i * 0.28);
    });
  }

  startDrone() {
    if (!this.context || this.droneNodes) return;
    const gain = this.context.createGain();
    gain.gain.value = 0.028;
    const low = this.context.createOscillator();
    low.type = "sine";
    low.frequency.value = 65.41;
    const fifth = this.context.createOscillator();
    fifth.type = "sine";
    fifth.frequency.value = 98;
    const lfo = this.context.createOscillator();
    lfo.frequency.value = 0.07;
    const lfoGain = this.context.createGain();
    lfoGain.gain.value = 0.012;
    lfo.connect(lfoGain).connect(gain.gain);
    low.connect(gain);
    fifth.connect(gain);
    gain.connect(this.master);
    low.start();
    fifth.start();
    lfo.start();
    this.droneNodes = { gain, low, fifth, lfo };
  }
}
