// 礼物、点赞在水里的样子：落下来的红蚯蚓、金竿的光柱和闪光、撒下的碎饵
import * as THREE from 'three';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import { WATER_GLSL } from './glsl.js?v=32';
import { Pool, GLOW, L_UNDER, L_AIR, L_MIRROR } from './water-world.js?v=32';

const rnd = (a, b) => a + Math.random() * (b - a);
const WORMS = 10;

export class GiftFx {
  constructor(stage) {
    this.stage = stage; this.world = stage.world; this.worms = []; this.beams = []; this.later = []; this.shines = [];
    const u = { ...this.world.u };
    // 金竿：从水面打到钩边的一束金光，光纹和湖底的水纹是同一套
    this.beamGeo = new THREE.PlaneGeometry(1, 1); this.beamGeo.translate(0, 0.5, 0);
    for (let i = 0; i < 4; i++) {
      const m = new THREE.Mesh(this.beamGeo, new THREE.ShaderMaterial({
        uniforms: { ...u, uK: { value: 0 } }, ...GLOW, side: THREE.DoubleSide,
        vertexShader: `varying vec2 vUv; varying vec3 vW; void main() { vUv = uv; vec3 c = modelMatrix[3].xyz, f = cameraPosition - c; f.y = 0.; f = normalize(f); vec3 r = normalize(cross(vec3(0., 1., 0.), f)); vW = c + r * (position.x * 1.5 + position.y * .10) + vec3(0., position.y * 3.3, 0.); gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.); }`,
        fragmentShader: `${WATER_GLSL} varying vec2 vUv; varying vec3 vW; uniform float uK;
          void main() { if (vW.y > WY) discard; float x = vUv.x * 2. - 1., w = mix(.42, .25, vUv.y); vec3 q = vW * vec3(.55, .8, .55); q.y = WY - (WY - vW.y) * .55;
            float ray = caustic(q) * .6 + caustic(q * vec3(1.7, 1., 1.7) + .7) * .4, core = exp(-x * x / (w * w)), a = core * (.30 + ray * .85) * exp(-(WY - vW.y) * .24) * smoothstep(0., .22, vUv.y);
            gl_FragColor = vec4(vec3(1.0, .69, .27) * a * uK * .52, 1.); }`
      }));
      m.visible = false; m.frustumCulled = false; m.renderOrder = 3; m.layers.set(L_UNDER); stage.pond.add(m); this.beams.push(m);
    }
    // 金色闪光：围着鱼身，出水后跟着上去
    this.glint = new Pool(96, new THREE.ShaderMaterial({
      ...GLOW,
      vertexShader: 'attribute vec4 iA, iB; varying vec2 vUv; varying float vA; void main() { vUv = uv * 2. - 1.; vA = iB.x; vec4 c = viewMatrix * vec4(iA.xyz, 1.); float a = iB.y, s = sin(a), k = cos(a); c.xy += mat2(k, s, -s, k) * position.xy * iA.w; gl_Position = projectionMatrix * c; }',
      fragmentShader: 'varying vec2 vUv; varying float vA; void main() { vec2 p = abs(vUv); float r = dot(vUv, vUv); if (vA <= 0. || r > 1.) discard; float c = exp(-r * 60.) * 5. + (exp(-p.x * 34.) * exp(-p.y * 4.5) + exp(-p.y * 34.) * exp(-p.x * 4.5)) * .55 * (1. - r); gl_FragColor = vec4(vec3(1.0, .76, .36) * c * vA, 1.); }'
    }), 9, [L_UNDER, L_AIR, L_MIRROR]);
    stage.scene.add(this.glint.mesh);
    this.k = [0, 0, 0, 0]; this._v = new THREE.Vector3();
  }

  load(tpl, fit) {
    if (!tpl) return;
    for (let i = 0; i < WORMS; i++) {
      const root = SkeletonUtils.clone(tpl.scene); fit(root, rnd(0.085, 0.125)); root.userData.k = root.scale.x; this.world.adopt(root); root.visible = false;
      const mixer = new THREE.AnimationMixer(root); if (tpl.animations[0]) { const a = mixer.clipAction(tpl.animations[0]); a.play(); a.time = Math.random() * tpl.animations[0].duration; }
      this.stage.pond.add(root); this.worms.push({ root, mixer, on: false, pos: root.position });
    }
  }

  shift(dx) { for (const w of this.worms) { w.pos.x -= dx; if (w.on) w.tx -= dx; } for (let i = 0; i < this.glint.n; i++) this.glint.A[i * 4] -= dx; }
  after(sec, fn) { this.later.push({ t: sec, fn }); }

  // 一把红蚯蚓从水面落下来：第一条落到钩上，其余的谁抢到归谁。返回第一条，送礼人的名字跟着它走
  dropWorms(h, n, onLand) {
    let lead = null; const b = this.stage.near(h).clone(), top = this.stage.topY(b.z); // 钓位不在画面里：就落在眼前
    for (let i = 0; i < n; i++) {
      const w = this.worms.find((v) => !v.on); if (!w) break;
      const first = !lead; lead ??= w;
      Object.assign(w, { on: true, t: -i * 0.09, vy: -1.7, spin: rnd(-2.4, 2.4), q: Math.random() * 6.28, tx: first ? b.x : b.x + rnd(-0.34, 0.34), tz: first ? b.z : b.z + rnd(-0.20, 0.16), own: null, onEat: null, h: first ? h : null, land: b.y, onLand: first ? onLand : null, lure: null });
      w.pos.set(b.x + rnd(-0.14, 0.14), top + rnd(0, 0.05), b.z + rnd(-0.08, 0.08)); w.root.rotation.set(rnd(-1, 1), rnd(0, 6), rnd(-1, 1)); w.root.scale.setScalar(w.root.userData.k);
      this.world.ripple(w.pos.x, this.world.at(w.pos).z, 0.032, 0.006, 0.05);
    }
    if (!lead) onLand?.(); // 同时落下的已经够多：直接生效，礼物不会白送
    return lead ?? { on: false, pos: b };
  }
  // 观众喂自己的鱼：一条红蚯蚓从水面落到它嘴边，只有它能吃。蚯蚓都在用着就返回 false
  feed(f, onEat, side = 0) {
    const w = this.worms.find((v) => !v.on); if (!w) return null;
    const L = f.actor.length, s = side || (Math.sin(f.yaw) >= 0 ? 1 : -1), x = f.pos.x + s * (0.045 + L * 0.60), z = f.pos.z, top = Math.max(f.pos.y + 0.12, this.stage.topY(z));
    Object.assign(w, { on: true, t: 0, vy: -0.9, spin: rnd(-1.6, 1.6), q: Math.random() * 6.28, tx: x, tz: z, h: null, land: 0, onLand: null, own: f, onEat, lure: null });
    w.pos.set(x + rnd(-0.05, 0.05), top + 0.02, z); w.root.rotation.set(rnd(-1, 1), rnd(0, 6), rnd(-1, 1)); w.root.scale.setScalar(w.root.userData.k * Math.min(1.7, 1.0 + L * 1.1)); f.bored = Math.max(f.bored, 12);
    this.world.ripple(w.pos.x, this.world.at(w.pos).z, 0.032, 0.006, 0.05); return w;
  }
  _own(w, dt, time) {
    const { world, stage } = this, f = w.own, p = w.pos, k = f.actor.length * 0.47, mx = f.pos.x + Math.sin(f.yaw) * k, mz = f.pos.z + Math.cos(f.yaw) * k, here = stage.fishList.includes(f) && f.aiState !== 'duel', near = Math.hypot(mx - p.x, f.pos.y - p.y, mz - p.z);
    p.x += stage.tripV * dt; w.tx += stage.tripV * dt; // 镜头在走也跟着
    if (here) { // 落到鱼嘴的高度就慢慢飘着等它；等久了往嘴边靠
      const late = Math.min(1, Math.max(0, w.t - 1.6)); w.vy += (Math.max(-0.62, Math.min(0.3, (f.pos.y - p.y) * 2.4)) - w.vy) * Math.min(1, dt * 3.2); w.tx += (mx - w.tx) * dt * 5 * late; w.tz += (mz - w.tz) * dt * 5 * late;
      p.y += w.vy * dt; p.x += ((w.tx - p.x) * (1.8 + 4 * late) + Math.sin(time * 2.6 + w.q) * 0.03) * dt; p.z += (w.tz - p.z) * dt * (1.8 + 4 * late);
    }
    if (here && near > 0.055 + f.actor.length * 0.045 && w.t < 4) return;
    this._wormOff(w); w.own = null; world.bubbles(p, 6, 0.04, 0.010); stage.tackle.crumb(p.x, p.y, p.z, 6, { r: 0.02, v: 0.16 }); const cb = w.onEat; w.onEat = null; cb?.();
  }
  // 长大一级：金色的闪光围着鱼转一圈
  shine(f, sec = 1.5) { if (this.shines.length < 6) this.shines.push({ f, t: sec }); this.world.bubbles(f.pos, 26, 0.06 + f.actor.length * 0.3, 0.02, 0.05); }
  _wormOff(w) { w.on = false; w.root.visible = false; if (w.lure) w.lure.dead = true; w.lure = null; }

  // 点赞：水面撒下一小把碎饵，附近的鱼会过来抢
  sprinkle() {
    const x = rnd(-0.42, 0.42), z = rnd(0.05, 0.35);
    this.stage.tackle.crumb(x, 1.22, z, 9, { r: 0.10, v: 0.10, vy: -1.15 }); this.world.bubbles({ x, y: 1.2, z }, 5, 0.09, 0.010);
    this.stage.lures.push({ pos: new THREE.Vector3(x, 0.60, z), t: 2.6, r: 0.75 });
  }

  update(dt, time) {
    const { world, stage } = this;
    for (let i = this.later.length - 1; i >= 0; i--) if ((this.later[i].t -= dt) <= 0) this.later.splice(i, 1)[0].fn();
    for (const w of this.worms) {
      if (!w.on) continue;
      w.t += dt; if (w.t < 0) continue;
      const p = w.pos, r = w.root.rotation; if (!w.root.visible) { w.root.visible = true; world.bubbles(p, 7, 0.05, 0.012); }
      w.mixer.update(dt * 1.6); if (w.own) { r.x += w.spin * dt * 0.7; r.z += w.spin * dt * 0.5; if (w.vy < -0.8 && Math.random() < dt * 22) world.bubbles(p, 1, 0.02, 0.008, 0.04); this._own(w, dt, time); continue; }
      w.vy += ((w.h ? -0.78 : -0.42) - w.vy) * Math.min(1, dt * 2.4); p.y += w.vy * dt;
      p.x += ((w.tx - p.x) * 1.8 + Math.sin(time * 2.6 + w.q) * 0.05) * dt; p.z += (w.tz - p.z) * dt * 1.8; r.x += w.spin * dt * 0.7; r.z += w.spin * dt * 0.5;
      if (w.vy < -0.8 && Math.random() < dt * 22) world.bubbles(p, 1, 0.02, 0.008, 0.04);
      if (w.h) { if (p.y <= w.land + 0.01) { this._wormOff(w); world.bubbles(p, 5, 0.03, 0.010); stage.tackle.crumb(p.x, p.y, p.z, 5, { r: 0.03, v: 0.12 }); w.onLand?.(); } continue; }
      if (!w.lure && p.y < 1.0) { const lure = { pos: p, t: 9, r: 0.95, eat: () => { this._wormOff(w); world.bubbles(p, 4, 0.03, 0.009); stage.tackle.crumb(p.x, p.y, p.z, 4, { r: 0.02, v: 0.14 }); } }; w.lure = lure; stage.lures.push(lure); }
      if (p.y < -0.86) { const k = Math.min(1, (p.y + 0.98) / 0.12); w.root.scale.setScalar(Math.max(0.01, w.root.userData.k * k)); if (k <= 0.02) this._wormOff(w); }
    }
    // 金竿的光：送礼后先打在钩边，咬住以后跟着鱼走，出水时收掉光柱、留下闪光
    for (const h of stage.hooks) {
      const i = h.id, f = h.hooked?.paid ? h.hooked.fish : h.strike?.paidUser ? h.strike.fish : null, air = h.phase === 'air' && h.hooked?.breached, m = this.beams[i];
      this.k[i] += ((f && !air ? 1 : 0) - this.k[i]) * Math.min(1, dt * (f ? 3.2 : 2.2));
      m.visible = this.k[i] > 0.01; m.material.uniforms.uK.value = this.k[i];
      if (m.visible) { const t = h.hooked?.fish?.pos ?? h.basePos; m.position.x += (t.x - m.position.x) * Math.min(1, dt * 5); m.position.set(m.position.x, -1.35, t.z - 0.12); } else m.position.x = stage.near(h).x;
      if (!f || !h.hooked) continue;
      const L = f.actor.length, n = dt * (air ? 34 : 22);
      for (let c = Math.floor(n) + (Math.random() < n % 1 ? 1 : 0); c > 0; c--) {
        const a = rnd(-0.5, 0.46) * L, s = this._v.set(rnd(-0.10, 0.10) * L, air ? a : rnd(-0.15, 0.17) * L, air ? 0.10 * L : 0.09 * L); if (!air) { s.x = Math.sin(f.yaw) * a + s.x; s.z += Math.cos(f.yaw) * a; }
        s.add(f.pos); const q = world.at(s), k = this.glint.add(q.x, q.y, q.z, rnd(0.03, 0.10) * (0.6 + L * 0.5), rnd(-0.05, 0.05), rnd(-0.02, 0.10), 0, rnd(0.35, 0.95)); this.glint.B[k * 4 + 1] = rnd(-0.2, 0.2);
      }
    }
    for (let i = this.shines.length - 1; i >= 0; i--) {
      const q = this.shines[i], f = q.f; if ((q.t -= dt) <= 0 || !stage.fishList.includes(f)) { this.shines.splice(i, 1); continue; }
      const L = f.actor.length, n = dt * 42; for (let c = Math.floor(n) + (Math.random() < n % 1 ? 1 : 0); c > 0; c--) { const a = rnd(-0.55, 0.55) * L, s = this._v.set(f.pos.x + Math.sin(f.yaw) * a, f.pos.y + rnd(-0.2, 0.22) * L, f.pos.z + Math.cos(f.yaw) * a + 0.08 * L), w = world.at(s), k = this.glint.add(w.x, w.y, w.z, rnd(0.03, 0.09) * (0.6 + L * 0.5), rnd(-0.05, 0.05), rnd(0.02, 0.12), 0, rnd(0.35, 0.9)); this.glint.B[k * 4 + 1] = rnd(-0.2, 0.2); }
    }
    const g = this.glint;
    for (let i = 0; i < g.n; i++) { const k = i * 6, a = i * 4, s = g.s; if (s[k + 3] <= 0) { g.B[a] = 0; continue; } s[k + 3] -= dt; g.A[a] += s[k] * dt; g.A[a + 1] += s[k + 1] * dt; g.B[a] = Math.sin(Math.max(0, s[k + 3] / s[k + 4]) * Math.PI) ** 2; }
    g.flush();
  }

  // 换水域时收场：还在半路上的礼物立即生效，不会白送
  clear() { this.shines.length = 0; for (const w of this.worms) if (w.on) { this._wormOff(w); w.onLand?.(); const cb = w.onEat; w.own = w.onEat = null; cb?.(); } this.later.splice(0).forEach((l) => l.fn()); this.stage.lures.length = 0; }
  dispose() { this.beamGeo.dispose(); this.beams.forEach((b) => b.material.dispose()); this.glint.dispose(); }
}
