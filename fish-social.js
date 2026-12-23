/**
 * 鱼和鱼之间的来往：打招呼、并排游、追着玩、抢饵、受惊、凑到镜头前看、拱泥、躲到石头后面、小鱼结队。
 * 每条鱼有自己的性格（bold 胆子、play 贪玩、greed 贪吃），所以同样一件事，不同的鱼反应不一样。
 * 大鱼上场（duel.hush）、镜头赶路的时候都会让位，不抢戏。
 * 观众可以用口令指挥自己的鱼：上下左右前后、打招呼、追、躲、看镜头、拱泥、一起游。
 */
import * as THREE from 'three';

const { clamp, lerp, smoothstep: step } = THREE.MathUtils;
const rnd = (a, b) => a + Math.random() * (b - a), wrap = (a) => a - Math.round(a / (Math.PI * 2)) * Math.PI * 2, pick = (a) => a[Math.floor(Math.random() * a.length)];
const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
const DIG = new Set(['black_carp', 'grass_carp', 'kohaku_koi', 'crucian', 'yellow_catfish', 'madai', 'kurodai', 'magochi', 'kasago']); // 平时就爱在底下翻食的
const BUSY = new Set(['bite', 'hooked', 'tired', 'air', 'duel']);
const TINY = 0.24; // 多长以下算小鱼（米）
const NOOKS = [[-0.95, -0.58, -1.15], [0.98, -0.56, -1.10], [-0.80, -0.30, -1.55], [0.86, -0.34, -1.50]]; // 石头、残墙旁边的藏身处

// 人机鱼说的话。只有没人认领的鱼会说，观众的鱼不替主人开口
const SAY = {
  greet: ['你也在这儿啊', '早呀', '好久没见你了', '这边水真清'], reply: ['嗯，刚游过来', '一起走走？', '是呀，今天水暖', '你又长大了'],
  chase: ['追不到我', '来呀来呀', '你慢点'], caught: ['不玩了，歇会儿', '算你快'],
  won: ['这口归我', '手慢无', '嗯，是红蚯蚓的味道'], lost: ['给我留一口啊', '又被抢了'],
  scare: ['吓我一跳', '什么动静？', '快躲开'], back: ['好像没事了', '虚惊一场', '过去看看'],
  peek: ['外面是谁呀？', '有人在看我们', '这是什么，亮亮的'], dig: ['底下有东西', '翻翻看', '泥里香香的'], hide: ['我在这儿躲一会儿', '别说我在这'], school: ['跟上跟上', '别掉队'],
  big: ['有大家伙过来了…', '都别出声'], saved: ['它跑掉了！', '好险'], gone: ['它被钓走了…', '那根线要小心']
};

const LANES = [[0.01, -0.012], [-0.035, -0.135], [0.03, 0.105]]; // 给主人看的时候停在哪：按离镜头的远近算

export class Social {
  constructor(stage, { say = null, note = null, sfx = null } = {}) {
    Object.assign(this, { stage, say, note, sfx }); stage.social = this;
    this.t = 2.5; this.talkAt = -9; this.last = ''; this._v = new THREE.Vector3(); this._p = new THREE.Vector3(); this.hushed = false;
  }

  get shown() { return this.stage.fishList.filter((f) => f.act?.k === 'show' && f.act.at); } // 正停在镜头前给主人看的
  get busy() { const D = this.stage.duel; return Boolean(D?.hush || D?.close || this.stage.showcase || this.stage.world.above); }
  _free(f) { return f.aiState === 'patrol' && !f.act && !f.trick && !f.far && !f.goto && !(f.hold > 0) && Math.abs(f.pos.x) < 1.25; }
  _near(f, ok = () => true, r = 9) { let b = null, bd = r; for (const g of this.stage.fishList) { if (g === f || !this._free(g) || !ok(g)) continue; const d = f.pos.distanceTo(g.pos); if (d < bd) { bd = d; b = g; } } return b; }
  // 说一句：人机鱼才说，隔几秒一句，不会吵
  _talk(f, kind, chance = 1, gap = 6.5) { const S = this.stage; if (!this.say || f.owner || f.actor.length < 0.13 || S.time - this.talkAt < gap || Math.random() > chance || Math.abs(f.pos.x) > 0.8) return; this.talkAt = S.time; this.say(f, pick(SAY[kind])); }
  _end(f, rest = true) { const a = f.act; f.act = null; if (rest) f.actAt = this.stage.time; if (a?.look) f.actor.mesh.lookAtViewer(0); }

  // ---------- 发起 ----------
  greet(f, g) { f.act = { k: 'greet', m: g, t: 0, T: 9, lead: true }; g.act = { k: 'greet', m: f, t: 0, T: 9, lead: false }; }
  pair(f, g, T = rnd(4, 7)) { f.act = { k: 'pair', m: g, t: 0, T, lead: false }; g.act = { k: 'pair', m: f, t: 0, T, lead: true, dir: Math.sin(g.yaw) >= 0 ? 1 : -1 }; }
  chase(f, g, again = 0) { f.act = { k: 'chase', m: g, t: 0, T: rnd(2.6, 4.2), again }; g.act = { k: 'flee', m: f, t: 0, T: 5, dir: g.pos.x > f.pos.x ? 1 : -1, w: rnd(2, 4), y: rnd(-0.35, 0.3) }; this.stage.world.bubbles(g.pos, 5, 0.06, 0.012); this.sfx?.swish?.(0.5, g.pos.x); }
  peek(f) { f.act = { k: 'peek', t: 0, T: 9, x: rnd(-0.20, 0.20), y: rnd(-0.16, 0.0), look: true, side: f.pos.x > 0 ? 1 : -1 }; }
  // 主人喂它、查它、刚回来：游到镜头前侧身停住给主人看。food(鱼) 放下一条蚯蚓并返回它，吃完再走。同时最多三条，各占一行
  show(f, food = null) { const used = new Set(this.stage.fishList.map((v) => (v.act?.k === 'show' ? v.act.lane : -1))), lane = [0, 1, 2].find((i) => !used.has(i)) ?? 0; f.act = { k: 'show', t: 0, T: 12, lane, side: f.pos.x > 0 ? -1 : 1, look: true, food, stay: 4.6 }; }
  dig(f) { f.act = { k: 'dig', t: 0, T: rnd(5, 8), x: clamp(f.pos.x + rnd(-0.3, 0.3), -0.7, 0.7), z: rnd(-0.55, 0.10), n: 0 }; }
  hide(f) { const s = f.pos.x > 0 ? 1 : 0, q = NOOKS[(Math.random() < 0.6 ? 0 : 2) + s]; f.act = { k: 'hide', t: 0, T: rnd(5, 8), q: [q[0] + rnd(-0.06, 0.06), q[1], q[2]], look: true }; }
  school(L) { const h = L[0]; h.act = { k: 'lead', t: 0, T: rnd(8, 13), dir: Math.sin(h.yaw) >= 0 ? 1 : -1, L }; L.slice(1).forEach((f, i) => { f.act = { k: 'school', m: h, t: 0, T: h.act.T, s: [-(0.16 + 0.13 * (i >> 1)) - rnd(0, 0.05), (i % 2 ? 0.085 : -0.075) + rnd(-0.03, 0.03), rnd(-0.10, 0.10)] }; }); }

  // 有动静：近处的鱼先一惊、窜开，胆大的过一会儿又凑回来看
  startle(x, y, z, r = 0.8, hard = 1) {
    let n = 0; if (this.busy) return;
    for (const f of this.stage.fishList) {
      if (f.far || !['patrol', 'approach', 'inspect', 'range'].includes(f.aiState) || f.trick || f.act?.k === 'drive' || (f.act?.k === 'startle' && f.act.t < 0.5)) continue; const d = Math.hypot(f.pos.x - x, f.pos.y - y, f.pos.z - z); if (d > r * (1.25 - 0.5 * f.bold)) continue;
      const m = f.act?.m; if (m?.act?.m === f) this._end(m); f.aiState = 'patrol'; f.act = { k: 'startle', t: -d * 0.10, T: rnd(0.45, 0.8) * hard, yaw: Math.atan2(f.pos.x - x, f.pos.z - z) + rnd(-0.5, 0.5), c: [x, clamp(y, -0.5, 0.45), clamp(z, -0.4, 0.4)], back: f.bold > 0.35 || f.greed > 0.6 }; if (!n++) this._talk(f, 'scare', 0.5);
    }
    if (n) this.sfx?.swish?.(0.45 + 0.1 * Math.min(4, n), clamp(x, -0.6, 0.6));
  }

  // ---------- 主人指方向：上下左右前后 ----------
  // 按镜头看到的画面算：左右上下是画面里的左右上下，前 = 朝镜头来，后 = 往深处去。镜头走到哪，鱼跟到哪，主人一直看得见
  _eye() { const c = this.stage.camera, b = (this._cam ??= { r: new THREE.Vector3(), u: new THREE.Vector3(), f: new THREE.Vector3() }); c.updateMatrixWorld(); c.matrixWorld.extractBasis(b.r, b.u, b.f); b.f.negate(); b.h = Math.tan(c.fov * Math.PI / 360); b.w = b.h * c.aspect; b.p = c.position; return b; }
  _room(f, d, e = this._eye()) { const L = f.actor.length; return { x: Math.max(0.14, 0.92 - L * 0.5 / (e.w * d)), up: clamp(0.32 - (0.17 * L + 0.03) / (e.h * d), 0.06, 0.30), dn: -0.44 }; } // 离镜头 d 远的时候，能走到画面多边上：整条鱼不出画，也不钻到比分和评论区后面
  _span(f) { const L = f.actor.length, near = clamp(0.62 + L * 2.9, 1.05, 3.0), full = this.stage.fishList.filter((v) => v !== f && v.act?.k === 'drive' && v.act.d < v.act.near * 1.25).length >= 2; return [full ? near * 1.5 : near, Math.max(near * 1.5 + 0.4, 4.7), near]; } // 最近、最远；镜头跟前最多挤两条
  // 返回 'go' 出发，'edge' 已经到边上，'later' 正在吃东西、吃完就走，false 现在不行（大鱼在场）
  drive(f, steps) {
    const S = this.stage; if (S.duel?.hush || BUSY.has(f.aiState) || f.trick?.kind === 'strike' || S.world.above || S.showcase) return false; if (f.far || f.sent) S.summon(f);
    if (f.act?.k === 'show' && f.act.food && !f.act.ate) { f.act.then = steps; return 'later'; }
    let a = f.act; if (a?.k !== 'drive') {
      const m = a?.m; if (m?.act?.m === f) this._end(m); if (a) this._end(f); f.trick = null; f.aiState = 'patrol';
      const e = this._eye(), v = this._v.copy(f.pos).sub(e.p), [n, far, near] = this._span(f), d = clamp(v.dot(e.f), n, far), r = this._room(f, d, e);
      a = f.act = { k: 'drive', t: 0, T: 1e9, q: [], d, near, sx: clamp(v.dot(e.r) / (e.w * d), -r.x, r.x), sy: clamp(v.dot(e.u) / (e.h * d), r.dn, r.up), face: Math.sin(f.yaw) >= 0 ? 1 : -1, at: 0, go: false, ox: rnd(-0.05, 0.05), oy: rnd(-0.04, 0.04) };
    }
    const n0 = a.q.length; for (const s of steps) if (a.q.length < 5) a.q.push(s); a.at = a.t; if (n0 || a.go) return 'go'; return this._next(f, a) ? 'go' : 'edge';
  }
  // 主人正盯着自己的鱼：挡在它和镜头中间的人机鱼慢慢让开，往上或往下、往后退
  _giveWay(f, e, dt) {
    const v = this._v, L = f.actor.length; v.copy(f.pos).sub(e.p); const d = v.dot(e.f), x = v.dot(e.r) / d, y = v.dot(e.u) / d;
    for (const g of this.stage.fishList) {
      if (g === f || g.owner || g.act || g.trick || g.far || g.hold > 0 || g.aiState !== 'patrol') continue; v.copy(g.pos).sub(e.p); const l = g.actor.length, q = v.dot(e.f); if (q > d + 0.12 || q < 0.3) continue;
      const dy = v.dot(e.u) / q - y; if (Math.abs(v.dot(e.r) / q - x) > 0.5 * (l / q + L / d) || Math.abs(dy) > 0.24 * (l / q + L / d)) continue;
      let s = dy >= 0 ? 1 : -1; if (g.pos.y * s > (s > 0 ? 0.42 : 0.72)) s = -s; g.pos.y += s * 0.34 * dt; g.preferY = clamp(g.pos.y + s * 0.3, -0.72, 0.45); g.preferZ = Math.max(-1.2, Math.min(g.preferZ ?? 0, f.pos.z - 0.3));
    }
  }
  _next(f, a) { // 走下一步。到边上了就原地摆一下，返回 false
    const s = a.q.shift(); if (!s) return false; const [n, far] = this._span(f), e = this._eye(), was = [a.sx, a.sy, a.d]; a.at = a.t;
    if (s[2]) a.d = clamp(a.d * (s[2] > 0 ? 0.60 : 1.62), n, far); const r = this._room(f, a.d, e);
    a.sx = clamp(a.sx + s[0] * 0.52, -r.x, r.x); a.sy = clamp(a.sy + s[1] * 0.30, r.dn, r.up); if (s[0]) a.face = s[0]; else if (s[1]) { if (a.sx * a.face > r.x - 0.16) a.face *= -1; a.sx = clamp(a.sx + a.face * 0.14, -r.x, r.x); } // 往上往下也是斜着游过去的，鱼不会直上直下
    const moved = (s[0] && Math.abs(a.sx - was[0]) > 0.06) || (s[1] && Math.abs(a.sy - was[1]) > 0.05) || (s[2] && Math.abs(a.d / was[2] - 1) > 0.06); a.go = true; a.t0 = a.t; if (moved) { this.stage.world.bubbles(f.pos, 4, 0.05, 0.011); this.sfx?.swish?.(0.45, f.pos.x); } return Boolean(moved);
  }

  // 观众口令：让自己的鱼去做
  command(f, k) {
    const S = this.stage; if (S.duel?.hush || BUSY.has(f.aiState) || f.trick?.kind === 'strike') return false; if (f.far) S.summon(f); if (f.act) { const m = f.act.m; if (m?.act?.m === f) this._end(m); this._end(f); } f.trick = null; f.aiState = 'patrol';
    const g = ['greet', 'chase', 'pair'].includes(k) ? this._near(f, (v) => v.owner) ?? this._near(f) : null; if (['greet', 'chase', 'pair'].includes(k) && !g) return false;
    if (g) { this[k](f, g); if (f.owner) this.note?.(f, { greet: '找', chase: '追着', pair: '跟着' }[k], g, { greet: '打招呼', chase: '跑', pair: '一起游' }[k]); } else this[k](f);
    S.world.bubbles(f.pos, 4, 0.05, 0.011); return true;
  }

  // ---------- 每帧：隔几秒挑一件事发生 ----------
  tick(dt) {
    const S = this.stage, D = S.duel, hush = Boolean(D?.hush);
    if (hush !== this.hushed) { this.hushed = hush; if (hush) { for (const f of S.fishList) if (f.act) this._end(f); const f = S.fishList.find((v) => !v.owner && !v.far && v.aiState === 'patrol' && Math.abs(v.pos.x) < 0.7); if (f && Math.random() < 0.6) this._talk(f, 'big', 1, 3); } }
    if (this.busy || Math.abs(S.tripV) > 0.25) { this.t = Math.max(this.t, 1.2); return; }
    if ((this.t -= dt) > 0) return; const F = S.fishList.filter((f) => this._free(f) && S.time - (f.actAt ?? -9) > 4); this.t = rnd(1.6, 3.4) * (F.length > 10 ? 0.75 : 1); if (F.length < 3) return;
    const small = F.filter((f) => f.actor.length < TINY), f = pick(F), r = Math.random();
    let k = r < 0.24 ? 'greet' : r < 0.44 ? 'chase' : r < 0.58 ? 'school' : r < 0.70 ? 'peek' : r < 0.84 ? 'dig' : r < 0.92 ? 'hide' : 'pair'; if (k === this.last) k = pick(['greet', 'chase', 'dig', 'peek']); this.last = k;
    if (k === 'school' && small.length >= 3) { const h = small.reduce((a, b) => (b.play > a.play ? b : a)); const L = [h, ...small.filter((g) => g !== h).sort((a, b) => a.pos.distanceTo(h.pos) - b.pos.distanceTo(h.pos)).slice(0, 5)]; this.school(L); this._talk(h, 'school', 0.5); return; }
    if (k === 'school') k = 'pair'; // 小鱼不够三条
    if (k === 'peek') { const p = F.filter((v) => v.actor.length > 0.2 && v.actor.length < 0.85).sort((a, b) => b.bold - a.bold)[Math.floor(Math.random() * 3)]; if (p && !S.fishList.some((v) => v.act?.k === 'peek')) { this.peek(p); return; } k = 'chase'; }
    if (k === 'dig') { const p = F.filter((v) => DIG.has(v.spec.id)); if (p.length) { this.dig(pick(p)); return; } k = 'greet'; }
    if (k === 'hide') { const p = F.filter((v) => v.actor.length < 0.6).sort((a, b) => a.bold - b.bold)[0]; if (p) this.hide(p); return; }
    const g = this._near(f, (v) => (k === 'chase' ? Math.abs(v.actor.length - f.actor.length) < 0.45 : true), 1.4); if (!g) return;
    if (k === 'chase') { const [a, b] = f.play > g.play ? [f, g] : [g, f]; this.chase(a, b); this._talk(b, 'chase', 0.6); } else this[k](f, g);
  }

  // 朝一个点游：自带抬头低头；close 以内慢慢停住。返回还有多远
  _go(f, dt, x, y, z, speed, turn = 3, motion = 'swim', stop = 0.12) {
    const a = f.actor, dx = x - f.pos.x, dy = y - f.pos.y, dz = z - f.pos.z, d = Math.hypot(dx, dy, dz), flat = Math.hypot(dx, dz), v = speed * step(d, 0, stop * 2 + 0.05);
    const rate = clamp(wrap(Math.atan2(dx, dz) - f.yaw) * turn, -turn * 1.5, turn * 1.5) * step(flat, 0.02, 0.14); this._move(f, dt, v, rate, clamp(-dy / Math.max(0.3, flat), -0.75, 0.75) * step(d, 0.03, 0.2), motion); f.pos.y += clamp(dy, -0.3, 0.3) * dt * 0.9; return d;
  }
  // 按给定的快慢、转弯、俯仰游一步
  _move(f, dt, speed, rate, pitch, motion = 'swim') {
    const a = f.actor; f.turnRate = rate; f.yaw = wrap(f.yaw + rate * dt); f.pitch = damp(f.pitch ?? 0, pitch, 4, dt); f.bank = damp(f.bank ?? 0, clamp(-rate * 0.07, -0.35, 0.35), 4, dt);
    a.setMotion(motion); a.drive = motion === 'hover' ? { speed: 0.03, turnRate: rate } : { speed, turnRate: rate }; a.update(dt); const s = (motion === 'hover' ? 0 : a.currentSpeed) * dt, c = Math.cos(f.pitch); f.pos.x += Math.sin(f.yaw) * s * c; f.pos.z += Math.cos(f.yaw) * s * c; f.pos.y -= Math.sin(f.pitch) * s; f.desiredSpeed = speed;
  }
  _put(f) { const o = f.actor.object; f.pos.y = clamp(f.pos.y, -1.0, 0.78); o.position.copy(f.pos); o.rotation.set(f.pitch, f.yaw, f.bank); }
  _mouth(f, k) { const m = f.actor.mesh; m.mouth(m.mouthMax * k); }
  _sand(x, y, z, k = 1) { this.stage.world.puffs(x, y, z, 1, { r: 0.05, size: 0.16 * k + 0.05, v: 0.10, up: 0.09, life: 2.4, color: [0.20, 0.17, 0.10], alpha: 0.20 }); }

  // 这一帧这条鱼归我管就返回 true
  steer(f, dt) {
    const a = f.act; if (!a) return false; const S = this.stage, m = a.m, L = f.actor.length, t = (a.t += dt), lost = m && (!S.fishList.includes(m) || m.act?.m !== f && !(a.k === 'school' && m.act?.k === 'lead')); // 对方有别的事了
    if (lost || t > a.T + 6 || f.far || (Math.abs(S.tripV) > 0.25 && f.follow && a.k !== 'show' && a.k !== 'drive' && a.k !== 'chase' && a.k !== 'flee')) { this._end(f); return false; }
    f.aiState = 'patrol'; const hx = Math.sin(f.yaw), hz = Math.cos(f.yaw);
    switch (a.k) {
      case 'greet': { // 迎面游近 → 停下来鼻尖对鼻尖，嘴一张一合 → 并排游走
        const ML = m.actor.length, gap = (L + ML) * 0.47 + 0.04, cx = clamp((f.pos.x + m.pos.x) / 2, -0.55, 0.55), cy = clamp((f.pos.y + m.pos.y) / 2, -0.35, 0.30), cz = clamp((f.pos.z + m.pos.z) / 2, -0.35, 0.35), s = a.s ??= a.lead ? (f.pos.x <= m.pos.x ? -1 : 1) : -(m.act.s ?? (m.pos.x <= f.pos.x ? -1 : 1)), tx = cx + s * gap * 0.5;
        if (!a.met) {
          const d = this._go(f, dt, tx + (a.near ? 0 : s * 0.12), cy, cz, clamp(0.25 + Math.abs(tx - f.pos.x) * 1.1, 0.2, 0.9), 3.6); if (d < 0.22) a.near = true;
          if (a.near) f.yaw = wrap(f.yaw + wrap(-s * Math.PI / 2 - f.yaw) * Math.min(1, dt * 3.5)); if (a.near && m.act.near) { a.met = m.act.met = t; m.act.metT = m.act.t; a.metT = t; if (a.lead) { this._talk(f, 'greet', 0.75); this.sfx?.bubble?.(0.5, f.pos.x); } } if (t > 6) { this._end(m); this._end(f); return false; }
        } else {
          const q = t - a.metT, bob = Math.sin(q * 5 + (a.lead ? 0 : 2)) * 0.012; this._move(f, dt, 0.05, wrap(-s * Math.PI / 2 - f.yaw) * 3, 0.10 * Math.sin(q * 3.1 + (a.lead ? 0 : 1.6)), 'hover'); f.pos.x = damp(f.pos.x, tx, 3, dt); f.pos.y = damp(f.pos.y, cy + bob, 3, dt); f.pos.z = damp(f.pos.z, cz, 3, dt);
          const mine = a.lead ? q < 1.1 : q > 1.1 && q < 2.2; this._mouth(f, mine ? 0.35 * Math.abs(Math.sin(q * 9)) : 0); if (mine && Math.random() < dt * 4) S.world.bubbles(this._p.set(f.pos.x + hx * L * 0.5, f.pos.y, f.pos.z), 1, 0.01, 0.007); if (!a.lead && q > 1.1 && !a.said) { a.said = true; this._talk(f, 'reply', 0.8, 1); }
          if (a.lead && q > 2.5) { this._put(f); this._mouth(f, 0); this._mouth(m, 0); if (Math.random() < 0.3 + f.play * 0.4) this.chase(f, m); else this.pair(f, m); return true; }
        }
        break;
      }
      case 'visit': { // 游到正在说话的那条鱼旁边，对着它点两下头
        const to = a.to; if (!S.fishList.includes(to) || to.far || t > a.T) { this._mouth(f, 0); this._end(f); break; } const s = a.s ??= f.pos.x <= to.pos.x ? -1 : 1, r = (L + to.actor.length) * 0.5 + 0.10, d = this._go(f, dt, to.pos.x + s * r, to.pos.y + 0.02, to.pos.z + 0.05, 0.55, 3.2);
        if (d < 0.2) { a.at ??= t; const q = t - a.at; f.yaw = wrap(f.yaw + wrap(-s * Math.PI / 2 - f.yaw) * Math.min(1, dt * 3)); f.pitch = 0.16 * Math.sin(q * 6) * step(1.6 - q, 0, 0.3); this._mouth(f, 0.3 * Math.abs(Math.sin(q * 8)) * step(1.6 - q, 0, 0.3)); if (!a.said) { a.said = true; this._talk(f, 'reply', 0.7, 3); } if (q > 2.4) { this._mouth(f, 0); this._end(f); } }
        break;
      }
      case 'pair': { // 一前一后并排游，前面的到边上掉头，后面的跟着转
        if (a.lead) { if (f.pos.x > 0.62) a.dir = -1; else if (f.pos.x < -0.62) a.dir = 1; this._move(f, dt, f.baseSpeed * 1.0 + 0.05, clamp(wrap(a.dir * Math.PI / 2 + 0.25 * Math.sin(t * 0.9) - f.yaw) * 2, -1.6, 1.6), 0.08 * Math.sin(t * 0.8)); }
        else { const mx = Math.sin(m.yaw), mz = Math.cos(m.yaw), side = a.side ??= f.pos.z > m.pos.z ? 1 : -1, w = 0.13 + (L + m.actor.length) * 0.10, x = m.pos.x - mx * 0.12 + 0, z = m.pos.z + side * w - mz * 0.12, d = Math.hypot(x - f.pos.x, z - f.pos.z), back = (f.pos.x - x) * mx + (f.pos.z - z) * mz; this._move(f, dt, clamp((m.desiredSpeed || 0.3) - back * 1.8, 0.05, 1.1), clamp(wrap(lerp(m.yaw, m.yaw + wrap(Math.atan2(x - f.pos.x + mx * 0.4, z - f.pos.z + mz * 0.4) - m.yaw), step(d, 0.03, 0.3)) - f.yaw) * 3.5, -3, 3), 0); f.pos.y = damp(f.pos.y, m.pos.y - 0.03, 1.6, dt); }
        if (t > a.T) this._end(f);
        break;
      }
      case 'chase': { // 盯着前面那条的尾巴
        const M = m.actor.length, tx = m.pos.x - Math.sin(m.yaw) * M * 0.55, tz = m.pos.z - Math.cos(m.yaw) * M * 0.55, d = Math.hypot(tx - f.pos.x - hx * L * 0.45, m.pos.y - f.pos.y, tz - f.pos.z - hz * L * 0.45);
        this._move(f, dt, clamp(0.55 + d * 1.6, 0.5, 1.5), clamp(wrap(Math.atan2(tx - f.pos.x, tz - f.pos.z) - f.yaw) * 5, -4.5, 4.5), clamp((f.pos.y - m.pos.y) * 1.4, -0.5, 0.5), 'power'); f.pos.y = damp(f.pos.y, m.pos.y, 1.5, dt);
        if (d < 0.07 && t > 0.8 && !a.hit) { a.hit = true; this._mouth(f, 0.7); m.act.kick = 0.35; S.world.bubbles(this._p.set(tx, m.pos.y, tz), 5, 0.04, 0.012); this.sfx?.swish?.(0.45, m.pos.x); }
        if (t > a.T) { if (a.again < 1 && m.play > 0.45 && Math.random() < 0.65) this.chase(m, f, a.again + 1); else { this._talk(f, 'caught', 0.4); this._mouth(f, 0); this._end(m); this._end(f); } }
        break;
      }
      case 'flee': { // 绕着弯逃，忽上忽下，到边上急转
        if (f.pos.x > 0.78) a.dir = -1; else if (f.pos.x < -0.78) a.dir = 1; if (a.kick > 0) a.kick -= dt; const zig = 0.75 * Math.sin(t * a.w), want = a.dir * (Math.PI / 2 + zig * 0.8) + (f.pos.z > 0.42 ? a.dir * 0.8 : f.pos.z < -0.6 ? -a.dir * 0.8 : 0);
        this._move(f, dt, (a.kick > 0 ? 1.7 : 0.95) + 0.25 * Math.sin(t * 2.3), clamp(wrap(want - f.yaw) * 5, -5, 5), clamp((f.pos.y - a.y - 0.22 * Math.sin(t * 1.9)) * 1.6, -0.55, 0.55), 'power'); if (Math.random() < dt * 5) S.world.bubbles(f.pos, 1, 0.05, 0.009); if (t > a.T) this._end(f);
        break;
      }
      case 'startle': {
        if (t < 0) { this._move(f, dt, 0.05, 0, 0, 'hover'); break; }
        if (t < a.T) { if (!a.go) { a.go = true; S.world.bubbles(f.pos, 3, 0.05, 0.010); } this._move(f, dt, 1.7 * (1 - 0.45 * t / a.T), clamp(wrap(a.yaw - f.yaw) * 11, -9, 9), 0, 'power'); f.pos.x = clamp(f.pos.x, -1.5, 1.5); break; }
        if (!a.back || t > a.T + 6) { this._end(f); break; }
        const [x, y, z] = a.c, sx = f.pos.x >= x ? 1 : -1, r = 0.34 + L * 0.5; if (!a.see) { const d = this._go(f, dt, clamp(x + sx * r, -0.8, 0.8), y, z, 0.40, 2.2); if (d < 0.16) a.see = t; } // 远远停住，朝出事的地方看
        else { this._move(f, dt, 0.03, clamp(wrap(-sx * Math.PI / 2 - f.yaw) * 2.6, -2.5, 2.5), 0, 'hover'); if (!a.said) { a.said = true; this._talk(f, 'back', 0.4); } if (t - a.see > 1.8) this._end(f); }
        break;
      }
      case 'peek': { // 游到镜头跟前，侧过脸看看外面，嘴动两下，一甩尾走了
        const z = this.stage.camera.position.z - clamp(L * 2.1, 0.62, 1.30), sx = a.x * 0.5; // 离镜头多近：让鱼占到半个画面宽
        if (!a.at) { const d = this._go(f, dt, sx, a.y, z, clamp(0.3 + (z - f.pos.z) * 0.5, 0.25, 0.8), 2.6); if (d < 0.20) { a.at = t; this._talk(f, 'peek', 0.8); this.sfx?.bubble?.(0.7, f.pos.x); } }
        else { const q = t - a.at; if (q < 2.7) { this._move(f, dt, 0.04, clamp(wrap(-a.side * (1.05 - 0.35 * step(q, 0.2, 1.2)) - f.yaw) * 3, -2.5, 2.5), 0.05 * Math.sin(q * 2), 'hover'); f.actor.mesh.lookAtViewer(step(q, 0, 0.5)); this._mouth(f, 0.45 * Math.max(0, Math.sin(q * 5.2)) * step(q, 0.5, 0.8)); if (q > 1.2 && !a.bub) { a.bub = true; S.world.bubbles(this._p.set(f.pos.x + hx * L * 0.5, f.pos.y + 0.01, f.pos.z + hz * L * 0.5), 6, 0.015, 0.012); } } else { if (!a.out) { a.out = true; S.world.bubbles(f.pos, 7, 0.08, 0.013); this.sfx?.swish?.(0.8, f.pos.x); f.actor.mesh.lookAtViewer(0); } this._go(f, dt, -a.side * 0.9, 0, -0.35, 1.3, 5, 'power'); if (f.pos.z < 0.5 || q > 5) this._end(f); } }
        break;
      }
      case 'show': {
        const cam = S.camera.position, d = clamp(0.62 + L * 2.9, 1.05, 3.0), [ox, oy] = LANES[a.lane], x = ox * d, y = cam.y + oy * d, z = cam.z - d; f.pos.x += S.tripV * dt; // 镜头在走也跟着
        if (!a.at) { if (this._go(f, dt, x, y, z, clamp(0.4 + Math.hypot(z - f.pos.z, x - f.pos.x) * 0.75, 0.4, 1.5), 3.6, 'swim') < 0.24 || t > 3.2) a.at = t; }
        else {
          const q = t - a.at; if (a.food && !a.fed && q > 0.35) { a.fed = true; a.worm = a.food(f, a.side); }
          const w = a.worm, on = w?.on && w.own === f, near = on && Math.abs(w.pos.y - f.pos.y) < 0.03 + L * 0.10, k = near ? 7 : 2.6; this._move(f, dt, 0.04, clamp(wrap(a.side * (Math.PI / 2 - 0.16) - f.yaw) * 4, -3.4, 3.4), on && !near ? -0.10 : 0.03 * Math.sin(q * 2), 'hover'); if (!on) f.actor.mesh.lookAtViewer(step(q, 0.2, 0.8) * 0.8);
          f.pos.x = damp(f.pos.x, near ? w.pos.x - a.side * L * 0.47 : x, k, dt); f.pos.y = damp(f.pos.y, near ? w.pos.y : y + 0.006 * Math.sin(q * 1.7), k, dt); f.pos.z = damp(f.pos.z, near ? w.pos.z : z, k, dt); this._mouth(f, near ? 0.9 : a.ate ? 0.4 * Math.max(0, Math.sin((t - a.ate) * 8)) * step(1.3 - (t - a.ate), 0, 0.3) : 0);
          if (a.fed && !on && !a.ate) { a.ate = t; a.T = t + a.stay + 1; } if (t > (a.ate ?? a.at) + (a.then && a.ate ? 1.3 : a.stay)) { this._mouth(f, 0); S.world.bubbles(f.pos, 6, 0.07, 0.012); f.preferZ = 0.2; const then = a.then; this._end(f); f.pos.z = Math.min(f.pos.z, 2.7); this._put(f); if (then) this.drive(f, then); return true; }
        }
        break;
      }
      case 'drive': { // 主人在指挥：照着游过去，到了就侧身停住，等下一句；一会儿没有下一句就自己去玩
        const e = this._eye(), W = S.world, gone = W.above || S.showcase; f.pos.x += S.tripV * dt; if (gone) { this._move(f, dt, 0.05, 0, 0, 'hover'); break; }
        const w = e.w * a.d, h = e.h * a.d, p = this._p.copy(e.p).addScaledVector(e.f, a.d).addScaledVector(e.r, clamp(a.sx + a.ox, -0.8, 0.8) * w).addScaledVector(e.u, (a.sy + a.oy) * h); p.z = Math.max(p.z, -1.75); p.y = clamp(p.y, W.groundY(p.x, p.z) + 0.10 + L * 0.13, 0.70);
        const bite = S.lures.find((l) => l.eat && !l.dead && l.pos.distanceTo(f.pos) < 0.28 + L * 0.5); if (bite) { p.set(bite.pos.x - hx * L * 0.42, bite.pos.y, bite.pos.z - hz * L * 0.42); if (Math.hypot(f.pos.x + hx * L * 0.47 - bite.pos.x, f.pos.y - bite.pos.y, f.pos.z + hz * L * 0.47 - bite.pos.z) < 0.07 + L * 0.06) { bite.dead = true; bite.eat(f); this.ate(f); } } // 开到饵跟前，张嘴就吃
        const d = f.pos.distanceTo(p); if (a.go) {
          this._go(f, dt, p.x, p.y, p.z, clamp(0.55 + d * 1.25, 0.55, 1.7), 4.6, d > 0.3 ? 'power' : 'swim', 0.10); if (d < 0.10 + L * 0.10 || t - a.t0 > 3.4) { a.go = false; if (a.q.length) this._next(f, a); }
        } else {
          this._move(f, dt, 0.05, clamp(wrap(a.face * (Math.PI / 2 - 0.16) - f.yaw) * 3.6, -3.2, 3.2), 0.03 * Math.sin(t * 2), 'hover'); f.pos.x = damp(f.pos.x, p.x, 2.4, dt); f.pos.y = damp(f.pos.y, p.y + 0.008 * Math.sin(t * 1.7), 2.4, dt); f.pos.z = damp(f.pos.z, p.z, 2.4, dt);
          if (a.q.length) this._next(f, a); else if (t - a.at > 11) { f.preferY = clamp(f.pos.y, -0.6, 0.35); this._end(f); }
        }
        if (f.act === a) this._giveWay(f, e, dt); break;
      }
      case 'dig': { // 头朝下拱湖底，一拱一股泥
        const y = S.world.groundY(a.x, a.z), hd = L * 0.40, by = Math.max(-0.99, y + hd * 0.62 + 0.03);
        if (!a.at) { const d = this._go(f, dt, a.x, by + 0.05, a.z, 0.5, 2.6); if (d < 0.17 || t > 4.5) { a.at = t; a.yaw = f.yaw; this._talk(f, 'dig', 0.4); } }
        else { const q = t - a.at, p = Math.max(0, Math.sin(q * 3.4)); this._move(f, dt, 0.05, clamp(wrap(a.yaw + 0.35 * Math.sin(q * 0.8) - f.yaw) * 2, -1.2, 1.2), 0.62 + 0.10 * p, 'hover'); f.pos.x += hx * dt * 0.05; f.pos.z += hz * dt * 0.05; f.pos.y = damp(f.pos.y, by - 0.02 * p, 4, dt); this._mouth(f, 0.8 * p);
          if (Math.floor(q * 3.4 / 6.283 + 0.25) > a.n) { a.n++; this._sand(f.pos.x + hx * hd * 0.8, y + 0.04, f.pos.z + hz * hd * 0.8, 0.6 + L * 0.6); S.world.bubbles(this._p.set(f.pos.x + hx * hd, y + 0.05, f.pos.z + hz * hd), 2, 0.02, 0.007); } if (q > a.T) { this._mouth(f, 0); this._sand(f.pos.x, y + 0.05, f.pos.z, 1); this._end(f); } }
        break;
      }
      case 'hide': { // 贴到石头旁边不动，只有鳍和鳃在动，过一会儿探头出来
        const [x, y, z] = a.q; if (!a.at) { const d = this._go(f, dt, x, y, z, 0.75, 3); if (d < 0.18 || t > 5) { a.at = t; this._talk(f, 'hide', 0.35); } } else { const q = t - a.at; this._move(f, dt, 0.03, clamp(wrap((x > 0 ? -1 : 1) * 1.15 - f.yaw) * 2, -1.8, 1.8), 0, 'hover'); f.actor.mesh.lookAtViewer(step(q, 0.5, 1.5)); f.pos.y = damp(f.pos.y, y + 0.015 * Math.sin(q * 1.4), 2, dt); if (q > a.T) this._end(f); }
        break;
      }
      case 'lead': { if (f.pos.x > 0.66) a.dir = -1; else if (f.pos.x < -0.66) a.dir = 1; this._move(f, dt, f.baseSpeed * 1.05 + 0.12 * Math.max(0, Math.sin(t * 1.4)), clamp(wrap(a.dir * (Math.PI / 2 + 0.5 * Math.sin(t * 0.7)) - f.yaw) * 2.6, -2.4, 2.4), 0.16 * Math.sin(t * 0.9)); if (t > a.T) this._end(f); break; }
      case 'school': { // 跟在领头的后面，各有各的位置；转向时后面的慢半拍
        const mx = Math.sin(m.yaw), mz = Math.cos(m.yaw), [b, h, w] = a.s, x = m.pos.x + mx * b - mz * w, z = m.pos.z + mz * b + mx * w, d = Math.hypot(x - f.pos.x, z - f.pos.z), back = (x - f.pos.x) * mx + (z - f.pos.z) * mz; f.pos.y = damp(f.pos.y, m.pos.y + h, 1.8, dt);
        this._move(f, dt, clamp((m.desiredSpeed || 0.3) + back * 2.4, 0.08, 1.4), clamp(wrap(m.yaw + wrap(Math.atan2(x + mx * 0.3 - f.pos.x, z + mz * 0.3 - f.pos.z) - m.yaw) * step(d, 0.03, 0.22) - f.yaw) * 4, -4, 4), 0, d > 0.4 ? 'power' : 'swim'); if (t > a.T) this._end(f); break;
      }
      default: this._end(f); return false;
    }
    if (f.act?.k !== 'startle') f.pos.x = clamp(f.pos.x, -1.4, 1.4); f.pos.z = Math.min(f.pos.z, 2.7); this._put(f); return true;
  }

  // 两条鱼同时扑向一口饵：个头大的、贪吃的占便宜，另一条被挤开
  contest(f, lure) {
    const S = this.stage; for (const g of S.fishList) {
      if (g === f || g.lure !== lure || g.act || g.far) continue; const d = g.pos.distanceTo(f.pos); if (d > 0.20 + (f.actor.length + g.actor.length) * 0.32) continue;
      const w = (v) => v.actor.length * 1.4 + v.greed * 0.7 + Math.random() * 0.6, [win, lose] = w(f) > w(g) ? [f, g] : [g, f]; if (S.time - (lose.bumpAt ?? -9) < 2.5) continue; lose.bumpAt = S.time;
      lose.act = { k: 'startle', t: 0, T: 0.42, yaw: Math.atan2(lose.pos.x - win.pos.x, lose.pos.z - win.pos.z) + rnd(-0.4, 0.4), c: [lure.pos.x, clamp(lure.pos.y, -0.4, 0.4), lure.pos.z], back: lose.greed > 0.45 }; S.world.bubbles(lose.pos, 6, 0.06, 0.012); this.sfx?.swish?.(0.6, lose.pos.x); lose.lost = true; return;
    }
  }
  ate(f) { this._talk(f, 'won', 0.7, 4); const g = this.stage.fishList.find((v) => v.lost && !v.owner && !v.far); for (const v of this.stage.fishList) v.lost = false; if (g && Math.random() < 0.5) this.stage.gifts.after(1.2, () => this._talk(g, 'lost', 1, 1)); }
  // 有观众说话：旁边的人机鱼有时会凑过来搭话
  hear(f) { if (this.busy || Math.random() > 0.35 || f.act || BUSY.has(f.aiState) || Math.abs(f.pos.x) > 1.1) return; const g = this._near(f, (v) => !v.owner && v.actor.length > 0.14, 1.3); if (g) g.act = { k: 'visit', m: null, to: f, t: 0, T: 7 }; }
  // 对决打完，看热闹的人机鱼议论一句
  after(side) { const f = this.stage.fishList.find((v) => !v.owner && !v.far && v.aiState === 'patrol' && Math.abs(v.pos.x) < 0.85 && v.actor.length > 0.14); if (f) this._talk(f, side === 'f' ? 'saved' : 'gone', 0.8, 2); }
}
