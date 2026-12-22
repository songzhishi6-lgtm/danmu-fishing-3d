import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import { loadFish, createFish } from './vendor/fish-kit/fish-kit.js';

// ==================== 1. 全 27 款着色器 3D 鱼种（7 款国产贵州淡水主力 + 20 款 fish-kit 海洋图库） ====================
export const FISH_SPECIES = [
  // —— 贵州淡水 7 主力（默认水域，匹配大棚红蚯蚓直播带货） ——
  { id: 'black_carp',     realm: 'freshwater', cn: '水库巨青',   ja: '青鱼',         en: 'Black Carp',           minCm: 60, maxCm: 118, baseKg: 24.0, speed: 0.44, prob: 12, tier: 'boss'  },
  { id: 'kohaku_koi',     realm: 'freshwater', cn: '红白锦鲤王', ja: '红白锦鲤',     en: 'Kohaku Koi',           minCm: 42, maxCm: 84,  baseKg: 12.0, speed: 0.36, prob: 11, tier: 'hero'  },
  { id: 'grass_carp',     realm: 'freshwater', cn: '野生大草鱼', ja: '草鱼',         en: 'Grass Carp',           minCm: 48, maxCm: 96,  baseKg: 8.5,  speed: 0.42, prob: 16, tier: 'giant' },
  { id: 'crucian',        realm: 'freshwater', cn: '野生土鲫鱼', ja: '土鲫鱼',       en: 'Crucian Carp',         minCm: 18, maxCm: 36,  baseKg: 0.65, speed: 0.32, prob: 20, tier: 'small' },
  { id: 'sharpbelly',     realm: 'freshwater', cn: '银亮白条鱼', ja: '白条鱼',       en: 'Sharpbelly',           minCm: 12, maxCm: 22,  baseKg: 0.16, speed: 0.50, prob: 18, tier: 'small' },
  { id: 'yellow_catfish', realm: 'freshwater', cn: '野生黄辣丁', ja: '黄颡鱼',       en: 'Yellow Catfish',       minCm: 18, maxCm: 34,  baseKg: 0.45, speed: 0.28, prob: 12, tier: 'mid'   },
  { id: 'bitterling',     realm: 'freshwater', cn: '彩鳞鳑鲏鱼', ja: '鳑鲏鱼',       en: 'Bitterling',           minCm: 10, maxCm: 18,  baseKg: 0.10, speed: 0.30, prob: 14, tier: 'small' },
  // —— fish-kit 官方 20 款海洋鱼种（CC0 1.0） ——
  { id: 'aji',         realm: 'marine', cn: '竹荚鱼',     ja: 'アジ',         en: 'Horse Mackerel',      minCm: 16, maxCm: 48,  baseKg: 0.45, speed: 0.46, prob: 12, tier: 'small' },
  { id: 'seabass',     realm: 'marine', cn: '海鲈鱼',     ja: 'シーバス',     en: 'Seabass',             minCm: 30, maxCm: 90,  baseKg: 7.80, speed: 0.48, prob: 6,  tier: 'giant' },
  { id: 'mebaru',      realm: 'marine', cn: '眼张鱼',     ja: 'メバル',       en: 'Rockfish',            minCm: 15, maxCm: 32,  baseKg: 0.50, speed: 0.32, prob: 10, tier: 'small' },
  { id: 'kasago',      realm: 'marine', cn: '石九公',     ja: 'カサゴ',       en: 'Scorpionfish',        minCm: 15, maxCm: 33,  baseKg: 0.65, speed: 0.30, prob: 10, tier: 'small' },
  { id: 'saba',        realm: 'marine', cn: '青花鱼',     ja: 'サバ',         en: 'Mackerel',            minCm: 25, maxCm: 48,  baseKg: 1.15, speed: 0.58, prob: 10, tier: 'mid'   },
  { id: 'tachiuo',     realm: 'marine', cn: '带鱼',       ja: 'タチウオ',     en: 'Cutlassfish',         minCm: 65, maxCm: 120, baseKg: 1.80, speed: 0.36, prob: 4,  tier: 'hero'  },
  { id: 'sawara',      realm: 'marine', cn: '马鲛鱼',     ja: 'サワラ',       en: 'Spanish Mackerel',    minCm: 55, maxCm: 95,  baseKg: 4.50, speed: 0.60, prob: 5,  tier: 'giant' },
  { id: 'kamasu',      realm: 'marine', cn: '梭鱼',       ja: 'カマス',       en: 'Barracuda',           minCm: 25, maxCm: 48,  baseKg: 0.70, speed: 0.52, prob: 7,  tier: 'mid'   },
  { id: 'buri',        realm: 'marine', cn: '青甘鰤鱼',   ja: 'ブリ',         en: 'Yellowtail',          minCm: 68, maxCm: 95,  baseKg: 15.0, speed: 0.55, prob: 4,  tier: 'giant' },
  { id: 'hiramasa',    realm: 'marine', cn: '平政鰤',     ja: 'ヒラマサ',     en: 'Kingfish',            minCm: 65, maxCm: 95,  baseKg: 13.5, speed: 0.56, prob: 3,  tier: 'giant' },
  { id: 'kihada',      realm: 'marine', cn: '黄鳍金枪鱼', ja: 'キハダ',       en: 'Yellowfin Tuna',      minCm: 92, maxCm: 126, baseKg: 32.0, speed: 0.62, prob: 2,  tier: 'boss'  },
  { id: 'magochi',     realm: 'marine', cn: '鲬鱼',       ja: 'マゴチ',       en: 'Flathead',            minCm: 35, maxCm: 60,  baseKg: 1.90, speed: 0.34, prob: 5,  tier: 'mid'   },
  { id: 'kurodai',     realm: 'marine', cn: '黑鲷',       ja: 'クロダイ',     en: 'Black Sea Bream',     minCm: 28, maxCm: 52,  baseKg: 2.10, speed: 0.36, prob: 8,  tier: 'mid'   },
  { id: 'madai',       realm: 'marine', cn: '红真鲷',     ja: 'マダイ',       en: 'Red Sea Bream',       minCm: 35, maxCm: 72,  baseKg: 4.60, speed: 0.38, prob: 7,  tier: 'hero'  },
  { id: 'katakuchi',   realm: 'marine', cn: '银鳀鱼',     ja: 'カタクチイワシ', en: 'Anchovy',           minCm: 8,  maxCm: 15,  baseKg: 0.06, speed: 0.56, prob: 12, tier: 'small' },
  { id: 'isaki',       realm: 'marine', cn: '鸡鱼',       ja: 'イサキ',       en: 'Chicken Grunt',       minCm: 24, maxCm: 42,  baseKg: 0.90, speed: 0.42, prob: 8,  tier: 'mid'   },
  { id: 'isaki_young', realm: 'marine', cn: '鸡鱼幼鱼',   ja: 'イサキ（幼魚）', en: 'Grunt (juvenile)',  minCm: 15, maxCm: 28,  baseKg: 0.35, speed: 0.44, prob: 8,  tier: 'small' },
  { id: 'onagagure',   realm: 'marine', cn: '尾长黑毛',   ja: '尾長グレ',     en: 'Largescale Blackfish', minCm: 28, maxCm: 52, baseKg: 1.75, speed: 0.40, prob: 6,  tier: 'mid'   },
  { id: 'kuchibuto',   realm: 'marine', cn: '口太黑毛',   ja: '口太グレ',     en: 'Opaleye',             minCm: 28, maxCm: 50,  baseKg: 1.65, speed: 0.38, prob: 6,  tier: 'mid'   },
  { id: 'shibudai',    realm: 'marine', cn: '笛鲷',       ja: 'シブダイ',     en: 'Star Snapper',        minCm: 32, maxCm: 55,  baseKg: 2.80, speed: 0.40, prob: 5,  tier: 'hero'  }
];

export const FRESHWATER_SPECIES = FISH_SPECIES.filter((s) => s.realm === 'freshwater');
export const MARINE_SPECIES = FISH_SPECIES.filter((s) => s.realm === 'marine');

export const MOTION_LIST = [
  { id: 'swim',   cn: '巡游滑行',     ja: 'ゆったり泳ぐ',       onLine: false },
  { id: 'power',  cn: '全速冲刺',     ja: '全速で泳ぐ',         onLine: false },
  { id: 'turn',   cn: '弯身转向',     ja: '曲がる',             onLine: false },
  { id: 'hover',  cn: '悬停呼吸',     ja: '止まる',             onLine: false },
  { id: 'range',  cn: '张嘴展鳃展鳍', ja: '口・えら・ひれを開く', onLine: false },
  { id: 'bite',   cn: '咬钩摇头挂线', ja: 'くわえて首を振る',   onLine: true  },
  { id: 'hooked', cn: '上钩狂暴挣扎', ja: '掛かって暴れる',     onLine: true  },
  { id: 'tired',  cn: '疲惫侧躺无力', ja: '弱って横倒し',       onLine: true  },
  { id: 'air',    cn: '破水腾空暴跳', ja: '空中で暴れる',       onLine: true  },
  { id: 'landed', cn: '落地扑腾',     ja: '床で跳ねる',         onLine: false }
];

export const BAIT_CONFIG = {
  dough:      { id: 'dough',      name: '玉米面团',     icon: '⚪', attractMult: 0.55, breakRate: 0.88 },
  flower:     { id: 'flower',     name: '小红花·红蚯蚓', icon: '🌸', attractMult: 1.60, breakRate: 0.22 },
  lollipop:   { id: 'lollipop',   name: '棒棒糖·打重窝', icon: '🍭', attractMult: 2.45, breakRate: 0.08 },
  sunglasses: { id: 'sunglasses', name: '金竿特效',     icon: '🕶️', attractMult: 3.15, breakRate: 0.0  }
};

export const HOOK_COLORS = ['#3b82f6', '#ff4d88', '#ff9f1c', '#10b981'];

export const SPOT_DEFS = [
  { id: 0, name: '1号 · 芦苇浅滩', depth: '2.1m', tag: '土鲫/白条/鳑鲏', x: 0.24, y: 0.39 },
  { id: 1, name: '2号 · 洄水暖湾', depth: '3.6m', tag: '大草鱼/红白锦鲤', x: 0.72, y: 0.36 },
  { id: 2, name: '3号 · 巨物老坛', depth: '5.8m', tag: '水库巨青/锦鲤王', x: 0.38, y: 0.54 },
  { id: 3, name: '4号 · 沉木深潭', depth: '4.6m', tag: '黄辣丁/青草巨物', x: 0.74, y: 0.56 }
];

const DEFAULT_PARAMS = {
  biteProb: 0.65,
  fishDensity: 14,
  weightMult: 1.0,
  fishSpeed: 1.0,
  baitAttract: 1.3
};

const HOOK_SLOTS = [
  { user: '阿强', baitId: 'dough',    pos: new THREE.Vector3(-0.50,  0.14, 0.18) },
  { user: '老王', baitId: 'flower',   pos: new THREE.Vector3(-0.17, -0.06, 0.36) },
  { user: '李姐', baitId: 'lollipop', pos: new THREE.Vector3( 0.17,  0.06, 0.30) },
  { user: '阿明', baitId: 'dough',    pos: new THREE.Vector3( 0.50, -0.10, 0.16) }
];

const LINE_SEGMENTS = 14;
const WATER_TOP_Y = 1.95;   // 真实水面高度
const LINE_TOP_Y = 4.2;     // 鱼线顶端（水面之上、画面之外）
const AIR_SECONDS = 2.3;    // 出水到起获的演出时长
const FREE_CLIMAX_GAP = 12; // 免费巨物两次特写的最小间隔（秒）
const PAID_CLIMAX_GAP = 5;  // 付费神竿两次特写的最小间隔（秒）

// ==================== 2. 纹理工具 ====================
function makeRadialTexture(inner, mid, outer = 'rgba(0,0,0,0)') {
  const c = document.createElement('canvas');
  c.width = 64; c.height = 64;
  const g = c.getContext('2d');
  const rad = g.createRadialGradient(32, 32, 2, 32, 32, 30);
  rad.addColorStop(0, inner);
  rad.addColorStop(0.55, mid);
  rad.addColorStop(1, outer);
  g.fillStyle = rad;
  g.beginPath(); g.arc(32, 32, 30, 0, Math.PI * 2); g.fill();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function makeBubbleTexture() {
  const c = document.createElement('canvas');
  c.width = 64; c.height = 64;
  const g = c.getContext('2d');
  const rad = g.createRadialGradient(32, 32, 6, 32, 32, 29);
  rad.addColorStop(0, 'rgba(205,245,255,0.03)');
  rad.addColorStop(0.76, 'rgba(145,225,245,0.16)');
  rad.addColorStop(0.92, 'rgba(225,250,255,0.68)');
  rad.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = rad;
  g.beginPath(); g.arc(32, 32, 30, 0, Math.PI * 2); g.fill();
  g.fillStyle = 'rgba(255,255,255,0.92)';
  g.beginPath(); g.ellipse(22, 20, 6.2, 3.4, -0.65, 0, Math.PI * 2); g.fill();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function tuneExternalMats(root) {
  root.traverse((o) => {
    if (o.isMesh && o.material) {
      const mats = Array.isArray(o.material) ? o.material : [o.material];
      mats.forEach((m) => {
        m.side = THREE.DoubleSide;
        if (m.map) {
          m.map.colorSpace = THREE.SRGBColorSpace;
          m.alphaTest = 0.42;
          m.transparent = false;
          m.depthWrite = true;
        }
      });
    }
  });
}

function normalizeToLength(root, targetLen) {
  root.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(root);
  const size = new THREE.Vector3();
  box.getSize(size);
  const maxDim = Math.max(size.x, size.y, size.z, 0.001);
  root.scale.setScalar(targetLen / maxDim);
}

function wrapAngle(a) {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

// ==================== 3. FishStage 核心类 ====================
export class FishStage {
  constructor(canvas, callbacks = {}) {
    this.canvas = canvas;
    this.W = 540;
    this.H = 960;
    this.cb = callbacks; // { onReady, onBite, onCatch, onBreak, onSplash, onCamChange, onLog }

    this.params = { ...DEFAULT_PARAMS };
    this.time = 0;
    this.assetsReady = false;
    this.autoDirector = true;
    this.cameraMode = 'underwater'; // 'aerial' | 'firstperson' | 'underwater' | 'climax'
    this.realm = 'freshwater'; // 'freshwater' (默认贵州淡水7种) | 'marine' (海洋20种) | 'all' (27种)
    this.currentSpot = 1;
    this.transitionTimer = 0;

    this.fishList = [];
    this.loadedSpecies = [];
    this.loadedSet = new Set();
    this._loadingPromise = null;
    this.showcase = null; // { fish, motionId }
    this.hooks = [];
    this.bubbles = [];
    this.fightBubbles = [];
    this.slowMoTimer = 0;
    this.causticsMat = null;
    this.extTemplates = new Map();
    this.crayfish = null;
    this.disturbTimer = 0;
    this.shakeTime = 0;
    this.lastClimaxAt = -999;
    this.lastPaidClimaxAt = -999;

    this._tmpA = new THREE.Vector3();
    this._tmpB = new THREE.Vector3();
    this._tmpC = new THREE.Vector3();
    this._camTargetPos = new THREE.Vector3(0, 0.02, 3.35);
    this._camTargetLook = new THREE.Vector3(0, -0.04, 0);
    this._camLookCur = new THREE.Vector3(0, -0.04, 0);

    this._fpsFrames = 0;
    this._fpsAccum = 0;
    this.fps = 60;

    this._initRenderer();
    this._initLights();
    this._initCaustics();
    this._initWaterSurface();
    this._initBubbles();
    this._initFightEffects();
    this._initHooks();
  }

  _initRenderer() {
    this.renderer = new THREE.WebGLRenderer({
      canvas: this.canvas,
      alpha: true,
      antialias: true,
      powerPreference: 'high-performance'
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(this.W, this.H, false);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.18;

    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.FogExp2(0x052226, 0.14);

    this.camera = new THREE.PerspectiveCamera(42, this.W / this.H, 0.05, 30);
    this.camera.position.set(0, 0.02, 3.35);
    this.camera.lookAt(this._camLookCur);
  }

  _initLights() {
    // 电影级深海棚拍布光：与 fish-kit 官方图库质感对齐
    this.scene.add(new THREE.HemisphereLight(0x9ee0f0, 0x04141f, 1.4));

    const keyLight = new THREE.DirectionalLight(0xfff3d9, 2.55);
    keyLight.position.set(1.6, 4.2, 3.2);
    this.scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x47c5e0, 1.45);
    rimLight.position.set(-2.8, -0.8, -2.4);
    this.scene.add(rimLight);

    const fillLight = new THREE.DirectionalLight(0xb8e6f2, 0.65);
    fillLight.position.set(0.2, 0.4, 3.5);
    this.scene.add(fillLight);

    this.spotLight = new THREE.SpotLight(0xffe199, 0, 8, Math.PI / 4, 0.65, 1.1);
    this.spotLight.position.set(0.3, 2.2, 1.9);
    this.spotLight.target.position.set(0, 0, 0.35);
    this.scene.add(this.spotLight);
    this.scene.add(this.spotLight.target);
  }

  _initBubbles() {
    this.bubbleTex = makeBubbleTexture();
    this.bubbleMat = new THREE.SpriteMaterial({
      map: this.bubbleTex,
      transparent: true,
      opacity: 0.62,
      depthWrite: false
    });
    for (let i = 0; i < 38; i++) {
      const sp = new THREE.Sprite(this.bubbleMat);
      const sc = 0.018 + Math.random() * 0.052;
      sp.scale.set(sc, sc, 1);
      sp.position.set(
        (Math.random() - 0.5) * 2.1,
        (Math.random() - 0.5) * 3.1,
        -0.9 + Math.random() * 1.8
      );
      sp.userData = {
        vy: 0.14 + Math.random() * 0.26,
        ph: Math.random() * Math.PI * 2,
        bx: sp.position.x
      };
      this.scene.add(sp);
      this.bubbles.push(sp);
    }
    this.chumTex = makeRadialTexture('rgba(255,232,148,0.88)', 'rgba(255,172,58,0.36)');
  }

  _initCaustics() {
    // 轻量级 GLSL 实时水下焦散光网（单 DrawCall、零外链贴图）
    this.causticsGeo = new THREE.PlaneGeometry(4.4, 5.6);
    this.causticsMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uTime: { value: 0 },
        uColor: { value: new THREE.Color(0x4ae8d2) },
        uOpacity: { value: 0.14 }
      },
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform vec3 uColor;
        uniform float uOpacity;
        varying vec2 vUv;
        float wave(vec2 p, float t) {
          float v = 0.0;
          v += sin(p.x * 5.2 + t * 0.9 + sin(p.y * 3.8 - t * 0.6));
          v += sin(p.y * 6.4 - t * 0.8 + cos(p.x * 4.1 + t * 0.5));
          v += sin((p.x + p.y) * 4.5 + t * 0.7);
          return v * 0.3333;
        }
        void main() {
          vec2 p = vUv * vec2(2.6, 3.2);
          float c1 = wave(p, uTime);
          float c2 = wave(p * 1.45 + vec2(1.7, -0.9), uTime * 1.25);
          float ridges = pow(max(0.0, 1.0 - abs(c1 + c2 * 0.7)), 4.2);
          // 顶部向深水自然衰减 + 四周柔边
          float depthFade = smoothstep(0.08, 0.88, vUv.y);
          float edgeFade = smoothstep(0.0, 0.18, vUv.x) * smoothstep(1.0, 0.82, vUv.x);
          float alpha = ridges * depthFade * edgeFade * uOpacity;
          gl_FragColor = vec4(uColor, alpha);
        }
      `
    });
    const mesh = this.causticsMesh = new THREE.Mesh(this.causticsGeo, this.causticsMat);
    mesh.position.set(0, 0.12, -1.35);
    this.scene.add(mesh);
  }

  // 真实水面：水下看是波光天花板，水上看是反光湖面；远处为晨雾喀斯特山景
  _initWaterSurface() {
    this.surfaceGeo = new THREE.PlaneGeometry(26, 20);
    this.surfaceMat = new THREE.ShaderMaterial({
      transparent: true,
      side: THREE.DoubleSide,
      uniforms: { uTime: { value: 0 }, uSplash: { value: new THREE.Vector4(0, 0, 99, 0) } },
      vertexShader: `
        varying vec3 vW;
        void main() {
          vec4 w = modelMatrix * vec4(position, 1.0);
          vW = w.xyz;
          gl_Position = projectionMatrix * viewMatrix * w;
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform vec4 uSplash; // x, z, 已过秒数, 强度
        varying vec3 vW;
        vec2 slope(vec2 p) {
          vec2 g = vec2(0.0);
          g += vec2(0.8, 0.6) * cos(dot(p, vec2(0.8, 0.6)) * 3.1 + uTime * 1.1) * 0.050;
          g += vec2(-0.5, 0.86) * cos(dot(p, vec2(-0.5, 0.86)) * 5.7 - uTime * 1.5) * 0.045;
          g += vec2(0.95, -0.3) * cos(dot(p, vec2(0.95, -0.3)) * 11.0 + uTime * 2.3) * 0.030;
          g += vec2(0.2, 0.98) * cos(dot(p, vec2(0.2, 0.98)) * 19.0 - uTime * 2.9) * 0.018;
          vec2 d = p - uSplash.xy;
          float r = length(d) + 0.001;
          float front = uSplash.z * 1.25;
          float ring = exp(-pow((r - front) * 3.2, 2.0)) + 0.55 * exp(-pow((r - front * 0.55) * 4.0, 2.0));
          g += d / r * sin((r - front) * 26.0) * ring * uSplash.w * 0.42;
          return g;
        }
        void main() {
          vec2 s = slope(vW.xz);
          vec3 v = normalize(cameraPosition - vW);
          float dist = length(cameraPosition - vW);
          if (cameraPosition.y > vW.y) {
            vec3 n = normalize(vec3(-s.x, 1.0, -s.y));
            float fres = 0.04 + 0.96 * pow(1.0 - max(dot(n, v), 0.0), 4.0);
            vec3 r = reflect(-v, n);
            vec3 sky = mix(vec3(0.70, 0.66, 0.56), vec3(0.20, 0.38, 0.46), smoothstep(0.0, 0.55, r.y));
            vec3 col = mix(vec3(0.008, 0.062, 0.066), sky, clamp(fres, 0.0, 0.92));
            float glint = pow(max(dot(r, normalize(vec3(0.25, 0.32, -0.9))), 0.0), 220.0);
            col += vec3(1.0, 0.86, 0.6) * glint * 1.4;
            col = mix(col, vec3(0.52, 0.56, 0.52), smoothstep(5.0, 12.0, dist) * 0.7);
            gl_FragColor = vec4(col, 0.97);
          } else {
            float w = 0.5 + 0.5 * sin((s.x + s.y) * 34.0 + vW.x * 1.7);
            float shine = pow(w, 5.0);
            float a = (0.10 + shine * 0.42) * exp(-dist * 0.36);
            gl_FragColor = vec4(mix(vec3(0.16, 0.52, 0.54), vec3(0.86, 1.0, 0.95), shine), a);
          }
          #include <colorspace_fragment>
        }
      `
    });
    this.surface = new THREE.Mesh(this.surfaceGeo, this.surfaceMat);
    this.surface.rotation.x = -Math.PI / 2;
    this.surface.position.set(0, WATER_TOP_Y, -3);
    this.surface.renderOrder = -1;
    this.scene.add(this.surface);

    this.skyGeo = new THREE.PlaneGeometry(30, 14);
    this.skyMat = new THREE.ShaderMaterial({
      uniforms: {},
      vertexShader: 'varying vec2 vP; void main() { vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `
        varying vec2 vP;
        float ridge(float x, float seed) {
          float h = 0.0;
          for (int i = 0; i < 5; i++) {
            float f = float(i);
            float c = (f - 2.0) * 2.3 + sin(seed * 7.1 + f * 3.7) * 1.1;
            float w = 0.75 + 0.35 * sin(seed + f * 5.3);
            h = max(h, (0.8 + 0.45 * sin(seed * 3.0 + f * 2.1)) * exp(-pow(abs(x - c) / w, 2.6)));
          }
          return h + 0.05 * sin(x * 7.0 + seed) + 0.02 * sin(x * 19.0);
        }
        void main() {
          float y = vP.y + 7.0; // 以水平线为 0
          vec3 col = mix(vec3(0.80, 0.66, 0.46), vec3(0.16, 0.32, 0.42), smoothstep(0.2, 4.6, y));
          vec2 sun = vP - vec2(1.1, -4.9);
          col += vec3(0.9, 0.55, 0.25) * exp(-dot(sun, sun) * 0.8) * 0.55;
          for (int i = 0; i < 3; i++) {
            float f = float(i);
            float h = ridge(vP.x + f * 1.3, 1.7 + f * 2.9) * (1.55 - f * 0.38) + 0.25;
            float m = smoothstep(h + 0.03, h - 0.03, y);
            vec3 mc = mix(vec3(0.36, 0.45, 0.45), vec3(0.055, 0.15, 0.145), f / 2.0);
            mc = mix(vec3(0.62, 0.60, 0.50), mc, smoothstep(0.0, 1.1, y)); // 山脚晨雾
            col = mix(col, mc, m);
          }
          gl_FragColor = vec4(col, 1.0);
          #include <colorspace_fragment>
        }
      `
    });
    this.sky = new THREE.Mesh(this.skyGeo, this.skyMat);
    this.sky.position.set(0, WATER_TOP_Y + 7, -12.5);
    this.sky.visible = false;
    this.scene.add(this.sky);

    // 出水水花对象池（固定 220 粒，无运行时分配）
    this.dropCount = 220;
    this.dropPos = new Float32Array(this.dropCount * 3).fill(-99);
    this.dropVel = new Float32Array(this.dropCount * 3);
    this.dropNext = 0;
    this.dropGeo = new THREE.BufferGeometry();
    this.dropGeo.setAttribute('position', new THREE.BufferAttribute(this.dropPos, 3));
    this.dropTex = makeRadialTexture('rgba(255,255,255,1)', 'rgba(255,255,255,0.7)', 'rgba(255,255,255,0)');
    this.dropTex.premultiplyAlpha = true;
    this.dropMat = new THREE.PointsMaterial({
      map: this.dropTex, color: 0xffffff, size: 0.034, transparent: true, opacity: 0.95, premultipliedAlpha: true, depthWrite: false, fog: false
    });
    this.drops = new THREE.Points(this.dropGeo, this.dropMat);
    this.drops.frustumCulled = false;
    this.scene.add(this.drops);
  }

  _emitDrops(x, y, z, count, power) {
    for (let n = 0; n < count; n++) {
      const i = this.dropNext * 3;
      this.dropNext = (this.dropNext + 1) % this.dropCount;
      const th = Math.random() * Math.PI * 2;
      const out = (0.25 + Math.random() * 0.85) * power;
      this.dropPos[i] = x + Math.cos(th) * 0.07;
      this.dropPos[i + 1] = y;
      this.dropPos[i + 2] = z + Math.sin(th) * 0.07;
      this.dropVel[i] = Math.cos(th) * out;
      this.dropVel[i + 1] = (0.4 + Math.random() * 2.6) * power;
      this.dropVel[i + 2] = Math.sin(th) * out;
    }
  }

  _updateWater(dt) {
    const above = this.camera.position.y > WATER_TOP_Y;
    this.sky.visible = above;
    if (this.causticsMesh) this.causticsMesh.visible = !above;
    this.surfaceMat.uniforms.uTime.value = this.time;
    const sp = this.surfaceMat.uniforms.uSplash.value;
    sp.z = Math.min(99, sp.z + dt);
    sp.w = Math.max(0, sp.w - dt * 0.42);
    for (let i = 0; i < this.dropPos.length; i += 3) {
      if (this.dropPos[i + 1] < -50) continue;
      this.dropVel[i + 1] -= 5.2 * dt;
      this.dropPos[i] += this.dropVel[i] * dt;
      this.dropPos[i + 1] += this.dropVel[i + 1] * dt;
      this.dropPos[i + 2] += this.dropVel[i + 2] * dt;
      if (this.dropPos[i + 1] < WATER_TOP_Y - 0.02) this.dropPos[i + 1] = -99;
    }
    this.dropGeo.attributes.position.needsUpdate = true;
  }

  _initFightEffects() {
    // 复用型 3D 中鱼战斗气泡对象池（零 GC / 零显存泄漏）
    for (let i = 0; i < 28; i++) {
      const sp = new THREE.Sprite(this.bubbleMat);
      sp.visible = false;
      sp.userData = { life: 0, maxLife: 1, vx: 0, vy: 0, vz: 0, baseScale: 0.03 };
      this.scene.add(sp);
      this.fightBubbles.push(sp);
    }
    this.wormGlowTex = makeRadialTexture('rgba(255,148,118,0.72)', 'rgba(255,204,112,0.22)');
  }

  _emitFightBubble(originPos, count = 2) {
    let emitted = 0;
    for (const sp of this.fightBubbles) {
      if (sp.userData.life > 0) continue;
      const sc = 0.014 + Math.random() * 0.034;
      sp.scale.set(sc, sc, 1);
      sp.position.set(
        originPos.x + (Math.random() - 0.5) * 0.22,
        originPos.y + (Math.random() - 0.5) * 0.14,
        originPos.z + (Math.random() - 0.5) * 0.14
      );
      sp.userData.life = 0.65 + Math.random() * 0.65;
      sp.userData.maxLife = sp.userData.life;
      sp.userData.vx = (Math.random() - 0.5) * 0.18;
      sp.userData.vy = 0.36 + Math.random() * 0.38;
      sp.userData.vz = (Math.random() - 0.5) * 0.10;
      sp.userData.baseScale = sc;
      sp.visible = true;
      if (++emitted >= count) break;
    }
  }

  _initHooks() {
    this.sinkerGeo = new THREE.CapsuleGeometry(0.011, 0.024, 6, 10);
    this.sinkerMat = new THREE.MeshStandardMaterial({ color: 0x67808a, roughness: 0.28, metalness: 0.78 });
    this.hookGeo = new THREE.TorusGeometry(0.022, 0.0042, 8, 16, Math.PI * 1.18);
    this.hookMat = new THREE.MeshStandardMaterial({ color: 0xf4fafc, roughness: 0.16, metalness: 0.94 });
    this.doughGeo = new THREE.SphereGeometry(0.026, 12, 12);
    this.doughMat = new THREE.MeshStandardMaterial({ color: 0xe6dc96, roughness: 0.65 });

    HOOK_SLOTS.forEach((cfg, idx) => {
      const group = new THREE.Group();
      group.position.copy(cfg.pos);
      this.scene.add(group);

      const sinker = new THREE.Mesh(this.sinkerGeo, this.sinkerMat);
      sinker.position.set(0, 0.13, 0);
      group.add(sinker);

      const hookMesh = new THREE.Mesh(this.hookGeo, this.hookMat);
      hookMesh.rotation.z = Math.PI * 0.92;
      hookMesh.position.set(-0.014, -0.004, 0);
      group.add(hookMesh);

      const dough = new THREE.Mesh(this.doughGeo, this.doughMat);
      dough.position.set(-0.010, -0.014, 0);
      group.add(dough);

      // 14 点动态曲线鱼线（独立几何体，挂嘴时直接连到 fish.getMouth() 世界坐标）
      const linePositions = new Float32Array((LINE_SEGMENTS + 1) * 3);
      const lineGeo = new THREE.BufferGeometry();
      lineGeo.setAttribute('position', new THREE.BufferAttribute(linePositions, 3));
      const lineMat = new THREE.LineBasicMaterial({
        color: 0xdff6ff,
        transparent: true,
        opacity: 0.56
      });
      const lineObj = new THREE.Line(lineGeo, lineMat);
      lineObj.frustumCulled = false;
      this.scene.add(lineObj);

      // 打重窝柔和粒子
      const arr = new Float32Array(40 * 3);
      for (let i = 0; i < 40; i++) {
        const r = Math.pow(Math.random(), 0.72) * 0.24;
        const th = Math.random() * Math.PI * 2;
        arr[i * 3] = Math.cos(th) * r;
        arr[i * 3 + 1] = (Math.random() - 0.5) * 0.30;
        arr[i * 3 + 2] = Math.sin(th) * r * 0.65;
      }
      const cGeo = new THREE.BufferGeometry();
      cGeo.setAttribute('position', new THREE.BufferAttribute(arr, 3));
      const cMat = new THREE.PointsMaterial({
        map: this.chumTex,
        color: 0xffd166,
        size: 0.11,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      });
      const cPts = new THREE.Points(cGeo, cMat);
      group.add(cPts);

      // 红蚯蚓专属柔和诱鱼光晕（直观拉大“免费面团 vs 贵州红蚯蚓”对比）
      const wormHaloMat = new THREE.SpriteMaterial({
        map: this.wormGlowTex,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      });
      const wormHalo = new THREE.Sprite(wormHaloMat);
      wormHalo.scale.set(0.24, 0.24, 1);
      wormHalo.position.set(-0.01, -0.02, 0.01);
      group.add(wormHalo);

      const hook = {
        id: idx,
        user: cfg.user,
        baitId: cfg.baitId,
        color: HOOK_COLORS[idx],
        basePos: cfg.pos.clone(),
        group,
        sinker,
        hookMesh,
        dough,
        worm: null,
        wormHalo,
        wormHaloMat,
        lineObj,
        lineGeo,
        lineMat,
        linePositions,
        cPts,
        cMat,
        chumTimer: cfg.baitId === 'lollipop' ? 14 : 0,
        phase: 'waiting', // 'waiting' | 'bite' | 'hooked' | 'tired' | 'air' | 'caught' | 'broken'
        phaseTimer: 0,
        tension: 0,
        assist: 0,
        hooked: null
      };
      this.hooks.push(hook);
      this._updateLineGeometry(hook, hook.group.position, 0);
    });
  }

  async ensureSpeciesLoaded(ids) {
    const missing = ids.filter((id) => !this.loadedSet.has(id));
    if (missing.length === 0) return;
    while (this._loadingPromise) await this._loadingPromise;
    const stillMissing = ids.filter((id) => !this.loadedSet.has(id));
    if (stillMissing.length === 0) return;
    this.cb.onLoadingChange?.(true, stillMissing.length);
    this._loadingPromise = (async () => {
      try {
        await loadFish('./vendor/fish-kit/fish/', stillMissing);
        for (const id of stillMissing) this.loadedSet.add(id);
        this.loadedSpecies = Array.from(this.loadedSet);
      } finally {
        this._loadingPromise = null;
        this.cb.onLoadingChange?.(false, this.loadedSet.size);
      }
    })();
    await this._loadingPromise;
  }

  async init() {
    // 首屏仅按当前水域（默认贵州淡水 7 种）加载，节省约 75% 初始显存；海洋 20 种按需懒加载
    const initialIds = this._getRealmSpecies().map((s) => s.id);
    await this.ensureSpeciesLoaded(initialIds);

    // 同步加载现有 3D 红蚯蚓与闹窝小龙虾（失败不阻塞主鱼群）
    const gltfLoader = new GLTFLoader();
    await Promise.all([
      this._loadExternal(gltfLoader, 'earthworm', './models/earthworm.glb'),
      this._loadExternal(gltfLoader, 'crayfish', './models/crayfish.glb')
    ]);

    // 安装 3D 红蚯蚓挂饵
    const wormTpl = this.extTemplates.get('earthworm');
    for (const h of this.hooks) {
      if (wormTpl) {
        const root = SkeletonUtils.clone(wormTpl.scene);
        normalizeToLength(root, 0.12);
        root.position.set(-0.015, -0.025, 0.008);
        root.rotation.set(0.2, 0.15, -0.5);
        const mixer = new THREE.AnimationMixer(root);
        const clip = wormTpl.animations[0];
        if (clip) mixer.clipAction(clip).play();
        h.group.add(root);
        h.worm = { root, mixer };
      }
      this._syncBaitVisual(h);
    }

    // 闹窝 3D 小龙虾
    const cfTpl = this.extTemplates.get('crayfish');
    if (cfTpl) {
      const root = SkeletonUtils.clone(cfTpl.scene);
      normalizeToLength(root, 0.28);
      root.visible = false;
      const mixer = new THREE.AnimationMixer(root);
      const clip = cfTpl.animations[0];
      if (clip) mixer.clipAction(clip).play();
      this.scene.add(root);
      this.crayfish = { root, mixer };
    }

    // 均衡生成初始鱼群，确保中央立即有丰富层次
    this.syncFishDensity();
    this.assetsReady = true;
    this.cb.onReady?.({ speciesCount: this.loadedSpecies.length, fishCount: this.fishList.length });
  }

  _loadExternal(loader, key, url) {
    return new Promise((resolve) => {
      loader.load(
        url,
        (gltf) => {
          tuneExternalMats(gltf.scene);
          this.extTemplates.set(key, { scene: gltf.scene, animations: gltf.animations || [] });
          resolve();
        },
        undefined,
        () => resolve()
      );
    });
  }

  _syncBaitVisual(h) {
    const isDough = h.baitId === 'dough';
    h.dough.visible = isDough && h.phase === 'waiting';
    if (h.worm) h.worm.root.visible = !isDough && h.phase === 'waiting';
  }

  _getRealmSpecies() {
    if (this.realm === 'freshwater') return FRESHWATER_SPECIES;
    if (this.realm === 'marine') return MARINE_SPECIES;
    return FISH_SPECIES;
  }

  _pickSpecies(preferGiant = false) {
    const basePool = this._getRealmSpecies();
    const pool = preferGiant
      ? basePool.filter((s) => s.tier === 'hero' || s.tier === 'giant' || s.tier === 'boss')
      : basePool;
    const activePool = pool.length > 0 ? pool : basePool;
    const total = activePool.reduce((sum, s) => sum + s.prob, 0);
    let r = Math.random() * total;
    for (const s of activePool) {
      r -= s.prob;
      if (r <= 0) return s;
    }
    return activePool[0];
  }

  _spawnFish(spec, spawnEdge = false, customPos = null) {
    const cmBase = spec.minCm + Math.random() * (spec.maxCm - spec.minCm);
    const weightScale = 0.78 + Math.sqrt(this.params.weightMult) * 0.22;
    const lengthCm = Math.min(130, cmBase * weightScale);
    let actor;
    try {
      actor = createFish(spec.id, lengthCm);
    } catch {
      return null;
    }
    if (!actor) return null;

    actor.setDetail(spec.tier === 'hero' || spec.tier === 'giant' || spec.tier === 'boss' ? 'high' : 'auto');
    actor.setMotion('swim');

    const dir = Math.random() < 0.5 ? 1 : -1;
    const yaw = dir > 0 ? Math.PI / 2 : -Math.PI / 2;
    const pos = customPos
      ? customPos.clone()
      : new THREE.Vector3(
          spawnEdge ? -dir * (1.28 + Math.random() * 0.25) : (Math.random() - 0.5) * 1.35,
          (Math.random() - 0.5) * 1.15 - 0.04,
          -0.55 + Math.random() * 1.0
        );

    actor.object.position.copy(pos);
    actor.object.rotation.y = yaw;
    this.scene.add(actor.object);

    const f = {
      spec,
      actor,
      lengthCm,
      weightJin: +(spec.baseKg * 2 * (lengthCm / ((spec.minCm + spec.maxCm) * 0.5)) * this.params.weightMult).toFixed(1),
      pos,
      yaw,
      baseSpeed: spec.speed * (0.88 + Math.random() * 0.24),
      desiredSpeed: spec.speed,
      turnRate: 0,
      aiState: 'patrol', // 'patrol' | 'approach' | 'inspect' | 'range' | 'bite' | 'hooked' | 'tired' | 'air' | 'flee' | 'despawn'
      targetHookId: -1,
      stateTimer: 0,
      bobPhase: Math.random() * Math.PI * 2,
      preferY: pos.y,
      preferZ: pos.z,
      mouthWorld: new THREE.Vector3(),
      fleeDir: dir
    };
    this.fishList.push(f);
    return f;
  }

  syncFishDensity() {
    const target = Math.round(this.params.fishDensity);
    // 先补足当前水域代表性主角鱼，确保首帧即惊艳
    if (this.fishList.length === 0) {
      const showcase = this.realm === 'freshwater'
        ? ['black_carp', 'kohaku_koi', 'grass_carp', 'crucian', 'sharpbelly', 'yellow_catfish', 'bitterling', 'grass_carp', 'crucian', 'kohaku_koi']
        : this.realm === 'marine'
          ? ['madai', 'seabass', 'buri', 'kihada', 'aji', 'kasago', 'kurodai', 'saba', 'isaki', 'katakuchi']
          : ['black_carp', 'kohaku_koi', 'madai', 'grass_carp', 'seabass', 'yellow_catfish', 'kasago', 'crucian', 'bitterling', 'kihada'];
      for (const id of showcase) {
        if (this.fishList.length >= target) break;
        const spec = FISH_SPECIES.find((s) => s.id === id);
        if (spec) this._spawnFish(spec, false);
      }
      if (this.realm === 'freshwater' || this.realm === 'all') {
        const carp = this.fishList.find((f) => f.spec.id === 'black_carp');
        if (carp) { carp.pos.set(-0.08, 0.22, 0.12); carp.preferY = 0.22; carp.preferZ = 0.12; carp.yaw = Math.PI / 2; }
        const koi = this.fishList.find((f) => f.spec.id === 'kohaku_koi');
        if (koi) { koi.pos.set(0.14, -0.02, 0.44); koi.preferY = -0.02; koi.preferZ = 0.44; koi.yaw = -Math.PI / 2; }
        const grass = this.fishList.find((f) => f.spec.id === 'grass_carp');
        if (grass) { grass.pos.set(-0.26, -0.26, 0.24); grass.preferY = -0.26; grass.preferZ = 0.24; grass.yaw = Math.PI / 2; }
      } else {
        const hero = this.fishList.find((f) => f.spec.id === 'madai');
        if (hero) { hero.pos.set(-0.08, 0.04, 0.52); hero.preferZ = 0.52; hero.yaw = Math.PI / 2; }
        const tuna = this.fishList.find((f) => f.spec.id === 'kihada');
        if (tuna) { tuna.pos.set(0.18, 0.34, -0.18); tuna.preferZ = -0.18; tuna.yaw = -Math.PI / 2; }
        const bass = this.fishList.find((f) => f.spec.id === 'seabass');
        if (bass) { bass.pos.set(-0.28, -0.26, 0.25); bass.preferZ = 0.25; bass.yaw = Math.PI / 2; }
      }
    }
    while (this.fishList.length < target) {
      this._spawnFish(this._pickSpecies(false), true);
    }
    // 超出时优先移除远离且空闲的小鱼
    let guard = 0;
    while (this.fishList.length > target && guard++ < 40) {
      const idx = this.fishList.findIndex((f) => f.aiState === 'patrol' && f.spec.tier !== 'boss');
      if (idx === -1) break;
      const [removed] = this.fishList.splice(idx, 1);
      removed.actor.dispose();
    }
  }

  // ==================== 4. 外部控制接口 ====================
  async setRealm(realm) {
    if (!['freshwater', 'marine', 'all'].includes(realm)) return;
    if (this.realm === realm && this.fishList.length > 0) return;
    this.realm = realm;
    this.clearShowcase(false);
    // 切水域时懒加载目标水域所需鱼种
    const needIds = this._getRealmSpecies().map((s) => s.id);
    await this.ensureSpeciesLoaded(needIds);
    // 竞态保护：用户连续快切水域时以最后一次选择为准
    if (this.realm !== realm) return;
    // 切换水体氛围色（淡水深邃墨碧 / 海洋幽蓝）
    this.scene.fog.color.setHex(realm === 'marine' ? 0x051826 : 0x052226);
    if (this.causticsMat) {
      this.causticsMat.uniforms.uColor.value.setHex(realm === 'marine' ? 0x4cc8f5 : 0x4ae8d2);
    }
    // 安全复位正在咬钩的鱼钩与机位
    for (const h of this.hooks) {
      h.hooked = null;
      h.phase = 'waiting';
      h.tension = 0;
      this._syncBaitVisual(h);
    }
    for (const f of this.fishList) f.actor.dispose();
    this.fishList = [];
    this.setCameraMode('underwater');
    if (this.assetsReady) this.syncFishDensity();
    this.cb.onRealmChange?.(realm);
    const label = realm === 'freshwater' ? '贵州淡水野钓池（7种）' : realm === 'marine' ? '海洋图库（20种）' : '全水域混养（27种）';
    this.cb.onLog?.(`已切换至 ${label}`);
  }

  setParams(partial) {
    Object.assign(this.params, partial);
    if ('fishDensity' in partial) this.syncFishDensity();
    if ('weightMult' in partial) {
      for (const f of this.fishList) {
        const avg = (f.spec.minCm + f.spec.maxCm) * 0.5;
        f.weightJin = +Math.max(0.1, f.spec.baseKg * 2 * (f.lengthCm / avg) * this.params.weightMult).toFixed(1);
      }
    }
  }

  setCameraMode(mode, instant = false) {
    const normalized = mode === 'paid' ? 'climax' : mode;
    if (!['aerial', 'firstperson', 'underwater', 'climax'].includes(normalized)) return;
    const changed = this.cameraMode !== normalized;
    this.cameraMode = normalized;
    if (instant) {
      this._updateCameraGoals();
      this.camera.position.copy(this._camTargetPos);
      this._camLookCur.copy(this._camTargetLook);
      this.camera.lookAt(this._camLookCur);
    }
    if (changed) this.cb.onCamChange?.(normalized);
  }

  getFishMeta() {
    return FISH_SPECIES.map((s) => ({ ...s }));
  }

  async spawnSpecies(speciesId) {
    if (!this.assetsReady) return null;
    const spec = FISH_SPECIES.find((s) => s.id === speciesId);
    if (!spec) return null;
    await this.ensureSpeciesLoaded([spec.id]);
    const f = this._spawnFish(spec, false, new THREE.Vector3((Math.random() - 0.5) * 0.6, (Math.random() - 0.5) * 0.4, 0.25 + Math.random() * 0.25));
    if (f) this.cb.onLog?.(`已投放 ${spec.cn}（${spec.ja}）`);
    return f;
  }

  async showcaseSpecies(speciesId, motionId = 'swim') {
    if (!this.assetsReady) return false;
    const spec = FISH_SPECIES.find((s) => s.id === speciesId);
    if (!spec) return false;
    await this.ensureSpeciesLoaded([spec.id]);
    const motion = MOTION_LIST.find((m) => m.id === motionId) || MOTION_LIST[0];

    // 若同种鱼已在特写中，只切换动作避免反复重建
    let fish = this.showcase?.fish;
    if (!fish || fish.spec.id !== spec.id) {
      this.clearShowcase(false);
      const lengthCm = Math.max(24, Math.min(115, (spec.minCm + spec.maxCm) * 0.56));
      let actor;
      try { actor = createFish(spec.id, lengthCm); } catch { return false; }
      if (!actor) return false;
      actor.setDetail('high');
      const pos = new THREE.Vector3(0, motion.id === 'landed' ? -0.18 : 0.02, 0.42);
      actor.object.position.copy(pos);
      actor.object.rotation.y = Math.PI * 0.5;
      this.scene.add(actor.object);
      fish = { spec, actor, lengthCm, pos, yaw: Math.PI * 0.5 };
      this.showcase = { fish, motionId: motion.id };
    } else {
      this.showcase.motionId = motion.id;
    }

    fish.actor.drive = null;
    fish.actor.setMotion(motion.id);
    // 让周围自由鱼群轻微避让到背景，突出特写主体
    for (const f of this.fishList) {
      f.preferZ = Math.min(f.preferZ, -0.35);
      f.pos.z = Math.min(f.pos.z, -0.35);
    }

    this.transitionTimer = 0.65;
    this.setCameraMode('climax');
    this.cb.onLog?.(`特写 ${spec.cn}（${spec.ja}）· ${motion.cn}`);
    return true;
  }

  clearShowcase(resetCam = true) {
    if (this.showcase?.fish) {
      this.showcase.fish.actor.dispose();
    }
    this.showcase = null;
    for (const h of this.hooks) this._syncBaitVisual(h);
    if (resetCam) this.setCameraMode('underwater');
  }

  setAutoDirector(on) {
    this.autoDirector = Boolean(on);
  }

  selectSpot(spotIdx) {
    this.currentSpot = Math.max(0, Math.min(SPOT_DEFS.length - 1, spotIdx));
    this.transitionTimer = 0.85;
    this.setCameraMode('underwater');
    // 切换钓位时让鱼群略微洗牌，增强真实感
    this.cb.onLog?.(`切换至 ${SPOT_DEFS[this.currentSpot].name}`);
    this.triggerChum(Math.min(2, this.currentSpot));
  }

  claimHook(hookIdx, user) {
    const h = this.hooks[hookIdx];
    if (!h) return false;
    if (user) h.user = String(user).slice(0, 10);
    this._syncBaitVisual(h);
    return true;
  }

  setBait(hookIdx, baitId, user) {
    const h = this.hooks[hookIdx] || this.hooks[1];
    if (user) h.user = String(user).slice(0, 10);
    h.baitId = baitId;
    this._syncBaitVisual(h);
    if (baitId === 'lollipop' || baitId === 'sunglasses') {
      this.triggerChum(h.id);
    }
  }

  triggerChum(hookIdx) {
    const h = this.hooks[hookIdx];
    if (!h) return;
    h.chumTimer = 14;
  }

  triggerCrayfish() {
    this.disturbTimer = 4.6;
    if (this.crayfish) {
      this.crayfish.root.visible = true;
      this.crayfish.root.position.set(1.05, -0.18, 0.45);
      this.crayfish.root.rotation.set(Math.PI * 0.42, Math.PI, 0.12);
    }
  }

  applyLikeAssist() {
    let helped = 0;
    for (const h of this.hooks) {
      if (h.phase === 'bite' || h.phase === 'hooked') {
        h.assist = Math.min(0.65, h.assist + 0.30);
        h.tension = Math.max(0.18, h.tension - 0.22);
        helped++;
      }
    }
    return helped;
  }

  triggerDemoBite(forceGiant = true, hookIdx = 1, paidUser = null) {
    if (!this.assetsReady || this.fishList.length === 0) return false;
    this.clearShowcase(false);
    let h = this.hooks[hookIdx];
    if (!h || h.phase !== 'waiting') {
      h = this.hooks.find((x) => x.phase === 'waiting');
    }
    if (!h) return false;

    const freeFish = this.fishList.filter((f) => ['patrol', 'approach', 'inspect', 'range'].includes(f.aiState));
    if (freeFish.length === 0) return false;

    let chosen = forceGiant
      ? freeFish.find((f) => f.spec.tier === 'boss' || f.spec.tier === 'giant')
        || freeFish.find((f) => f.spec.tier === 'hero')
        || freeFish[0]
      : freeFish[0];

    // 直接将鱼嘴贴到鱼钩附近并启动 bite 阶段
    chosen.pos.set(h.group.position.x - 0.24, h.group.position.y - 0.02, h.group.position.z + 0.05);
    chosen.yaw = Math.PI / 2;
    this._startBite(h, chosen, forceGiant, paidUser);
    return true;
  }

  // ==================== 5. 钓获状态机 ====================
  _startBite(h, fish, forceGiant = false, paidUser = null) {
    const isGiant = forceGiant || fish.spec.tier === 'giant' || fish.spec.tier === 'boss' || fish.weightJin >= 15;
    const isBoss = forceGiant || h.baitId === 'sunglasses';
    const displayWeight = isBoss
      ? Math.max(fish.weightJin, +(36 + Math.random() * 48).toFixed(1))
      : fish.weightJin;

    h.phase = 'bite';
    h.phaseTimer = 0.85;
    h.tension = isGiant ? 0.42 : 0.24;
    h.assist = 0;
    h.hooked = {
      fish,
      user: paidUser || h.user, // 咬钩瞬间锁定归属，中途换人不影响战果
      weightJin: displayWeight,
      speciesCn: fish.spec.cn,
      isGiant,
      isBoss,
      paid: Boolean(paidUser),
      cinematic: false, // 是否由镜头跟拍出水
      breached: false,
      breakRate: paidUser ? 0 : isGiant ? BAIT_CONFIG[h.baitId].breakRate : 0
    };
    this._syncBaitVisual(h);

    fish.aiState = 'bite';
    fish.targetHookId = h.id;
    fish.actor.drive = null;
    fish.actor.setDetail('high');
    fish.actor.setMotion('bite');
    fish.stateTimer = 0.85;

    // 两次特写之间留出间隔，避免画面频繁推拉闪烁
    const climaxReady = paidUser
      ? this.time - this.lastPaidClimaxAt > PAID_CLIMAX_GAP // 付费特写不受免费特写影响
      : this.time - this.lastClimaxAt > FREE_CLIMAX_GAP;
    if (isGiant && this.autoDirector && climaxReady) {
      if (paidUser) this.lastPaidClimaxAt = this.time;
      h.hooked.cinematic = true;
      this.lastClimaxAt = this.time;
      this.setCameraMode('climax');
    }

    this.cb.onBite?.({
      hookId: h.id,
      user: h.hooked.user,
      speciesCn: fish.spec.cn,
      weightJin: displayWeight,
      isGiant,
      phase: 'bite'
    });
  }

  _advanceHookPhase(h, dt) {
    if (h.phase === 'waiting') return;

    h.phaseTimer -= dt;
    const info = h.hooked;
    if (!info) {
      if (h.phaseTimer <= 0) {
        h.phase = 'waiting';
        this._syncBaitVisual(h);
      }
      return;
    }

    const fish = info.fish;
    if (h.phase === 'bite') {
      h.tension = THREE.MathUtils.lerp(h.tension, info.isGiant ? 0.56 : 0.34, dt * 2.5);
      if (h.phaseTimer <= 0) {
        h.phase = 'hooked';
        h.phaseTimer = info.isGiant ? 3.0 : 1.55;
        fish.aiState = 'hooked';
        fish.actor.setMotion('hooked');
        this.cb.onBite?.({
          hookId: h.id,
          user: info.user,
          speciesCn: info.speciesCn,
          weightJin: info.weightJin,
          isGiant: info.isGiant,
          phase: 'hooked'
        });
      }
    } else if (h.phase === 'hooked') {
      const surge = 0.5 + 0.5 * Math.sin(this.time * 4.8 + h.id);
      const targetT = info.isGiant
        ? Math.max(0.28, 0.58 + surge * 0.38 - h.assist * 0.55)
        : 0.38 + surge * 0.2;
      h.tension = THREE.MathUtils.lerp(h.tension, targetT, dt * 3.5);
      if (h.phaseTimer <= 0) {
        const broke = info.isGiant && Math.random() < Math.max(0, info.breakRate - h.assist);
        if (broke) {
          this._finishBreak(h);
        } else {
          h.phase = 'tired';
          h.phaseTimer = 0.72;
          h.tension = 0.28;
          fish.aiState = 'tired';
          fish.actor.setMotion('tired');
        }
      }
    } else if (h.phase === 'tired') {
      if (h.phaseTimer <= 0) {
        if (info.isGiant || info.isBoss) {
          h.phase = 'air';
          h.phaseTimer = AIR_SECONDS;
          h.tension = 0.62;
          fish.aiState = 'air';
          fish.actor.setMotion('air');
          this._emitFightBubble(fish.pos, 8);
        } else {
          this._finishCatch(h);
        }
      }
    } else if (h.phase === 'air') {
      // 鱼头真正穿过水面的那一刻：慢动作 + 涟漪 + 水花
      if (!info.breached && fish.pos.y + fish.actor.length * 0.42 > WATER_TOP_Y) {
        info.breached = true;
        this._emitDrops(fish.pos.x, WATER_TOP_Y, fish.pos.z, 130, 0.75 + fish.actor.length * 0.5);
        this.surfaceMat.uniforms.uSplash.value.set(fish.pos.x, fish.pos.z, 0, 1);
        if (info.cinematic) this.slowMoTimer = 0.55;
        this.cb.onSplash?.({ cinematic: info.cinematic });
      } else if (info.breached && Math.random() < dt * 26) {
        this._emitDrops(fish.pos.x, fish.pos.y - fish.actor.length * 0.4, fish.pos.z, 1, 0.16);
      }
      if (h.phaseTimer <= 0) {
        this._finishCatch(h);
      }
    }
  }

  _finishBreak(h) {
    const info = h.hooked;
    h.hooked = null;
    h.phase = 'broken';
    h.phaseTimer = 1.4;
    h.tension = 0;
    this.shakeTime = 0.24;
    if (info?.fish) {
      info.fish.aiState = 'flee';
      info.fish.targetHookId = -1;
      info.fish.fleeDir = info.fish.pos.x >= 0 ? 1 : -1;
      info.fish.actor.setMotion('power');
    }
    if (this.autoDirector && !this.hooks.some((x) => x.hooked?.cinematic)) {
      this.transitionTimer = 0.9;
      this.setCameraMode('underwater');
    }
    this.cb.onBreak?.({
      hookId: h.id,
      user: info?.user || h.user,
      speciesCn: info?.speciesCn || '巨物',
      weightJin: info?.weightJin || 0
    });
  }

  _finishCatch(h) {
    const info = h.hooked;
    h.hooked = null;
    h.phase = 'caught';
    h.phaseTimer = 1.1;
    h.tension = 0;

    if (info?.fish) {
      // 将起获鱼移出场景并在边缘补充新鱼
      const idx = this.fishList.indexOf(info.fish);
      if (idx !== -1) this.fishList.splice(idx, 1);
      info.fish.actor.dispose();
      this.syncFishDensity();
    }

    if (this.autoDirector && !this.hooks.some((x) => x.hooked?.cinematic)) {
      this.transitionTimer = 0.9;
      this.setCameraMode('underwater');
    }

    this.cb.onCatch?.({
      hookId: h.id,
      user: info?.user || h.user,
      speciesCn: info?.speciesCn || '海鱼',
      weightJin: info?.weightJin || 0,
      isGiant: Boolean(info?.isGiant),
      isBoss: Boolean(info?.isBoss)
    });
  }

  // ==================== 6. 每帧更新与鱼嘴挂线 ====================
  _updateLineGeometry(hook, targetWorldPos, vibrationAmp = 0) {
    const startX = hook.basePos.x;
    const startY = LINE_TOP_Y;
    const startZ = hook.basePos.z;
    const posArr = hook.linePositions;

    for (let i = 0; i <= LINE_SEGMENTS; i++) {
      const t = i / LINE_SEGMENTS;
      const sway = Math.sin(t * Math.PI) * (vibrationAmp > 0 ? Math.sin(this.time * 42 + i) * vibrationAmp : 0.032 * Math.sin(this.time * 1.4 + hook.id));
      const sag = vibrationAmp > 0 ? 0 : Math.sin(t * Math.PI) * 0.04;
      posArr[i * 3] = THREE.MathUtils.lerp(startX, targetWorldPos.x, t) + sway;
      posArr[i * 3 + 1] = THREE.MathUtils.lerp(startY, targetWorldPos.y, t);
      posArr[i * 3 + 2] = THREE.MathUtils.lerp(startZ, targetWorldPos.z, t) + sag;
    }
    hook.lineGeo.attributes.position.needsUpdate = true;

    if (hook.phase === 'bite' || hook.phase === 'hooked' || hook.phase === 'air') {
      const hot = hook.tension > 0.65;
      hook.lineMat.color.setHex(hot ? 0xff7b6b : 0xffe8a6);
      hook.lineMat.opacity = hot ? 0.95 : 0.82;
    } else {
      hook.lineMat.color.setHex(0xd6f3ff);
      hook.lineMat.opacity = 0.46;
    }
  }

  _updateCameraGoals() {
    if (this.showcase?.fish) {
      const sf = this.showcase.fish;
      const dist = Math.max(0.82, Math.min(2.25, (sf.lengthCm / 100) * 2.15 + 0.25));
      const lookY = this.showcase.motionId === 'landed' ? -0.14 : 0.04;
      const orbitX = Math.sin(this.time * 0.42) * 0.14;
      this._camTargetPos.set(sf.pos.x + orbitX, lookY + 0.08, sf.pos.z + dist);
      this._camTargetLook.set(sf.pos.x + 0.02, lookY, sf.pos.z);
      return;
    }
    const breachHook = this.hooks.find((h) => h.phase === 'air' && h.hooked?.cinematic);
    this._breachCam = Boolean(breachHook) && this.cameraMode === 'climax';
    const activeHook = this.hooks.find((h) => h.hooked?.cinematic)
      || this.hooks.find((h) => h.phase === 'hooked' || h.phase === 'bite');
    if (this.cameraMode === 'aerial') {
      this._camTargetPos.set(0, 1.18, 3.88);
      this._camTargetLook.set(0, -0.06, 0);
    } else if (this.cameraMode === 'firstperson') {
      this._camTargetPos.set(0, 0.72, 2.55);
      this._camTargetLook.set(0, -0.18, -0.45);
    } else if (this.cameraMode === 'climax' && breachHook) {
      // 出水机位：镜头升到湖面之上，跟拍鱼被提出水面
      const len = breachHook.hooked.fish.actor.length;
      const bx = breachHook.basePos.x;
      this._camTargetPos.set(bx * 0.85 + Math.sin(this.time * 0.5) * 0.08, WATER_TOP_Y + 0.34 + len * 0.3, 0.5 + Math.max(1.5, len * 1.5 + 0.85));
      this._camTargetLook.set(bx * 0.85, WATER_TOP_Y + 0.12 + len * 0.42, 0.5);
    } else if (this.cameraMode === 'climax') {
      const targetFish = activeHook?.hooked?.fish
        || this.fishList.find((f) => f.spec.tier === 'boss')
        || this.fishList.find((f) => f.spec.tier === 'hero')
        || this.fishList[0];
      if (targetFish) {
        targetFish.actor.object.updateMatrixWorld(true);
        const mouthPos = targetFish.actor.getMouth(this._tmpC).applyMatrix4(targetFish.actor.object.matrixWorld);
        const fx = THREE.MathUtils.lerp(targetFish.pos.x, mouthPos.x, 0.34);
        const fy = THREE.MathUtils.lerp(targetFish.pos.y, mouthPos.y, 0.34);
        const fz = THREE.MathUtils.lerp(targetFish.pos.z, mouthPos.z, 0.25);
        const orbitX = Math.sin(this.time * 0.45) * 0.14;
        const dist = Math.max(1.92, Math.min(2.68, (targetFish.lengthCm / 100) * 2.85));
        // 黄金构图：略微下移观察点，使巨物稳定居中偏上，彻底避开右下角商品小卡
        this._camTargetPos.set(fx + orbitX, fy + 0.10, fz + dist);
        this._camTargetLook.set(fx, fy - 0.08, fz);
      } else {
        this._camTargetPos.set(0, 0.08, 2.35);
        this._camTargetLook.set(0, 0, 0.2);
      }
    } else {
      // underwater 4钩PK
      this._camTargetPos.set(
        Math.sin(this.time * 0.22) * 0.05,
        0.02 + Math.cos(this.time * 0.28) * 0.03,
        3.35
      );
      this._camTargetLook.set(0, -0.04, 0);
    }
  }

  update(rawDt) {
    // 破水瞬间 0.45x 慢动作演出，其余时刻 1.0x
    let timeScale = 1.0;
    if (this.slowMoTimer > 0) {
      this.slowMoTimer = Math.max(0, this.slowMoTimer - rawDt);
      timeScale = THREE.MathUtils.lerp(0.45, 1.0, 1.0 - Math.min(1, this.slowMoTimer / 0.55));
    }
    const dt = rawDt * timeScale;

    this.time += dt;
    if (this.causticsMat) this.causticsMat.uniforms.uTime.value = this.time;
    if (this.disturbTimer > 0) this.disturbTimer = Math.max(0, this.disturbTimer - rawDt);
    if (this.shakeTime > 0) this.shakeTime = Math.max(0, this.shakeTime - rawDt);
    if (this.transitionTimer > 0) this.transitionTimer = Math.max(0, this.transitionTimer - rawDt);

    // 统计 FPS（用真实 rawDt 避免慢动作影响 FPS 读数）
    this._fpsFrames++;
    this._fpsAccum += rawDt;
    if (this._fpsAccum >= 0.5) {
      this.fps = Math.round(this._fpsFrames / this._fpsAccum);
      this._fpsFrames = 0;
      this._fpsAccum = 0;
    }

    // 鱼钩状态、红蚯蚓微光与窝料更新
    for (const h of this.hooks) {
      if (h.chumTimer > 0) h.chumTimer = Math.max(0, h.chumTimer - dt);
      h.cMat.opacity = h.chumTimer > 0 ? Math.min(0.64, h.chumTimer * 0.15) : 0;
      if (h.wormHaloMat) {
        const showHalo = h.phase === 'waiting' && h.baitId !== 'dough';
        const pulse = 0.24 + 0.14 * Math.sin(this.time * 3.2 + h.id);
        h.wormHaloMat.opacity = showHalo ? (h.baitId === 'sunglasses' ? 0.55 : pulse) : 0;
      }
      if (h.cMat.opacity > 0) {
        h.cPts.rotation.y += dt * 0.45;
        const arr = h.cPts.geometry.attributes.position.array;
        for (let i = 1; i < arr.length; i += 3) {
          arr[i] -= dt * 0.06;
          if (arr[i] < -0.18) arr[i] = 0.16;
        }
        h.cPts.geometry.attributes.position.needsUpdate = true;
      }
      if (h.worm) h.worm.mixer.update(dt * 1.25);

      const bob = h.phase === 'waiting' ? Math.sin(this.time * 1.9 + h.id) * 0.018 : 0;
      h.group.position.set(h.basePos.x, h.basePos.y + bob, h.basePos.z);
      this._advanceHookPhase(h, dt);
    }

    // 闹窝小龙虾
    if (this.crayfish && this.crayfish.root.visible) {
      this.crayfish.root.position.x -= dt * 0.46;
      this.crayfish.mixer.update(dt * 1.4);
      if (this.disturbTimer <= 0) this.crayfish.root.visible = false;
    }

    // 轻度 Boids 防穿模（仅对自由游动鱼）
    for (let i = 0; i < this.fishList.length; i++) {
      const a = this.fishList[i];
      if (['bite', 'hooked', 'tired', 'air'].includes(a.aiState)) continue;
      for (let j = i + 1; j < this.fishList.length; j++) {
        const b = this.fishList[j];
        if (['bite', 'hooked', 'tired', 'air'].includes(b.aiState)) continue;
        const dx = a.pos.x - b.pos.x;
        const dy = a.pos.y - b.pos.y;
        const dz = a.pos.z - b.pos.z;
        const d2 = dx * dx + dy * dy + dz * dz;
        const minD = 0.24 + (a.lengthCm + b.lengthCm) * 0.0018;
        if (d2 > 0.0001 && d2 < minD * minD) {
          const d = Math.sqrt(d2);
          const push = ((minD - d) / minD) * dt * 0.36;
          a.pos.x += (dx / d) * push; a.pos.y += (dy / d) * push * 0.9;
          b.pos.x -= (dx / d) * push; b.pos.y -= (dy / d) * push * 0.9;
        }
      }
    }

    // 逐条更新 fish-kit 实例
    for (const f of this.fishList) {
      const a = f.actor;
      const lockedHook = f.targetHookId >= 0 ? this.hooks[f.targetHookId] : null;

      if (f.aiState === 'bite' && lockedHook) {
        // 鱼嘴贴合鱼钩并 9° 咬钩摇头
        a.drive = null;
        f.pos.lerp(
          this._tmpA.set(
            lockedHook.basePos.x - (f.yaw >= 0 ? 1 : -1) * a.length * 0.44,
            lockedHook.basePos.y - 0.015,
            lockedHook.basePos.z + 0.02
          ),
          Math.min(1, dt * 8)
        );
      } else if (f.aiState === 'hooked' && lockedHook) {
        // C 型猛烈挣扎甩头，在水中拉扯冲刺
        a.drive = null;
        const isGiant = lockedHook.hooked?.isGiant;
        const ampX = isGiant ? 0.22 : 0.14;
        const ampY = isGiant ? 0.14 : 0.08;
        const tx = lockedHook.basePos.x + Math.sin(this.time * 4.4 + lockedHook.id) * ampX;
        const ty = lockedHook.basePos.y - 0.08 + Math.cos(this.time * 3.4 + lockedHook.id) * ampY;
        const tz = lockedHook.basePos.z + 0.16 + Math.sin(this.time * 2.5) * 0.08;
        f.pos.lerp(this._tmpA.set(tx, ty, tz), Math.min(1, dt * 5.2));
        const targetYaw = Math.sin(this.time * 2.2) >= 0 ? Math.PI * 0.42 : -Math.PI * 0.42;
        f.yaw += wrapAngle(targetYaw - f.yaw) * Math.min(1, dt * 3.6);
      } else if (f.aiState === 'tired' && lockedHook) {
        a.drive = null;
        f.pos.lerp(this._tmpA.set(lockedHook.basePos.x, 0.3, 0.5), Math.min(1, dt * 3.2));
      } else if (f.aiState === 'air' && lockedHook) {
        a.drive = null;
        f.pos.lerp(
          this._tmpA.set(
            lockedHook.basePos.x + Math.sin(this.time * 6) * 0.03, // 各走各的钩位，不会叠在一起
            WATER_TOP_Y + a.length * 0.5 + 0.1 + Math.sin(this.time * 9) * 0.02,
            0.5
          ),
          Math.min(1, dt * 2.6)
        );
        f.yaw += wrapAngle(Math.PI * 0.42 + Math.sin(this.time * 3.1) * 0.4 - f.yaw) * Math.min(1, dt * 4);
      } else if (f.aiState === 'flee') {
        a.drive = { speed: f.baseSpeed * 2.4 * this.params.fishSpeed, turnRate: 0 };
        const goalYaw = f.fleeDir >= 0 ? Math.PI / 2 : -Math.PI / 2;
        f.yaw += wrapAngle(goalYaw - f.yaw) * Math.min(1, dt * 5);
        a.object.rotation.y = f.yaw;
        a.update(dt);
        f.pos.x += Math.sin(f.yaw) * a.currentSpeed * dt;
        f.pos.z += Math.cos(f.yaw) * a.currentSpeed * dt;
        if (Math.abs(f.pos.x) > 1.55) {
          f.aiState = 'patrol';
          f.yaw = -f.yaw;
        }
        a.object.position.copy(f.pos);
        continue;
      } else {
        // 自由巡游 / 闻饵趋近 / range 张嘴展鳍 / 准备咬钩
        let bestHook = null;
        let bestScore = 0;
        if (this.disturbTimer > 0 && f.pos.length() < 0.72) {
          f.aiState = 'flee';
          f.fleeDir = f.pos.x >= 0 ? 1 : -1;
          a.setMotion('power');
        } else {
          for (const h of this.hooks) {
            if (h.phase !== 'waiting') continue;
            const d = f.pos.distanceTo(h.group.position);
            const bm = BAIT_CONFIG[h.baitId].attractMult;
            const radius = (0.48 + 0.34 * bm * this.params.baitAttract) + (h.chumTimer > 0 ? 0.55 : 0);
            if (d < radius) {
              const s = (radius - d) * bm * (h.chumTimer > 0 ? 1.65 : 1.0);
              if (s > bestScore) { bestScore = s; bestHook = h; }
            }
          }
        }

        if (bestHook) {
          const d = f.pos.distanceTo(bestHook.group.position);
          const dx = bestHook.group.position.x - f.pos.x;
          const dy = bestHook.group.position.y - f.pos.y;
          const dz = bestHook.group.position.z - f.pos.z;
          const desiredYaw = Math.atan2(dx, dz);
          const yawErr = wrapAngle(desiredYaw - f.yaw);
          f.turnRate = THREE.MathUtils.clamp(yawErr * 2.4, -1.6, 1.6);

          if (d < 0.36 && f.aiState !== 'inspect' && f.aiState !== 'range') {
            f.aiState = 'inspect';
            f.stateTimer = 0.55;
            a.setMotion('hover');
          } else if (f.aiState === 'inspect') {
            f.stateTimer -= dt;
            f.desiredSpeed = 0.08;
            if (f.stateTimer <= 0) {
              f.aiState = 'range';
              f.stateTimer = 0.58;
              a.setMotion('range'); // 张大嘴、掀鳃盖、展鳍！
            }
          } else if (f.aiState === 'range') {
            f.stateTimer -= dt;
            f.desiredSpeed = 0.05;
            if (f.stateTimer <= 0) {
              if (bestHook.phase === 'waiting' && Math.random() < this.params.biteProb * 0.62) {
                this._startBite(bestHook, f, false);
              } else {
                f.aiState = 'patrol';
                a.setMotion('swim');
              }
            }
          } else {
            f.aiState = 'approach';
            a.setMotion(d > 0.72 ? 'power' : 'swim');
            f.desiredSpeed = f.baseSpeed * (d > 0.72 ? 1.25 : 0.85) * this.params.fishSpeed;
          }
          f.pos.y += THREE.MathUtils.clamp(dy, -0.35, 0.35) * dt * 0.9;
        } else {
          f.aiState = 'patrol';
          a.setMotion('swim');
          f.desiredSpeed = f.baseSpeed * this.params.fishSpeed;
          // 柔和边界回转（始终留在 9:16 视野内往返巡游）
          let goalYaw = f.yaw;
          if (f.pos.x > 0.86) goalYaw = -Math.PI / 2;
          else if (f.pos.x < -0.86) goalYaw = Math.PI / 2;
          else if (Math.abs(f.pos.z) > 0.58) goalYaw = Math.atan2(Math.sin(f.yaw), -Math.sign(f.pos.z) * 0.6);
          else goalYaw = (Math.sin(f.yaw) >= 0 ? Math.PI / 2 : -Math.PI / 2) + Math.sin(this.time * 0.45 + f.bobPhase) * 0.14;

          const err = wrapAngle(goalYaw - f.yaw);
          f.turnRate = THREE.MathUtils.clamp(err * 1.45, -1.35, 1.35);
          f.pos.y += (f.preferY + Math.sin(this.time * 0.6 + f.bobPhase) * 0.11 - f.pos.y) * dt * 0.65;
        }

        a.drive = { speed: f.desiredSpeed, turnRate: f.turnRate };
        f.yaw = wrapAngle(f.yaw + f.turnRate * dt);
        a.object.rotation.y = f.yaw;
        a.update(dt);
        // 用 fish.currentSpeed 真实驱动前进（含 burst-and-glide 滑行变速！）
        f.pos.x += Math.sin(f.yaw) * a.currentSpeed * dt;
        f.pos.z += Math.cos(f.yaw) * a.currentSpeed * dt;
        f.pos.z = THREE.MathUtils.clamp(f.pos.z, -0.78, 0.72);
        f.pos.y = THREE.MathUtils.clamp(f.pos.y, -0.76, 0.76);
        a.object.position.copy(f.pos);
        continue;
      }

      // 处于 bite/hooked/tired/air 状态的鱼统一更新
      a.object.position.copy(f.pos);
      a.object.rotation.y = f.yaw;
      a.update(dt);
    }

    // 若处于「20 鱼种 / 10 动作」特写展示模式，更新特写鱼与挂线
    if (this.showcase?.fish) {
      const sf = this.showcase.fish;
      const mId = this.showcase.motionId;
      sf.pos.set(0, mId === 'landed' ? -0.18 : mId === 'air' ? 0.16 : 0.02, 0.42);
      sf.yaw = mId === 'air' ? Math.sin(this.time * 2.1) * 0.25 : Math.PI * 0.5;
      sf.actor.object.position.copy(sf.pos);
      sf.actor.object.rotation.y = sf.yaw;
      sf.actor.update(dt);
    }

    // 关键：在所有鱼姿势更新完毕后，将每根鱼线末端精确焊死到 fish.getMouth() 世界坐标！
    for (const h of this.hooks) {
      const showOnLine = this.showcase?.fish
        && h.id === 1
        && ['bite', 'hooked', 'tired', 'air'].includes(this.showcase.motionId);
      if (showOnLine) {
        const fishObj = this.showcase.fish.actor.object;
        fishObj.updateMatrixWorld(true);
        this.showcase.fish.actor.getMouth(this._tmpB).applyMatrix4(fishObj.matrixWorld);
        h.sinker.visible = false;
        h.hookMesh.visible = false;
        h.dough.visible = false;
        if (h.worm) h.worm.root.visible = false;
        const vib = this.showcase.motionId === 'hooked' || this.showcase.motionId === 'air' ? 0.009 : 0.003;
        this._updateLineGeometry(h, this._tmpB, vib);
        h.lineMat.color.setHex(this.showcase.motionId === 'hooked' ? 0xff9f68 : 0xffe8a6);
        h.lineMat.opacity = 0.92;
        continue;
      }
      if (h.hooked?.fish && ['bite', 'hooked', 'tired', 'air'].includes(h.phase)) {
        const fishObj = h.hooked.fish.actor.object;
        fishObj.updateMatrixWorld(true);
        h.hooked.fish.actor.getMouth(this._tmpB).applyMatrix4(fishObj.matrixWorld);
        // 鱼嘴挂线时隐藏铅坠与静态鱼钩，视觉上更干净真实
        h.sinker.visible = false;
        h.hookMesh.visible = false;
        this._updateLineGeometry(h, this._tmpB, h.phase === 'hooked' || h.phase === 'air' ? 0.008 : 0.003);
      } else {
        h.sinker.visible = h.phase === 'waiting';
        h.sinker.position.set(0, 0.13, 0);
        h.hookMesh.visible = h.phase === 'waiting';
        this._updateLineGeometry(h, h.group.position, 0);
      }
    }

    // 气泡上升 + 战斗气泡尾迹 + 破水水面涟漪环 + 特写避让闲鱼
    const fightingHook = this.hooks.find((h) => h.phase === 'hooked' || (h.phase === 'air' && !h.hooked?.breached));
    if (fightingHook?.hooked?.fish && Math.random() < dt * 16) {
      this._emitFightBubble(fightingHook.hooked.fish.pos, fightingHook.phase === 'air' ? 3 : 1);
    }
    if (this.cameraMode === 'climax' && (fightingHook || this.showcase)) {
      for (const f of this.fishList) {
        if (['bite', 'hooked', 'tired', 'air'].includes(f.aiState)) continue;
        if (f.pos.z > -0.58) {
          f.pos.z = THREE.MathUtils.lerp(f.pos.z, -0.62, Math.min(1, dt * 2.2));
          f.actor.object.position.z = f.pos.z;
        }
      }
    }
    for (const sp of this.fightBubbles) {
      if (sp.userData.life <= 0) continue;
      sp.userData.life -= dt;
      if (sp.userData.life <= 0 || sp.position.y > WATER_TOP_Y - 0.05) {
        sp.userData.life = 0;
        sp.visible = false;
        continue;
      }
      sp.position.x += sp.userData.vx * dt;
      sp.position.y += sp.userData.vy * dt;
      sp.position.z += sp.userData.vz * dt;
      const ratio = sp.userData.life / sp.userData.maxLife;
      sp.scale.setScalar(sp.userData.baseScale * (0.65 + (1 - ratio) * 0.75));
    }
    for (const b of this.bubbles) {
      b.position.y += b.userData.vy * dt;
      b.position.x = b.userData.bx + Math.sin(this.time * 1.4 + b.userData.ph) * 0.04;
      if (b.position.y > 1.75) b.position.y = -1.65;
    }

    // 聚光灯平滑追随巨物或破水鱼 / 特写展示鱼
    const spotHook = this.hooks.find((h) => h.phase === 'air' || (h.phase === 'hooked' && h.hooked?.isGiant) || (h.phase === 'bite' && h.hooked?.isGiant));
    if (this.showcase?.fish) {
      this.spotLight.intensity = THREE.MathUtils.lerp(this.spotLight.intensity, 6.2, dt * 4);
      this.spotLight.target.position.lerp(this.showcase.fish.pos, Math.min(1, dt * 6));
    } else if (spotHook?.hooked?.fish) {
      const targetPos = spotHook.hooked.fish.pos;
      this.spotLight.intensity = THREE.MathUtils.lerp(this.spotLight.intensity, spotHook.phase === 'air' ? 8.5 : 5.2, dt * 3.5);
      this.spotLight.target.position.lerp(targetPos, Math.min(1, dt * 5));
    } else {
      this.spotLight.intensity = THREE.MathUtils.lerp(this.spotLight.intensity, 0, dt * 2.5);
    }

    // 相机平滑推镜 + 切线微震
    this._updateCameraGoals();
    const camLerp = this._breachCam ? 5.5 : this.transitionTimer > 0 ? 4.2 : 2.6;
    this.camera.position.lerp(this._camTargetPos, Math.min(1, dt * camLerp));
    this._camLookCur.lerp(this._camTargetLook, Math.min(1, dt * camLerp));
    if (this.shakeTime > 0) {
      this.camera.position.x += (Math.random() - 0.5) * 0.032;
      this.camera.position.y += (Math.random() - 0.5) * 0.032;
    }
    this.camera.lookAt(this._camLookCur);
    this._updateWater(dt);
  }

  render() {
    this.renderer.render(this.scene, this.camera);
  }

  _projectToScreen(worldVec) {
    this._tmpA.copy(worldVec).project(this.camera);
    return {
      x: (this._tmpA.x * 0.5 + 0.5) * this.W,
      y: (-this._tmpA.y * 0.5 + 0.5) * this.H
    };
  }

  getHookScreenPos(hookIdx) {
    const h = this.hooks[hookIdx];
    if (!h) return { x: this.W * 0.5, y: 120 };
    return this._projectToScreen(h.basePos);
  }

  getHookSummary() {
    return this.hooks.map((h) => ({
      id: h.id,
      user: h.hooked?.user || h.user,
      baitId: h.baitId,
      color: h.color,
      phase: h.phase,
      tension: h.tension,
      isGiant: Boolean(h.hooked?.isGiant),
      speciesCn: h.hooked?.speciesCn || '',
      weightJin: h.hooked?.weightJin || 0,
      screen: this.getHookScreenPos(h.id)
    }));
  }

  getActiveTension() {
    const active = this.hooks.find((h) => h.phase === 'bite' || h.phase === 'hooked' || h.phase === 'air');
    return active
      ? { active: true, tension: active.tension, phase: active.phase }
      : { active: false, tension: 0, phase: 'waiting' };
  }

  getStats() {
    return {
      fps: this.fps,
      drawCalls: this.renderer.info.render.calls,
      fishCount: this.fishList.length,
      cameraMode: this.cameraMode
    };
  }

  dispose() {
    this.clearShowcase(false);
    for (const f of this.fishList) f.actor.dispose();
    this.fishList = [];
    for (const h of this.hooks) {
      h.lineGeo?.dispose();
      h.lineMat?.dispose();
      h.cPts?.geometry?.dispose();
      h.cMat?.dispose();
      h.wormHaloMat?.dispose();
    }
    this.causticsGeo?.dispose();
    this.causticsMat?.dispose();
    for (const x of [this.surfaceGeo, this.surfaceMat, this.skyGeo, this.skyMat, this.dropGeo, this.dropMat, this.dropTex]) x?.dispose();
    this.sinkerGeo?.dispose();
    this.sinkerMat?.dispose();
    this.hookGeo?.dispose();
    this.hookMat?.dispose();
    this.doughGeo?.dispose();
    this.doughMat?.dispose();
    this.bubbleMat?.dispose();
    this.bubbleTex?.dispose();
    this.chumTex?.dispose();
    this.wormGlowTex?.dispose();
    this.renderer.dispose();
  }
}
