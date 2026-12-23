// 高动态范围渲染 + 光束 + 泛光 + 电影曲线合成
import * as THREE from 'three';
import { WATER_GLSL, NOISE_GLSL, QUAD_VERT } from './glsl.js?v=31';

export class Post {
  constructor(renderer, uni) {
    this.r = renderer;
    this.scene = new THREE.Scene();
    this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.geo = new THREE.BufferGeometry();
    this.geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
    this.geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array([0, 0, 2, 0, 0, 2]), 2));
    this.tri = new THREE.Mesh(this.geo);
    this.tri.frustumCulled = false;
    this.scene.add(this.tri);
    const pass = (uniforms, frag, extra = {}) => new THREE.ShaderMaterial({ uniforms, vertexShader: QUAD_VERT, fragmentShader: frag, depthTest: false, depthWrite: false, ...extra });

    this.shaft = pass({
      ...uni, tDepth: { value: null }, uInv: { value: new THREE.Matrix4() }, uCam: { value: new THREE.Vector3() }
    }, `${WATER_GLSL}
      varying vec2 vUv; uniform sampler2D tDepth; uniform mat4 uInv; uniform vec3 uCam;
      float cell(vec2 uv, float f) { vec2 p = fract(uv) * .97 + .015; float v = textureLod(tCaus, vec2((mod(f, 6.) + p.x) / 6., 1. - (floor(f / 6.) + 1. - p.y) / 4.), 2.6).r; return v * v * 6.; }
      void main() {
        vec4 w = uInv * vec4(vUv * 2. - 1., texture2D(tDepth, vUv).r * 2. - 1., 1.);
        vec3 rd = w.xyz / w.w - uCam; float L = min(length(rd), 8.); rd = normalize(rd);
        float j = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))), acc = 0.;
        for (int i = 0; i < 16; i++) {
          float t = (float(i) + j) / 16. * L; vec3 q = uCam + rd * t;
          vec2 u = (q.xz + uSunW.xz / uSunW.y * (WY - q.y)) / 4.2;
          float v = mix(cell(u, uCaus.x), cell(u, uCaus.y), uCaus.z);
          acc += max(v - .62, 0.) * exp(-t * .22 - (WY - q.y) * .42);
        }
        gl_FragColor = vec4(acc * L / 16., 0., 0., 1.);
      }`);

    this.soft = pass({ tIn: { value: null }, uPx: { value: new THREE.Vector2() } }, `
      varying vec2 vUv; uniform sampler2D tIn; uniform vec2 uPx;
      void main() { float a = 0., w = 0.; for (int i = -3; i <= 3; i++) for (int j = -3; j <= 3; j++) { float k = exp(-float(i * i + j * j) * .16); a += texture2D(tIn, vUv + vec2(i, j) * uPx).r * k; w += k; } gl_FragColor = vec4(a / w, 0., 0., 1.); }`);
    this.down = pass({ tIn: { value: null }, uPx: { value: new THREE.Vector2() }, uTh: { value: 0 } }, `
      varying vec2 vUv; uniform sampler2D tIn; uniform vec2 uPx; uniform float uTh;
      vec3 g(vec2 o) { vec3 c = min(texture2D(tIn, vUv + o * uPx).rgb, vec3(24.)); if (uTh > 0.) { float l = mix(dot(c, vec3(.2126, .7152, .0722)), max(c.r, max(c.g, c.b)), .5); c *= smoothstep(uTh, uTh * 2.2, l) / (1. + l * .12); } return c; }
      void main() { gl_FragColor = vec4((g(vec2(0.)) * 4. + g(vec2(-1.)) + g(vec2(1.)) + g(vec2(1., -1.)) + g(vec2(-1., 1.))) / 8., 1.); }`);
    this.up = pass({ tIn: { value: null }, uPx: { value: new THREE.Vector2() } }, `
      varying vec2 vUv; uniform sampler2D tIn; uniform vec2 uPx;
      void main() { vec3 c = vec3(0.); for (int i = -1; i <= 1; i++) for (int j = -1; j <= 1; j++) c += texture2D(tIn, vUv + vec2(i, j) * uPx).rgb * (i == 0 ? 2. : 1.) * (j == 0 ? 2. : 1.); gl_FragColor = vec4(c / 16., 1.); }`,
      { blending: THREE.AdditiveBlending, transparent: true });

    this.final = pass({
      tMain: { value: null }, tBloom: { value: null }, tShaft: { value: null }, tFine: { value: null }, uWT: uni.uWT,
      uExp: { value: 1.18 }, uBloom: { value: 0.5 }, uShaft: { value: 0 }, uShaftC: { value: new THREE.Color(0.5, 0.95, 0.85) }, uLens: { value: 0 }, uVig: { value: 0.34 }, uSat: { value: 1.06 }, uLow: { value: 0 },
      uMood: { value: 0 }, uBeat: { value: 0 }, uFocus: { value: new THREE.Vector2(0.5, 0.5) }
    }, `${NOISE_GLSL}
      varying vec2 vUv; uniform sampler2D tMain, tBloom, tShaft, tFine; uniform float uWT, uExp, uBloom, uShaft, uLens, uVig, uSat, uLow, uMood, uBeat; uniform vec3 uShaftC; uniform vec2 uFocus;
      vec3 aces(vec3 c) {
        const mat3 A = mat3(.59719, .07600, .02840, .35458, .90834, .13383, .04823, .01566, .83777), B = mat3(1.60475, -.10208, -.00327, -.53108, 1.10813, -.07276, -.07367, -.00605, 1.07602);
        c = A * (c / .6); c = (c * (c + .0245786) - .000090537) / (c * (.983729 * c + .4329510) + .238081); return clamp(B * c, 0., 1.);
      }
      void main() {
        vec2 uv = vUv; float wet = 0.;
        if (uLens > .002) { // 镜头刚穿过水面：一层水膜从玻璃上流下去
          vec2 a = texture2D(tFine, uv * vec2(.42, .50) + vec2(.0, uWT * .33)).rg - .5, b = texture2D(tFine, uv * vec2(.9, .55) + vec2(.3, uWT * .55)).rg - .5;
          float edge = smoothstep(-.25, .35, uLens * 1.35 - (1. - uv.y) - .25 * vn(vec2(uv.x * 7., 1.)));
          wet = edge * min(uLens * 1.6, 1.); uv += (a * 1.0 + b * .5) * .17 * wet;
        }
        vec3 c = texture2D(tMain, clamp(uv, .002, .998)).rgb;
        if (wet > 0.) c = mix(c, texture2D(tMain, clamp(uv + .006, .002, .998)).rgb, .5 * wet);
        c += uShaftC * texture2D(tShaft, uv).r * uShaft;
        c += texture2D(tBloom, uv).rgb * uBloom;
        vec2 q = (vUv - vec2(.5, .53)) * vec2(.92, 1.08); c *= 1. - uVig * smoothstep(.10, .62, dot(q, q) * 1.7);
        float l = dot(c, vec3(.2126, .7152, .0722)); c = max(mix(vec3(l), c, uSat), uLow);
        if (uMood > .003) { // 紧张的时候：四周沉下去、颜色变冷，只留主角那一圈亮着；边缘跟着心跳一收一放
          float k = smoothstep(.06, .80, length((vUv - uFocus) * vec2(1., 1.22)));
          c *= 1. - min(.93, uMood * (.10 + .74 * k) * (1. + uBeat * .30 * k));
          float g = dot(c, vec3(.2126, .7152, .0722)); c = mix(c, g * vec3(.70, .98, 1.12), uMood * .42 * k);
        }
        c = aces(c * uExp);
        c = mix(c * 12.92, 1.055 * pow(max(c, vec3(1e-5)), vec3(1. / 2.4)) - .055, step(.0031308, c));
        c += (h21(gl_FragCoord.xy + fract(uWT * 7.) * 91.) - .5) * (.016 + .010 * (1. - l));
        gl_FragColor = vec4(c, 1.);
      }`);
    this.mips = [];
    this.main = null;
  }

  resize(w, h) {
    if (this.main?.width === w && this.main?.height === h) return;
    this.freeTargets();
    const HF = THREE.HalfFloatType;
    this.main = new THREE.WebGLRenderTarget(w, h, { type: HF, samples: this.samples ?? 4, depthTexture: new THREE.DepthTexture(w, h) });
    this.shaftT = new THREE.WebGLRenderTarget(w >> 2, h >> 2, { type: HF, depthBuffer: false });
    this.shaftB = new THREE.WebGLRenderTarget(w >> 2, h >> 2, { type: HF, depthBuffer: false });
    let mw = w >> 1, mh = h >> 1;
    for (let i = 0; i < 5; i++) { this.mips.push(new THREE.WebGLRenderTarget(Math.max(mw, 2), Math.max(mh, 2), { type: HF, depthBuffer: false })); mw >>= 1; mh >>= 1; }
  }

  draw(mat, target) {
    this.tri.material = mat;
    this.r.setRenderTarget(target);
    this.r.render(this.scene, this.cam);
  }

  // main 已画好：加光束、泛光，输出到画布
  finish(camera, shaftK) {
    const F = this.final.uniforms;
    if (shaftK > 0) {
      const S = this.shaft.uniforms;
      S.tDepth.value = this.main.depthTexture;
      S.uInv.value.multiplyMatrices(camera.matrixWorld, camera.projectionMatrixInverse);
      S.uCam.value.setFromMatrixPosition(camera.matrixWorld);
      this.draw(this.shaft, this.shaftT);
      this.soft.uniforms.tIn.value = this.shaftT.texture; this.soft.uniforms.uPx.value.set(1 / this.shaftT.width, 1 / this.shaftT.height);
      this.draw(this.soft, this.shaftB);
    }
    let src = this.main;
    this.mips.forEach((m, i) => {
      this.down.uniforms.tIn.value = src.texture; this.down.uniforms.uPx.value.set(0.5 / m.width, 0.5 / m.height); this.down.uniforms.uTh.value = i ? 0 : 0.85;
      this.draw(this.down, m); src = m;
    });
    for (let i = this.mips.length - 1; i > 0; i--) {
      this.up.uniforms.tIn.value = this.mips[i].texture; this.up.uniforms.uPx.value.set(1 / this.mips[i].width, 1 / this.mips[i].height);
      this.draw(this.up, this.mips[i - 1]);
    }
    F.tMain.value = this.main.texture; F.tBloom.value = this.mips[0].texture; F.tShaft.value = this.shaftB.texture; F.uShaft.value = shaftK;
    this.draw(this.final, null);
  }

  freeTargets() {
    this.main?.depthTexture?.dispose(); this.main?.dispose(); this.shaftT?.dispose(); this.shaftB?.dispose();
    this.mips.forEach((m) => m.dispose()); this.mips = []; this.main = null;
  }

  dispose() {
    this.freeTargets(); this.geo.dispose();
    [this.shaft, this.soft, this.down, this.up, this.final].forEach((m) => m.dispose());
  }
}
