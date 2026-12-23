// 水世界：湖底、水草、水体、水面（上下两面）、山湖背景、水花、气泡。鱼的画法不变，只给它加上水纹光斑、水雾和出水后的湿润反光。
import * as THREE from 'three';
import { FISH_KEY, FISH_LIGHT, fishSkin } from './fish-skin.js?v=30';
import { WATER_Y, WATER_GLSL, LAKE_GLSL, NOISE_GLSL, QUAD_VERT } from './glsl.js?v=30';
import { Post } from './post.js?v=30';

const DIR = './assets/world/';
const VER = new URL(import.meta.url).search; // 素材跟着代码的版本号走，更新后不会用到浏览器里存的旧图
export const L_UNDER = 0, L_AIR = 1, L_MIRROR = 2; // 图层：水下可见 / 水上可见 / 倒影可见
// 发光的东西：只加亮，不动透明度。倒影里不会把水面遮黑，叠在主播自己的背景视频上也没有黑框
export const GLOW = { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor };
const PLANTS = 110;
export const SPOT_X = [-5.1, -1.7, 1.7, 5.1]; // 四个钓位在大地图上的位置（横向，米），和 blender_pipeline/make_map.py 一致
const V3 = (x, y, z) => new THREE.Vector3(x, y, z);
const rnd = (a, b) => a + Math.random() * (b - a);
const PALETTE = {
  freshwater: { deep: [.0035, .021, .019], mid: [.013, .064, .054], shal: [.062, .205, .160], glow: [.11, .19, .12], abs: [.30, .150, .180], tint: [1.03, 1.0, .95], body: [.010, .040, .032], shaft: [.62, .98, .76], bed: 'fresh', bedK: 1 },
  marine: { deep: [.0020, .013, .034], mid: [.007, .048, .104], shal: [.044, .195, .320], glow: [.07, .16, .21], abs: [.34, .150, .115], tint: [.93, 1.0, 1.08], body: [.005, .036, .060], shaft: [.45, .85, 1.0], bed: 'marine', bedK: .80 }
};

// 固定容量的面片池：一次绘制画完所有气泡 / 水滴 / 水雾，运行中不分配内存
export class Pool {
  constructor(n, mat, order, layers) {
    this.n = n; this.next = 0;
    this.A = new Float32Array(n * 4); this.B = new Float32Array(n * 4);
    this.s = new Float32Array(n * 6); // vx vy vz life max seed
    const q = new THREE.PlaneGeometry(1, 1);
    this.geo = new THREE.InstancedBufferGeometry();
    this.geo.index = q.index; this.geo.setAttribute('position', q.attributes.position); this.geo.setAttribute('uv', q.attributes.uv);
    this.aA = new THREE.InstancedBufferAttribute(this.A, 4).setUsage(THREE.DynamicDrawUsage);
    this.aB = new THREE.InstancedBufferAttribute(this.B, 4).setUsage(THREE.DynamicDrawUsage);
    this.geo.setAttribute('iA', this.aA); this.geo.setAttribute('iB', this.aB);
    this.geo.instanceCount = n;
    this.mesh = new THREE.Mesh(this.geo, mat); this.mesh.frustumCulled = false; this.mesh.renderOrder = order;
    this.mesh.layers.set(layers[0]); layers.slice(1).forEach((l) => this.mesh.layers.enable(l));
  }
  add(x, y, z, size, vx, vy, vz, life) {
    const i = this.next; this.next = (i + 1) % this.n;
    this.A.set([x, y, z, size], i * 4); this.s.set([vx, vy, vz, life, life, Math.random()], i * 6);
    return i;
  }
  flush() { this.aA.needsUpdate = true; this.aB.needsUpdate = true; }
  dispose() { this.geo.dispose(); this.mesh.material.dispose(); }
}

export class WaterWorld {
  constructor(stage) {
    this.stage = stage;
    this.r = stage.renderer; this.scene = stage.scene; this.cam = stage.camera;
    this.realm = 'freshwater';
    this.above = false; this.lens = 0; this.lensV = 1.5; this.cut = false; this.pov = 0; this.shaftK = .07; this.videoMode = false; this.quality = 2;
    this.time = 0; this.trash = []; this.patched = new WeakSet();
    const c3 = (v = 0) => ({ value: new THREE.Vector3(v, v, v) });
    this.u = {
      uWT: { value: 0 }, uOX: { value: 0 }, tCaus: { value: null }, uCaus: { value: new THREE.Vector4(0, 1, 0, .62) }, uSunW: { value: V3(.36, 1, .10) },
      uDeep: c3(), uMid: c3(), uShal: c3(), uGlow: c3(), uAbs: c3(.2)
    };
    this.a = { tLake: { value: null }, uSun: { value: V3(.80, .34, -.49).normalize() }, uSunC: { value: V3(6.2, 4.7, 3.1) }, uTint: c3(1) };
    this.wet = { uSunA: this.a.uSun, uWetK: { value: 1 } };
    this.clip = new THREE.Plane(V3(0, 1, 0), 1e5);
    this.r.clippingPlanes = [this.clip]; // 数量恒为 1：各趟渲染只改数值，不触发重新编译
    this.clipK = { value: 0 };
    this.r.info.autoReset = false;
    this.post = new Post(this.r, this.u);
    this.vcam = new THREE.PerspectiveCamera(); this.vcam.layers.set(L_MIRROR);
    const RT = (w, h, o = {}) => new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, ...o });
    this.rtRefl = RT(270, 480); this.rtRefr = RT(270, 480);
    this.rip = [RT(256, 256, { depthBuffer: false }), RT(256, 256, { depthBuffer: false })];
    this.ripC = new THREE.Vector4(0, .5, 5.12, 0); this.imp = []; this.ripAcc = 0;
    this._lights(); this._back(); this._floor(); this._surface(); this._ripple(); this._pools(); this._splash(); this._snow(); this._env();
    this.loading = this._load();
    this.setRealm('freshwater');
    this._medium(false);
  }

  keep(x) { this.trash.push(x); return x; }
  mesh(geo, mat, order, ...layers) {
    const m = new THREE.Mesh(this.keep(geo), this.keep(mat)); m.renderOrder = order; m.frustumCulled = false;
    m.layers.set(layers[0]); layers.slice(1).forEach((l) => m.layers.enable(l)); return m;
  }

  _load() {
    const L = new THREE.TextureLoader(), T = (n, srgb, rep, an = 4) => new Promise((ok) => L.load(DIR + n + '.webp' + VER, (t) => {
      t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; if (rep) t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = an; this.r.initTexture(t); ok(this.keep(t)); // 加载时就解码、送进显卡：第一次出水时不会卡一下
    }, undefined, () => ok(null)));
    return Promise.all([T('caustics'), T('lake', 1, 0, 1), T('wave_mid', 0, 1, 8), T('wave_fine', 0, 1, 8), T('plants', 1), T('bubble', 1), T('splash', 1, 0, 1), this._loadBed('fresh')]).then(([ca, la, wm, wf, pl, bu, sp]) => {
      this.u.tCaus.value = ca; this.a.tLake.value = la; this.wav.tMid.value = wm; this.wav.tFine.value = wf; this.post.final.uniforms.tFine.value = wf;
      this.plantMat.uniforms.tPl.value = pl; this.bub.mesh.material.uniforms.tB.value = bu; this.sp.forEach((s) => { s.u.tS.value = sp; }); this.ready = true;
      this._placePlants();
    });
  }

  // 实景大地图：18 米长，四处地形。每块石头、每段残墙、每丛珊瑚都单独完整渲染，各自贴在真实深度的网格上；镜头从旁边游过时，前景后面露出来的是真正渲染过的画面
  // 按横向位置分成一段段，看不见的那几段不画
  _loadBed(kind) {
    this.beds ??= {};
    const max = this.r.capabilities.maxTextureSize, bmp = new THREE.ImageBitmapLoader().setOptions({ imageOrientation: 'flipY', premultiplyAlpha: 'none', ...(max < 8192 ? { resizeHeight: max, resizeQuality: 'high' } : {}) }); // 在后台解码，画面不会卡一下
    return this.beds[kind] ??= Promise.all([
      new Promise((ok, no) => bmp.load(`${DIR}map_${kind}.webp${VER}`, ok, undefined, no)), fetch(`${DIR}map_${kind}.bin${VER}`).then((r) => { if (!r.ok) throw new Error(r.status); return r.arrayBuffer(); })
    ]).then(([img, buf]) => {
      const tex = new THREE.Texture(img); tex.flipY = false; tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4; tex.needsUpdate = true; this.keep(tex); this.r.initTexture(tex); img.close?.();
      const [magic, count, aw, ah] = new Uint32Array(buf, 0, 4), BINS = new Map(), ground = []; if (magic !== 0x32444542) throw new Error('地图文件不对');
      for (let l = 0, off = 16; l < count; l++) {
        const [nx, ny, x0, y0, cell, flag] = new Uint32Array(buf, off, 6), cx = new Int32Array(buf, off + 24, 1)[0] / 2048, n = nx * ny, q = new Int16Array(buf, off + 32, n * 3); off += 32 + n * 6;
        const pos = new Float32Array(n * 3), uv = new Float32Array(n * 2), ok = new Uint8Array(n);
        if (flag & 2) { // 湖底：正交拼成的一整片，自带贴图坐标；顺手留一份高度，水草、沙尘要用
          const t = new Uint16Array(buf, off, n * 2), y = new Float32Array(n); off += n * 4;
          for (let v = 0; v < n; v++) { for (let k = 0; k < 3; k++) pos[v * 3 + k] = q[v * 3 + k] / 2048; y[v] = pos[v * 3 + 1]; uv[v * 2] = t[v * 2] / 8 / aw; uv[v * 2 + 1] = 1 - t[v * 2 + 1] / 8 / ah; ok[v] = 1; }
          ground.push({ nx, ny, x0: pos[0], x1: pos[(nx - 1) * 3], z0: pos[2], z1: pos[(n - 1) * 3 + 2], y });
        } else {
          const C = [cx, .02, 3.35], raw = new Float32Array(n);
          for (let v = 0; v < n; v++) raw[v] = q[v * 3] === -32768 ? 0 : Math.hypot(q[v * 3] / 2048 - C[0], q[v * 3 + 1] / 2048 - C[1], q[v * 3 + 2] / 2048 - C[2]);
          for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
            const v = j * nx + i; uv[v * 2] = (x0 + i * cell) / aw; uv[v * 2 + 1] = 1 - (y0 + j * cell) / ah; if (!raw[v]) continue;
            let m = raw[v]; for (let b = -2; b <= 2; b++) for (let a = -2; a <= 2; a++) { const y = j + b, x = i + a, w = y * nx + x; if (a * a + b * b <= 5 && y >= 0 && y < ny && x >= 0 && x < nx && raw[w] && raw[w] < m) m = raw[w]; }
            const d = raw[v] > m * 1.06 ? m * 1.01 : raw[v]; ok[v] = 1; // 珊瑚、树枝自己前后交叠的地方：前面那枝的深度向外扩两格，轮廓不会被拉扯
            for (let k = 0; k < 3; k++) pos[v * 3 + k] = C[k] + (q[v * 3 + k] / 2048 - C[k]) * d / raw[v];
          }
        }
        const up = new Uint8Array(buf, off, n); off += n; off += -off & 3;
        const key = flag & 2 ? `g${Math.round((pos[0] + pos[(nx - 1) * 3]) / 2)}` : `o${Math.floor((cx + 9.1) / 2.6)}`, B = BINS.get(key) ?? { key, n: 0, L: [] }; BINS.set(key, B); B.L.push({ nx, ny, n, pos, uv, up, ok, base: B.n }); B.n += n;
      }
      const geos = [...BINS.values()].sort((a, b) => (a.key[0] < b.key[0] ? 1 : a.key[0] > b.key[0] ? -1 : 0)).map((B) => { // 物件在前、湖底在后；同一段里由近到远：近处先画，被挡住的地方不用重复计算
        const pos = new Float32Array(B.n * 3), uv = new Float32Array(B.n * 2), up = new Uint8Array(B.n), idx = [];
        for (let l = B.L.length - 1; l >= 0; l--) {
          const { nx, ny, base, ok } = B.L[l]; pos.set(B.L[l].pos, base * 3); uv.set(B.L[l].uv, base * 2); up.set(B.L[l].up, base);
          const tri = (a, b, c) => { if (ok[a] && ok[b] && ok[c]) idx.push(base + a, base + b, base + c); };
          for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) { const v = j * nx + i; tri(v, v + nx, v + 1); tri(v + 1, v + nx, v + nx + 1); }
        }
        const g = this.keep(new THREE.BufferGeometry()); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setAttribute('aUp', new THREE.BufferAttribute(up, 1, true)); g.setIndex(new THREE.BufferAttribute(B.n > 65535 ? new Uint32Array(idx) : new Uint16Array(idx), 1));
        const box = g.boundingBox = new THREE.Box3(); for (let i = 0, p = V3(0, 0, 0); i < idx.length; i++) box.expandByPoint(p.fromArray(pos, idx[i] * 3)); g.boundingSphere = box.getBoundingSphere(new THREE.Sphere()); return g; // 空格子的坐标是 0，不能算进范围里
      });
      return { tex, geos, ground };
    }).catch((e) => { console.warn('湖底没有加载成功', e); delete this.beds[kind]; return null; });
  }

  prepare(realm) { return this._loadBed(PALETTE[realm === 'marine' ? 'marine' : 'freshwater'].bed); } // 先把那边的地图下好，再一起换
  async setRealm(realm) {
    this.realm = realm === 'marine' ? 'marine' : 'freshwater';
    const p = PALETTE[this.realm], u = this.u;
    u.uDeep.value.fromArray(p.deep); u.uMid.value.fromArray(p.mid); u.uShal.value.fromArray(p.shal); u.uGlow.value.fromArray(p.glow); u.uAbs.value.fromArray(p.abs);
    this.a.uTint.value.fromArray(p.tint); this.wav.uBody.value.fromArray(p.body); this.wav.uAmp.value = this.realm === 'marine' ? 1.35 : .85;
    this.post.final.uniforms.uShaftC.value.setRGB(...p.shaft);
    this._buildEnv();
    const want = this.realm, bed = await this._loadBed(p.bed);
    if (!bed || this.realm !== want || this.disposed) return;
    this.bed.children.slice().forEach((m) => this.bed.remove(m));
    for (const g of bed.geos) { const m = new THREE.Mesh(g, this.bedMat); m.renderOrder = -20; m.layers.set(L_UNDER); this.bed.add(m); }
    this.bedMat.uniforms.tBed.value = bed.tex; this.bedMat.uniforms.uK.value = p.bedK; this.ground = bed.ground; this.bed.visible = true;
    this._placePlants();
  }

  // ---------- 灯光：水下 / 水上各一套参数（灯的数量不变，不会重新编译着色器） ----------
  _lights() {
    const all = (l) => { l.layers.enableAll(); this.scene.add(l); return l; };
    this.hemi = all(new THREE.HemisphereLight(0xffffff, 0x000000, 1));
    this.key = all(new THREE.DirectionalLight(0xffffff, 1)); this.rim = all(new THREE.DirectionalLight(0xffffff, 1)); this.fill = all(new THREE.DirectionalLight(0xffffff, 1));
  }
  _medium(air) {
    const { hemi, key, rim, fill } = this, m = this.realm === 'marine';
    if (air) {
      hemi.color.setHex(0xcfe0f5); hemi.groundColor.setHex(0x3a4a3c); hemi.intensity = 1.5;
      key.color.setHex(0xffe2b8); key.intensity = 2.6; key.position.set(2.6, 2.4, 2.2);
      rim.color.setHex(0xffd9a0); rim.intensity = 3.0; rim.position.copy(this.a.uSun.value).multiplyScalar(5);
      fill.color.setHex(0xdcebff); fill.intensity = .8; fill.position.set(-2.2, 1.0, 3.4);
    } else {
      hemi.color.setHex(m ? 0x9fd4f2 : 0xb2ead9); hemi.groundColor.setHex(m ? 0x04141f : 0x0c1c14); hemi.intensity = 1.32;
      key.color.setHex(0xfff3d9); key.intensity = 2.5; key.position.set(1.7, 4.4, 2.7);
      rim.color.setHex(m ? 0x47b5e0 : 0x58cfb4); rim.intensity = 1.25; rim.position.set(-2.8, .2, -2.4);
      fill.color.setHex(m ? 0xb8e0f2 : 0xc4eee0); fill.intensity = .62; fill.position.set(.2, .4, 3.5);
    }
    this.scene.environment = air ? this.envAir : this.envWater;
    this.scene.environmentIntensity = air ? .75 : .8;
  }
  _env() { this.pm = new THREE.PMREMGenerator(this.r); }
  _buildEnv() {
    const p = PALETTE[this.realm], w = 256, h = 128, mk = (f) => {
      const d = new Float32Array(w * h * 4), c = [0, 0, 0];
      for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
        const th = (j + .5) / h * Math.PI - Math.PI / 2, ph = (i + .5) / w * 2 * Math.PI, y = Math.sin(th), x = Math.cos(th) * Math.cos(ph), z = Math.cos(th) * Math.sin(ph); f(x, y, z, c); d.set([c[0], c[1], c[2], 1], (j * w + i) * 4);
      }
      const t = new THREE.DataTexture(d, w, h, THREE.RGBAFormat, THREE.FloatType); t.mapping = THREE.EquirectangularReflectionMapping; t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true;
      const rt = this.pm.fromEquirectangular(t); t.dispose(); return rt;
    };
    const S = (a, b, x) => { x = Math.min(1, Math.max(0, (x - a) / (b - a))); return x * x * (3 - 2 * x); }, s = this.a.uSun.value;
    const old = [this.rtE0, this.rtE1];
    this.rtE0 = mk((x, y, z, c) => { const win = S(.55, .85, y) * (.7 + .6 * Math.sin(x * 17) * Math.sin(z * 19 + x * 7)); for (let k = 0; k < 3; k++) c[k] = p.deep[k] + (p.mid[k] * 1.6 - p.deep[k]) * S(-.6, .1, y) + p.shal[k] * 1.6 * S(0, .6, y) + win * [2.6, 3.4, 3.1][k]; });
    this.rtE1 = mk((x, y, z, c) => { const g = Math.pow(Math.max(0, x * s.x + y * s.y + z * s.z), 40); for (let k = 0; k < 3; k++) c[k] = y < 0 ? [.10, .15, .13][k] * (1 - .5 * -y) : [.62, .72, .82][k] * (1 - S(.05, .9, y)) + [.18, .30, .52][k] * S(.05, .9, y) + g * [9, 6.6, 4][k]; });
    this.envWater = this.rtE0.texture; this.envAir = this.rtE1.texture; old.forEach((o) => o?.dispose());
    this._medium(this.above);
  }

  // ---------- 远处：水下是无穷远的水色，水上是山湖实景 ----------
  _back() {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
    this.back = this.mesh(g, new THREE.ShaderMaterial({
      uniforms: { ...this.u, ...this.a, uAirV: { value: 0 } }, depthTest: false, depthWrite: false,
      vertexShader: 'varying vec3 vR; void main() { vec4 p = inverse(projectionMatrix) * vec4(position.xy, 1., 1.); vR = mat3(inverse(viewMatrix)) * (p.xyz / p.w); gl_Position = vec4(position.xy, 1., 1.); }',
      fragmentShader: `${WATER_GLSL}${LAKE_GLSL} varying vec3 vR; uniform float uAirV; void main() { vec3 rd = normalize(vR); gl_FragColor = vec4(uAirV > .5 ? lake(rd, 0.) : waterFar(rd), 1.); }`
    }), -50, L_UNDER, L_AIR);
    this.scene.add(this.back);
    // 用户自己的背景视频：画在最远处，和鱼一起做抗锯齿和调色。先把调色曲线反着算一遍，出来的颜色和原视频一样
    const F = this.post.final.uniforms;
    this.vid = this.mesh(this.post.geo.clone(), new THREE.ShaderMaterial({
      uniforms: { tVid: { value: null }, uFit: { value: new THREE.Vector2(1, 1) }, uExp: F.uExp, uSat: F.uSat }, depthTest: false, depthWrite: false,
      vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 1., 1.); }',
      fragmentShader: `varying vec2 vUv; uniform sampler2D tVid; uniform vec2 uFit; uniform float uExp, uSat;
        const mat3 AI = mat3(1.764741, -.147028, -.036337, -.675778, 1.160252, -.162436, -.088963, -.013224, 1.198773), BI = mat3(.643038, .059269, .005962, .311187, .931436, .063929, .045775, .009295, .930118);
        void main() {
          vec3 y = texture2D(tVid, (vUv - .5) * uFit + .5).rgb; y = BI * min(mix(y / 12.92, pow((y + .055) / 1.055, vec3(2.4)), step(.04045, y)), .93);
          vec3 k = 1. - .983729 * y, b = .0245786 - .432951 * y, c = AI * ((sqrt(b * b + 4. * k * (.000090537 + .238081 * y)) - b) / (2. * k)) * .6 / uExp;
          float l = dot(c, vec3(.2126, .7152, .0722)); gl_FragColor = vec4(l + (c - l) / uSat, 1.);
        }`
    }), -51, L_UNDER);
    this.vid.visible = false; this.scene.add(this.vid);
  }

  _floor() {
    this.floor = new THREE.Group(); this.scene.add(this.floor);
    this.bed = new THREE.Group(); this.bedMat = this.keep(new THREE.ShaderMaterial({
      uniforms: { ...this.u, tBed: { value: null }, uBlur: { value: 0 }, uK: { value: 1 }, uAmb: { value: V3(.46, .66, .56) }, uKey: { value: V3(1.55, 1.50, 1.18) } }, side: THREE.DoubleSide, alphaToCoverage: true,
      vertexShader: 'attribute float aUp; varying vec2 vUv; varying vec3 vW; varying float vUp; void main() { vUv = uv; vUp = aUp; vec4 w = modelMatrix * vec4(position, 1.); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
      fragmentShader: `${WATER_GLSL} varying vec2 vUv; varying vec3 vW; varying float vUp; uniform sampler2D tBed; uniform float uBlur, uK; uniform vec3 uAmb, uKey;
        void main() {
          vec4 t = texture2D(tBed, vUv, uBlur - .4); if (t.a < .3) discard;
          vec3 rd = vW - cameraPosition; float d = length(rd); rd /= d;
          float up = vUp, ca = caustic(vW);
          vec3 c = t.rgb * uK * (uAmb + uKey * up * mix(1., .28 + ca * .98, .68 * smoothstep(-6.5, -.5, vW.z)));
          gl_FragColor = vec4(waterFog(c, rd, d), smoothstep(.3, .7, t.a));
        }`
    }));
    this.bed.visible = false; this.floor.add(this.bed);
    // 水草
    const q = new THREE.PlaneGeometry(1, 1, 2, 16); q.translate(0, .5, 0);
    const g = new THREE.InstancedBufferGeometry(); g.index = q.index; g.setAttribute('position', q.attributes.position); g.setAttribute('uv', q.attributes.uv);
    this.pA = new THREE.InstancedBufferAttribute(new Float32Array(PLANTS * 4), 4); this.pB = new THREE.InstancedBufferAttribute(new Float32Array(PLANTS * 4), 4); g.setAttribute('iA', this.pA); g.setAttribute('iB', this.pB); g.instanceCount = 0;
    this.plantMat = new THREE.ShaderMaterial({
      uniforms: { ...this.u, tPl: { value: null } }, side: THREE.DoubleSide, alphaToCoverage: true,
      vertexShader: `attribute vec4 iA, iB; uniform float uWT; varying vec2 vUv; varying vec3 vW; varying float vH;
        void main() { float h = uv.y, s = sin(uWT * .55 + iB.y + h * 2.1) * .55 + sin(uWT * .97 + iB.y * 1.7 + h * 3.6) * .28; vH = h;
          vec3 p = vec3(position.x * .75 + (s * .15 + iB.z) * h * h, position.y * 2., cos(uWT * .43 + iB.y) * .07 * h * h) * iA.w;
          vec4 w = modelMatrix * vec4(iA.xyz + p, 1.); vW = w.xyz; vUv = vec2((iB.x + (iB.w > 0. ? uv.x : 1. - uv.x)) / 4., uv.y); gl_Position = projectionMatrix * viewMatrix * w; }`,
      fragmentShader: `${WATER_GLSL} varying vec2 vUv; varying vec3 vW; varying float vH; uniform sampler2D tPl;
        void main() { vec4 t = texture2D(tPl, vUv, -.6); t.a *= smoothstep(.0, .13, vH); if (t.a < .22) discard; vec3 rd = vW - cameraPosition; float d = length(rd); rd /= d;
          float ca = caustic(vW); vec3 c = t.rgb * vec3(1.5, 1.75, 1.35) * (.55 + .95 * vH + (ca - 1.) * .55 * vH) * mix(.45, 1., smoothstep(0., .25, vH));
          gl_FragColor = vec4(waterFog(c, rd, d), smoothstep(.22, .62, t.a)); }`
    });
    this.plants = this.mesh(g, this.plantMat, -15, L_UNDER); this.floor.add(this.plants);
  }
  // 地面高度（地图坐标）：在湖底的网格里按格子插值
  _gy(x, z) {
    for (const g of this.ground ?? []) {
      const u = (x - g.x0) / (g.x1 - g.x0), v = (z - g.z0) / (g.z1 - g.z0); if (u < 0 || u > 1 || v < 0 || v > 1) continue;
      const a = Math.min(g.nx - 1.001, u * (g.nx - 1)), b = Math.min(g.ny - 1.001, v * (g.ny - 1)), i = a | 0, j = b | 0, k = j * g.nx + i, s = a - i, t = b - j;
      return (g.y[k] * (1 - s) + g.y[k + 1] * s) * (1 - t) + (g.y[k + g.nx] * (1 - s) + g.y[k + g.nx + 1] * s) * t;
    }
    return -1.1;
  }
  groundY(x, z) { return this._gy(x + this.u.uOX.value, z); } // 画面坐标
  // 水草长满整张地图，芦苇浅滩最密、石洞那边最稀；每个钓位正中间留出大鱼进出的水路
  _placePlants() {
    const m = this.realm === 'marine', ok = this.ground && this.plantMat.uniforms.tPl.value; let s = 11, n = 0; const R = () => (s = (s * 16807) % 2147483647) / 2147483647; if (!ok) { this.plants.geometry.instanceCount = 0; return; }
    const thick = m ? [.10, .06, .08, .12] : [1, .55, .34, .62], kinds = m ? [1, 1, 0, 0] : [0, 3, 0, 2, 1, 0, 3, 1];
    for (let k = 0; k < 700 && n < PLANTS; k++) {
      const x = -8.6 + R() * 17.2, d = R(), z = -1.15 - d * d * 5.4, i = SPOT_X.reduce((b, c, j) => (Math.abs(c - x) < Math.abs(SPOT_X[b] - x) ? j : b), 0), a = R(), c = kinds[(R() * kinds.length) | 0], size = (z < -2.8 ? .72 : .50) + R() * .34, q = R(), w = R(), e = R(); if (a > thick[i] * .5 || (Math.abs(x - SPOT_X[i]) < .62 && z > -3.0)) continue;
      const t = q < .4 ? 3 : q < .7 ? 2 : 1; // 水草成丛长，不会一棵棵均匀地插着
      for (let j = 0; j < t && n < PLANTS; j++, n++) { const px = x + (j ? (R() - .5) * .5 : 0), pz = z + (j ? (R() - .5) * .4 : 0), k2 = size * (j ? .62 + R() * .3 : 1); this.pA.setXYZW(n, px, this._gy(px, pz) - .06 * k2, pz, k2); this.pB.setXYZW(n, c, w * 6.28 + j, (e - .5) * .3 + (j ? (R() - .5) * .2 : 0), R() - .5); }
    }
    this.pA.needsUpdate = this.pB.needsUpdate = true; this.plants.geometry.instanceCount = n;
  }

  // ---------- 水面 ----------
  _surface() {
    this.wav = { tMid: { value: null }, tFine: { value: null }, tRip: { value: null }, uRip: { value: this.ripC }, uAmp: { value: 1 }, uBody: { value: V3(.01, .04, .03) }, tRefl: { value: this.rtRefl.texture }, tRefr: { value: this.rtRefr.texture }, uRM: { value: new THREE.Matrix4() }, uRes: { value: new THREE.Vector2(540, 960) }, uFull: { value: 0 } };
    const WAVES = `uniform sampler2D tMid, tFine, tRip; uniform vec4 uRip; uniform float uAmp;
      vec2 dec(vec4 t) { return (t.rg * 2. - 1.) * .6; }
      vec2 waves(vec2 p, float far) {
        p.x += uOX;
        const mat2 A = mat2(.8, .6, -.6, .8), B = mat2(.36, .93, -.93, .36);
        vec2 s = dec(texture2D(tMid, p / 4. + vec2(.012, .019) * uWT)) * .60;
        s += dec(texture2D(tMid, A * p / 6.7 + vec2(-.014, .010) * uWT)) * A * .55;
        vec2 f = dec(texture2D(tFine, p / 1.2 + vec2(.034, -.025) * uWT)) + dec(texture2D(tFine, B * p / 1.75 + vec2(-.022, -.038) * uWT)) * B;
        float gust = texture2D(tMid, p * .031 + vec2(.004, .0025) * uWT).b; // 一阵阵的微风：水面有的地方平，有的地方皱
        return (s + f * .30 * far) * uAmp * mix(.30, 1.25, smoothstep(.36, .64, gust));
      }
      vec3 ripple(vec2 p) { // 斜率 + 泡沫
        vec2 q = (p - uRip.xy) / uRip.z + .5; if (any(lessThan(q, vec2(.004))) || any(greaterThan(q, vec2(.996)))) return vec3(0.);
        const float e = 1. / 256.; float k = 1. / (2. * e * uRip.z);
        return vec3((texture2D(tRip, q + vec2(e, 0.)).r - texture2D(tRip, q - vec2(e, 0.)).r) * k, (texture2D(tRip, q + vec2(0., e)).r - texture2D(tRip, q - vec2(0., e)).r) * k, texture2D(tRip, q).b) / vec3(vec2(1. + 1.5 * length(vec2(texture2D(tRip, q + vec2(e, 0.)).r - texture2D(tRip, q - vec2(e, 0.)).r, texture2D(tRip, q + vec2(0., e)).r - texture2D(tRip, q - vec2(0., e)).r)) * k), 1.);
      }`;
    const vert = 'varying vec3 vW; void main() { vec4 w = modelMatrix * vec4(position, 1.); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }';
    const mk = (frag) => new THREE.ShaderMaterial({ uniforms: { ...this.u, ...this.a, ...this.wav }, side: THREE.DoubleSide, vertexShader: vert, fragmentShader: `${WATER_GLSL}${LAKE_GLSL}${NOISE_GLSL}${WAVES} varying vec3 vW; ${frag}` });
    // 从水下仰望：大部分是全反射的暗水色，浪面偶尔漏进天光
    this.surfLow = this.mesh(new THREE.PlaneGeometry(44, 36), mk(`void main() {
        vec3 rd = vW - cameraPosition; float d = length(rd); rd /= d; vec2 s = waves(vW.xz, 1.) * 1.7 + ripple(vW.xz).xy;
        vec3 n = normalize(vec3(s.x, -1., s.y)), t = refract(rd, n, 1.333); float ci = max(dot(-rd, n), 0.), open = step(.001, dot(t, t));
        float F = open > .5 ? .02 + .98 * pow(1. - max(t.y, 0.), 5.) : 1.;
        vec3 rl = reflect(rd, n); rl.y = -abs(rl.y); vec3 c = mix(uShal * 5.5 + vec3(.9, 1.0, .85) * pow(max(dot(normalize(t + 1e-5), normalize(vec3(.36, .92, .1))), 0.), 24.) * 5., waterFar(rl) * 1.4, F);
        gl_FragColor = vec4(waterFog(c, rd, d * .8), 1.); }`), -10, L_UNDER);
    this.surfLow.rotation.x = Math.PI / 2; this.surfLow.position.set(0, WATER_Y, -9); this.scene.add(this.surfLow);
    // 从水上看：天光与山的倒影、鱼的倒影、水下折射、阳光碎金、接触处的泡沫
    this.surfTop = this.mesh(new THREE.PlaneGeometry(150, 110), mk(`uniform sampler2D tRefl, tRefr; uniform mat4 uRM; uniform vec2 uRes; uniform vec3 uBody; uniform float uFull;
      void main() {
        vec3 V = cameraPosition - vW; float d = length(V); V /= d; vec3 rp = ripple(vW.xz);
        float far = 1. / (1. + d * .10); vec2 s = waves(vW.xz, far) * (.55 + .45 * far) + rp.xy;
        vec3 N = normalize(vec3(-s.x, 1., -s.y)); float nv = clamp(dot(N, V), .015, 1.), F = .02 + .98 * pow(1. - nv, 5.); F *= mix(.80, 1., far);
        vec3 R = reflect(-V, N); R.y = abs(R.y) + .004; float sp = .012 + .05 * (1. - far) + .10 * length(s);
        vec3 sky = lake(R, 1.5) * .4 + lake(normalize(R + vec3(0., sp, 0.)), 2.5) * .35 + lake(normalize(R + vec3(0., sp * 2.4, 0.)), 3.) * .25;
        vec4 q = uRM * vec4(vW, 1.); vec2 ru = q.xy / q.w + vec2(-s.x * .22, s.y * .34) * far;
        vec4 ob = (texture2D(tRefl, ru) * 2. + texture2D(tRefl, ru + vec2(0., .006)) + texture2D(tRefl, ru - vec2(0., .006))) * .25; sky = sky * (1. - ob.a) + ob.rgb;
        vec2 su = gl_FragCoord.xy / uRes; vec4 rf = texture2D(tRefr, su + vec2(-s.x, s.y) * .075); 
        vec3 body = uBody * (.75 + .9 * smoothstep(-.1, .5, dot(s, normalize(uSun.xz)))) + uShal * .10 * pow(1. - nv, 2.);
        body = mix(body * (1. - rf.a) + rf.rgb, rf.rgb + body * .25, uFull);
        vec3 H = normalize(V + uSun); float nh = max(dot(N, H), 0.), gl = pow(nh, 1400.) * 26. + pow(nh, 180.) * .9;
        vec3 c = mix(body, sky, F) + uSunC * gl * .5;
        float fo = rp.z; if (fo > .01) { vec2 fp = vW.xz * 11. + s * .5 + vec2(.05, .03) * uWT; float web = fbm2(fp) * .62 + fbm2(fp * 2.7 + 4.) * .38, m = smoothstep(.70 - fo * .42, .92 - fo * .36, web) * smoothstep(0., .20, fo); c = mix(c, vec3(.52, .60, .63) * (.75 + .5 * web) + uSunC * .022, m * .80); }
        c = mix(c, lake(normalize(vec3(-V.x, .003, -V.z)), 1.), smoothstep(12., 52., d) * .85);
        gl_FragColor = vec4(c, 1.);
      }`), -30, L_AIR);
    this.surfTop.rotation.x = -Math.PI / 2; this.surfTop.position.set(0, WATER_Y, -44); this.scene.add(this.surfTop);
  }

  // 涟漪：真实的波动方程（256 格），鱼出水、滴水、浮漂抖动都会往里推一下
  _ripple() {
    this.ripM = this.keep(new THREE.ShaderMaterial({
      uniforms: { tS: { value: null }, uImp: { value: Array.from({ length: 10 }, () => new THREE.Vector4()) }, uFo: { value: new Float32Array(10) } }, depthTest: false, depthWrite: false, vertexShader: QUAD_VERT,
      fragmentShader: `varying vec2 vUv; uniform sampler2D tS; uniform vec4 uImp[10]; uniform float uFo[10];
        void main() { const vec2 e = vec2(1. / 256., 0.); vec4 c = texture2D(tS, vUv);
          vec4 a = texture2D(tS, vUv + e.xy) + texture2D(tS, vUv - e.xy) + texture2D(tS, vUv + e.yx) + texture2D(tS, vUv - e.yx), b = texture2D(tS, vUv + e.xx) + texture2D(tS, vUv - e.xx) + texture2D(tS, vUv + vec2(e.x, -e.x)) + texture2D(tS, vUv + vec2(-e.x, e.x));
          vec4 m = a * .2 + b * .05; float v = (c.g + (m.r - c.r) * .52) * .9925, h = (c.r + v) * .9992, f = mix(c.b, m.b, .10) * .9935;
          for (int i = 0; i < 10; i++) { vec4 p = uImp[i]; if (p.w == 0. && uFo[i] == 0.) continue; float g = exp(-dot(vUv - p.xy, vUv - p.xy) / (p.z * p.z)); v -= g * p.w; f += g * uFo[i]; }
          vec2 q = min(vUv, 1. - vUv); float ed = smoothstep(0., .10, min(q.x, q.y)); gl_FragColor = vec4(h * mix(.94, 1., ed), v * mix(.90, 1., ed), min(f, 1.) * ed, 1.); }`
    }));
  }
  // 镜头在大地图里横着走了 dx：水里的一切都往反方向挪，留在原来的地方
  shift(dx) { for (const p of [this.bub, this.drop, this.puff]) for (let i = 0; i < p.n; i++) p.A[i * 4] -= dx; this.ripC.x -= dx; for (const p of this.imp) p[0] -= dx; }
  ripple(x, z, radius, push, foam = 0) { if (this.imp.length < 60) this.imp.push([x, z, radius, push, foam]); }
  _stepRipple(dt) {
    this.ripAcc = Math.min(this.ripAcc + dt, .05);
    while (this.ripAcc >= 1 / 120) {
      this.ripAcc -= 1 / 120; const U = this.ripM.uniforms, C = this.ripC;
      for (let i = 0; i < 10; i++) { const p = this.imp.shift(); if (p) { U.uImp.value[i].set((p[0] - C.x) / C.z + .5, (p[1] - C.y) / C.z + .5, p[2] / C.z, p[3]); U.uFo.value[i] = p[4]; } else { U.uImp.value[i].set(0, 0, 1, 0); U.uFo.value[i] = 0; } }
      U.tS.value = this.rip[0].texture; this.post.draw(this.ripM, this.rip[1]); this.rip.reverse();
    }
    this.wav.tRip.value = this.rip[0].texture;
  }
  _clearRipple(x, z) { this.ripC.x = x; this.ripC.y = z; this.imp.length = 0; for (const t of this.rip) { this.r.setRenderTarget(t); this.r.setClearColor(0, 0); this.r.clear(); } this.r.setRenderTarget(null); }

  // ---------- 气泡、水滴、水雾 ----------
  _pools() {
    const VS = 'attribute vec4 iA, iB; varying vec2 vUv; varying vec4 vB; varying vec3 vW;';
    this.bub = new Pool(170, new THREE.ShaderMaterial({
      uniforms: { ...this.u, tB: { value: null } }, transparent: true, depthWrite: false,
      vertexShader: `${VS} uniform float uWT; void main() { vUv = uv; vB = iB; vW = iA.xyz; float w = sin(uWT * 9. + iB.x * 40.) * .10 * smoothstep(.010, .03, iA.w); vec4 c = viewMatrix * vec4(iA.xyz, 1.); c.xy += position.xy * iA.w * vec2(1. + w, 1. - w); gl_Position = projectionMatrix * c; }`,
      fragmentShader: `${WATER_GLSL} varying vec2 vUv; varying vec4 vB; varying vec3 vW; uniform sampler2D tB; void main() { vec4 t = texture2D(tB, vUv); vec3 rd = vW - cameraPosition; float d = length(rd); rd /= d; float a = t.a * vB.y; if (a < .01) discard; vec3 c = t.rgb * (uShal * 2.6 + .75) + waterFar(vec3(0., .5, 0.)) * .35; gl_FragColor = vec4(waterFog(c, rd, d), a); }`
    }), 6, [L_UNDER]);
    this.drop = new Pool(720, new THREE.ShaderMaterial({
      uniforms: { ...this.u, ...this.a }, transparent: true, depthWrite: false,
      vertexShader: `${VS} varying vec2 vN; varying float vK; void main() { vUv = uv * 2. - 1.; vB = iB; vW = iA.xyz; vec4 c = viewMatrix * vec4(iA.xyz, 1.); vec2 v = mat3(viewMatrix)[0].xy * iB.x + mat3(viewMatrix)[1].xy * iB.y + mat3(viewMatrix)[2].xy * iB.z; float s = length(v); vec2 dir = s > .02 ? v / s : vec2(0., 1.); vK = iA.w * 2. / (iA.w * 2. + s * .013); vN = dir * vUv.y * vK + vec2(dir.y, -dir.x) * vUv.x; c.xy += dir * position.y * (iA.w * 2. + s * .013) + vec2(dir.y, -dir.x) * position.x * iA.w * 2.; gl_Position = projectionMatrix * c; }`,
      fragmentShader: `${WATER_GLSL}${LAKE_GLSL} varying vec2 vUv, vN; varying float vK; varying vec4 vB; varying vec3 vW; void main() { float r = dot(vUv, vUv); if (r > 1. || vB.w <= 0.) discard; vec3 n = vec3(vN, sqrt(1. - r)), rd = normalize(vW - cameraPosition);
        vec3 c = lake(normalize(rd + vec3(-n.x * .55, -n.y * .75 + .12, 0.)), 3.) * (.62 + .38 * n.z); float f = pow(1. - n.z, 3.); c = mix(c, lake(normalize(vec3(n.x, abs(n.y) + .25, -.6)), 4.) * 1.1, f * .7) + uSunC * (pow(max(dot(n, normalize(vec3(.62, .55, .45))), 0.), 48.) * .9 + pow(max(dot(n, normalize(vec3(-.45, -.62, .5))), 0.), 14.) * .10);
        gl_FragColor = vec4(c, vB.w * smoothstep(1., .72, r) * mix(.62, 1., f) * clamp(vK * 1.6, .3, 1.)); }` // 落得越快，拖影越淡
    }), 8, [L_AIR, L_MIRROR]);
    this.puff = new Pool(90, new THREE.ShaderMaterial({
      uniforms: { ...this.u }, transparent: true, depthWrite: false,
      vertexShader: `${VS} attribute vec4 iC; void main() { vUv = uv * 2. - 1.; vB = iB; vW = iA.xyz; vec4 c = viewMatrix * vec4(iA.xyz, 1.); c.xy += position.xy * iA.w; gl_Position = projectionMatrix * c; }`,
      fragmentShader: `${WATER_GLSL}${NOISE_GLSL} varying vec2 vUv; varying vec4 vB; varying vec3 vW; void main() { float r = length(vUv), sd = floor(vB.w * .1) * 1.7; float n = fbm2(vUv * 1.9 + sd + uWT * .05), a = smoothstep(1., .15, r + (n - .5) * .95) * fract(vB.w * .1) * 1.0; if (a < .004) discard; vec3 c = vB.rgb; vec3 rd = vW - cameraPosition; float d = length(rd); if (cameraPosition.y < WY) c = waterFog(c, rd / d, d); gl_FragColor = vec4(c, a); }`
    }), 7, [L_UNDER, L_AIR]);
    [this.bub, this.drop, this.puff].forEach((p) => this.scene.add(p.mesh));
    this.vents = SPOT_X.flatMap((x, i) => [[-.95, -1.0], [.82, -1.6], [.18, -2.4]].map(([dx, z], j) => ({ x: x + dx, z, t: 1 + j * 2 + i * .7, n: 0 })));
  }
  // 水里的坐标 → 画面里的真实位置：从岸上看时，水下的一切按折射后的视深压浅、整体后移
  at(p) { const g = this.stage.pond, q = this._at ??= V3(0, 0, 0); return q.set(p.x, p.y < WATER_Y ? WATER_Y - (WATER_Y - p.y) * g.scale.y : p.y, p.z + g.position.z); }
  bubbles(p, n, spread = .1, size = .02, up = 0) { p = this.at(p); for (let i = 0; i < n; i++) { const s = size * rnd(.35, 1.5); this.bub.add(p.x + rnd(-spread, spread), p.y + rnd(-spread, spread) * .7, p.z + rnd(-spread, spread) * .7, s, rnd(-.12, .12), .16 + Math.sqrt(s) * 1.35 * rnd(.8, 1.2) + up, rnd(-.08, .08), rnd(3, 7)); } }
  drops(x, y, z, n, o = {}) { for (let i = 0; i < n; i++) { const th = Math.random() * 6.283, out = (o.out ?? .6) * Math.sqrt(Math.random()), r = o.r ?? .05; this.drop.add(x + Math.cos(th) * r, y + rnd(0, o.h ?? .02), z + Math.sin(th) * r, (o.size ?? .006) * (.35 + 1.5 * Math.pow(Math.random(), 2.4)) + .0009, Math.cos(th) * out + (o.vx ?? 0), rnd(o.v0 ?? .5, o.v1 ?? 3), Math.sin(th) * out, 3); } }
  puffs(x, y, z, n, o) { for (let i = 0; i < n; i++) { const k = this.puff.add(x + rnd(-1, 1) * o.r, y + rnd(-.5, 1) * o.r, z + rnd(-1, 1) * o.r, o.size * rnd(.7, 1.3), rnd(-1, 1) * (o.v ?? .1), rnd(.2, 1) * (o.up ?? .1), rnd(-1, 1) * (o.v ?? .1), o.life * rnd(.7, 1.2)); this.puff.B.set([...o.color, (i + this.puff.next) * 10], k * 4); this.puffA ??= new Float32Array(this.puff.n); this.puffA[k] = o.alpha; } }
  _stepPools(dt) {
    const { bub, drop, puff } = this, air = this.above;
    for (const v of this.vents) { v.t -= dt; if (v.t < 0) { if (v.n <= 0) v.n = 3 + (Math.random() * 9 | 0); v.n--; v.t = v.n > 0 ? rnd(.09, .24) : rnd(4, 11); const x = v.x - this.u.uOX.value; if (!air && Math.abs(x) < 2) this.bub.add(x + rnd(-.02, .02), this._gy(v.x, v.z) + .03, v.z, rnd(.009, .034), 0, rnd(.24, .40), 0, 12); } }
    for (let i = 0; i < bub.n; i++) {
      const k = i * 6, a = i * 4, s = bub.s; if (s[k + 3] <= 0) { bub.A[a + 3] = 0; continue; }
      s[k + 3] -= dt; const q = s[k + 5], z = bub.A[a + 3], w = 5 + q * 5; s[k] *= 1 - dt * 1.6; s[k + 2] *= 1 - dt * 1.6;
      bub.A[a] += (s[k] + Math.cos(this.time * w + q * 60) * .055 * Math.min(1, z * 45)) * dt; bub.A[a + 1] += s[k + 1] * dt; bub.A[a + 2] += (s[k + 2] + Math.sin(this.time * w * .9 + q * 30) * .04) * dt; bub.A[a + 3] = z * (1 + dt * .05);
      if (bub.A[a + 1] > WATER_Y - .02) s[k + 3] = 0;
      bub.B[a] = q; bub.B[a + 1] = Math.min(1, (s[k + 4] - s[k + 3]) * 8, s[k + 3] * 2);
    }
    for (let i = 0; i < drop.n; i++) {
      const k = i * 6, a = i * 4, s = drop.s; if (s[k + 3] <= 0) { drop.B[a + 3] = 0; continue; }
      s[k + 3] -= dt; s[k + 1] -= 9.2 * dt; const dr = 1 - dt * (.25 + .0022 / drop.A[a + 3]); s[k] *= dr; s[k + 1] *= dr; s[k + 2] *= dr;
      drop.A[a] += s[k] * dt; drop.A[a + 1] += s[k + 1] * dt; drop.A[a + 2] += s[k + 2] * dt;
      if (drop.A[a + 1] < WATER_Y) { const z = drop.A[a + 3]; if (z > .0045) this.ripple(drop.A[a], drop.A[a + 2], .026, .004 + z * .5, .01); s[k + 3] = 0; }
      drop.B[a] = s[k]; drop.B[a + 1] = s[k + 1]; drop.B[a + 2] = s[k + 2]; drop.B[a + 3] = Math.min(1, s[k + 3] * 3) * (drop.A[a + 1] < WATER_Y ? 0 : 1);
    }
    for (let i = 0; i < puff.n; i++) {
      const k = i * 6, a = i * 4, s = puff.s; if (s[k + 3] <= 0) { puff.A[a + 3] = 0; continue; }
      s[k + 3] -= dt; const f = s[k + 3] / s[k + 4], dr = 1 - dt * 1.3; s[k] *= dr; s[k + 1] *= dr; s[k + 2] *= dr; puff.A[a] += s[k] * dt; puff.A[a + 1] += s[k + 1] * dt; puff.A[a + 2] += s[k + 2] * dt; puff.A[a + 3] *= 1 + dt * .55 * f;
      const al = Math.min(.95, this.puffA[i] * Math.min(1, (1 - f) * 7) * f), id = Math.floor(puff.B[a + 3] * .1); puff.B[a + 3] = (id + Math.max(al, .0001)) * 10;
    }
    bub.flush(); drop.flush(); puff.flush();
  }

  // ---------- 出水水花：流体模拟渲染出的 40 帧，前后各一层把鱼夹在中间 ----------
  _splash() {
    const mk = (u, flip, order) => {
      const g = new THREE.PlaneGeometry(1.64, 1.0933); g.translate(0, .4467, 0);
      const m = this.mesh(g, new THREE.ShaderMaterial({
        uniforms: u, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
        vertexShader: `varying vec2 vUv; void main() { vUv = ${flip ? 'vec2(1. - uv.x, uv.y)' : 'uv'}; vec3 c = modelMatrix[3].xyz, f = cameraPosition - c; f.y = 0.; f = normalize(f); vec3 r = normalize(cross(vec3(0., 1., 0.), f)); float k = length(modelMatrix[0].xyz); vec3 p = c + (r * position.x + vec3(0., 1., 0.) * position.y) * k; gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.); }`,
        fragmentShader: `${LAKE_GLSL} varying vec2 vUv; uniform sampler2D tS; uniform float uF, uGain; vec4 fr(float f) { vec4 t = texture2D(tS, vec2((mod(f, 8.) + clamp(vUv.x, .004, .996)) / 8., 1. - (floor(f / 8.) + 1. - clamp(vUv.y, .004, .996)) / 5.)); return vec4(t.rgb * t.a, t.a); }
          void main() { if (uF < 0. || uF > 39.) discard; float f = floor(uF); vec4 c = mix(fr(f), fr(min(f + 1., 39.)), smoothstep(0., 1., uF - f)); float fade = smoothstep(39., 31., uF); gl_FragColor = vec4(c.rgb * uGain * uTint, c.a) * fade; }`
      }), order, L_AIR, L_MIRROR);
      m.visible = false; this.scene.add(m); return m;
    };
    this.sp = [0, 1].map(() => { const u = { ...this.a, tS: { value: null }, uF: { value: -1 }, uGain: { value: 1.35 } }; return { u, a: mk(u, false, 9), b: mk(u, true, 1), t: -1 }; }); // 两组：两条鱼同时出水互不打断
  }
  breach(x, z, len) {
    const k = THREE.MathUtils.clamp(.36 + len * .52, .50, 1.12);
    const s = this.sp.find((v) => v.t < 0) ?? this.sp.reduce((a, b) => (a.t > b.t ? a : b));
    s.t = 0; s.a.position.set(x, WATER_Y, z + .10 * k); s.a.scale.setScalar(k * .80); s.b.position.set(x + .03, WATER_Y, z - .16 * k); s.b.scale.setScalar(k * 1.12);
    this.ripple(x, z, .09 + len * .07, .020, .85); this.ripple(x + .04, z - .05, .17 + len * .09, -.007, .4);
    this.drops(x, WATER_Y + .02, z, 190, { out: 1.5 * k, v0: .6, v1: 3.7 * Math.sqrt(k), r: .16 * k, size: .0052 }); this.drops(x, WATER_Y + .05, z, 260, { out: .95 * k, v0: 1.0, v1: 4.3 * Math.sqrt(k), r: .12 * k, size: .0019, h: .2 });
    this.puffs(x, WATER_Y + .12 * k, z, 12, { r: .18 * k, size: .36 * k, v: .8, up: 1.1, life: .8, color: [.70, .77, .82], alpha: .09 });
  }

  // ---------- 水中悬浮颗粒 ----------
  _snow() {
    const n = 340, p = new Float32Array(n * 3), q = new Float32Array(n * 2), g = new THREE.BufferGeometry();
    for (let i = 0; i < n; i++) { p.set([rnd(-2.6, 2.6), rnd(-1.5, 1.9), rnd(-4.6, 2.95)], i * 3); q.set([Math.random(), Math.random()], i * 2); }
    g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('aQ', new THREE.BufferAttribute(q, 2));
    this.snow = this.mesh(g, new THREE.ShaderMaterial({
      uniforms: { ...this.u, uPx: { value: 960 }, uFoc: { value: 2.9 } }, ...GLOW,
      vertexShader: `attribute vec2 aQ; uniform float uWT, uOX, uPx, uFoc; varying float vA; varying vec2 vQ; void main() { vec3 p = position; float t = uWT * (.012 + .02 * aQ.x); p.y = mod(p.y - t + 1.5, 3.4) - 1.5; p.x = mod(p.x - uOX + 2.6, 5.2) - 2.6; p.x += sin(uWT * .21 + aQ.y * 40.) * .09; p.z += cos(uWT * .17 + aQ.x * 50.) * .07; vec4 v = viewMatrix * vec4(p, 1.); float d = -v.z, base = mix(.0028, .0085, aQ.y * aQ.y) / d, coc = abs(1. / d - 1. / uFoc) * .030, s = base + coc; vA = d < .12 ? 0. : min(1., base * base / (s * s) * 2.2) * exp(-d * .24) * (.35 + .65 * aQ.x); vQ = aQ; gl_PointSize = max(1.5, s * uPx * 1.3); gl_Position = projectionMatrix * v; }`,
      fragmentShader: `uniform vec3 uShal; varying float vA; varying vec2 vQ; void main() { vec2 p = gl_PointCoord * 2. - 1.; float r = length(p); if (r > 1.) discard; gl_FragColor = vec4((uShal * 1.6 + vec3(.10, .11, .08)) * vA * smoothstep(1., .55, r), 1.); }`
    }), 5, L_UNDER);
    this.snow = Object.assign(new THREE.Points(g, this.snow.material), { renderOrder: 5, frustumCulled: false });
    this.scene.add(this.snow);
  }

  // ---------- 给鱼、钩、虾、蚯蚓加上水的影响 ----------
  adopt(root) {
    root.traverse((o) => {
      if (!o.isMesh) return;
      for (const m of Array.isArray(o.material) ? o.material : [o.material]) {
        if (!m?.isMeshStandardMaterial || this.patched.has(m)) continue;
        this.patched.add(m); m.fog = false; if (m.alphaTest > 0) m.alphaToCoverage = true; // 鱼鳍、尾巴的镂空边缘也做抗锯齿
        const before = m.onBeforeCompile, key = m.customProgramCacheKey?.() ?? '';
        m.onBeforeCompile = (sh, r) => {
          before?.call(m, sh, r); Object.assign(sh.uniforms, this.u, this.wet); const fish = key === FISH_KEY; if (fish) sh.fragmentShader = fishSkin(sh.fragmentShader); // 鳞片、鳍、眼睛
          sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWw;').replace('#include <project_vertex>', '#include <project_vertex>\n{ vec4 ww = vec4(transformed, 1.);\n#ifdef USE_INSTANCING\nww = instanceMatrix * ww;\n#endif\nvWw = (modelMatrix * ww).xyz; }');
          sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vWw; uniform vec3 uSunA; uniform float uWetK;\n${WATER_GLSL}`)
            .replace('#include <opaque_fragment>', `{ vec3 nW = inverseTransformDirection(normal, viewMatrix), vV = normalize(vWw - cameraPosition);
              ${fish ? FISH_LIGHT : ''}
              if (vWw.y < WY) { float upK = smoothstep(-.30, .75, nW.y); outgoingLight += (reflectedLight.directDiffuse * 1.25 + reflectedLight.directSpecular) * (caustic(vWw) - 1.) * upK * uCaus.w; }
              else { vec3 rr = reflect(vV, nW); float nv = max(dot(-vV, nW), 0.), fr = .022 + .85 * pow(1. - nv, 4.), lum = dot(diffuseColor.rgb, vec3(.33)); vec3 sk = mix(vec3(.05, .08, .06), vec3(.50, .62, .78), smoothstep(-.12, .55, rr.y));
                outgoingLight += (sk * fr + vec3(6., 4.7, 3.2) * (pow(max(dot(rr, uSunA), 0.), 120.) * .55 + pow(max(dot(rr, normalize(vec3(.55, .62, .56))), 0.), 70.) * .22)) * uWetK * (.45 + lum * 1.5); } }
              #include <opaque_fragment>`)
            .replace('#include <fog_fragment>', `{ vec3 vv = vWw - cameraPosition; float dd = length(vv), dw = dd; if (cameraPosition.y > WY) dw = vWw.y < WY ? dd * (WY - vWw.y) / (cameraPosition.y - vWw.y) * 1.8 : 0.; if (dw > 0.) gl_FragColor.rgb = waterFog(gl_FragColor.rgb, vv / dd, dw); }`);
        };
        m.customProgramCacheKey = () => `${key}|water`; m.needsUpdate = true;
      }
    });
    return root;
  }
  setAir(obj, actor, on) { obj.traverse((o) => { o.layers.set(L_UNDER); if (on) { o.layers.enable(L_AIR); o.layers.enable(L_MIRROR); } }); actor?.mesh?.air?.(on ? 1 : 0); }

  // ---------- 每帧 ----------
  update(dt, rawDt, blur = 0) {
    this.time += dt; const u = this.u, c = this.cam; u.uWT.value = this.time % 4000;
    const f = (this.time * 6) % 24; u.uCaus.value.x = Math.floor(f); u.uCaus.value.y = (Math.floor(f) + 1) % 24; u.uCaus.value.z = f % 1;
    const up = c.position.y > WATER_Y;
    if (up !== this.above) { this.above = up; this.lens = this.cut ? .7 : 1; this.lensV = this.cut ? 2.4 : up ? 1.9 : 1.5; this._medium(up); if (up) this._clearRipple(this.focusX ?? 0, .5); else this.bubbles({ x: c.position.x, y: WATER_Y - .5, z: c.position.z - 1.3 }, 26, .55, .022); }
    this.lens = Math.max(0, this.lens - rawDt * this.lensV); // 硬切时水膜一抹而过，不挡住鱼
    this.bedMat.uniforms.uBlur.value += (blur - this.bedMat.uniforms.uBlur.value) * Math.min(1, dt * 3);
    // 大地图是真的一整片，镜头在里面走，它不动；只有升到水面上往下看时，湖底才抬高一些（水把深度压浅了）
    const lift = THREE.MathUtils.smoothstep(c.position.y, WATER_Y - .5, WATER_Y + .15); u.uOX.value = this.stage.ox;
    this.floor.position.set(-this.stage.ox, lift * Math.min(1.75, Math.max(-.2, (c.position.y - .02) * .75)), lift * (c.position.z - 3.35) * .62);
    for (const s of this.sp) { if (s.t < 0) continue; s.t += dt * 50; s.u.uF.value = s.t; const on = s.t < 39; s.a.visible = s.b.visible = on && Boolean(s.u.tS.value); if (!on) s.t = -1; }
    this._stepPools(dt);
    if (up) this._stepRipple(dt);
  }

  resize(w, h) {
    this.post.resize(w, h); this.wav.uRes.value.set(w, h); this.snow.material.uniforms.uPx.value = h / (2 * Math.tan(THREE.MathUtils.degToRad(this.cam.fov / 2)));
    this.rtRefl.setSize(w >> 1, h >> 1); this.rtRefr.setSize(w >> 1, h >> 1);
  }

  setVideoMode(on, el) {
    if (on && el && this.vidEl !== el) { this.vidEl = el; this.vidTex?.dispose(); this.vidTex = new THREE.VideoTexture(el); this.vidTex.colorSpace = THREE.NoColorSpace; this.vid.material.uniforms.tVid.value = this.vidTex; }
    this.videoMode = Boolean(on && this.vidEl);
  }

  render() {
    const { r, scene, cam: c, post } = this, F = post.final.uniforms; r.info.reset(); r.setClearColor(0, 0);
    c.updateMatrixWorld(); const up = this.above, full = Boolean(this.fullView), vid = this.videoMode && !up && this.vidEl.readyState > 1, env = [this.back, this.bed, this.plants, this.surfLow];
    this.back.material.uniforms.uAirV.value = up ? 1 : 0; this.clip.normal.set(0, 1, 0); this.clip.constant = 1e5; this.clipK.value = 0;
    F.uLens.value = this.lens; F.uExp.value = up ? 1.02 : 1.22; F.uSat.value = up ? 1.16 : 1.08; F.uBloom.value = up ? .30 : vid ? .12 : .55; F.uVig.value = up ? .26 : vid ? 0 : .42; F.uLow.value = vid ? -8 : 0;
    F.uMood.value = this.mood ?? 0; F.uBeat.value = this.beat ?? 0; if (this.focus) F.uFocus.value.set(this.focus.x, this.focus.y);
    if (vid) { // 用户自己的背景视频：湖底、水草、水面都让位，只留鱼、钩和气泡；视频按「铺满」裁切
      const a = this.vidEl.videoWidth / this.vidEl.videoHeight / (post.main.width / post.main.height); this.vid.material.uniforms.uFit.value.set(Math.min(1, 1 / a), Math.min(1, a));
      env.forEach((m) => { m.userData.v = m.visible; m.visible = false; }); this.vid.visible = true;
    }
    if (up) {
      const v = this.vcam, e = c.matrixWorld.elements; v.projectionMatrix.copy(c.projectionMatrix); v.projectionMatrixInverse.copy(c.projectionMatrixInverse);
      v.position.set(c.position.x, 2 * WATER_Y - c.position.y, c.position.z); v.up.set(e[4], -e[5], e[6]); v.lookAt(v.position.x - e[8], v.position.y + e[9], v.position.z - e[10]); v.updateMatrixWorld();
      this.wav.uRM.value.set(.5, 0, 0, .5, 0, .5, 0, .5, 0, 0, .5, .5, 0, 0, 0, 1).multiply(v.projectionMatrix).multiply(v.matrixWorldInverse);
      this.clip.constant = -WATER_Y + .004; this.clipK.value = 1; r.setRenderTarget(this.rtRefl); r.render(scene, v);
      this.clip.normal.set(0, -1, 0); this.clip.constant = WATER_Y + .012; this.clipK.value = -1; this.wav.uFull.value = full ? 1 : 0; r.setRenderTarget(this.rtRefr);
      const s = this.surfLow.visible; this.surfLow.visible = false; this.surfTop.visible = false; this.back.visible = full; this.back.material.uniforms.uAirV.value = 0; c.layers.set(full ? L_UNDER : L_MIRROR); r.render(scene, c);
      this.surfLow.visible = s; this.surfTop.visible = true; this.back.visible = true; this.back.material.uniforms.uAirV.value = 1; this.clip.normal.set(0, 1, 0); this.clip.constant = 1e5; this.clipK.value = 0;
    }
    c.layers.set(up ? L_AIR : L_UNDER); r.setRenderTarget(post.main); r.render(scene, c); c.layers.set(L_UNDER);
    if (vid) { env.forEach((m) => { m.visible = m.userData.v; }); this.vid.visible = false; }
    post.finish(c, up || vid || this.quality < 1 ? 0 : this.shaftK); r.setRenderTarget(null);
  }

  dispose() {
    this.disposed = true; this.vidTex?.dispose(); this.trash.forEach((x) => x.dispose()); [this.bub, this.drop, this.puff].forEach((p) => p.dispose()); [this.rtRefl, this.rtRefr, ...this.rip, this.rtE0, this.rtE1].forEach((t) => t?.dispose()); this.pm.dispose(); this.post.dispose();
  }
}
