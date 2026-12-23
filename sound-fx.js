/**
 * 零依赖 Web Audio 钓鱼拟真音效合成器（无外链音频、适合 24h 挂机推流）
 * - 柔和低通水下环境底噪
 * - 浮漂咬钩提示音
 * - 随张力动态加速的纺车轮泄力咔哒声
 * - 破水炸浪声 / 起鱼和弦 / 切线崩断声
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
      this.unlocked = true;
      this._syncAmbienceGain();
    } catch { /* ignore */ }
  }

  setMuted(muted) {
    this.muted = Boolean(muted);
    this._syncAmbienceGain();
  }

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
    const target = this.muted ? 0 : 0.028;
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
