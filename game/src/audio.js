// FIRELINE audio: procedural WebAudio only — turboprop hum that follows
// throttle and load, scoop splash, drop whoosh, grade chimes, stall horn.
export class FirelineAudio {
  constructor() { this.ctx = null; this.muted = false; }
  ensure() {
    if (this.ctx || typeof AudioContext === "undefined") return;
    const ctx = new AudioContext();
    this.ctx = ctx;
    this.master = ctx.createGain(); this.master.gain.value = 0.5;
    this.master.connect(ctx.destination);
    // Engine: two detuned saws through a lowpass, pitch from throttle.
    this.engineOsc = ctx.createOscillator(); this.engineOsc.type = "sawtooth";
    this.engineOsc2 = ctx.createOscillator(); this.engineOsc2.type = "square";
    this.engineFilter = ctx.createBiquadFilter();
    this.engineFilter.type = "lowpass"; this.engineFilter.frequency.value = 420;
    this.engineGain = ctx.createGain(); this.engineGain.gain.value = 0;
    this.engineOsc.connect(this.engineFilter); this.engineOsc2.connect(this.engineFilter);
    this.engineFilter.connect(this.engineGain); this.engineGain.connect(this.master);
    this.engineOsc.start(); this.engineOsc2.start();
    // Wind / water noise bed.
    const len = ctx.sampleRate * 2;
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) { const w = Math.random() * 2 - 1; last = (last + 0.04 * w) / 1.04; data[i] = last * 3.2; }
    this.noise = ctx.createBufferSource(); this.noise.buffer = buf; this.noise.loop = true;
    this.noiseFilter = ctx.createBiquadFilter(); this.noiseFilter.type = "bandpass";
    this.noiseFilter.frequency.value = 700;
    this.noiseGain = ctx.createGain(); this.noiseGain.gain.value = 0;
    this.noise.connect(this.noiseFilter); this.noiseFilter.connect(this.noiseGain);
    this.noiseGain.connect(this.master); this.noise.start();
  }
  update(g) {
    if (!this.ctx || this.muted) return;
    const p = g.plane, t = this.ctx.currentTime;
    const flying = g.mode === "flying";
    const rpm = 52 + p.throttle * 74 + p.tank * 9; // heavy = working harder
    this.engineOsc.frequency.setTargetAtTime(rpm, t, 0.08);
    this.engineOsc2.frequency.setTargetAtTime(rpm * 1.5 + 3, t, 0.08);
    this.engineFilter.frequency.setTargetAtTime(320 + p.throttle * 620, t, 0.1);
    this.engineGain.gain.setTargetAtTime(flying ? 0.05 + p.throttle * 0.075 : 0.012, t, 0.12);
    this.noiseFilter.frequency.setTargetAtTime(p.scooping ? 1500 : 420 + p.speed * 7, t, 0.1);
    this.noiseGain.gain.setTargetAtTime(flying ? (p.scooping ? 0.3 : 0.028 + p.speed / 2600) : 0, t, 0.1);
  }
  blip(freq, dur = 0.16, type = "sine", gain = 0.16, slide = 0) {
    if (!this.ctx || this.muted) return;
    const ctx = this.ctx, osc = ctx.createOscillator(), gnode = ctx.createGain();
    osc.type = type; osc.frequency.value = freq;
    if (slide) osc.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), ctx.currentTime + dur);
    gnode.gain.setValueAtTime(gain, ctx.currentTime);
    gnode.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + dur);
    osc.connect(gnode); gnode.connect(this.master);
    osc.start(); osc.stop(ctx.currentTime + dur);
  }
  drop() { this.blip(320, 0.55, "sine", 0.2, -210); }
  grade(text) {
    if (text === "SOAKED") { this.blip(660, 0.16); setTimeout(() => this.blip(990, 0.24), 110); }
    else if (text === "DAMPED") this.blip(520, 0.18);
    else this.blip(190, 0.3, "triangle", 0.14, -60);
  }
  scoopFull() { this.blip(440, 0.14); setTimeout(() => this.blip(660, 0.2), 100); }
  alarm() { this.blip(880, 0.12, "square", 0.05); }
  click() { this.blip(720, 0.07, "triangle", 0.1); }
  toggleMute() {
    this.muted = !this.muted;
    if (this.master) this.master.gain.value = this.muted ? 0 : 0.5;
    return this.muted;
  }
}
