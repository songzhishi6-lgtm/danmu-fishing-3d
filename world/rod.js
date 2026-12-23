// 钓手视角里的鱼竿：弯多少看线上有多紧。每帧从握把开始一节节往外推，长度不变，只有方向慢慢弯向鱼那边
import * as THREE from 'three';
import { L_AIR, L_MIRROR } from './water-world.js?v=31';

const N = 32, R = 8, LEN = 1.62;

export class Rod {
  constructor(stage) {
    const c = document.createElement('canvas'), H = 1024; c.width = 4; c.height = H; const x = c.getContext('2d');
    const band = (v, h, col) => { x.fillStyle = col; x.fillRect(0, H * (1 - v) - h / 2, 4, h); };
    const g = x.createLinearGradient(0, H, 0, 0); g.addColorStop(0, '#0e1714'); g.addColorStop(.5, '#1b2b25'); g.addColorStop(.9, '#22352d'); g.addColorStop(1, '#e9e0c8'); x.fillStyle = g; x.fillRect(0, 0, 4, H);
    [.10, .24, .37, .49, .60, .70, .79, .87].forEach((v, i) => { band(v, 15 - i, '#c9973a'); band(v, 9 - i * .6, '#a3271b'); }); // 每个导眼处的缠线
    this.tex = new THREE.CanvasTexture(c); this.tex.colorSpace = THREE.SRGBColorSpace;
    const n = (N + 1) * R, geo = this.geo = new THREE.BufferGeometry(), uv = new Float32Array(n * 2), idx = [];
    for (let i = 0; i <= N; i++) for (let j = 0; j < R; j++) { uv.set([.5, i / N], (i * R + j) * 2); if (i < N) { const a = i * R + j, b = i * R + (j + 1) % R; idx.push(a, b, a + R, b, b + R, a + R); } }
    this.P = new THREE.BufferAttribute(new Float32Array(n * 3), 3).setUsage(THREE.DynamicDrawUsage); this.Q = new THREE.BufferAttribute(new Float32Array(n * 3), 3).setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute('position', this.P); geo.setAttribute('normal', this.Q); geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); geo.setIndex(idx);
    this.mat = new THREE.MeshStandardMaterial({ map: this.tex, roughness: .26, metalness: .12 });
    this.mesh = stage.world.adopt(new THREE.Mesh(geo, this.mat)); this.mesh.frustumCulled = false; this.mesh.visible = false;
    this.mesh.layers.set(L_AIR); this.mesh.layers.enable(L_MIRROR); stage.scene.add(this.mesh);
    this.tip = new THREE.Vector3(); this._d = new THREE.Vector3(); this._a = new THREE.Vector3(); this._b = new THREE.Vector3(); this._p = new THREE.Vector3(); this._x = new THREE.Vector3(1, 0, 0);
  }

  // butt 握把位置，rest 不受力时的朝向，load 线拉的方向，bend 弯曲程度 0~1
  pose(butt, rest, load, bend) {
    const { _d: d, _a: a, _b: b, _p: p } = this, P = this.P.array, Q = this.Q.array; p.copy(butt);
    for (let i = 0; i <= N; i++) {
      const s = i / N, w = Math.min(.96, bend * (.10 * s + .95 * s ** 2.1)), r = .0125 * (1 - s) ** .85 + .0016;
      d.copy(rest).multiplyScalar(1 - w).addScaledVector(load, w).normalize(); a.crossVectors(d, this._x).normalize(); b.crossVectors(d, a);
      for (let j = 0; j < R; j++) { const t = j / R * 6.2832, k = (i * R + j) * 3, u = Math.cos(t), v = Math.sin(t), nx = a.x * u + b.x * v, ny = a.y * u + b.y * v, nz = a.z * u + b.z * v; Q[k] = nx; Q[k + 1] = ny; Q[k + 2] = nz; P[k] = p.x + nx * r; P[k + 1] = p.y + ny * r; P[k + 2] = p.z + nz * r; }
      if (i < N) p.addScaledVector(d, LEN / N);
    }
    this.tip.copy(p); this.P.needsUpdate = this.Q.needsUpdate = true;
  }
  dispose() { this.mesh.removeFromParent(); this.geo.dispose(); this.mat.dispose(); this.tex.dispose(); }
}
