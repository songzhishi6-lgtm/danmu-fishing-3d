/**
 * 游戏音效：全部是真实录音（渔轮、鱼入网、石子落水、水听器、听诊器心跳……），没有一个合成音。
 * 录音都是 CC0（可商用、可改），来源和作者见 assets/sfx/CREDITS.md；文件在本地，不连外网。
 * - 同一种声音备了几条不同的录音，每次随机换一条、音高也略有出入，挂一整天不会听出重复
 * - 镜头在水下时，水上的声音会变闷；水上、水下的环境声跟着镜头慢慢换
 * - 解码一次后只播放，播完就拆，不越积越多
 */
const V = '30', DIR = new URL('./assets/sfx/', import.meta.url).href;
const KINDS = { crank: 4, blip: 4, nibble: 3, plop: 4, splash: 5, lunge: 2, strike: 2, creak: 3, snap: 1, tick: 2, flop: 4, winA: 1, winF: 1, heart: 2, bell: 1, cast: 1 };
const LOOPS = { run: [0.08, 4.08], click: [0.08, 2.88], wind: [0.08, 5.68], under: [0.08, 11.28], shore: [0.08, 22.08], birds: [0.08, 13.08], deep: [0.08, 12.08] };
const DRY = new Set(['heart', 'tick', 'deep', 'under', 'shore', 'birds']); // 不经过「水下变闷」
const clamp01 = (x) => Math.max(0, Math.min(1, x)), rnd = (a, b) => a + Math.random() * (b - a);

export class SoundFX {
  constructor() {
    this.ctx = null; this.muted = false; this.unlocked = false;
    this.clips = {}; this.loops = {}; this.last = {}; this.at = {}; this.playing = 0; this.quiet = 0; this.above = false; this.bubT = 4;
  }

  // 浏览器要等观众碰过画面才许出声。鼠标按下就算数，手机要等手指抬起才算，所以几种动作都听着；
  // 一直听下去：来电话、锁屏会把声音掐断，回来再碰一下就能接上
  listen() { for (const e of ['pointerdown', 'pointerup', 'touchend', 'click', 'keydown']) window.addEventListener(e, () => this.unlock(), { capture: true, passive: true }); }
  get on() { return this.ctx?.state === 'running'; }

  unlock() {
    if (this.unlocked && this.on) return;
    try {
      if (navigator.audioSession) navigator.audioSession.type = 'playback'; // 苹果手机拨到静音时也照常出声，和看视频一样
      const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
      if (!this.ctx) { this.ctx = new AC(); this._wire(); this._load(); }
      if (this.ctx.state !== 'running') this.ctx.resume().catch(() => {});
      this.unlocked = true;
    } catch { /* 这台机器放不了声音，游戏照常 */ }
  }

  // 接线：每个声音 → 总线 → 圆滑封顶 → 喇叭；水上的声音在镜头入水时先过一道低通
  _wire() {
    const C = this.ctx; this.bus = C.createGain(); this.bus.gain.value = this.muted ? 0 : 1;
    this.air = C.createBiquadFilter(); this.air.type = 'lowpass'; this.air.Q.value = 0.4; this.air.frequency.value = 6000; this.air.connect(this.bus);
    const soft = C.createWaveShaper(), curve = new Float32Array(2049); for (let i = 0; i < 2049; i++) { const x = (i / 1024 - 1) * 1.6, a = Math.abs(x); curve[i] = Math.sign(x) * (a < 0.6 ? a : 0.6 + 0.36 * Math.tanh((a - 0.6) / 0.36)); } // 平时原样通过，几个声音撞在一起时才圆滑地压住，不爆音
    soft.curve = curve; const trim = C.createGain(); trim.gain.value = 1 / 1.6; this.bus.connect(trim); trim.connect(soft); soft.connect(C.destination);
  }

  // 按「用到的早晚」一个个下载，不和鱼的模型抢网络；哪一条没下到就少一条，不会报错停下
  async _load() {
    const names = [...['under', 'shore', 'nibble', 'heart', 'plop', 'strike', 'run', 'click', 'wind', 'lunge', 'splash', 'creak', 'crank', 'blip', 'flop', 'deep', 'birds', 'snap', 'winA', 'winF', 'tick', 'bell', 'cast']].flatMap((k) => (KINDS[k] ? Array.from({ length: KINDS[k] }, (_, i) => k + i) : [k]));
    const next = async () => { for (let n; (n = names.shift()) && this.ctx;) { for (let k = 0; k < 3 && this.ctx; k++) { try { const r = await fetch(`${DIR}${n}.mp3?v=${V}`); if (!r.ok) throw new Error(r.status); const b = await this.ctx.decodeAudioData(await r.arrayBuffer()); this.clips[n] = b; break; } catch { await new Promise((ok) => setTimeout(ok, 1500 * (k + 1))); } } } };
    await Promise.all([next(), next(), next()]); this.ready = true;
  }

  setMuted(muted) { this.muted = Boolean(muted); if (this.ctx) this.bus.gain.setTargetAtTime(this.muted ? 0 : 1, this.ctx.currentTime, 0.05); }
  _canPlay() { return !this.muted && this.ctx && this.ctx.state === 'running'; }

  // 放一声：gap = 同一种声音至少隔多久；pan = 从左到右 −1…1
  _play(kind, gain = 1, rate = 1, { vary = 0.05, gap = 0.05, delay = 0, pan = 0 } = {}) {
    if (!this._canPlay() || this.playing > 22) return; const now = this.ctx.currentTime; if (now - (this.at[kind] ?? -9) < gap) return;
    const N = KINDS[kind]; let i = Math.floor(Math.random() * N); if (N > 1 && i === this.last[kind]) i = (i + 1) % N; const b = this.clips[kind + i] ?? this.clips[`${kind}0`]; if (!b) return; this.last[kind] = i; this.at[kind] = now;
    const s = this.ctx.createBufferSource(), g = this.ctx.createGain(), p = pan ? this.ctx.createStereoPanner() : null; s.buffer = b; s.playbackRate.value = rate * rnd(1 - vary, 1 + vary); g.gain.value = gain; s.connect(g);
    if (p) { p.pan.value = Math.max(-0.7, Math.min(0.7, pan)); g.connect(p); } (p ?? g).connect(DRY.has(kind) ? this.bus : this.air); this.playing++;
    s.onended = () => { this.playing--; s.disconnect(); g.disconnect(); p?.disconnect(); }; s.start(now + delay);
  }

  // 一直响着、只调大小快慢的声音：用到时才接上，安静几秒后拆掉
  _loop(name, gain, rate = 1, slow = 0.12) {
    let L = this.loops[name]; const b = this.clips[name]; if (!b || !this.ctx) return;
    if (!L) { if (gain <= 0 || !this._canPlay()) return; const s = this.ctx.createBufferSource(), g = this.ctx.createGain(); s.buffer = b; s.loop = true; [s.loopStart, s.loopEnd] = LOOPS[name]; g.gain.value = 0; s.connect(g); g.connect(DRY.has(name) ? this.bus : this.air); s.start(0, rnd(...LOOPS[name])); L = this.loops[name] = { s, g, v: -1, r: 1, off: 0 }; }
    const now = this.ctx.currentTime;
    if (Math.abs(L.v - gain) > 0.004) { L.v = gain; L.g.gain.setTargetAtTime(gain, now, slow); }
    if (Math.abs(L.r - rate) > 0.015) { L.r = rate; L.s.playbackRate.setTargetAtTime(rate, now, 0.10); }
    if (gain > 0) L.off = 0; else if (!L.off) L.off = now + 2 + slow * 4; else if (now > L.off) { L.s.stop(); L.s.disconnect(); L.g.disconnect(); delete this.loops[name]; }
  }

  // ==================== 环境：每帧调一次 ====================
  ambient(dt, above) {
    if (!this.ctx) return; const q = 1 - 0.85 * this.quiet;
    if (above !== this.above) { this.above = above; this.air.frequency.setTargetAtTime(above ? 18000 : 6000, this.ctx.currentTime, 0.10); if (!above) this._play('plop', 0.35, 0.8, { gap: 0.6 }); }
    this._loop('under', above ? 0 : 0.95 * q, 1, 0.35); this._loop('shore', above ? 1.0 * q : 0, 1, 0.30); this._loop('birds', above ? 0.9 * q : 0, 1, 0.8);
    if (!above && (this.bubT -= dt) <= 0) { this.bubT = rnd(3, 9); if (this.quiet < 0.5) this._play('blip', rnd(0.10, 0.24), rnd(0.75, 1.1), { pan: rnd(-0.6, 0.6) }); } // 偶尔有个水泡冒上来
  }
  duck(k) { this.quiet = clamp01(k); }           // 大鱼靠近时，水声慢慢静下来
  drone(k) { this._loop('deep', 0.62 * k, 0.94 + 0.10 * k, 0.4); } // 只剩深水里低沉的流动

  // ==================== 对决 ====================
  heart(k = 1) { this._play('heart', 0.40 + 0.45 * k, 0.96 + 0.10 * k, { vary: 0.012 }); }
  nibble() { this._play('nibble', 0.85); }
  lunge() { this._play('lunge', 0.9); }
  strike() { this._play('strike', 1.0, 1, { vary: 0.03 }); this._play('bell', 0.55, 1, { delay: 0.22, gap: 1 }); }
  creak(k = 1) { this._play('creak', 0.30 + 0.45 * k, 0.96, { vary: 0.09, gap: 0.35 }); }
  snapLine() { this._play('snap', 1.0, 1, { vary: 0.02 }); }
  tick(k = 1) { this._play('tick', 0.8 * k, 1, { vary: 0 }); }
  flop(k = 1, pan = 0) { this._play('flop', 0.35 + 0.5 * k, 0.94, { vary: 0.09, gap: 0.16, pan }); } // 鱼在挣扎：甩头、拍尾
  swish(k = 1, pan = 0) { this._play('lunge', 0.12 + 0.34 * k, 1.15, { vary: 0.12, gap: 0.25, pan }); }  // 鱼一摆尾带起的水声
  bubble(k = 1, pan = 0) { this._play('blip', 0.12 + 0.3 * k, 1, { vary: 0.16, gap: 0.09, pan }); }
  result(side) { this._play(side === 'a' ? 'winA' : 'winF', 1.0, 1, { vary: 0.02 }); }
  // 渔轮：run = 鱼往外拽线，wind = 人往回收线，k 小的时候是慢慢出线的一格一格
  reel(k, mode = 'run') {
    const m = k <= 0.02 ? '' : mode === 'wind' ? 'wind' : k < 0.3 ? 'click' : 'run';
    this._loop('run', m === 'run' ? 0.50 + 0.95 * k : 0, 0.74 + 0.36 * k, 0.07); this._loop('wind', m === 'wind' ? 0.55 + 0.95 * k : 0, 0.80 + 0.30 * k, 0.09); this._loop('click', m === 'click' ? 0.35 + k : 0, 0.55 + k, 0.10);
  }
  shout(side) { this._play(side === 'a' ? 'crank' : 'blip', side === 'a' ? 0.26 : 0.40, 1, { vary: 0.10, gap: 0.14 }); } // 人多时最多一秒七下，不会变成噪音

  // ==================== 平时 ====================
  playBite() { this._play('nibble', 0.9); this._play('bell', 0.45, 1, { delay: 0.16, gap: 1.2 }); } // 竿头的小铃响一下
  playReelClick(tension = 0.5) { this._play('crank', 0.25 + 0.3 * tension, 0.9 + 0.2 * tension); }
  tickTension(dt, tension, active) { if (active) { this.ten = true; this.reel(0.2 + 0.8 * clamp01(tension), tension > 0.62 ? 'run' : 'wind'); } else if (this.ten) { this.ten = false; this.reel(0); } }
  playSplash() { this._play('splash', 0.95, 1, { gap: 0.2 }); }
  playPlop() { this._play('plop', 0.75, 1, { vary: 0.08 }); }
  playCast() { this._play('cast', 0.9, 1, { gap: 0.8 }); }
  playCatch(isGiant = false) { this._play('winA', isGiant ? 1 : 0.6, isGiant ? 0.96 : 1.06); }
  playSnap() { this._play('snap', 0.8); }

  dispose() {
    const C = this.ctx; this.ctx = this.bus = this.air = null; this.clips = {}; this.unlocked = false;
    for (const k of Object.keys(this.loops)) { try { this.loops[k].s.stop(); } catch { /* 已经停了 */ } } this.loops = {}; C?.close().catch(() => {});
  }
}
