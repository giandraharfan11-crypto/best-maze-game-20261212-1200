// audio.js — every sound is synthesised with WebAudio; no audio files.
// A soft pentatonic pad under the run, footsteps, relic chimes, warden
// warnings and a small victory figure. Starts on first user gesture.

export class LanternAudio {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.padTimer = 0;
    this.padStep = 0;
  }

  ensureStarted() {
    if (this.ctx) { if (this.ctx.state === "suspended") this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = 0.5;
    this.master.connect(this.ctx.destination);
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.master) this.master.gain.value = this.muted ? 0 : 0.5;
    return this.muted;
  }

  tone(freq, dur, type, vol, slideTo) {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type || "sine";
    osc.frequency.setValueAtTime(freq, t);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
    gain.gain.setValueAtTime(0, t);
    gain.gain.linearRampToValueAtTime(vol || 0.12, t + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(gain); gain.connect(this.master);
    osc.start(t); osc.stop(t + dur + 0.05);
  }

  footstep(running) { this.tone(running ? 150 : 120, 0.07, "triangle", 0.035, 70); }
  bumpWall() { this.tone(90, 0.09, "square", 0.03, 60); }
  collectRelic(index) {
    const scale = [523.25, 587.33, 659.25, 783.99, 880];
    this.tone(scale[index % scale.length], 0.5, "sine", 0.16);
    this.tone(scale[index % scale.length] * 2, 0.35, "sine", 0.05);
  }
  collectOil() { this.tone(392, 0.25, "triangle", 0.1, 587); }
  gateUnlocked() { [392, 523.25, 659.25].forEach((f, i) =>
    setTimeout(() => this.tone(f, 0.6, "triangle", 0.12), i * 110)); }
  wardenNear() { this.tone(196, 0.3, "sawtooth", 0.045, 185); }
  caught() { this.tone(330, 0.7, "sawtooth", 0.12, 82); }
  chalkMark() { this.tone(880, 0.08, "sine", 0.05, 660); }
  compassPing() { this.tone(1174.66, 0.4, "sine", 0.07); this.tone(1567.98, 0.3, "sine", 0.04); }
  buttonHover() { this.tone(660, 0.06, "sine", 0.03); }
  winLevel() { [523.25, 659.25, 783.99, 1046.5].forEach((f, i) =>
    setTimeout(() => this.tone(f, 0.7, "triangle", 0.14), i * 130)); }
  loseRun() { [392, 329.63, 261.63].forEach((f, i) =>
    setTimeout(() => this.tone(f, 0.8, "sine", 0.12), i * 180)); }

  updateAmbient(dt, playing) {
    if (!this.ctx || this.muted || !playing) return;
    this.padTimer -= dt;
    if (this.padTimer > 0) return;
    this.padTimer = 2.4;
    const chords = [[220, 261.63, 329.63], [174.61, 220, 261.63],
      [196, 246.94, 293.66], [164.81, 196, 246.94]];
    const chord = chords[this.padStep++ % chords.length];
    for (const f of chord) this.tone(f, 2.6, "sine", 0.022);
  }
}
