// Sunspill Grand Prix — procedural WebAudio. No audio files: the engine
// is a sawtooth through a low-pass filter whose pitch follows speed, and
// every effect is a short oscillator envelope. Starts on first gesture.

export class SoundBank {
  constructor() {
    this.ctx = null;
    this.engineOsc = null;
    this.engineGain = null;
    this.muted = false;
  }

  ensure() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = 0.5;
    this.master.connect(this.ctx.destination);
    // Engine: saw + sub square, filtered, gain follows throttle/speed.
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass'; filter.frequency.value = 900;
    this.engineGain = this.ctx.createGain();
    this.engineGain.gain.value = 0;
    this.engineOsc = this.ctx.createOscillator();
    this.engineOsc.type = 'sawtooth';
    this.engineOsc.frequency.value = 70;
    this.engineSub = this.ctx.createOscillator();
    this.engineSub.type = 'square';
    this.engineSub.frequency.value = 35;
    this.engineOsc.connect(filter);
    this.engineSub.connect(filter);
    filter.connect(this.engineGain);
    this.engineGain.connect(this.master);
    this.engineOsc.start();
    this.engineSub.start();
  }

  engine(speedRatio, boosting) {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    const hz = 65 + Math.abs(speedRatio) * 190 + (boosting ? 45 : 0);
    this.engineOsc.frequency.setTargetAtTime(hz, t, 0.06);
    this.engineSub.frequency.setTargetAtTime(hz / 2, t, 0.06);
    this.engineGain.gain.setTargetAtTime(0.045 + Math.abs(speedRatio) * 0.05, t, 0.09);
  }

  engineOff() {
    if (!this.ctx) return;
    this.engineGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.1);
  }

  tone(freq, dur, type = 'sine', vol = 0.16, slideTo = null, delay = 0) {
    if (!this.ctx || this.muted) return;
    const t0 = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
    gain.gain.setValueAtTime(vol, t0);
    gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    osc.connect(gain); gain.connect(this.master);
    osc.start(t0); osc.stop(t0 + dur + 0.02);
  }

  pickup() { this.tone(880, 0.12, 'triangle', 0.18); this.tone(1318, 0.16, 'triangle', 0.16, null, 0.07); }
  boost() { this.tone(300, 0.42, 'sawtooth', 0.13, 980); }
  pad() { this.tone(520, 0.3, 'square', 0.1, 1240); }
  shieldUp() { this.tone(660, 0.25, 'sine', 0.16, 990); }
  shieldPop() { this.tone(990, 0.2, 'sine', 0.18, 330); }
  throwPebble() { this.tone(700, 0.18, 'triangle', 0.12, 240); }
  drop() { this.tone(240, 0.22, 'sine', 0.14, 120); }
  spin() { this.tone(900, 0.55, 'square', 0.1, 180); }
  scrape() { this.tone(160, 0.1, 'sawtooth', 0.07, 90); }
  countBeep(final) { this.tone(final ? 1046 : 523, final ? 0.5 : 0.18, 'square', 0.16); }
  lap() { this.tone(784, 0.14, 'triangle', 0.16); this.tone(1046, 0.2, 'triangle', 0.16, null, 0.1); }
  fanfare() {
    [523, 659, 784, 1046, 784, 1046].forEach((f, i) =>
      this.tone(f, 0.28, 'triangle', 0.18, null, i * 0.13));
  }
  toggleMute() {
    this.muted = !this.muted;
    if (this.muted) this.engineOff();
    return this.muted;
  }
}
