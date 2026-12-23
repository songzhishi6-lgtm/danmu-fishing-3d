// 大家施肥养的水草：蚯蚓粪从水面撒下来，落地扬起一点土，那里冒出一丛新草；长满了开花。位置按大地图算，挂在湖底上，镜头走开它不动
import * as THREE from 'three';
import { WATER_GLSL, WATER_Y } from './glsl.js?v=35';
import { L_UNDER, SPOT_X } from './water-world.js?v=35';

const rnd = (a, b) => a + Math.random() * (b - a), clamp = (v, a, b) => Math.max(a, Math.min(b, v)), step = (v, a, b) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const PER = 18, N = PER * SPOT_X.length, GRAINS = 280;
// 每种草的花开在哪几处：贴图格子里的横坐标、高度
const TIPS = { 0: [[.60, .84], [.23, .80], [.73, .73]], 1: [[.55, .56], [.26, .53], [.80, .57]], 2: [[.487, .71], [.69, .645], [.26, .565]], 3: [[.41, .86], [.65, .70], [.36, .56]] };

export class GardenFx {
  constructor(stage) {
    this.stage = stage; const W = this.world = stage.world, q = new THREE.PlaneGeometry(1, 1, 2, 16); q.translate(0, .5, 0);
    const inst = (n) => new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4), geo = (base, n, o) => { const g = new THREE.InstancedBufferGeometry(); g.index = base.index; g.setAttribute('position', base.attributes.position); g.setAttribute('uv', base.attributes.uv); for (const k in o) g.setAttribute(k, o[k]); g.instanceCount = n; return g; };
    this.A = inst(N); this.B = inst(N); this.plants = W.mesh(geo(q, 0, { iA: this.A, iB: this.B }), W.plantMat, -14, L_UNDER); W.plants.add(this.plants);
    const fq = new THREE.PlaneGeometry(1, 1); this.fA = inst(N * 3); this.fB = inst(N * 3); this.fC = inst(N * 3);
    this.flowers = W.mesh(geo(fq, 0, { iA: this.fA, iB: this.fB, iC: this.fC }), new THREE.ShaderMaterial({
      uniforms: { ...W.u, uK: { value: 0 } }, side: THREE.DoubleSide, alphaToCoverage: true,
      // 花跟着草梢一起摆：和水草用同一条摆动的式子
      vertexShader: `attribute vec4 iA, iB, iC; uniform float uWT, uK; varying vec2 vUv; varying vec3 vW; varying float vR;
        void main() { float h = iC.y, s = sin(uWT * .55 + iB.y + h * 2.1) * .55 + sin(uWT * .97 + iB.y * 1.7 + h * 3.6) * .28;
          vec3 p = vec3((iC.x - .5) * .75 + (s * .15 + iB.z) * h * h, h * 2., cos(uWT * .43 + iB.y) * .07 * h * h + .02) * iA.w;
          float k = clamp(uK * 1.8 - iC.z * .8, 0., 1.); k = k * k * (3. - 2. * k); vUv = uv * 2. - 1.; vR = iC.z * 6.28;
          vec4 w = modelMatrix * vec4(iA.xyz + p, 1.); vec4 v = viewMatrix * w; v.xy += position.xy * iC.w * k; v.z += .01; vW = w.xyz; gl_Position = projectionMatrix * v; }`,
      fragmentShader: `${WATER_GLSL} varying vec2 vUv; varying vec3 vW; varying float vR;
        void main() { float r = length(vUv), a = atan(vUv.y, vUv.x) + vR, e = .52 + .42 * pow(abs(cos(a * 2.5)), .6), t = 1. - smoothstep(e - .10, e, r); if (t < .3) discard;
          vec3 c = mix(vec3(1.0, .50, .68), vec3(1.0, .84, .90), smoothstep(.10, .75, r)) * (.72 + .28 * abs(cos(a * 2.5))); c = mix(c, vec3(1.0, .70, .12), 1. - smoothstep(.17, .25, r));
          vec3 rd = vW - cameraPosition; float d = length(rd); rd /= d; gl_FragColor = vec4(waterFog(c * (.48 + .26 * caustic(vW)), rd, d * .8), smoothstep(.3, .7, t)); }`
    }), -13, L_UNDER); W.plants.add(this.flowers);
    // 蚯蚓粪：黑褐色的细颗粒
    this.mat = W.keep(new THREE.MeshStandardMaterial({ color: 0x2a1a10, roughness: 1 })); this.grains = new THREE.InstancedMesh(stage.tackle.crumbGeo, this.mat, GRAINS); this.grains.frustumCulled = false; this.grains.instanceMatrix.setUsage(THREE.DynamicDrawUsage).array.fill(0); this.grains.layers.set(L_UNDER); W.adopt(this.grains); W.plants.add(this.grains);
    this.g = Array.from({ length: GRAINS }, () => ({ life: 0 })); this.next = 0; this.live = 0;
    this.slots = []; this.goal = 0; this.k = 0; this.bloomTo = 0; this.bk = 0; this.falls = [];
    this._m = new THREE.Matrix4(); this._q = new THREE.Quaternion(); this._e = new THREE.Euler(); this._p = new THREE.Vector3(); this._s = new THREE.Vector3();
  }

  _place() { // 每个钓位一片：从正中间长起，再往两边铺开；长在靠后一点的地方，不会被直播间的评论盖住，也不挡鱼
    const W = this.world, m = W.realm === 'marine'; this.ground = W.ground; this.slots = []; let s = 77; const R = () => (s = (s * 16807) % 2147483647) / 2147483647, kinds = m ? [1] : [2, 0, 2, 3, 0, 2];
    for (let i = 0; i < SPOT_X.length; i++) for (let j = 0; j < PER; j++) {
      const side = j % 2 ? 1 : -1, kind = kinds[(R() * kinds.length) | 0], size = (m ? .34 : kind === 2 ? .36 : .30) + R() * .14; let x, z, y;
      for (let c = 0; c < 10; c++) { z = -.60 - R() * .95; x = SPOT_X[i] + side * (.10 + (j + R()) / PER * .82); y = W._gy(x, z); if (y < -.90) break; } // 不长在坛子、石头顶上
      this.slots.push({ i, x, z, y, kind, size, th: j / PER * .78, s: 0, ph: R() * 6.28, lean: (R() - .5) * .3, flip: R() - .5 });
    }
    this.slots.forEach((p, n) => {
      this.B.setXYZW(n, p.kind, p.ph, p.lean, p.flip);
      TIPS[p.kind].forEach(([u, h], j) => { const f = n * 3 + j; this.fB.setXYZW(f, p.kind, p.ph, p.lean, p.flip); this.fC.setXYZW(f, p.flip > 0 ? u : 1 - u, h, R(), m ? 0 : .050 + R() * .026); });
    });
    this.B.needsUpdate = this.fB.needsUpdate = this.fC.needsUpdate = true; this.plants.geometry.instanceCount = N; this.flowers.geometry.instanceCount = m ? 0 : N * 3; this.dirty = true;
  }

  // 撒一把：落在正要长的那丛草上。goal = 长到几成；onLand 在落地时回调。返回跟着颗粒走的位置（画面坐标），画面看不到湖底时返回 null
  pour(goal, onLand) {
    const S = this.stage, W = this.world; if (!W.ground || W.above || !this.slots.length) { this.goal = goal; onLand?.(); return null; }
    const here = this.slots.filter((p) => p.i === S.currentSpot && Math.abs(p.x - S.ox) < .85), grow = here.filter((p) => p.th < goal && p.s < .9), p = (grow.length ? grow : here.length ? here : this.slots).slice().sort((a, b) => Math.abs(a.th - goal) - Math.abs(b.th - goal))[0];
    const top = S.topY(p.z), x = p.x + rnd(-.05, .05), z = p.z + .06, f = { x, y: top, z, floor: p.y, p, t: 0, goal, onLand, done: false }; this.falls.push(f);
    for (let i = 0; i < 38; i++) { const g = this.g[this.next]; this.next = (this.next + 1) % GRAINS; Object.assign(g, { life: 9, wait: i * .016, x: x + rnd(-.07, .07), y: top + rnd(0, .05), z: z + rnd(-.05, .05), vx: rnd(-.05, .05), vz: rnd(-.03, .03), vy: rnd(-1.5, -1.0), v1: -rnd(.55, .92), size: rnd(.0055, .0125), r: rnd(0, 6), floor: p.y + .006 }); }
    W.ripple(x - S.ox, z, .05, .010, .12); W.bubbles({ x: x - S.ox, y: top - .06, z }, 10, .07, .011); return { get x() { return f.x - S.ox; }, get y() { return Math.max(f.y, -.62); }, get z() { return f.z; }, get on() { return !f.done || f.t < f.end + .6; } };
  }
  bloom() { this.bloomTo = 1; for (const p of this.spots(4)) { this.world.bubbles(p, 14, .12, .014); this.stage.lures.push({ pos: new THREE.Vector3(p.x, p.y, p.z), t: 7, r: .9 }); } } // 鱼围过来
  reset(goal) { this.bloomTo = 0; this.goal = goal; for (const p of this.slots) p.min = 0; } // 花谢了，下一茬从头长
  get busy() { return this.falls.some((f) => !f.done); }
  // 眼前的几丛（画面坐标）
  spots(n = 3) { const S = this.stage; return this.slots.filter((p) => p.i === S.currentSpot && Math.abs(p.x - S.ox) < .7).slice(0, n).map((p) => ({ x: p.x - S.ox, y: p.y + p.size * 1.3, z: p.z + .1 })); }

  update(dt) {
    const W = this.world, S = this.stage; if (W.ground && W.ground !== this.ground && W.plantMat.uniforms.tPl.value) this._place(); if (!this.slots.length) return;
    for (let i = this.falls.length - 1; i >= 0; i--) { // 领头的那一团：标签跟着它走
      const f = this.falls[i]; f.t += dt; if (!f.done) { f.y += (-1.3 * Math.exp(-f.t * 1.6) - .72) * dt; if (f.y <= f.floor + .04) { f.done = true; f.end = f.t; f.p.min = Math.max(f.p.min ?? 0, .34); f.p.pop = 1; this.goal = Math.max(this.goal, f.goal); if (!W.above) { W.puffs(f.x - S.ox, f.floor + .05, f.z, 5, { r: .06, size: .15, v: .10, up: .05, life: 2.6, color: [.075, .050, .030], alpha: .34 }); W.bubbles({ x: f.x - S.ox, y: f.floor + .06, z: f.z }, 5, .05, .009); } f.onLand?.(); } } else if (f.t > f.end + 1) this.falls.splice(i, 1);
    }
    this.k += (this.goal - this.k) * Math.min(1, dt * (this.goal < this.k ? .7 : 1.6)); this.bk += (this.bloomTo - this.bk) * Math.min(1, dt * (this.bloomTo ? .9 : 1.6)); this.flowers.material.uniforms.uK.value = this.bk; this.flowers.visible = this.bk > .01;
    let dirty = this.dirty; this.slots.forEach((p, n) => {
      p.up = (p.up ?? 0) + ((p.min ?? 0) - (p.up ?? 0)) * Math.min(1, dt * 2.2); if (p.pop > 0) p.pop = Math.max(0, p.pop - dt * .8);
      const s = Math.max(step(this.k, p.th, p.th + .22), p.up) * (1 + .16 * Math.sin((p.pop ?? 0) * 9.4) * (p.pop ?? 0)); if (!this.dirty && Math.abs(s - p.s) < .0015) return; p.s = s; dirty = true; const w = p.size * s; this.A.setXYZW(n, p.x, p.y - .06 * w, p.z, w); for (let j = 0; j < 3; j++) this.fA.setXYZW(n * 3 + j, p.x, p.y - .06 * w, p.z, w);
    });
    if (dirty) { this.dirty = false; this.A.needsUpdate = this.fA.needsUpdate = true; }
    const { _m, _q, _e, _p, _s } = this; let any = false;
    this.g.forEach((g, i) => {
      if (g.life <= 0) { if (g.was) { g.was = false; any = true; _m.makeScale(0, 0, 0); this.grains.setMatrixAt(i, _m); } return; }
      any = true; g.was = true; if ((g.wait -= dt) > 0) { _m.makeScale(0, 0, 0); this.grains.setMatrixAt(i, _m); return; }
      if (g.y > g.floor) { g.vy += (g.v1 - g.vy) * Math.min(1, dt * 2.6); g.y += g.vy * dt; g.x += (g.vx + Math.sin(W.time * 2.3 + i) * .02) * dt; g.z += g.vz * dt; g.r += dt * 4; if (g.y <= g.floor) { g.y = g.floor; g.life = rnd(1.6, 3.6); } } // 落地后慢慢化进土里
      g.life -= dt; const z = g.size * clamp(g.life * .9, 0, 1); _e.set(g.r, g.r * .7 + i, i); _q.setFromEuler(_e); _p.set(g.x, g.y, g.z); _s.set(z, z * .8, z * .9); _m.compose(_p, _q, _s); this.grains.setMatrixAt(i, _m);
    });
    if (any) this.grains.instanceMatrix.needsUpdate = true; this.grains.visible = any;
  }
}
