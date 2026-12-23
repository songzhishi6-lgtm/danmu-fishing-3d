// 钓具与饵料：J 形钩、铅坠、面团、蚯蚓的湿润质感、鱼线、浮漂、打窝饵料
import * as THREE from 'three';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { WATER_Y, WATER_GLSL } from './glsl.js?v=31';
import { L_UNDER, L_AIR, L_MIRROR } from './water-world.js?v=31';

const V3 = (x, y, z) => new THREE.Vector3(x, y, z);
const rnd = (a, b) => a + Math.random() * (b - a);
const hash = (x, y, z) => { const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453; return s - Math.floor(s); };
function noise3(x, y, z) {
  const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z), f = (t) => t * t * (3 - 2 * t), u = f(x - i), v = f(y - j), w = f(z - k), L = (a, b, t) => a + (b - a) * t;
  return L(L(L(hash(i, j, k), hash(i + 1, j, k), u), L(hash(i, j + 1, k), hash(i + 1, j + 1, k), u), v), L(L(hash(i, j, k + 1), hash(i + 1, j, k + 1), u), L(hash(i, j + 1, k + 1), hash(i + 1, j + 1, k + 1), u), v), w);
}
// 揉出来的面团 / 饵料颗粒：凹凸表面 + 掺在里面的碎麦麸颜色
function lump(r, detail, rough, freq, cols, seed, grain = 0) {
  let g = new THREE.IcosahedronGeometry(1, detail); g.deleteAttribute('normal'); g.deleteAttribute('uv'); g = mergeVertices(g, 1e-5); // 合并顶点：表面圆润，没有一块块的棱面
  const p = g.attributes.position, c = new Float32Array(p.count * 3), v = V3(0, 0, 0), a = new THREE.Color(), b = new THREE.Color();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i).normalize(); const n = noise3(v.x * freq + seed, v.y * freq, v.z * freq) * .62 + noise3(v.x * freq * 2.7, v.y * freq * 2.7 + seed, v.z * freq * 2.7) * .38;
    const s = noise3(v.x * freq * 5 + 9, v.y * freq * 5, v.z * freq * 5 + seed); a.set(cols[0]).lerp(b.set(cols[1]), n); if (s > .68) a.lerp(b.set(cols[2]), .75);
    v.multiplyScalar(r * (1 - rough * .5 + n * rough + (grain ? (noise3(v.x * freq * 7 + 3, v.y * freq * 7, v.z * freq * 7 + seed) - .5) * grain + (s > .68 ? grain * .3 : 0) : 0))); p.setXYZ(i, v.x, v.y, v.z); c.set([a.r, a.g, a.b], i * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(c, 3)); g.computeVertexNormals(); return g;
}

export class Tackle {
  constructor(world, scene, pond) {
    this.world = world; this.scene = scene; this.trash = [];
    const keep = (x) => { this.trash.push(x); return x; };
    // J 形钩：钩柄、弯、尖、倒刺、钩眼
    const curve = new THREE.CatmullRomCurve3([[0, .052, 0], [0, .030, 0], [0, .004, 0], [-.004, -.014, 0], [-.016, -.0235, .0015], [-.029, -.0175, .002], [-.0335, -.003, .002], [-.0325, .010, .002]].map((a) => V3(...a)));
    const N = 46, R = 7, pts = curve.getPoints(N), fr = curve.computeFrenetFrames(N), pos = [], nor = [], idx = [];
    for (let i = 0; i <= N; i++) { const t = i / N, rad = .0021 * (t > .90 ? Math.max(.04, (1 - t) / .10) : 1) * (t > .45 && t < .75 ? 1.08 : 1); for (let j = 0; j < R; j++) { const a = j / R * 6.283, n = V3(0, 0, 0).addScaledVector(fr.normals[i], Math.cos(a)).addScaledVector(fr.binormals[i], Math.sin(a)); pos.push(pts[i].x + n.x * rad, pts[i].y + n.y * rad, pts[i].z + n.z * rad); nor.push(n.x, n.y, n.z); if (i < N) { const q = i * R + j, w = i * R + (j + 1) % R; idx.push(q, w, q + R, w, w + R, q + R); } } }
    const hg = keep(new THREE.BufferGeometry()); hg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); hg.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); hg.setIndex(idx); this.hookGeo = hg;
    this.eyeGeo = keep(new THREE.TorusGeometry(.0048, .0013, 6, 14)); this.barbGeo = keep(new THREE.ConeGeometry(.0010, .0062, 5));
    this.steel = keep(new THREE.MeshStandardMaterial({ color: 0x9aa3a8, roughness: .24, metalness: 1 }));
    // 橄榄形铅坠 + 太空豆
    this.leadGeo = keep(new THREE.LatheGeometry([[.0012, .022], [.0045, .0185], [.0082, .011], [.0098, .001], [.0086, -.009], [.0050, -.0175], [.0012, -.021]].map((a) => new THREE.Vector2(...a)), 18));
    this.leadMat = keep(new THREE.MeshStandardMaterial({ color: 0x565b5f, roughness: .60, metalness: .72 }));
    this.beadGeo = keep(new THREE.SphereGeometry(.0044, 10, 8)); this.beadMat = keep(new THREE.MeshStandardMaterial({ color: 0x1d1a16, roughness: .3 }));
    this.doughGeo = keep(lump(.027, 5, .22, 3.1, ['#cfae62', '#ead9a2', '#8c6228'], 2.3)); this.doughMat = keep(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .72 }));
    // 打窝：碎饵颗粒（一次绘制）+ 饵团
    this.crumbGeo = keep(lump(1, 2, .55, 2.2, ['#8d5a26', '#caa05a', '#4e2f14'], 6.1)); this.crumbMat = keep(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .85 }));
    this.ballGeo = keep(lump(1, 22, .30, 1.9, ['#9a6a34', '#cda667', '#54351a'], 4.4, .17));
    this.CN = 4 * 64; this.crumbs = new THREE.InstancedMesh(this.crumbGeo, this.crumbMat, this.CN); this.crumbs.frustumCulled = false; this.crumbs.instanceMatrix.setUsage(THREE.DynamicDrawUsage).array.fill(0); this.crumbs.layers.set(L_UNDER);
    this.cs = new Float32Array(this.CN * 10); // x y z vx vy vz size rot life seed
    this.cNext = 0; pond.add(this.crumbs);
    this.balls = Array.from({ length: 6 }, () => { const m = new THREE.Mesh(this.ballGeo, this.crumbMat); m.visible = false; pond.add(m); return { m, on: false, t: 0, hook: 0, kind: '' }; });
    // 鱼线：始终朝向镜头的细带，保证至少一个像素宽
    this.lineU = { ...world.u, uRes: { value: new THREE.Vector2(540, 960) }, uClip: world.clipK, uSunLine: { value: new THREE.Color(1, 1, 1) } };
    // 浮漂（水面视角才看得见）
    const fc = document.createElement('canvas'); fc.width = 8; fc.height = 256; const x = fc.getContext('2d'); [['#e8331c', 34], ['#1a1a1a', 6], ['#f4d816', 26], ['#1a1a1a', 6], ['#e8331c', 26], ['#1a1a1a', 6], ['#35b43a', 26], ['#1a1a1a', 6], ['#f1efe6', 28], ['#8a5a26', 92]].reduce((y, [c, h]) => { x.fillStyle = c; x.fillRect(0, y, 8, h); return y + h; }, 0);
    this.floatTex = keep(new THREE.CanvasTexture(fc)); this.floatTex.colorSpace = THREE.SRGBColorSpace;
    this.floatGeo = keep(new THREE.LatheGeometry([[.0002, .155], [.0032, .154], [.0036, .06], [.0040, .012], [.0105, -.018], [.0120, -.045], [.0085, -.085], [.0022, -.115], [.0014, -.16]].map((a) => new THREE.Vector2(...a)), 14));
    { const p = this.floatGeo.attributes.position, u = this.floatGeo.attributes.uv; for (let i = 0; i < p.count; i++) u.setXY(i, .5, THREE.MathUtils.clamp((p.getY(i) + .16) / .315, 0, 1)); }
    this.floatMat = keep(new THREE.MeshStandardMaterial({ map: this.floatTex, roughness: .25 }));
    for (const m of [this.steel, this.leadMat, this.beadMat, this.doughMat, this.crumbMat, this.floatMat]) world.adopt(new THREE.Mesh(hg, m));
    this._m = new THREE.Matrix4(); this._q = new THREE.Quaternion(); this._e = new THREE.Euler(); this._p = V3(0, 0, 0); this._s = V3(1, 1, 1);
  }

  makeHook() {
    const g = new THREE.Group(), s = new THREE.Mesh(this.hookGeo, this.steel), e = new THREE.Mesh(this.eyeGeo, this.steel), b = new THREE.Mesh(this.barbGeo, this.steel);
    e.position.y = .0565; b.position.set(-.0312, .0022, .002); b.rotation.z = 2.86; g.add(s, e, b); return g;
  }
  makeSinker() { const g = new THREE.Group(), l = new THREE.Mesh(this.leadGeo, this.leadMat), b = new THREE.Mesh(this.beadGeo, this.beadMat); b.position.y = -.0265; g.add(l, b); return g; }
  makeDough() { const m = new THREE.Mesh(this.doughGeo, this.doughMat); m.scale.set(1, 1.16, .96); m.rotation.set(rnd(-.4, .4), rnd(0, 6), rnd(-.3, .3)); return m; }
  makeFloat() { const m = new THREE.Mesh(this.floatGeo, this.floatMat); m.layers.set(L_AIR); m.layers.enable(L_MIRROR); m.visible = false; this.scene.add(m); return m; }

  makeLine(n) {
    const g = new THREE.BufferGeometry(), idx = [], side = new Float32Array((n + 1) * 2);
    for (let i = 0; i <= n; i++) { side[i * 2] = -1; side[i * 2 + 1] = 1; if (i < n) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2); }
    const mk = () => new THREE.BufferAttribute(new Float32Array((n + 1) * 6), 3).setUsage(THREE.DynamicDrawUsage), P = mk(), D = mk();
    g.setAttribute('position', P); g.setAttribute('aDir', D); g.setAttribute('aS', new THREE.BufferAttribute(side, 1)); g.setIndex(idx);
    const color = { value: new THREE.Color(0xdff6ff) }, op = { value: .5 };
    const m = new THREE.Mesh(g, new THREE.ShaderMaterial({
      uniforms: { ...this.lineU, uCol: color, uOp: op }, transparent: true, depthWrite: false, side: THREE.DoubleSide,
      vertexShader: `attribute vec3 aDir; attribute float aS; uniform vec2 uRes; varying vec3 vW; varying float vS, vK; void main() { vW = position; vec4 a = projectionMatrix * viewMatrix * vec4(position, 1.), b = projectionMatrix * viewMatrix * vec4(position + aDir * .02, 1.); vec2 d = (b.xy / b.w - a.xy / a.w) * uRes; d = length(d) > 1e-5 ? normalize(d) : vec2(0., 1.);
        float px = .0011 * projectionMatrix[1][1] * uRes.y * .5 / a.w, w = max(px, .72); vK = clamp(px / w, .35, 1.); vS = aS; a.xy += vec2(-d.y, d.x) * aS * (w + .6) / uRes * 2. * a.w * .5; gl_Position = a; }`,
      fragmentShader: `${WATER_GLSL} uniform vec3 uCol; uniform float uOp, uClip; varying vec3 vW; varying float vS, vK; void main() { if (uClip * (vW.y - WY) < 0.) discard; vec3 rd = vW - cameraPosition; float d = length(rd); rd /= d; float e = 1. - smoothstep(.45, 1., abs(vS)), g = .55 + .75 * pow(max(sin(vW.y * 7. + uWT * .7), 0.), 6.); vec3 c = uCol * g; if (cameraPosition.y < WY) c = waterFog(c, rd, d); gl_FragColor = vec4(c, uOp * e * vK); }`
    }));
    m.frustumCulled = false; m.renderOrder = 4; m.layers.enableAll(); this.scene.add(m);
    return { mesh: m, P: P.array, D: D.array, aP: P, aD: D, color: color.value, set opacity(v) { op.value = v; }, get opacity() { return op.value; }, n };
  }
  setLine(L, f) { // f(t, out)：曲线上的点
    const a = this._la ??= V3(0, 0, 0), b = this._lb ??= V3(0, 0, 0); f(0, a);
    for (let i = 0; i <= L.n; i++) { f(Math.min(1, (i + 1) / L.n), b); if (i === L.n) { b.copy(a).multiplyScalar(2).sub(this._lc); } const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z, k = 1 / (Math.hypot(dx, dy, dz) || 1), o = i * 6; for (let s = 0; s < 6; s += 3) { L.P[o + s] = a.x; L.P[o + s + 1] = a.y; L.P[o + s + 2] = a.z; L.D[o + s] = dx * k; L.D[o + s + 1] = dy * k; L.D[o + s + 2] = dz * k; } (this._lc ??= V3(0, 0, 0)).copy(a); a.copy(b); }
    L.aP.needsUpdate = L.aD.needsUpdate = true;
  }

  crumb(x, y, z, n, o = {}) { for (let i = 0; i < n; i++) { const k = this.cNext * 10; this.cNext = (this.cNext + 1) % this.CN; const r = o.r ?? .05; this.cs.set([x + rnd(-r, r), y + rnd(-r, r), z + rnd(-r, r), rnd(-1, 1) * (o.v ?? .12), (o.vy ?? 0) + rnd(-.4, 1) * (o.v ?? .12), rnd(-1, 1) * (o.v ?? .12), .0022 + Math.pow(Math.random(), 3) * .0085, rnd(0, 6), rnd(5, 9), Math.random()], k); } }
  shift(dx) { for (let i = 0; i < this.CN; i++) this.cs[i * 10] -= dx; for (const b of this.balls) { b.m.position.x -= dx; if (b.on) b.to.x -= dx; } }
  // 从水面落下一团饵：big = 打窝大饵团；到钩位散开成一片窝料
  throwBall(hook, big = true, onLand) { const b = this.balls.find((v) => !v.on); if (!b) { onLand?.(); return null; } const h = this.world.stage.near(hook); b.on = true; b.t = 0; b.big = big; b.to = V3(h.x + rnd(-.04, .04), h.y + .16, h.z - .05); b.m.position.set(h.x + rnd(-.10, .10), this.world.stage.topY(h.z), h.z - .08); b.m.scale.setScalar(big ? .050 : .026); b.m.visible = true; b.vy = -1.5; b.land = onLand; this.world.bubbles(b.m.position, big ? 12 : 5, .06, .016); this.world.ripple(b.m.position.x, this.world.at(b.m.position).z, .05, .012, .14); return b; }

  update(dt, time) {
    for (const b of this.balls) {
      if (!b.on) continue; const p = b.m.position; b.t += dt; b.vy += (-.95 - b.vy) * Math.min(1, dt * 3.2); p.y += b.vy * dt; p.x += (b.to.x - p.x) * dt * 1.6; p.z += (b.to.z - p.z) * dt * 1.6; b.m.rotation.x += dt * 3; b.m.rotation.z += dt * 2.1;
      if (Math.random() < dt * 26) this.world.bubbles(p, 1, .02, .009, .05); if (Math.random() < dt * 20) this.crumb(p.x, p.y + .03, p.z, 1, { r: .015, v: .05 });
      if (p.y <= b.to.y) { b.on = false; b.m.visible = false; this.crumb(p.x, p.y, p.z, b.big ? 58 : 20, { r: .045, v: b.big ? .34 : .2 }); const q = this.world.at(p); this.world.puffs(q.x, q.y, q.z, b.big ? 9 : 4, { r: .05, size: b.big ? .22 : .13, v: .13, up: .03, life: 4.2, color: [.165, .098, .040], alpha: b.big ? .34 : .22 }); b.land?.(); }
    }
    const { cs, _m, _q, _e, _p, _s } = this;
    for (let i = 0; i < this.CN; i++) {
      const k = i * 10; if (cs[k + 8] <= 0) { _m.makeScale(0, 0, 0); this.crumbs.setMatrixAt(i, _m); continue; }
      cs[k + 8] -= dt; const s = cs[k + 6], q = cs[k + 9], dr = 1 - Math.min(1, dt * 2.6), sink = -.020 - s * 9; cs[k + 3] *= dr; cs[k + 5] *= dr; cs[k + 4] += (sink - cs[k + 4]) * (1 - dr);
      cs[k] += (cs[k + 3] + Math.sin(time * 1.7 + q * 50) * .012) * dt; cs[k + 1] += cs[k + 4] * dt; cs[k + 2] += (cs[k + 5] + Math.cos(time * 1.3 + q * 70) * .012) * dt; cs[k + 7] += dt * (.6 + q * 2);
      _e.set(cs[k + 7], cs[k + 7] * .7 + q * 6, q * 6); _q.setFromEuler(_e); const z = s * Math.min(1, cs[k + 8] * 1.2); _s.set(z, z * (.55 + q * .5), z * (.7 + q * .5)); _p.set(cs[k], cs[k + 1], cs[k + 2]); _m.compose(_p, _q, _s); this.crumbs.setMatrixAt(i, _m);
    }
    this.crumbs.instanceMatrix.needsUpdate = true;
  }
  dispose() { this.trash.forEach((x) => x.dispose()); this.crumbs.dispose(); }
}
