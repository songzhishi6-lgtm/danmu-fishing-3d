/**
 * 零依赖 Web Audio 钓鱼拟真音效合成器（无外链音频、适合 24h 挂机推流）
 * - 柔和低通水下环境底噪
 * - 浮漂咬钩提示音
 * - 随张力动态加速的纺车轮泄力咔哒声
 * - 破水炸浪声 / 起鱼和弦 / 切线崩断声
 * - 对决：心跳、低音铺底、啄饵、扑咬、咬死、线的吱嘎、泄力、断线、胜负（开场时一次算好，之后只播放，挂一整天也不增加负担）
 */
export class SoundFX {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.unlocked = false;
    this.ambienceNode = null;
    this.ambienceGain = null;
    this._noiseBuffer = null;
    this._reelAccum = 0;
    this.bank = null; this.loops = {}; this.level = {};
  }

  unlock() {
    if (this.unlocked && this.ctx?.state === 'running') return;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      if (!this.ctx) this.ctx = new AC();
      if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
      if (!this._noiseBuffer) this._noiseBuffer = this._createNoiseBuffer(2.0);
      if (!this.ambienceNode) this._startAmbience();
      if (!this.bank) this._makeBank();
      this.unlocked = true;
      this._syncAmbienceGain();
    } catch { /* ignore */ }
  }

  setMuted(muted) {
    this.muted = Boolean(muted);
    this._syncAmbienceGain();
    if (this.bus) this.bus.gain.setTargetAtTime(this.muted ? 0 : 1, this.ctx.currentTime, 0.05);
  }

  // ==================== 对决音效 ====================
  // 每个声音都写成「第 t 秒的振幅」。手机喇叭放不出很低的音，所以低音都加了一层听得见的泛音
  _makeBank() {
    const C = this.ctx, sr = C.sampleRate, T = Math.PI * 2, { sin, exp, tanh, random, min, max } = Math;
    const make = (sec, fn) => { const n = Math.floor(sr * sec), b = C.createBuffer(1, n, sr), d = b.getChannelData(0); for (let i = 0; i < n; i++) d[i] = max(-1, min(1, fn(i / sr, i))) * min(1, (n - i) / (sr * 0.004)); return b; };
    const low = (f) => { let y = 0; const a = 1 - exp(-T * f / sr); return (x) => (y += (x - y) * a); };                  // 低通
    const band = (f, q) => { let l = 0, b = 0; return (x, ff = f) => { const g = 2 * sin(Math.PI * min(ff, sr / 7) / sr); l += g * b; const h = x - l - b / q; b += g * h; return b; }; }; // 带通，中心频率可以随时间变
    const noise = () => random() * 2 - 1, hit = (t, a, d) => (t < 0 ? 0 : min(1, t / a) * exp(-t / d));
    const thump = (t, f0, f1, k, d, drive) => (t < 0 ? 0 : tanh(drive * sin(T * (f1 * t + (f0 - f1) * (1 - exp(-t * k)) / k))) * hit(t, 0.004, d));
    const n1 = low(420), n2 = band(1500, 2), n3 = band(700, 1.2), n4 = band(2600, 6), n5 = low(900), n6 = band(950, 5), n7 = band(1900, 3), n8 = low(260), n9 = band(1150, 3.2);
    this.bank = {
      // 咚—咚
      heart: make(0.52, (t) => 0.50 * thump(t, 124, 58, 34, 0.085, 3.4) + 0.34 * thump(t - 0.17, 108, 52, 34, 0.075, 3.0) + n1(noise()) * 0.7 * (hit(t, 0.002, 0.022) + 0.7 * hit(t - 0.17, 0.002, 0.02))),
      // 嘴碰到饵：很轻的一声「嗒」，带一点水
      nibble: make(0.22, (t) => 0.30 * sin(T * (760 * t + 900 * t * t)) * hit(t, 0.002, 0.030) + 0.10 * sin(T * 1720 * t) * hit(t, 0.001, 0.016) + n2(noise()) * 0.32 * hit(t, 0.003, 0.05)),
      // 扑上来：水流「呼」地一下
      lunge: make(0.30, (t) => n3(noise(), 320 + 1500 * sin(Math.PI * min(1, t / 0.26)) ** 2) * 1.05 * sin(Math.PI * min(1, t / 0.29)) ** 1.6),
      // 咬死：一记重音 + 水花 + 鱼线绷直的一声
      strike: make(1.15, (t) => 0.62 * thump(t, 190, 48, 22, 0.24, 3.2) + n5(noise()) * 0.85 * hit(t, 0.003, 0.13) + n4(noise(), 2200 + 1400 * exp(-t * 9)) * 0.34 * hit(t - 0.02, 0.006, 0.16) + 0.10 * sin(T * (1900 * t - 420 * t * t)) * hit(t - 0.02, 0.004, 0.22)),
      // 竿子和线受力的「吱——」
      creak: make(0.46, (t) => { const f = 96 + 70 * t, p = (t * f) % 1; return n6((p < 0.10 ? 1 - p * 10 : 0) * 5 + noise() * 0.25, 820 + 700 * t) * 0.15 * sin(Math.PI * min(1, t / 0.45)) ** 0.8; }),
      // 断线：「啪」+ 线弹回去
      snap: make(0.85, (t) => noise() * 0.75 * hit(t, 0.0005, 0.007) + 0.42 * tanh(2 * sin(T * (170 * t + 560 * (1 - exp(-t * 7)) / 7))) * hit(t, 0.001, 0.15) + n7(noise(), 3200 * exp(-t * 5) + 500) * 0.42 * hit(t - 0.03, 0.02, 0.18)),
      tick: make(0.10, (t) => 0.42 * sin(T * 1050 * t) * hit(t, 0.001, 0.018) + 0.2 * sin(T * 2130 * t) * hit(t, 0.001, 0.010)),
      // 钓手队得分：四个音往上走
      winA: make(1.5, (t) => [[0, 392], [0.12, 523.3], [0.24, 659.3], [0.38, 784]].reduce((s, [at, f]) => s + (sin(T * f * t) + 0.35 * sin(T * 2 * f * t) + 0.12 * sin(T * 3 * f * t)) * 0.24 * hit(t - at, 0.008, at > 0.3 ? 0.42 : 0.18), 0)),
      // 鱼队得分：咕噜噜一串水泡往上冒，再甩一下尾巴
      winF: make(1.3, (t) => [0, 0.09, 0.17, 0.26, 0.33, 0.43].reduce((s, at, i) => { const u = t - at; return u < 0 ? s : s + sin(T * ((300 + 70 * i) * u + 1500 * u * u)) * 0.42 * hit(u, 0.004, 0.045); }, 0) + n3(noise(), 500 + 900 * sin(Math.PI * min(1, max(0, (t - 0.5) / 0.6)))) * 0.55 * sin(Math.PI * min(1, max(0, (t - 0.5) / 0.7))) ** 2),
      // 泄力：一格一格往外放线，循环播放，越急转得越快
      reel: make(1, (t) => { const p = (t * 22) % 1; return n9(p < 0.05 ? noise() * 3.4 : 0, 1300) * 0.24 * (0.75 + 0.25 * sin(T * 2 * t)); }),
      // 观众每喊一声的小回应：帮钓手是收线的「咔咔」，帮鱼是一个往上冒的水泡
      ratchet: make(0.16, (t) => [0, 0.035, 0.07].reduce((s, at, i) => s + (sin(T * (1500 + 180 * i) * t) * 0.30 + noise() * 0.25) * hit(t - at, 0.0006, 0.007), 0)),
      blip: make(0.14, (t) => 0.42 * sin(T * (420 * t + 2600 * t * t)) * hit(t, 0.004, 0.040)),
      // 压在底下的低音：首尾相接，循环播放
      drone: make(4, (t) => { const s = (f) => sin(T * f * t); return (0.30 * s(55) + 0.22 * s(82.5) + 0.20 * s(110.25) + 0.13 * s(165) + 0.07 * s(220.5) + 0.05 * s(329.75)) * (0.72 + 0.28 * sin(T * 0.5 * t)) + n8(noise()) * 0.10; })
    };
    this.bus = C.createGain(); this.bus.gain.value = this.muted ? 0 : 1;
    const soft = C.createWaveShaper(), trim = C.createGain(), curve = new Float32Array(1025); trim.gain.value = 0.5;
    for (let i = 0; i < 1025; i++) curve[i] = tanh((i / 512 - 1) * 1.9) * 0.9; soft.curve = curve; // 几个声音撞在一起也不爆音：越响越圆滑地封顶
    this.bus.connect(trim); trim.connect(soft); soft.connect(C.destination);
  }
  _play(name, gain = 1, rate = 1) {
    if (!this._canPlay() || !this.bank) return;
    const s = this.ctx.createBufferSource(), g = this.ctx.createGain(); s.buffer = this.bank[name]; s.playbackRate.value = rate; g.gain.value = gain; s.connect(g); g.connect(this.bus); s.start(); s.onended = () => { s.disconnect(); g.disconnect(); };
  }
  // 一直响着、只调大小快慢的声音：第一次用到时才接上，安静几秒后拆掉
  _loop(name, gain, rate = 1) {
    let L = this.loops[name]; if (!this.bank || !this.ctx) return;
    if (!L) { if (gain <= 0 || !this._canPlay()) return; const s = this.ctx.createBufferSource(), g = this.ctx.createGain(); s.buffer = this.bank[name]; s.loop = true; g.gain.value = 0; s.connect(g); g.connect(this.bus); s.start(); L = this.loops[name] = { s, g, v: -1, r: -1, off: 0 }; }
    const now = this.ctx.currentTime;
    if (Math.abs(L.v - gain) > 0.004) { L.v = gain; L.g.gain.setTargetAtTime(gain, now, gain ? 0.09 : 0.20); }
    if (Math.abs(L.r - rate) > 0.02) { L.r = rate; L.s.playbackRate.setTargetAtTime(rate, now, 0.08); }
    if (gain > 0) L.off = 0; else if (!L.off) L.off = now + 2; else if (now > L.off) { L.s.stop(); L.s.disconnect(); L.g.disconnect(); delete this.loops[name]; }
  }
  heart(k = 1) { this._play('heart', 0.22 + 0.50 * k, 0.94 + 0.12 * k); }
  nibble() { this._play('nibble', 0.75, 0.92 + Math.random() * 0.2); }
  lunge() { this._play('lunge', 0.6); }
  strike() { this._play('strike', 0.95); }
  creak(k = 1) { this._play('creak', 0.45 + 0.40 * k, 0.88 + Math.random() * 0.3); }
  snapLine() { this._play('snap', 0.8); }
  tick(k = 1) { this._play('tick', 0.5 * k); }
  result(side) { this._play(side === 'a' ? 'winA' : 'winF', 0.8); }
  reel(k) { this._loop('reel', k > 0.02 ? 0.10 + 0.40 * k : 0, 0.55 + 0.75 * k); }
  shout(side) { const now = this.ctx?.currentTime ?? 0; if (now - (this.shoutAt ?? -1) < 0.11) return; this.shoutAt = now; this._play(side === 'a' ? 'ratchet' : 'blip', 0.34, 0.9 + Math.random() * 0.25); } // 人多时最多一秒九下，不会变成噪音
  drone(k) { this._loop('drone', k * 0.26); }
  // 大鱼靠近时水声慢慢静下来
  duck(k) { if (Math.abs((this.quiet ?? 0) - k) < 0.02) return; this.quiet = k; this._syncAmbienceGain(); }

  _createNoiseBuffer(seconds) {
    const rate = this.ctx.sampleRate;
    const len = Math.floor(rate * seconds);
    const buf = this.ctx.createBuffer(1, len, rate);
    const data = buf.getChannelData(0);
    // 温和粉红噪声近似（低频圆润，不刺耳）
    let b0 = 0, b1 = 0, b2 = 0;
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.997 * b0 + white * 0.029;
      b1 = 0.985 * b1 + white * 0.032;
      b2 = 0.950 * b2 + white * 0.048;
      data[i] = Math.max(-1, Math.min(1, (b0 + b1 + b2 + white * 0.02) * 1.4));
    }
    return buf;
  }

  _startAmbience() {
    if (!this.ctx || !this._noiseBuffer) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this._noiseBuffer;
    src.loop = true;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 240;
    filter.Q.value = 0.8;

    const gain = this.ctx.createGain();
    gain.gain.value = 0;

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.ctx.destination);
    src.start();

    this.ambienceNode = src;
    this.ambienceGain = gain;
  }

  _syncAmbienceGain() {
    if (!this.ambienceGain || !this.ctx) return;
    const target = this.muted ? 0 : 0.028 * (1 - 0.8 * (this.quiet ?? 0));
    this.ambienceGain.gain.setTargetAtTime(target, this.ctx.currentTime, 0.12);
  }

  _canPlay() {
    return !this.muted && this.ctx && this.ctx.state === 'running';
  }

  playBite() {
    if (!this._canPlay()) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(620, now);
    osc.frequency.exponentialRampToValueAtTime(320, now + 0.12);
    gain.gain.setValueAtTime(0.065, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.15);
    osc.onended = () => { osc.disconnect(); gain.disconnect(); };
  }

  playReelClick(tension = 0.5) {
    if (!this._canPlay()) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const filter = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();
    osc.type = 'square';
    const baseFreq = 1250 + tension * 950;
    osc.frequency.setValueAtTime(baseFreq, now);
    osc.frequency.exponentialRampToValueAtTime(baseFreq * 0.55, now + 0.024);

    filter.type = 'bandpass';
    filter.frequency.value = 1800 + tension * 800;
    filter.Q.value = 2.4;

    gain.gain.setValueAtTime(0.022 + tension * 0.026, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.028);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.03);
    osc.onended = () => { osc.disconnect(); filter.disconnect(); gain.disconnect(); };
  }

  tickTension(dt, tension, active) {
    if (!active || !this._canPlay()) {
      this._reelAccum = 0;
      return;
    }
    // 张力越高，泄力出线咔哒频率越密集（每秒 5 ~ 17 声）
    const interval = Math.max(0.058, 0.20 - tension * 0.14);
    this._reelAccum += dt;
    if (this._reelAccum >= interval) {
      this._reelAccum = 0;
      this.playReelClick(tension);
    }
  }

  playSplash() {
    if (!this._canPlay() || !this._noiseBuffer) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this._noiseBuffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(980, now);
    filter.frequency.exponentialRampToValueAtTime(320, now + 0.55);
    filter.Q.value = 1.1;

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.14, now + 0.04);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.58);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.ctx.destination);
    src.start(now);
    src.stop(now + 0.6);
    src.onended = () => { src.disconnect(); filter.disconnect(); gain.disconnect(); };
  }

  // 东西落水的「咕咚」：一声下滑的低音带一点水声
  playPlop() {
    if (!this._canPlay()) return;
    const now = this.ctx.currentTime, osc = this.ctx.createOscillator(), gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(340, now);
    osc.frequency.exponentialRampToValueAtTime(95, now + 0.11);
    osc.frequency.exponentialRampToValueAtTime(210, now + 0.20);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.10, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.25);
    osc.onended = () => { osc.disconnect(); gain.disconnect(); };
  }

  playCatch(isGiant = false) {
    if (!this._canPlay()) return;
    const now = this.ctx.currentTime;
    const notes = isGiant ? [523.25, 659.25, 783.99, 1046.5] : [587.33, 880];
    notes.forEach((freq, i) => {
      const t = now + i * 0.075;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.055, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.28);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(t);
      osc.stop(t + 0.3);
      osc.onended = () => { osc.disconnect(); gain.disconnect(); };
    });
  }

  playSnap() {
    if (!this._canPlay()) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(420, now);
    osc.frequency.exponentialRampToValueAtTime(88, now + 0.22);
    gain.gain.setValueAtTime(0.07, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.25);
    osc.onended = () => { osc.disconnect(); gain.disconnect(); };
  }

  dispose() {
    try {
      this.ambienceNode?.stop();
      this.ctx?.close();
    } catch { /* ignore */ }
    this.ctx = null;
    this.ambienceNode = null;
    this.ambienceGain = null;
  }
}
