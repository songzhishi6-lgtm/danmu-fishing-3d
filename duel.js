/**
 * 对决导演：一次只讲一场人鱼对决
 *   平静 → 大鱼从暗处出来、从饵背后扫过去 → 试探鱼饵（可能虚惊一场）→ 黑漂 → 搏鱼 → 出水上岸 / 切线逃走 → 亮比分 → 平静
 * 这里只管鱼怎么动、镜头放哪、气氛多紧；谁占上风由 match.js 按观众的口令算，画面上的字由 duel-hud.js 负责。
 */
import * as THREE from 'three';
import { WATER_Y } from './world/glsl.js?v=34';
import { Rod } from './world/rod.js?v=34';

const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const rnd = (a, b) => a + Math.random() * (b - a);
const { clamp, lerp, smoothstep: step } = THREE.MathUtils; // step(x, a, b)
const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
const wrap = (a) => a - Math.round(a / (Math.PI * 2)) * Math.PI * 2;
const ease = (x) => x * x * (3 - 2 * x);
const BIG = new Set(['hero', 'giant', 'boss']);
const FREE = new Set(['patrol', 'approach', 'inspect', 'range']);
// 鱼的第一人称。fw：镜头在鱼身中点前面多少（身长的几成）；hi、up：镜头离鱼背多高；worm：蚯蚓比画面中线高多少；turn：试探时鱼头往深处转多少；near、far：试探和搏鱼的视野
const POV = { fw: 0.22, hi: 0.41, up: 0.031, worm: 0.045, turn: 1.38, near: 52, far: 66 };
const WHEN = [0, 0.15, 0.28, 0.42, 0.64, 0.74, 0.84, 1], PASS = 0.45; // 靠近的路线：第几成时间经过第几个点；扫过饵背后是哪一刻
const DARK = new THREE.Color(0.028, 0.046, 0.054); // 还没看清的大鱼：只有一个黑影
const VIEWS = ['face', 'fish', 'float']; // 试探的第一、二、三个来回各用一个镜头：侧面看它凑近 → 鱼自己的眼睛 → 水面上的漂

export class Duel {
  static POV = POV;
  /**
   * anglerOf(i) → 坐在 i 号钓位的观众 { key, name }，空位返回 null
   * fit(观众) → 他的鱼够不够大、能不能上场；suit(观众, 鱼) → 上场前换成上场的样子；crowd() → 现在有多少人在场（定巨物的力气）
   * on: { phase(名称, 对阵), go(钓位号), nibble(), result({ side, over, helper }, 对阵) }
   */
  constructor(stage, match, { anglerOf = () => null, on = {}, sfx = null, pace = 1, fit = () => true, suit = null, crowd = () => 1 } = {}) {
    Object.assign(this, { stage, match, anglerOf, on, sfx, pace, fit, suit, crowd });
    this.bossDue = false; // 下一场是全场一起拉的巨物
    stage.duel = this; this.rod = new Rod(stage);
    this.phase = 'calm'; this.t = 0; this.left = 7; this.n = 0;
    this.hold = false;  // 中场休息：先不开下一场
    this.hush = false;  // 大鱼来了：小鱼散开退到后面
    this.h = this.f = this.card = null;
    this.side = 1;      // 鱼头朝哪边：+1 朝右
    this.gap = 0.34;    // 鱼嘴离钩多远
    this.gape = 0;      // 嘴张多大
    this.look = 0;      // 鱼头从侧面往深处转了多少：第一人称时背景才是水底，不是湖底的边
    this.snap = false;  // 切镜头的那一帧直接到位
    this.shot = null;   // 当前镜头：push face float chase fish rod gone；null = 交还给原来的机位
    this.mood = 0; this.tension = 0; this.show = 0.5; this.beat = 0; this.trauma = 0; this.lit = 0;
    this.goal = { pos: V3(0, 0.02, 3.35), look: V3(0, -0.04, 0), fov: 42, rate: 3, roll: 0 };
    this.focus = { x: 0.5, y: 0.5 }; this.shake = V3(); this.roll = 0;
    this.v = V3(); this.C = V3(); this.tip = V3(0, 4.2, 1); this._a = V3(); this._b = V3(); this._w = V3();
    this.next = null; this.arr = 9; // 下一场在哪个钓位；镜头到了多久
    this.beatT = 0; this.quiet = 0; this.snackAt = 0; this.lied = false; this.steps = []; this.waited = 0; this.x = 0; this.st = 0;
  }

  // ---------- 状态 ----------
  // 已经咬上了：金竿要等这一场打完再播
  get locked() { return ['strike', 'fight', 'land', 'snap'].includes(this.phase) || (this.phase === 'rest' && this.t < 2.4); }
  get close() { return Boolean(this.shot) && this.shot !== 'push'; }        // 近景：收起鱼背上的名字
  get still() { return this.close || (this.phase === 'approach' && this.x > 0.04); } // 该安静了：水里不冒闲聊的气泡，抖音自己的评论区照样看得到
  get clear() { return (this.phase === 'strike' && this.hit) || this.phase === 'fight' || this.phase === 'land' || this.phase === 'snap'; } // 别的钓位收线让开
  get above() { return this.shot === 'float' || this.shot === 'rod'; }      // 镜头在水面上
  _to(phase) { this.phase = phase; this.t = 0; this.on.phase?.(phase, this.card); }
  _cut(shot) { if (!this.stage.autoDirector) shot = null; if (this.shot === shot) return; this.shot = shot; this.st = 0; this.jump = true; this.rod.mesh.visible = shot === 'rod'; }
  _drift(shot) { if (!this.stage.autoDirector) shot = null; if (this.shot !== shot) { this.shot = shot; this.st = 0; } this.rod.mesh.visible = false; } // 不硬切，慢慢推过去

  // 平时允许小鱼自己咬钩，但很少，而且只在平静的时候
  snack(h, f) {
    if (this.phase !== 'calm' || this.hold || this.left < 5 || h.duel || f.weightJin > 4 || BIG.has(f.spec.tier) || this.stage.time - this.snackAt < 38 / this.pace) return false;
    this.snackAt = this.stage.time; return true;
  }
  // 马上开一场（导播按钮、观众报名上钩）
  hurry(sec = 1) { if (this.phase !== 'calm') return; this.left = Math.min(this.left, sec); if (this.next && !this.anglerOf(this.next.id)) this.next = null; if (this.stage.trip) this.stage.trip.fast = true; }

  // 放掉这一场：换水域、来了金竿、小龙虾搅局
  cancel(rest = 5) {
    if (this.card?.boss && !this.match.done) this.bossDue = true; // 巨物还没拉完就被打断：等会儿再来
    if (this.f && this.stage.fishList.includes(this.f)) this._free(this.f);
    if (this.card && ['away', 'approach', 'tease', 'leave'].includes(this.phase)) { if (this.h) this.h.lastDuel = -9; const o = this.f?.owner; if (o && !this.fled) { o.duelAt = -9; o.vol ||= this.vol; } } // 被打断、虚惊一场都不算上过场：下一场还让他们先来；鱼主人自己跑掉的除外
    if (this.h) { this.h.duel = false; this.h.tip = null; this.h.group.rotation.y = 0; }
    this.h = this.f = this.card = this.next = null; this.hush = false; this.steps.length = 0; this._drift(null); this._silent(); this.left = rest; this._to('calm');
  }
  _shade(f, k) { if (f.dark === k) return; f.dark = k; f.actor.object.traverse((o) => { if (o.material?.isMeshStandardMaterial) o.material.color.setRGB(1, 1, 1).lerp(DARK, k); }); }
  _free(f) { if (f.boss) { this.stage.retire(f); return; } this._shade(f, 0); f.aiState = 'patrol'; f.bored = rnd(14, 30); f.preferY = clamp(f.pos.y, -0.4, 0.4); f.actor.drive = null; f.actor.setMotion('swim'); }
  _silent() { this.sfx?.reel(0); this.sfx?.drone(0); this.sfx?.duck(0); }

  // ---------- 选人、选鱼 ----------
  // 下一场在哪个钓位：有人坐的先上，打过重窝的插队，鱼友聚得多的地方更容易出大鱼，刚比过的往后排
  _pick() {
    const S = this.stage, now = this.n; let h = null, hs = -99;
    for (const q of S.hooks) {
      const here = S.fishList.reduce((k, f) => k + (f.owner && !f.follow && f.home === q.id ? 1 : 0), 0), fed = q.chumTimer > 0 || (q.fed ?? -99) > Math.max(q.duelTime ?? -99, S.time - 90);
      const s = (this.anglerOf(q.id) ? 4 : 0) + (fed ? 3 : 0) + Math.min(2.4, here * 0.8) - Math.max(0, 3 - (now - (q.lastDuel ?? -9))) * 1.6 + Math.random();
      if (s > hs) { hs = s; h = q; }
    }
    return h;
  }
  _cast() {
    const S = this.stage, now = this.n, h = this.next ?? this._pick(), seat = h && this.anglerOf(h.id);
    if (h && S.roam && Math.abs(h.basePos.x) > 0.5) return false;
    if (this.bossDue && h) return this._castBoss(h, seat);
    const big = (f) => BIG.has(f.spec.tier) || f.weightJin >= 6;
    let f = null, fs = -99;
    for (const q of S.fishList) {
      const o = q.owner; if (!FREE.has(q.aiState) || q.trick?.kind === 'strike' || (o && (o.key === seat?.key || !this.fit(o)))) continue;
      const fresh = o ? Math.min(3, now - (o.duelAt ?? -9)) : 0; // 有主人的鱼优先，报名的更优先，轮流来
      const s = (o ? 2.2 + fresh + (o.vol ? 6 : 0) - (o.guest ? 2 : 0) : big(q) ? 1.6 : -6) + Math.min(1.2, q.actor.length) * 0.8 + Math.random() * 1.4 - (Math.abs(q.pos.x) > 1.8 && !o?.vol ? 5 : 0); // 就近找
      if (s > fs) { fs = s; f = q; }
    }
    if (!h || !f || (fs < 0 && this.waited++ < 6)) return false;
    if (Math.abs(f.pos.x) > 1.8) S.summon(f); f.act = null;
    this.waited = 0; this.x = 0; this.look = 0; this.fled = this.scared = false;
    if (f.owner && this.suit) f = this.suit(f.owner, f) ?? f;
    else if (f.owner && !big(f)) { // 小鱼的主人被点到：变成大鱼再上场
      const pool = S._getRealmSpecies().filter((x) => BIG.has(x.tier) && S.loadedSet.has(x.id)), spec = pool[Math.floor(Math.random() * pool.length)], e = f.owner;
      if (spec) { f = S.swapSpecies(f, spec.id); e.fish = f; }
    }
    this._start(h, f, seat); return true;
  }
  // 巨物：直接从最暗的地方出来，谁也没认领它
  _castBoss(h, seat) {
    const S = this.stage, f = S.spawnBoss(); if (!f) return false;
    this.bossDue = false; this.waited = 0; this.x = 0; this.look = 0; this.fled = this.scared = false; this._shade(f, 1); this._start(h, f, seat, Math.max(1, this.crowd())); return true;
  }
  _start(h, f, seat, boss = 0) {
    const S = this.stage; this.n++; this.next = null; h.duel = true; h.lastDuel = this.n; h.duelTime = S.time; this.h = h; this.f = f; const o = f.owner; if (o) { o.duelAt = this.n; this.vol = Boolean(o.vol); o.vol = false; } else this.vol = false;
    f.aiState = 'duel'; f.trick = null; f.pitch ??= 0; f.bank ??= 0; f.actor.setDetail('high');
    if (h.baitId === 'dough') S.setBait(h.id, 'flower');
    this.M = f.actor.getMouth(this._a).z; const b = h.basePos; this.side = b.x > 0 ? -1 : 1; // 从中间出来，扫过饵的背后，再从外侧掉头回来
    this.card = { hook: h.id, angler: seat ? { ...seat } : null, owner: o ? { key: o.key, name: o.name } : null, species: f.spec.cn, jin: f.weightJin, boss: boss > 0 };
    this.match.open({ angler: seat?.key, owner: o?.key, boss });
  }

  // ---------- 每帧 ----------
  tick(dt, rawDt) {
    const S = this.stage; this.t += dt; this.st = (this.st ?? 0) + dt; this.lit = 0;
    let mood = 0, pulse = 0; // pulse：心跳有多急
    if (this.f && !S.fishList.includes(this.f) && this.phase !== 'land') { this.cancel(4); }
    switch (this.phase) {
      case 'calm': {
        this._silent(); const paid = S.owed.length > 0 || S.time - (S.wantAt ?? -9) < 0.5 || S.hooks.some((h) => h.hooked?.paid || h.strike?.paidUser);
        this.arr = S.trip ? 0 : this.arr + dt;
        if (this.hold || paid || S.showcase || !S.assetsReady) { this.t = 0; break; }
        this.left -= dt;
        if (S.roam) { // 先选好下一场在哪里，镜头带着鱼群游过去，到了歇口气再开始
          if (!this.next && this.t > 1 && this.left < 12.5) { this.next = this._pick(); if (this.next && Math.abs(S.spotX(this.next.id)) > 0.02) this.on.go?.(this.next.id); }
          if (this.next && !S.trip && Math.abs(S.spotX(this.next.id)) > 0.02) S.travelTo(this.next.id);
          if (S.trip || this.arr < 1.8) break;
        }
        if (this.left <= 0 && S.disturbTimer <= 0 && S.hooks.every((h) => h.phase === 'waiting' && !h.strike)) { if (this._cast()) this._to('away'); else this.left = 1.5; }
        break;
      }
      case 'away': { // 先悄悄游进暗处，再从那里出来
        mood = 0.12; const f = this.f, deep = f.pos.z < -1.5; this._w.set(deep ? this.side * -0.35 : -0.06, 0.10, deep ? -3.6 : -1.8);
        this._swim(f, dt, this._w, f.baseSpeed * 1.7 + 0.25, 2.4);
        if (f.pos.z < -2.9 || this.t > 6.5) { this._route(); this._to('approach'); this._drift('push'); }
        break;
      }
      case 'approach': {
        const T = 9.5 / this.pace, x = Math.min(1, this.t / T); this.x = x;
        this._glide(this._pace(x), dt); mood = lerp(0.2, 0.6, x); pulse = lerp(0, 0.28, step(x, 0.3, 1)); this.hush = x > 0.02;
        if (x > PASS && !this.passed) { this.passed = true; const q = this.h.sway; q.vx -= this.side * 0.55; q.vy += 0.16; this.sfx?.swish?.(0.7, -this.side * 0.4); if (!this.above) S.world.bubbles(this.f.pos, 5, 0.10, 0.012); } // 从背后扫过去，水流把饵带得一晃
        this.sfx?.drone(0.25 + 0.45 * x + 0.35 * Math.exp(-(((x - PASS) / 0.07) ** 2))); this.sfx?.duck(x);
        if (x >= 1) this._tease();
        break;
      }
      case 'tease': mood = 0.72; pulse = 0.36; this.lit = 3.2; this._nibbling(dt); if (this.steps[0]?.k === 'hush') { mood = 0.98; pulse = 0.62; } break;
      case 'leave': { // 虚惊一场
        const f = this.f; mood = 0.25; this._w.set(-this.side * 0.4, 0.12, -3.6);
        if (this.t < 0.35) { this.gap += dt * 0.5; this._face(f, dt, 5); } else this._swim(f, dt, this._w, 0.85 + f.actor.length * 0.5, 3.4, 'power');
        if (this.t > 1.5) { if (this.shot === 'fish') this._cut(null); else this._drift(null); }
        if (this.t > 3.2) this.cancel(rnd(8, 12) / this.pace);
        break;
      }
      case 'strike': mood = 0.4; this.lit = 4; this._strike(dt); break;
      case 'fight': { this._fight(dt); const e = Math.abs(this.show - 0.5) * 2, last = this.match.left < 6; mood = 0.40 + 0.3 * step(e, 0.5, 0.95) + (last ? 0.15 : 0); pulse = 0.45 + 0.5 * Math.max(step(e, 0.45, 0.95), last ? 1 : 0); break; }
      case 'land': mood = 0.12; if (this.h?.hooked?.breached && Math.random() < dt * 2.6) this.sfx?.flop?.(0.7); this.v.multiplyScalar(Math.exp(-dt * 5)); if (this.f) this.C.x = damp(this.C.x, this.f.pos.x, 5, dt); if (this.shot && this.h?.phase === 'air') this._drift(null); break; // 出水那一刻交给原来的出水机位
      case 'snap': case 'rest': {
        mood = this.phase === 'snap' ? 0.65 : 0.12;
        if (this.gone) { // 逃掉的鱼一头扎进暗处
          const f = this.gone; if (S.fishList.includes(f)) { this._w.set(f.pos.z > -1.2 ? -0.08 : this.side * 0.6, f.pos.z > -1.2 ? 0.02 : -0.1, -4.2); this._swim(f, dt, this._w, 2.6, 6, 'power'); }
          if (this.t > (this.phase === 'rest' ? 1.2 : 9)) { if (S.fishList.includes(f)) this._free(f); this.gone = null; }
        }
        if (this.phase === 'snap') { if (this.t > 1.5) this._settle('f'); break; }
        if (this.t > 0.6) this.hush = false; // 亮结果的时候鱼群就往回游，画面不会空着
        if (this.t > 1.6) this._drift(null);
        if (this.t > (this.card?.boss ? 7 : 4.6)) { this.card = null; this.left = rnd(12, 17) / this.pace; this._to('calm'); }
        break;
      }
    }
    if (this.f) this._shade(this.f, this.phase === 'away' ? step(this.t, 0.4, 2.4) : this.phase === 'approach' ? 1 - step(this.x, 0.70, 0.80) : 0);
    this._feel(dt, rawDt, mood, pulse);
  }

  // 气氛：压暗、心跳、震动，全部会自己回到平静
  _feel(dt, rawDt, mood, pulse) {
    this.mood = damp(this.mood, this.stage.autoDirector ? mood : mood * 0.3, mood > this.mood ? 1.7 : 1.3, dt);
    this.trauma = Math.max(0, this.trauma - rawDt * 1.5); this.beat *= Math.exp(-rawDt * 5.5);
    if (pulse > 0.05) { this.beatT -= rawDt; if (this.beatT <= 0) { this.beatT = 60 / lerp(56, 132, pulse); this.beat = 0.35 + 0.65 * pulse; this.sfx?.heart((0.35 + 0.65 * pulse) * (this.phase === 'fight' ? 0.3 : 1)); } } else this.beatT = 0;
    const k = this.trauma ** 2, t = (this.clock = (this.clock ?? 0) + rawDt); // 平滑的正弦震动，不是每帧乱跳
    this.shake.set((Math.sin(t * 37.1) + 0.6 * Math.sin(t * 61.7 + 1.3)) * 0.022 * k, (Math.sin(t * 43.3 + 2.1) + 0.6 * Math.sin(t * 71.9)) * 0.022 * k, 0); this.shakeRoll = Math.sin(t * 33.7 + 0.7) * 0.022 * k;
  }

  // ---------- 鱼的动作 ----------
  _put(f) { const o = f.actor.object; o.position.copy(f.pos); o.rotation.set(f.pitch, f.yaw, f.bank); }
  _swim(f, dt, to, speed, turn = 2.2, motion = 'swim') {
    const a = f.actor, dx = to.x - f.pos.x, dy = to.y - f.pos.y, dz = to.z - f.pos.z, rate = clamp(wrap(Math.atan2(dx, dz) - f.yaw) * 2.8, -turn, turn);
    a.setMotion(motion); a.drive = { speed, turnRate: rate }; f.yaw = wrap(f.yaw + rate * dt); f.pitch = damp(f.pitch, clamp(-dy / Math.max(0.35, Math.hypot(dx, dz)), -0.5, 0.5), 2.2, dt); f.bank = damp(f.bank, 0, 3, dt);
    a.update(dt); const s = a.currentSpeed * dt, c = Math.cos(f.pitch); f.pos.x += Math.sin(f.yaw) * s * c; f.pos.z += Math.cos(f.yaw) * s * c; f.pos.y -= Math.sin(f.pitch) * s; this._put(f);
  }
  // 从暗处出来的路线：穿过沉木的两根枯枝中间 → 从饵背后横着扫过去 → 在画外掉头 → 鱼头慢慢滑进画面
  _route() {
    const b = this.h.basePos, s = this.side, x = b.x - s * (this.M + 0.28), p = this.f.pos;
    this.path = new THREE.CatmullRomCurve3([V3(p.x, p.y, Math.min(p.z, -2.6)), V3(-0.05, 0.08, -1.85), V3(-0.02, 0.07, -1.10), V3(b.x + s * 0.02, b.y + 0.04, -0.58), V3(b.x - s * 0.85, b.y + 0.04, -0.44), V3(b.x - s * 1.32, b.y + 0.01, -0.12), V3(x - s * 0.34, b.y + 0.01, b.z - 0.04), V3(x, b.y - 0.012, b.z + 0.008)], false, 'centripetal');
    const n = WHEN.length - 1, L = this.path.getLengths(n * 24); this.len = L[n * 24]; this.at = WHEN.map((_, i) => L[i * 24] / this.len); this.u = 0; this.gap = 0.28; this.passed = false; this.f.pos.copy(this.path.getPoint(0, this._a));
  }
  // 时间 → 走到路线的哪里：按 WHEN 经过每个点，中间速度连着变，最后慢慢停住
  _pace(x) {
    const T = WHEN, U = this.at, n = T.length - 1; let i = 0; while (i < n - 1 && x > T[i + 1]) i++;
    const v = (k) => (U[k + 1] - U[k]) / (T[k + 1] - T[k]), m = (k) => (k === 0 ? v(0) : k === n ? 0 : 2 / (1 / v(k - 1) + 1 / v(k))), h = T[i + 1] - T[i], q = clamp((x - T[i]) / h, 0, 1), q2 = q * q, q3 = q2 * q;
    return (2 * q3 - 3 * q2 + 1) * U[i] + (q3 - 2 * q2 + q) * h * m(i) + (3 * q2 - 2 * q3) * U[i + 1] + (q3 - q2) * h * m(i + 1);
  }
  _glide(u, dt) {
    const f = this.f, a = f.actor, v = ((u - this.u) * this.len) / Math.max(dt, 1e-4); this.u = u;
    this.path.getPointAt(u, f.pos); const g = this.path.getTangentAt(Math.min(0.9999, u + 0.02), this._a), was = f.yaw;
    f.yaw = wrap(f.yaw + wrap(Math.atan2(g.x, g.z) - f.yaw) * Math.min(1, dt * 4)); f.pitch = damp(f.pitch, clamp(-g.y, -0.4, 0.4), 3, dt); const rate = wrap(f.yaw - was) / Math.max(dt, 1e-4); f.bank = damp(f.bank, clamp(-rate * 0.12, -0.25, 0.25), 3, dt);
    a.setMotion('swim'); a.drive = { speed: Math.min(1.1, v), turnRate: clamp(rate, -2, 2) }; a.update(dt); this._put(f);
  }
  // 对着鱼饵：嘴离钩 gap，look = 0 时侧身对着镜头
  _face(f, dt, k = 9) {
    const b = this.h.basePos, a = f.actor, s = this.side, q = this.snap ? 1 : 1 - Math.exp(-k * dt), t = this.stage.time, r = this.M + this.gap, c = s * Math.cos(this.look), n = Math.sin(this.look); this.snap = false;
    this._a.set(b.x - c * r, b.y - 0.012 + 0.006 * Math.sin(t * 1.3), b.z + 0.008 + n * r); f.pos.lerp(this._a, q);
    f.yaw = wrap(f.yaw + wrap(Math.atan2(c, -n) + 0.03 * Math.sin(t * 0.9) - f.yaw) * q); f.pitch = damp(f.pitch, 0, 4, dt); f.bank = damp(f.bank, 0, 4, dt);
    a.setMotion('hover'); a.drive = { speed: 0.03, turnRate: 0 }; a.update(dt); this._mouth(a, this.gape); a.mesh.lookAtViewer(this.stare ?? 0); this._put(f);
  }
  _turn(on) { const a = on ? POV.turn : 0; if (a !== this.look) { this.look = a; this.snap = true; } }
  _mouth(a, k) { if (k <= 0.02) return; a.mesh.mouth(a.mesh.mouthMax * k); a.mesh.gill(0.35 * k * 0.8); }

  // ---------- 试探 ----------
  _tease() {
    const S = this.stage, n = this.card?.boss ? 2 : this.vol ? 1 : [1, 2, 2, 3][Math.floor(Math.random() * 4)], p = this.pace, q = [], r = Math.random();
    this.real = this.card?.boss || this.vol || this.lied || Math.random() < S.params.biteProb + 0.08; this.gape = 0; this.stare = 0; this.look = 0;
    for (let i = 0; i < n; i++) q.push({ k: 'creep', d: (rnd(1.4, 2.0) + (i === 1 ? 0.4 : 0)) / p, cut: VIEWS[i] }, { k: 'eye', d: rnd(0.8, 1.4) / p }, { k: 'peck', d: 0.46 }, { k: 'back', d: rnd(1.0, 1.5) / p });
    if (this.real) q.push({ k: 'hush', d: rnd(1.2, 1.9), cut: n === 1 ? (r < (this.card?.owner ? 0.7 : 0.45) ? 'fish' : 'float') : r < 0.8 ? 'float' : 'face' }); else q.push({ k: 'creep', d: 1.2, cut: 'face' }, { k: 'stare', d: 1.0 });
    this.steps = q; this.h.group.rotation.y = this.side > 0 ? 0 : Math.PI; this._to('tease');
  }
  _nibbling(dt) {
    const s = this.steps[0]; if (!s) return;
    if (!s.on) { s.on = true; s.t = 0; s.from = this.gap; if (s.cut) { if (this.shot === 'push' && s.cut === 'face') this._drift('face'); else this._cut(s.cut); this._turn(this.shot === 'fish'); if (this.look && s.k === 'creep') s.from = this.gap = 0.46; } } // 第一人称：从远一点的地方慢慢游过去
    s.t += dt; const x = Math.min(1, s.t / s.d), e = ease(x);
    if (s.k === 'creep') { this.gap = lerp(s.from, 0.135, e); this.gape = 0.12 * e; }
    else if (s.k === 'eye') { this.gap = 0.135 + 0.005 * Math.sin(this.t * 2.6); this.gape = 0.12 + 0.2 * Math.sin(x * Math.PI); }
    else if (s.k === 'peck') { // 快速一啄，马上弹开
      if (x < 0.3) { this.gap = lerp(0.135, 0.040, (x / 0.3) ** 2); this.gape = x / 0.3; } else { if (!s.hit) { s.hit = true; this._touch(); } const y = (x - 0.3) / 0.7; this.gap = lerp(0.060, 0.17, 1 - (1 - y) ** 2); this.gape = 1 - y; }
    } else if (s.k === 'back') { this.gap = lerp(s.from, 0.21, e); this.gape = 0; }
    else if (s.k === 'hush') { this.gap = lerp(s.from, 0.17, e); this.sfx?.drone(0.15); }
    else if (s.k === 'stare') { this.gap = 0.135; this.stare = ease(Math.min(1, x * 2.2)); }
    this._face(this.f, dt, s.k === 'peck' ? 44 : 9);
    if (x >= 1) { this.steps.shift(); if (this.scared) { this.flee(this.scared === 'own'); return; } if (!this.steps.length) { if (this.real) this._bolt(); else { this.lied = true; this.stare = 0; this.sfx?.drone(0); this._to('leave'); } } }
  }
  _touch() {
    const h = this.h, w = this.stage.world; h.sway.vx += this.side * 0.50; h.sway.vy -= 0.30; h.dipV -= rnd(0.34, 0.52); this.trauma = Math.max(this.trauma, 0.22);
    if (!this.above) w.bubbles(this._a.set(h.basePos.x - this.side * 0.07, h.basePos.y, h.basePos.z), 3, 0.012, 0.006);
    this.sfx?.nibble(); this.on.nibble?.();
  }
  // 鱼主人自己决定：咬，还是走（正在啄的那半秒说走，啄完马上走）
  bite() { if (this.phase !== 'tease') return false; this.real = true; if (this.steps[0]?.k !== 'hush' && this.steps[0]?.k !== 'peck') this._bolt(); return true; }
  flee(own = false) { if (this.phase !== 'tease' || this.card?.boss) return false; if (this.steps[0]?.k === 'peck') { this.scared = own ? 'own' : 'other'; return true; } this.scared = false; this.steps.length = 0; this.stare = 0; this.lied = true; this.fled = own; // 被小龙虾吓跑的，不算它上过场
    this.sfx?.drone(0); this._to('leave'); return true; }

  // ---------- 咬死 ----------
  _bolt() { this.lied = false; this.stare = 0; this.gape = 0; this.hit = false; this._to('strike'); this.sfx?.lunge(); }
  _strike(dt) {
    const S = this.stage, h = this.h, f = this.f;
    if (!this.hit) {
      const x = Math.min(1, this.t / 0.17); this.gap = lerp(0.17, 0.0, x * x); this.gape = Math.min(1, x * 1.5); this._face(f, dt, 34);
      if (x < 1) return;
      this.hit = true; S.hookUp(h, f, this.card); h.group.rotation.y = 0; h.dipV = -2.6; S.freeze(0.12); S.slowMoTimer = 0.5; this.trauma = 0.85; this.tension = 1; this.show = 0.5; this.sfx?.strike(); this.on.phase?.('hit', this.card);
      if (this.shot === 'float') { const p = h.float.position; S.world.ripple(p.x, p.z, 0.05, 0.05, 0.35); S.world.drops(p.x, WATER_Y + 0.01, p.z, 46, { out: 0.55, v0: 0.4, v1: 1.7, r: 0.02, size: 0.0030 }); } else S.world.bubbles(f.pos, 16, 0.12, 0.016);
      this.dir = this.side; this.v.set(this.dir * 0.4, -0.3, -0.5); this.C.set(h.basePos.x * 0.3, h.basePos.y, h.basePos.z); this.tip.set(h.basePos.x, 4.2, 1.2); this.mode = 'run'; this.mt = 1.2; this.spd = 1.7;
      return;
    }
    this._struggle(dt, 0);
    if ((this.shot === 'face' || this.shot === 'fish') && this.t > 0.30) this._cut('chase'); // 嘴合上的那一下看清楚，紧接着跟上去，不让鱼窜出画面
    if (this.t > (this.shot === 'float' ? 0.95 : 0.9)) { this.match.start(); const a = Boolean(this.card?.angler), o = Boolean(this.card?.owner), rod = a === o ? Math.random() < 0.5 : a; this.plan = [['chase', 5.0], [rod ? 'rod' : 'fish', 4.6], ['chase', 4.2], [rod ? 'fish' : 'rod', 4.4], ['chase', 4.6], [rod ? 'rod' : 'fish', 4.0]]; this._cut('chase'); this.st = 0; this.cuts = 0; this._to('fight'); }
  }

  // ---------- 搏鱼 ----------
  _fight(dt) {
    const M = this.match; M.tick(dt); const was = this.show; this.show = damp(was, M.pull, 2.4, dt); const trend = (this.show - was) / Math.max(dt, 1e-4);
    this._struggle(dt, trend); this._edit();
    if (M.done === 'a') this._land(); else if (M.done === 'f') this._snap();
  }
  // 镜头剪辑：跟拍为主，中间插一两次鱼的视角和钓手视角；换镜头只在鱼转向的那一下，最后关头不切走
  _edit() {
    const M = this.match, p = this.show, last = M.left < 5.5 || (M.t > 14 && (p > 0.88 || p < 0.12)), cur = this.plan[0];
    if (last) { if (this.shot !== 'chase' && this.st > 1.6) { this._cut('chase'); if (this.mode === 'dive') this._move(0); } return; }
    if (!cur || this.st < cur[1] || (!this.turned && this.st < cur[1] + 1.1)) return;
    this.plan.shift(); const nx = this.plan[0]; if (nx?.[0] === 'fish' && p > 0.68) nx[0] = 'rod'; else if (nx?.[0] === 'rod' && p < 0.28) nx[0] = 'fish'; // 鱼被拽到水面时看竿子，钻到底下时看鱼
    const to = nx?.[0] ?? 'chase'; if (to === this.shot) { this.st = 0; return; }
    this._cut(to); this.cuts++; const f = this.f;
    if (this.shot === 'fish') { f.yaw = wrap(Math.PI - this.dir * 0.25); f.pos.z = Math.min(f.pos.z, 0.05); this.v.set(0, 0, -0.6); this.mode = 'dive'; this.mt = 9; } else if (this.mode === 'dive') this._move(0);
  }
  _move(trend) { // 下一个动作：猛冲 → 甩头 / 被拽上来 → 再猛冲
    const p = this.show, up = p > 0.5 ? (p - 0.5) * 2 : 0; this.turned = true;
    if (this.mode === 'run') {
      this.mode = trend > 0.012 || Math.random() < 0.25 + up * 0.5 ? 'haul' : 'shake'; this.mt = this.mode === 'haul' ? rnd(0.8, 1.3) : rnd(0.6, 1.0); this.trauma = Math.max(this.trauma, this.mode === 'shake' ? 0.42 : 0.26); this.sfx?.creak(0.6 + 0.4 * p);
    } else { this.mode = 'run'; this.dir = this.f.pos.x > this.C.x ? -1 : 1; if (Math.random() < 0.22) this.dir *= -1; this.mt = rnd(0.9, 1.5); this.spd = lerp(1.75, 1.05, p) * rnd(0.85, 1.1); }
    this.sfx?.swish?.(this.mode === 'run' ? 0.8 : 0.4, this.f.pos.x);
    if (!this.above) this.stage.world.bubbles(this.f.pos, 7, 0.10 + this.f.actor.length * 0.1, 0.015);
  }
  // 鱼主人喊「冲」、钓位上的人喊「拉」：鱼马上有反应
  // way = [左右, 上下, 前后]：主人指了方向，就真往那边窜；鱼的第一人称里，鱼头跟着转过去
  burst(way = null) { if (this.phase !== 'fight' || (this.shot === 'fish' && !way) || this.stage.time - (this.pushAt ?? -9) < 1.1) return; this.pushAt = this.stage.time; if (way) { this.veer = { x: way[0], y: way[1], z: way[2], t: 1.25 }; if (this.shot === 'fish') { this.trauma = Math.max(this.trauma, 0.3); this.sfx?.swish?.(0.8, way[0] * 0.4); return; } } this.mode = 'run'; this.dir = way?.[0] || (this.f.pos.x > this.C.x ? -1 : 1); this.mt = 1.1; this.spd = 2.0; this.trauma = Math.max(this.trauma, 0.35); this.stage.world.bubbles(this.f.pos, 10, 0.16, 0.017); }
  pump(way = null) { if (this.phase !== 'fight' || this.shot === 'fish' || this.stage.time - (this.pushAt ?? -9) < 1.1) return; this.pushAt = this.stage.time; this.mode = 'haul'; if (way?.[0]) this.dir = -way[0]; /* 往左带竿：线从左边拉，鱼头被扯向左边 */ this.mt = 0.9; this.trauma = Math.max(this.trauma, 0.35); this.sfx?.creak(0.9); }

  _struggle(dt, trend) {
    const S = this.stage, f = this.f, a = f.actor, b = this.h.basePos, L = a.length, p = this.show, up = clamp((p - 0.5) * 2, 0, 1), dn = clamp((0.5 - p) * 2, 0, 1), { v, C } = this;
    // 钓手占上风：鱼被拽向水面；鱼占上风：钻向沉木
    C.x = damp(C.x, b.x * 0.3, 1.2, dt); C.y = damp(C.y, lerp(lerp(-0.05, -0.62, dn), 1.20, up), 2, dt); C.z = damp(C.z, lerp(lerp(0.06, -0.78, dn), 0.38, up), 2, dt);
    this.turned = false; this.mt -= dt; const q = this.veer; if (q && (q.t -= dt) <= 0) this.veer = null; const vk = q ? step(q.t, 0, 0.35) : 0;
    if (this.mode !== 'dive' && (this.mt <= 0 || (this.mode === 'run' && (f.pos.x - C.x) * this.dir > (q ? 0.62 : 0.40)))) this._move(trend);
    const w = this._w; let yaw = f.yaw, pitch = 0, k = 7, T = 0.8, beat = 0;
    if (this.mode === 'run') { const s = Math.min(this.spd, 0.7 + L * 2.2); w.set(this.dir * s, (C.y - f.pos.y) * 2.2, (C.z - f.pos.z) * 1.6 + 0.25 * s * Math.sin(this.t * 1.7) - dn * 0.3 * s); a.setMotion('power'); beat = s * 1.5; yaw = Math.atan2(v.x, v.z); pitch = clamp(-v.y / Math.max(0.4, Math.hypot(v.x, v.z)), -0.7, 0.7) + dn * 0.34 - up * 0.18; T = 0.74 + 0.12 * Math.sin(this.t * 9); }
    else if (this.mode === 'shake') { w.set((C.x - f.pos.x) * 0.9, (C.y - f.pos.y) * 2 + 0.25, (C.z - f.pos.z) * 1.4 + 0.12); a.setMotion('hooked'); yaw = this.dir * 1.25 + 0.3 * Math.sin(this.t * 7.5); pitch = -0.18 - up * 0.45; k = 5; T = 0.98; }
    else if (this.mode === 'haul') { w.set((C.x - f.pos.x) * 1.2, (C.y - f.pos.y) * 2.2 + 0.34, (C.z - f.pos.z) * 1.5 + 0.2); a.setMotion('hooked'); yaw = this.dir * 0.95; pitch = -0.62 - up * 0.22; k = 4.5; T = 0.88; }
    else { // 鱼的第一人称：往沉木冲 → 被线拽住、拖回来 → 再冲
      const held = (this.st * 0.5) % 1 > 0.62, tz = held ? lerp(-0.05, -0.50, dn) : lerp(-0.80, -1.02, dn);
      if (held !== this.held) { this.held = held; this.turned = true; if (held) { this.trauma = Math.max(this.trauma, 0.5); this.sfx?.creak(0.6 + 0.4 * p); S.world.bubbles(f.pos, 8, 0.10 + L * 0.1, 0.015); } }
      w.set(Math.sin(this.t * 1.9) * 0.30 - (f.pos.x + 0.04) * 1.3, (Math.max(C.y, -0.42) + (held ? 0.12 : 0) - f.pos.y) * 1.6, clamp((tz - f.pos.z) * 2.6, -0.85, 0.62)); a.setMotion('power'); beat = held ? 0.9 : 2.1; // 甩头用整条鱼转来做：镜头跟着晃，鱼头一直在画面里
      yaw = Math.PI - clamp(v.x * 1.1, -0.5, 0.5) + (held ? 0.15 * Math.sin(this.t * 8) : 0); pitch = held ? -0.40 : 0.06 + dn * 0.12 + 0.08 * Math.sin(this.t * 2.3); T = held ? 1 : 0.86;
    }
    if (vk > 0) { const dive = this.mode === 'dive'; if (dive) w.x += q.x * vk * clamp(1.5 - f.pos.x * Math.sign(q.x) / 0.26, 0, 1); /* 别把镜头带进两边的枯木里 */ w.y += q.y * (dive ? 0.55 : 0.95) * vk; if (!dive) w.z += q.z * 0.8 * vk; } // 主人指的方向
    v.lerp(w, 1 - Math.exp(-6 * dt)); f.pos.addScaledVector(v, dt); f.pos.y = Math.max(f.pos.y, -0.80);
    const was = f.yaw; f.yaw = wrap(f.yaw + wrap(yaw - f.yaw) * (1 - Math.exp(-k * dt))); const rate = wrap(f.yaw - was) / Math.max(dt, 1e-4); f.pitch = damp(f.pitch, pitch, 5, dt); f.bank = damp(f.bank, clamp(-rate * 0.07, -0.45, 0.45), 6, dt);
    a.drive = { speed: beat, turnRate: clamp(rate, -5, 5) }; a.update(dt); if (this.mode !== 'run') this._mouth(a, 0.35 + 0.25 * Math.sin(this.t * 6)); this._put(f);
    this.tension = damp(this.tension, clamp(T + dn * 0.08, 0, 1), 6, dt); this.h.tension = this.tension;
    // 线从哪边拉过来：总是和鱼跑的方向相反
    this.tip.x = damp(this.tip.x, C.x - this.dir * 1.5, 1.6, dt); this.tip.y = 4.2; this.tip.z = damp(this.tip.z, this.shot === 'fish' ? 2.4 : 1.1, 2, dt); this.h.tip = this.tip;
    const run = this.mode === 'run' || (this.mode === 'dive' && !this.held); this.sfx?.reel(run ? 0.55 + 0.45 * (1 - p) : this.mode === 'shake' ? 0.10 : 0.40 + 0.5 * p, run ? 'run' : 'wind'); // 鱼跑：线往外出；人收：摇轮往回卷
    if (this.mode === 'shake' && Math.random() < dt * 3.4) { if (f.pos.y > 0.7) this.sfx?.flop?.(0.6, f.pos.x); else this.sfx?.swish?.(0.45, f.pos.x); } // 甩头
    this.sfx?.drone(0.12 + 0.16 * dn);
    if (Math.random() < dt * (this.mode === 'shake' ? 26 : 12)) S.world.bubbles(f.pos, 1, 0.06 + L * 0.12, 0.016, 0.1);
    if (f.pos.y < -0.48 && Math.random() < dt * 9 && !this.above) S.world.puffs(f.pos.x + rnd(-0.2, 0.2), -1.02, f.pos.z + rnd(-0.1, 0.2), 1, { r: 0.10, size: 0.34, v: 0.12, up: 0.10, life: 2.6, color: [0.20, 0.17, 0.10], alpha: 0.22 }); // 贴底时搅起泥沙
  }

  // ---------- 分胜负 ----------
  _land() { this._silent(); this.rod.mesh.visible = false; this.h.tip = null; if (this.shot !== 'chase') this._cut('chase'); this.stage.landDuel(this.h); this._to('land'); }
  _snap() {
    const S = this.stage; this._silent(); S.freeze(0.11); this.trauma = 0.8; this.sfx?.snapLine(); if (this.shot !== 'chase') this._cut('chase'); this.gone = this.f; this.h.tip = null;
    S.world.bubbles(this.f.pos, 26, 0.22, 0.02); S.snapDuel(this.h); this.f.aiState = 'duel'; this.shot = this.shot && 'gone'; this.f = null; this._to('snap');
  }
  // 鱼真的离开水面、收进网：由画面那边通知
  landed() { this._settle('a'); }
  _settle(side) {
    const r = this.match.score(side), h = this.h; if (h) { h.duel = false; h.tip = null; } this.h = null; if (side === 'a') { this.f = null; this.gone = null; this.shot = null; }
    this._to('rest'); this.on.result?.(r, this.card); this.stage.gifts.after(2.6, () => this.stage.social?.after(side));
  }

  // ---------- 镜头 ----------
  // 有镜头时写好 goal 并返回 true；返回 false 就用原来的机位
  frame() {
    const s = this.shot, S = this.stage; if (!s || !(this.h || s === 'gone')) return false;
    const g = this.goal, f = this.f, t = S.time, b = this.h?.basePos, ox = 0.006 * Math.sin(t * 0.9), oy = 0.005 * Math.sin(t * 1.27 + 1); g.roll = 0; g.fov = 42; g.rate = 3;
    if (s === 'push' || s === 'face') {
      const D = clamp(0.60 + f.actor.length * 0.22, 0.66, 0.88) - (this.steps[0]?.k === 'hush' ? 0.10 * ease(Math.min(1, this.steps[0].t / this.steps[0].d || 0)) : 0), x = b.x - this.side * 0.095;
      g.pos.set(x + ox, b.y + 0.018 + oy, b.z + D); g.look.set(x + ox * 0.5, b.y - 0.012, b.z); g.rate = 4;
      if (s === 'push') { // 一条鱼从暗处出来，镜头跟着慢慢推向鱼饵
        const e = 0.84 * ease(clamp(this.x / 0.58, 0, 1)) + 0.16 * ease(clamp(this.x, 0, 1)), q = this._a.copy(f.pos); g.pos.lerpVectors(this._b.set(0, 0.02, 3.35), g.pos, e); const k = ease(clamp((this.x - 0.18) / 0.36, 0, 1)); q.set(q.x * 0.35, q.y * 0.5, 0); g.look.lerpVectors(q, g.look, k); g.look.x = lerp(g.pos.x, g.look.x, 0.5); g.rate = 3;
      }
      this._aim(this.x < 0.6 && s === 'push' ? f.pos : this._a.set(b.x - this.side * 0.10, b.y, b.z));
    } else if (s === 'float') {
      const z = b.z - 0.35, c = Math.min(0.10, this.st * 0.014); g.pos.set(b.x + 0.035 + ox, WATER_Y + 0.165 + oy, z + 0.66 - c); g.look.set(b.x + ox * 0.5, WATER_Y + 0.045, z); g.rate = 5; this._aim(this._a.set(b.x, WATER_Y + 0.02, z), true);
    } else if (s === 'chase') {
      const p = this.show, up = clamp((p - 0.5) * 2, 0, 1), L = f.actor.length, D = clamp(0.92 + L * 1.28, 1.1, 2.4) - 0.14 * this.tension, x = lerp(this.C.x, f.pos.x + Math.sin(f.yaw) * L * 0.24, 0.86) + this.v.x * (this.jump ? -0.06 : 0.20); // 盯着鱼头，并且跟着它要去的方向提前一点；刚切过来时鱼就在正中
      g.pos.set(x + 0.05 * Math.sin(t * 0.5), f.pos.y + 0.05 - 0.34 * up, f.pos.z * 0.8 + D); g.look.set(x + this.v.x * 0.03, f.pos.y + 0.02 + 0.10 * up, f.pos.z); g.roll = -this.v.x * 0.018; g.rate = 3.6; this._aim(f.pos);
    } else if (s === 'fish') {
      // 第一人称：镜头贴在鱼背上、跟着鱼身一起俯仰，画面下边露出鱼头。试探时盯着红蚯蚓，搏鱼时看着沉木、被线往回拽
      const L = f.actor.length, hi = L * (f.actor.p?.bodyHeight ?? 0.25) * POV.hi + POV.up, at = this.phase === 'tease' || (this.phase === 'strike' && !this.hit), sx = Math.sin(f.yaw), cz = Math.cos(f.yaw), cp = Math.cos(f.pitch), sp = Math.sin(f.pitch), F = this._a.set(sx * cp, -sp, cz * cp), U = this._b.set(sx * sp, cp, cz * sp);
      const d = this.M - L * POV.fw, tilt = at ? Math.atan2(hi, d + this.gap) + POV.worm : clamp(Math.atan2(hi, d) - 0.30, 0.03, 0.24);
      g.pos.copy(f.pos).addScaledVector(F, L * POV.fw).addScaledVector(U, hi); g.look.copy(g.pos).addScaledVector(F, Math.cos(tilt) * 1.5).addScaledVector(U, -Math.sin(tilt) * 1.5); if (at) { g.look.x += cz * this.side * 0.054; g.look.z -= sx * this.side * 0.054; } g.roll = at ? 0 : this.v.x * 0.10; g.fov = at ? POV.near : POV.far; g.rate = at ? 20 : 40; // 镜头要跟紧，不然鱼被往回拽的时候会钻进鱼身子里
      this._aim(at ? b : this._w.copy(g.look));
    } else if (s === 'rod') {
      const cx = b.x * 0.3, w = this._enter(); g.pos.set(cx + ox * 2, WATER_Y + 0.60 + oy * 2, 2.50); g.look.set(cx * 0.85 + w.x * 0.12, WATER_Y + 0.03, -1.2); g.roll = clamp(w.x - cx, -0.5, 0.5) * 0.06; g.fov = 44; g.rate = 3; this._aim(w, true);
    } else if (s === 'gone') { const q = this.gone?.pos ?? g.look; g.look.set(lerp(g.look.x, clamp(q.x, -0.3, 0.3), 0.03), lerp(g.look.y, clamp(q.y, -0.3, 0.6), 0.03), g.look.z); g.pos.x = lerp(g.pos.x, g.look.x, 0.03); g.rate = 1.6; }
    return true;
  }
  // 鱼线入水的地方：竿梢和鱼嘴的连线穿过水面的那一点。顺便把竿子摆好
  _enter() {
    const S = this.stage, f = this.f, W = this._w2 ??= V3(), m = this._m ??= V3(), b = this.h.basePos, cx = b.x * 0.3, T = this.rod.tip;
    f.actor.object.updateMatrix(); m.copy(S.world.at(f.actor.getMouth(this._a).applyMatrix4(f.actor.object.matrix)));
    const y0 = T.y || WATER_Y + 0.9, k = clamp((y0 - WATER_Y) / Math.max(0.05, y0 - m.y), 0.1, 1); W.set(lerp(T.x, m.x, k), WATER_Y, lerp(T.z || 0.8, m.z, k)); this.mouth = m;
    this._bt ??= V3(); this._rs ??= V3(); this._ld ??= V3(); this._bt.set(cx + 0.19, WATER_Y + 0.04, 2.02);
    const dt = clamp(S.time - (this.leanAt ?? 0), 0, 0.05); this.leanAt = S.time; this.lean = damp(this.lean ?? 0, clamp((cx + 0.06 - W.x) * 2.2, -0.48, 0.15), 2.6, dt); // 鱼往左跑，竿就往右压：人在侧拉，弯竿始终看得见
    this._rs.set(this.lean - 0.10, 0.80, -0.95).normalize(); this._ld.copy(W).sub(T.lengthSq() ? T : this._bt).normalize();
    this.rod.pose(this._bt, this._rs, this._ld, 0.30 + 0.62 * this.tension + 0.035 * Math.sin(S.time * 17) * this.tension); this.h.enter = W; return W;
  }
  _aim(p, dry = false) { const q = this.stage._projectToScreen(dry ? p : this.stage.world.at(p)); if (Number.isFinite(q.x)) { this.focus.x = clamp(q.x / 540, 0.15, 0.85); this.focus.y = clamp(1 - q.y / 960, 0.2, 0.85); } }

  dispose() { this.rod.dispose(); }
}
