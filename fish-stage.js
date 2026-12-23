import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import { loadFish, createFish, fishStats } from './vendor/fish-kit/fish-kit.js';
import { WaterWorld, SPOT_X } from './world/water-world.js?v=34';
import { Tackle } from './world/tackle.js?v=34';
import { GiftFx } from './world/gift-fx.js?v=34';
import { WATER_Y as WATER_TOP_Y } from './world/glsl.js?v=34'; // 真实水面高度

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

// 四处地形。fish：平时守在这里的鱼种
export const SPOT_DEFS = [
  { id: 0, name: '1号 · 芦苇浅滩', land: '芦苇浅滩', sea: '珊瑚花园', depth: '2.1m', tag: '土鲫/白条/鳑鲏', x: 0.24, y: 0.39, fish: ['crucian', 'sharpbelly', 'bitterling', 'crucian', 'grass_carp', 'katakuchi', 'aji', 'isaki_young', 'madai', 'mebaru'] },
  { id: 1, name: '2号 · 水下老村', land: '水下老村', sea: '海蚀拱门', depth: '3.6m', tag: '大草鱼/红白锦鲤', x: 0.72, y: 0.36, fish: ['grass_carp', 'kohaku_koi', 'bitterling', 'crucian', 'shibudai', 'isaki', 'kasago', 'seabass'] },
  { id: 2, name: '3号 · 石洞深潭', land: '石洞深潭', sea: '沉船残骸', depth: '5.8m', tag: '水库巨青/锦鲤王', x: 0.38, y: 0.54, fish: ['black_carp', 'yellow_catfish', 'kohaku_koi', 'sharpbelly', 'kurodai', 'onagagure', 'kuchibuto', 'buri'] },
  { id: 3, name: '4号 · 沉木湾', land: '沉木湾', sea: '海扇礁石', depth: '4.6m', tag: '黄辣丁/青草巨物', x: 0.74, y: 0.56, fish: ['yellow_catfish', 'black_carp', 'grass_carp', 'bitterling', 'tachiuo', 'kamasu', 'mebaru', 'saba'] }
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

const HOOK_OFF = [-0.17, 0.17, -0.17, 0.17]; // 四个钓位分在四处地形时，钩子离画面正中多远
const FOLLOW_MAX = 12;      // 最多这么多条鱼跟着镜头走，其余的留在自己那片水里
const FISH_MAX = 56; // 全图最多补到多少条：观众再多也不往上加，没鱼的观众接手最久没说话的那条
const FAR = 2.3;            // 离画面中心这么远就看不见了：不画，也不算动作
const LINE_SEGMENTS = 14;
const LINE_TOP_Y = 4.2;     // 鱼线顶端（水面之上、画面之外）
const AIR_SECONDS = 2.3;    // 出水到起获的演出时长
const FREE_CLIMAX_GAP = 12; // 免费巨物两次特写的最小间隔（秒）
const PAID_CLIMAX_GAP = 5;  // 付费神竿两次特写的最小间隔（秒）

// ==================== 2. 模型工具 ====================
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

const BUSY = new Set(['bite', 'hooked', 'tired', 'air', 'duel']); // 在钩上、正在对决的鱼：不接受别的指挥
const rnd = (a, b) => a + Math.random() * (b - a);

const wrapAngle = (a) => a - Math.round(a / (Math.PI * 2)) * Math.PI * 2; // 归到 -π ~ π，不用循环，数值再离谱也不会卡住

// ==================== 3. FishStage 核心类 ====================
// 手机：屏幕小、发热快，单独用一档省力的画质。直播软件和电脑不受影响
export const PHONE = window.matchMedia('(pointer: coarse)').matches && Math.min(screen.width, screen.height) < 600;

export class FishStage {
  // roam：四个钓位分在大地图的四处地形，镜头在它们之间游过去（live.html）；否则四个钩子聚在一起，换钓位时整片水域跟着换（index.html）
  constructor(canvas, callbacks = {}, { roam = false } = {}) {
    this.roam = roam; this.ox = SPOT_X[1]; this.trip = null; this.tripV = 0; // ox：镜头停在大地图的哪里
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
    this.lures = []; // 水里正在落的蚯蚓、碎饵：{ pos, t, r, eat? }，附近的鱼会去抢
    this.loadedSpecies = [];
    this.loadedSet = new Set();
    this._loadingPromise = null;
    this.showcase = null; // { fish, motionId }
    this.hooks = [];
    this.slowMoTimer = 0;
    this.extTemplates = new Map();
    this.crayfish = null;
    this.disturbTimer = 0;
    this.shakeTime = 0;
    this.duel = null;       // 对决导演（live.html 用）；没有它就是原来的随机咬钩
    this.freezeT = 0;       // 顿帧：大事发生的那一下，画面停一小会儿
    this._shake = new THREE.Vector3();
    this.lastClimaxAt = -999;
    this.lastPaidClimaxAt = -999;
    this.owed = [];              // 付了费但还没播出来的金竿：{ user, hookIdx }，有空钩就补上
    this.homeCam = 'underwater'; // 主播选的常驻机位，特写结束后回到这里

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
    this.world = new WaterWorld(this); if (PHONE) this.world.post.samples = 2;
    this.tackle = new Tackle(this.world, this.scene, this.pond);
    this.gifts = new GiftFx(this);
    this._initHooks();
    this._fitResolution(true);
  }

  _initRenderer() {
    this.renderer = new THREE.WebGLRenderer({
      canvas: this.canvas,
      alpha: true,
      antialias: false, // 抗锯齿在高动态范围画布里做
      powerPreference: 'high-performance'
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping; // 仅在「背景视频」模式直接上屏时生效，平时由后期合成负责
    this.renderer.toneMappingExposure = 1.18;
    // 24h 直播：显卡驱动重置导致画面丢失时自动重载，积分和名次有本地存档
    this.canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); setTimeout(() => location.reload(), 1500); });

    this.scene = new THREE.Scene();
    this.pond = new THREE.Group(); // 水里的一切：从水面上看时整体按折射后的「视深」压浅
    this.scene.add(this.pond);

    this.camera = new THREE.PerspectiveCamera(42, this.W / this.H, 0.02, 240);
    this.camera.position.set(0, 0.02, 3.35);
    this.camera.lookAt(this._camLookCur);
  }

  // 主光、轮廓光、补光由水世界按「水下 / 水上」切换；这里只有跟随巨物的追光
  _initLights() {
    this.spotLight = new THREE.SpotLight(0xffe199, 0, 8, Math.PI / 4, 0.65, 1.1);
    this.spotLight.position.set(0.3, 2.2, 1.9);
    this.spotLight.target.position.set(0, 0, 0.35);
    this.spotLight.layers.enableAll();
    this.scene.add(this.spotLight);
    this.scene.add(this.spotLight.target);
  }

  // 按画面真实显示的高度决定渲染精度：直播软件里 1080×1920 就按 1080×1920 渲染，不再糊；太卡会自动降一档
  _fitResolution(force = false) {
    const box = this.canvas.getBoundingClientRect(), shown = box.height > 40 ? (box.height * (window.devicePixelRatio || 1)) / this.H : 1.5;
    const want = Math.max(0.75, Math.round(Math.max(1, Math.min(PHONE ? 1.375 : 2, shown)) * (this.qualityK ?? 1) * 8) / 8);
    this.textRatio = PHONE ? Math.max(1, Math.min(1.75, shown)) : want; // 文字层单独算：画面降了，字还是清楚的
    if (!force && want === this._ratio) return;
    this._ratio = this.ratio = want;
    this.renderer.setPixelRatio(want);
    this.renderer.setSize(this.W, this.H, false);
    const w = Math.round(this.W * want), h = Math.round(this.H * want);
    this.world.resize(w, h);
    this.tackle.lineU.uRes.value.set(w, h);
  }
  _watchSpeed(rawDt) {
    this._fitT = (this._fitT ?? 0) + rawDt;
    if (this._fitT < 1) return;
    this._fitT = 0;
    if (PHONE) { this._watchPhone(rawDt); this._fitResolution(); return; }
    this._slow = !document.hidden && rawDt < 0.3 && this.fps < 25 ? (this._slow ?? 0) + 1 : 0;
    if (this._slow >= 8 && (this.qualityK ?? 1) > 0.5) { this._slow = 0; this.qualityK = (this.qualityK ?? 1) * 0.8; this.world.quality -= 1; }
    this._fitResolution();
  }
  // 手机：连着三秒不到 50 帧就降一档，最多降三档；降了也没变快（省电模式锁 30 帧、手机发烫限速），就退回清楚的那一档，不再折腾
  _watchPhone(rawDt) {
    const P = this._ph ??= { slow: 0, step: 0, wait: 6, was: 0, off: false };
    if (document.hidden || rawDt > 0.3) { P.wait = 4; P.slow = 0; return; } if (P.off || P.wait-- > 0) return;
    if (P.was) { const better = this.fps > P.was * 1.08; if (!better) { this.qualityK = (this.qualityK ?? 1) / 0.82; P.off = true; return; } P.was = 0; }
    P.slow = this.fps < 50 ? P.slow + 1 : 0;
    if (P.slow >= 3 && P.step < 3) { P.slow = 0; P.step++; P.was = this.fps; P.wait = 3; this.qualityK = (this.qualityK ?? 1) * 0.82; if (P.step > 1) this.world.quality -= 1; }
  }
  // ==================== 大地图：镜头在四处地形之间游过去 ====================
  // 画面坐标始终以镜头为中心，动的是地图：一切算在「镜头附近」的东西都不用改
  spotX(i) { return SPOT_X[i] - this.ox; }
  spotName(i = this.currentSpot) { const d = SPOT_DEFS[i]; return this.realm === 'marine' ? d.sea : d.land; }
  _seatHooks() { this.hooks.forEach((h, i) => { h.basePos.x = this.roam ? this.spotX(i) + HOOK_OFF[i] : HOOK_SLOTS[i].pos.x; h.far = Math.abs(h.basePos.x) > 2.2; }); }
  // 去 i 号钓位；fast：付费特效等着播，快一点。返回还有多远
  travelTo(i, fast = false) {
    const to = SPOT_X[i], d = Math.abs(to - this.ox); this.currentSpot = i; if (d < 0.012) { this.trip = null; return 0; }
    if (this.trip) { this.trip.to = to; this.trip.i = i; this.trip.fast ||= fast; } else this.trip = { to, i, fast };
    return d;
  }
  _travel(dt) {
    const t = this.trip; if (!t) { this.tripV *= Math.exp(-dt * 5); return; }
    const far = t.to - this.ox, top = t.fast ? 2.5 : 0.95, want = THREE.MathUtils.clamp(far * 1.5, -top, top), slower = Math.abs(want) < Math.abs(this.tripV) || want * this.tripV < 0, a = (slower ? 5 : t.fast ? 3 : 0.7) * dt;
    this.tripV += THREE.MathUtils.clamp(want - this.tripV, -a, a); let dx = this.tripV * dt; if (Math.abs(far) < 0.01 || (dx * far > 0 && Math.abs(dx) >= Math.abs(far))) { dx = far; this.trip = null; }
    this.ox += dx; this._shift(dx);
  }
  // 镜头往前走了 dx：水里的一切留在原地，也就是在画面里往后退 dx
  _shift(dx) {
    this._seatHooks(); for (const f of this.fishList) { f.pos.x -= dx; f.actor.object.position.x = f.pos.x; }
    const own = new Set(this.gifts.worms.map((w) => w.pos)); for (const l of this.lures) if (!own.has(l.pos)) l.pos.x -= dx; // 蚯蚓自己的位置下面会挪
    if (this.crayfish) this.crayfish.root.position.x -= dx; for (const h of this.hooks) if (h.whip) h.whip.p.x -= dx;
    this.gifts.shift(dx); this.tackle.shift(dx); this.world.shift(dx);
  }
  // 送给看不见的钓位的饵：就在眼前落下去，送礼的人一定看得到
  near(h) { const b = h.basePos; return Math.abs(b.x) < 0.9 ? b : (this._near ??= new THREE.Vector3()).set(Math.sign(b.x) * 0.36, b.y, b.z); }

  _emitFightBubble(originPos, count = 2) {
    this.world.bubbles(originPos, count, 0.11, 0.019, 0.12);
  }
  _initHooks() {
    HOOK_SLOTS.forEach((cfg, idx) => {
      const group = new THREE.Group();
      group.position.copy(cfg.pos);
      this.pond.add(group);

      const sinker = this.tackle.makeSinker();
      sinker.position.set(0, 0.13, 0);
      group.add(sinker);

      const hookMesh = this.tackle.makeHook();
      hookMesh.rotation.y = 0.35 - idx * 0.22;
      group.add(hookMesh);

      const dough = this.tackle.makeDough();
      dough.position.set(-0.016, -0.016, 0);
      group.add(dough);

      // 鱼线：始终朝向镜头的细带，挂嘴时直接连到 fish.getMouth() 世界坐标
      const line = this.tackle.makeLine(LINE_SEGMENTS);
      const float = this.tackle.makeFloat();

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
        line,
        float,
        dip: 0, dipV: 0,                       // 浮漂：位置、速度
        sway: { x: 0, y: 0, vx: 0, vy: 0 },    // 饵被碰一下以后的晃动
        duel: false, tip: null, enter: null, whip: null, lift: 0, // 对决：占用中、线从哪边拉过来、入水点、断线回弹；别人搏鱼时收线让位
        chumTimer: 0,
        phase: 'waiting', // 'waiting' | 'bite' | 'hooked' | 'tired' | 'air' | 'caught' | 'broken'
        phaseTimer: 0,
        tension: 0,
        assist: 0,
        hooked: null,
        strike: null // 已经有鱼认准这根钩冲过来：{ fish, paidUser, t }
      };
      this.hooks.push(hook);
    });
    this._seatHooks(); for (const h of this.hooks) { h.group.position.copy(h.basePos); this._updateLineGeometry(h, h.group.position, 0); }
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
        for (const id of stillMissing) if (fishStats(id)) this.loadedSet.add(id); // 个别鱼种下载失败时库不会报错，只记真正就绪的，下次切换会再试
        if (!ids.some((id) => this.loadedSet.has(id))) throw new Error('鱼种下载失败');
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
    while (!initialIds.some((id) => this.loadedSet.has(id))) {
      try { await this.ensureSpeciesLoaded(initialIds); } catch {
        this.cb.onLog?.('鱼没有下载成功，3 秒后重试');
        await new Promise((r) => setTimeout(r, 3000));
        if (this._disposed) return;
      }
    }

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
        this.world.adopt(root);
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

    this.gifts.load(wormTpl, normalizeToLength);

    // 闹窝 3D 小龙虾
    const cfTpl = this.extTemplates.get('crayfish');
    if (cfTpl) {
      const root = SkeletonUtils.clone(cfTpl.scene);
      normalizeToLength(root, 0.28);
      this.world.adopt(root);
      root.visible = false;
      const mixer = new THREE.AnimationMixer(root);
      const clip = cfTpl.animations[0];
      if (clip) mixer.clipAction(clip).play();
      this.pond.add(root);
      this.crayfish = { root, mixer };
    }

    await this.world.loading;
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

  _getRealmSpecies(realm = this.realm) {
    if (realm === 'freshwater') return FRESHWATER_SPECIES;
    if (realm === 'marine') return MARINE_SPECIES;
    return FISH_SPECIES;
  }

  _pickSpecies(preferGiant = false) {
    const basePool = this._getRealmSpecies();
    const pool = preferGiant
      ? basePool.filter((s) => s.tier === 'hero' || s.tier === 'giant' || s.tier === 'boss')
      : basePool;
    const ready = pool.filter((s) => this.loadedSet.has(s.id)), activePool = ready.length > 0 ? ready : basePool; // 只从已经下载好的鱼种里挑
    const total = activePool.reduce((sum, s) => sum + s.prob, 0);
    let r = Math.random() * total;
    for (const s of activePool) {
      r -= s.prob;
      if (r <= 0) return s;
    }
    return activePool[0];
  }

  // home：守在哪处地形；null = 跟着镜头走
  _spawnFish(spec, spawnEdge = false, customPos = null, home = null, cm = null) {
    const cmBase = spec.minCm + Math.random() * (spec.maxCm - spec.minCm);
    const weightScale = 0.78 + Math.sqrt(this.params.weightMult) * 0.22;
    const lengthCm = cm ?? Math.min(130, cmBase * weightScale);
    let actor;
    try {
      actor = createFish(spec.id, lengthCm);
    } catch {
      return null;
    }
    if (!actor) return null;

    actor.setDetail(!PHONE && (spec.tier === 'hero' || spec.tier === 'giant' || spec.tier === 'boss') ? 'high' : 'auto');
    actor.setMotion('swim');

    const dir = Math.random() < 0.5 ? 1 : -1, hx = home === null ? 0 : this.spotX(home);
    const yaw = dir > 0 ? Math.PI / 2 : -Math.PI / 2;
    const pos = customPos
      ? customPos.clone()
      : new THREE.Vector3(
          spawnEdge && Math.abs(hx) < 2.6 ? -dir * (1.36 + Math.random() * 0.25) : hx + (Math.random() - 0.5) * 1.7,
          (Math.random() - 0.5) * 1.15 - 0.04,
          -0.55 + Math.random() * 1.0
        );

    actor.object.position.copy(pos);
    actor.object.rotation.order = 'YXZ'; // 先抬头低头，再转身
    actor.object.rotation.y = yaw;
    this.world.adopt(actor.object);
    this.pond.add(actor.object);

    const f = {
      spec,
      actor,
      lengthCm,
      weightJin: +(spec.baseKg * 2 * (lengthCm / ((spec.minCm + spec.maxCm) * 0.5)) * this.params.weightMult).toFixed(1),
      pos,
      yaw, pitch: 0, bank: 0,
      bored: rnd(0, 18), // 刚闻过饵：这几秒对钩子没兴趣（只在有对决导演时起作用）
      baseSpeed: spec.speed * (0.88 + Math.random() * 0.24),
      desiredSpeed: spec.speed,
      turnRate: 0,
      aiState: 'patrol', // 'patrol' | 'approach' | 'inspect' | 'range' | 'bite' | 'hooked' | 'tired' | 'air' | 'flee' | 'despawn'
      targetHookId: -1,
      stateTimer: 0,
      bobPhase: Math.random() * Math.PI * 2,
      preferY: pos.y,
      preferZ: pos.z,
      home: home ?? this.currentSpot, follow: home === null, slot: rnd(-0.62, 0.62), // 跟着镜头走的时候，待在画面的哪个位置
      bold: rnd(0, 1), play: rnd(0, 1), greed: rnd(0, 1), act: null, // 性格：胆子、贪玩、贪吃；act：正在和谁互动（fish-social.js）
      mouthWorld: new THREE.Vector3(),
      fleeDir: dir,
      owner: null, // 这条鱼代表哪位观众
      hold: 0,     // 主人正在说话：留在画面中间靠前的位置（秒）
      trick: null  // 口令动作：{ kind: 'dash' | 'spin' | 'bite' | 'strike', t, dir }
    };
    this.fishList.push(f);
    return f;
  }

  // 鱼的总数：一部分跟着镜头走，其余的分守四处地形。镜头到哪里，画面里都有 fishDensity 条左右
  _quota() { const d = Math.round(this.params.fishDensity); if (!this.roam) return { follow: d, stay: 0 }; const follow = Math.min(FOLLOW_MAX, Math.round(d * 0.5)); return { follow, stay: Math.max(1, d - follow) }; }
  syncFishDensity(gentle = false) { // gentle：平时悄悄补齐，看得见的鱼不会凭空消失
    const q = this._quota(), first = this.fishList.length === 0;
    if (first) { // 先补足当前水域代表性主角鱼，确保首帧即惊艳
      const showcase = this.realm === 'freshwater'
        ? ['black_carp', 'kohaku_koi', 'grass_carp', 'crucian', 'sharpbelly', 'yellow_catfish', 'bitterling', 'grass_carp', 'crucian', 'kohaku_koi']
        : this.realm === 'marine'
          ? ['madai', 'seabass', 'buri', 'kihada', 'aji', 'kasago', 'kurodai', 'saba', 'isaki', 'katakuchi']
          : ['black_carp', 'kohaku_koi', 'madai', 'grass_carp', 'seabass', 'yellow_catfish', 'kasago', 'crucian', 'bitterling', 'kihada'];
      for (const id of showcase) {
        if (this.fishList.length >= q.follow) break;
        const spec = FISH_SPECIES.find((s) => s.id === id);
        if (spec) this._spawnFish(spec, false);
      }
      const lead = this.realm === 'marine' ? [['madai', -0.08, 0.04, 0.52], ['kihada', 0.18, 0.34, -0.18], ['seabass', -0.28, -0.26, 0.25]] : [['black_carp', -0.08, 0.22, 0.12], ['kohaku_koi', 0.14, -0.02, 0.44], ['grass_carp', -0.26, -0.26, 0.24]];
      lead.forEach(([id, x, y, z], i) => { const f = this.fishList.find((v) => v.spec.id === id); if (f) { f.pos.set(x, y, z); f.preferY = y; f.preferZ = z; f.yaw = i % 2 ? -Math.PI / 2 : Math.PI / 2; } });
    }
    const spots = this.roam ? SPOT_DEFS.map((d) => d.id) : [], max = Math.max(FISH_MAX, q.follow + q.stay * spots.length);
    const fill = (have, want, home) => { for (let n = have; n < want && this.fishList.length < max; n++) if (!this._spawnFish(this._pickFor(home), !first, null, home)) return; }; // 鱼种没就绪就先少一条，绝不能在这里空转，否则整个画面定住
    fill(this.fishList.filter((f) => f.follow).length, q.follow, null);
    for (const i of spots) fill(this.fishList.filter((f) => !f.follow && f.home === i).length, q.stay, i);
    // 超出时优先移除看不见的、空闲的小鱼
    const spare = (ok) => { let bi = -1, bs = -99; this.fishList.forEach((f, i) => { if (!ok(f) || (gentle && Math.abs(f.pos.x) < 1.7) || f.aiState !== 'patrol' || f.trick?.kind === 'strike' || f.owner || f.act) return; const v = Math.min(3, Math.abs(f.pos.x)) - (f.spec.tier === 'boss' ? 4 : 0); if (v > bs) { bs = v; bi = i; } }); if (bi < 0) return false; this.fishList.splice(bi, 1)[0].actor.dispose(); return true; };
    const trim = (ok, max) => { while (this.fishList.filter(ok).length > max && spare(ok)); };
    trim((f) => f.follow, q.follow); for (const i of spots) trim((f) => !f.follow && f.home === i, q.stay);
  }
  _pickFor(home) {
    const big = (s) => s.tier === 'boss' || s.tier === 'giant' || s.id === 'kihada', mine = this.fishList.filter((f) => (home === null ? f.follow : !f.follow && f.home === home) && big(f.spec)).length;
    for (let k = 0; k < 8; k++) { const s = this._pickOne(home); if (!big(s) || mine < (home === null ? 2 : 1)) return s; } // 大鱼一多，画面就挤成一堆：每群最多两条，每处地形守着一条
    return this._pickOne(home);
  }
  _pickOne(home) {
    if (home !== null && Math.random() < 0.7) { const pool = this._getRealmSpecies().filter((s) => SPOT_DEFS[home].fish.includes(s.id) && this.loadedSet.has(s.id)); if (pool.length) return pool[Math.floor(Math.random() * pool.length)]; }
    return this._pickSpecies(false);
  }
  // 跟着走的鱼太多就留几条在这里，太少就叫几条跟上：每秒看一次
  _balance(dt) {
    if (!this.roam || (this._balT = (this._balT ?? 0) - dt) > 0) return; this._balT = 1.3; const q = this._quota(), F = this.fishList.filter((f) => f.follow && !BUSY.has(f.aiState) && !f.trick && !f.act && Math.abs(f.pos.x) < FAR);
    if (this.trip) return; if ((this._tidyT = (this._tidyT ?? 0) + 1) > 6 && !this.duel?.hush) { this._tidyT = 0; this.syncFishDensity(true); } // 每隔几秒看一眼各处的鱼够不够
    const all = this.fishList.filter((f) => f.follow).length;
    if (all > q.follow + 1) { const f = F.filter((v) => !v.owner).sort((a, b) => Math.abs(b.pos.x) - Math.abs(a.pos.x))[0] ?? (all > FOLLOW_MAX ? F.sort((a, b) => (a.owner?.last ?? 0) - (b.owner?.last ?? 0))[0] : null); if (f) { f.follow = false; f.home = this.currentSpot; } }
    else if (all < q.follow) { const f = this.fishList.find((v) => !v.follow && !v.sent && v.home === this.currentSpot && !BUSY.has(v.aiState) && !v.goto); if (f) f.follow = true; }
  }
  // 把看不见的鱼叫到眼前：从画面边上游进来（它的主人说话了）
  summon(f) {
    if (BUSY.has(f.aiState) || f.trick?.kind === 'strike') return; f.goto = f.sent = false; f.follow = true; if (Math.abs(f.pos.x) < 1.5) return;
    const d = Math.random() < 0.5 ? 1 : -1; f.pos.set(-d * (1.32 + f.actor.length * 0.3), rnd(-0.35, 0.3), rnd(-0.1, 0.3)); f.yaw = d * Math.PI / 2; f.act = null; f.actor.object.position.copy(f.pos);
  }
  // 鱼主人说「去3号」「去石洞」：鱼自己游过去，待在那里
  sendTo(f, i) { if (!this.roam || BUSY.has(f.aiState) || f.trick?.kind === 'strike') return false; f.follow = false; f.sent = true; f.home = i; f.goto = Math.abs(this.spotX(i)) > 0.5; f.act = null; f.trick = null; return true; }

  // ==================== 4. 外部控制接口 ====================
  async setRealm(realm) {
    if (!['freshwater', 'marine', 'all'].includes(realm)) return;
    const here = () => this.realm === realm && this.fishList.length > 0;
    this._wantRealm = realm; // 连续快切时以最后一次选择为准
    if (here()) return;
    this.clearShowcase(false);
    // 目标水域的鱼种第一次用到才下载；下载完之前，原来的水域照常钓鱼
    try {
      await Promise.all([this.ensureSpeciesLoaded(this._getRealmSpecies(realm).map((s) => s.id)), this.world.prepare(realm)]);
    } catch {
      this.cb.onLog?.('鱼种没有下载成功，还留在原来的水域，请稍后再切一次');
      return;
    }
    if (this._wantRealm !== realm || here()) return;
    this.realm = realm;
    this.world.setRealm(realm); // 水色、湖底 / 海床、光线一起换
    // 安全复位正在咬钩的鱼钩与机位
    this.gifts.clear();
    this.duel?.cancel(6);
    const paid = this.hooks.filter((h) => h.hooked?.paid || h.strike?.paidUser).map((h) => [h.id, h.hooked?.user || h.strike.paidUser]);
    for (const h of this.hooks) {
      h.hooked = h.strike = null;
      h.phase = 'waiting';
      h.tension = 0; h.whip = h.tip = null; h.duel = false;
      this._syncBaitVisual(h);
    }
    for (const f of this.fishList) f.actor.dispose();
    this.fishList = [];
    this.setCameraMode(this.homeCam);
    if (this.assetsReady) this.syncFishDensity();
    for (const [hookIdx, user] of paid) this.owed.push({ user, hookIdx }); // 送了金竿还没播完的，换水域后接着播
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
    if (normalized !== 'climax') this.homeCam = normalized; // 特写结束后回到主播选的机位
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
      this.world.adopt(actor.object);
      this.pond.add(actor.object);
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
    if (resetCam) this.setCameraMode(this.homeCam);
  }

  setAutoDirector(on) {
    this.autoDirector = Boolean(on);
  }

  selectSpot(spotIdx) {
    const i = Math.max(0, Math.min(SPOT_DEFS.length - 1, spotIdx));
    this.setCameraMode('underwater'); this.travelTo(i, true); // 镜头真的游过去，不是闪一下
    this.cb.onLog?.(`前往 ${i + 1}号 · ${this.spotName(i)}`);
    this.gifts.after(1.6, () => this.triggerChum(Math.min(this.roam ? 3 : 2, i)));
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
    h.baitId = baitId; h.fed = this.time;
    this._syncBaitVisual(h);
    return baitId === 'lollipop' || baitId === 'sunglasses' ? this.triggerChum(h.id) : null;
  }

  triggerChum(hookIdx) {
    const h = this.hooks[hookIdx];
    if (!h) return null;
    // 真的有一团饵从水面落下来，到钩边散成窝料，鱼才开始往这边聚
    h.fed = this.time; const at = this.near(h).clone();
    return this.tackle.throwBall(h, true, () => { h.chumTimer = 14; if (at.x !== h.basePos.x) this.lures.push({ pos: at, t: 5, r: 0.9 }); });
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
    if (this.duel && (this.duel.locked || this.duel.phase !== 'calm')) { if (this.duel.locked) return false; this.duel.cancel(7); } // 正在搏鱼：等这一场打完；还没咬钩：让金竿先来
    this.clearShowcase(false);
    let h = this.hooks[hookIdx];
    const idle = (x) => x?.phase === 'waiting' && !x.strike && !x.duel;
    if (!idle(h)) h = this.hooks.find(idle);
    if (!h) return false;
    if (this.roam) { this.wantAt = this.time; if (Math.abs(h.basePos.x) > 0.9 || (this.trip && this.trip.i !== h.id)) { this.travelTo(h.id, true); return false; } } // 金竿在别的钓位：镜头先赶过去，到了再播

    const freeFish = this.fishList.filter((f) => ['patrol', 'approach', 'inspect', 'range'].includes(f.aiState) && f.trick?.kind !== 'strike');
    if (freeFish.length === 0) return false;
    const close = freeFish.filter((f) => Math.abs(f.pos.x) < 1.8); if (close.length) freeFish.splice(0, freeFish.length, ...close); // 只叫附近的鱼

    let chosen = forceGiant
      ? freeFish.find((f) => f.spec.tier === 'boss' || f.spec.tier === 'giant')
        || freeFish.find((f) => f.spec.tier === 'hero')
        || freeFish[0]
      : freeFish[0];

    if (forceGiant && !['boss', 'giant', 'hero'].includes(chosen.spec.tier)) { // 水里恰好没有大鱼：挑一条（优先没主人的）变成大鱼，金竿不会钓上小白条
      const pool = this._getRealmSpecies().filter((s) => ['boss', 'giant', 'hero'].includes(s.tier) && this.loadedSet.has(s.id)), from = freeFish.find((f) => !f.owner) || chosen;
      if (pool.length) { chosen = this.swapSpecies(from, pool[Math.floor(Math.random() * pool.length)].id); if (chosen.owner) chosen.owner.fish = chosen; }
    }

    // 鱼从它所在的地方全速冲过来咬，不是凭空出现在钩边
    if (Math.abs(chosen.pos.x) > 1.8) this.summon(chosen); chosen.act = null;
    chosen.trick = { kind: 'strike', t: 2.2 };
    chosen.aiState = 'patrol';
    h.strike = { fish: chosen, forceGiant, paidUser };
    return true;
  }

  // 观众口令让自己的鱼做动作
  fishTrick(f, kind) {
    if (BUSY.has(f.aiState) || f.trick?.kind === 'strike') return false;
    f.trick = { kind, t: { dash: 1.7, spin: 2.1, bite: 6 }[kind], dir: Math.random() < 0.5 ? 1 : -1 };
    if (kind !== 'bite') this.world.bubbles(f.pos, 6, f.lengthCm * 0.002, 0.014);
    return true;
  }

  // 观众报鱼名：把他的鱼换成那个鱼种，一团气泡过后就是新鱼，位置、朝向、主人都不变
  // cm、jin：养大的鱼按自己的个头来（同一种鱼也重新换一条合身的）
  swapSpecies(f, id, cm = null, jin = null, puff = 1) {
    const spec = this._getRealmSpecies().find((s) => s.id === id), i = this.fishList.indexOf(f);
    if (!spec || i < 0 || (f.spec === spec && !cm) || !this.loadedSet.has(id) || BUSY.has(f.aiState) || f.trick?.kind === 'strike') return f;
    const n = this._spawnFish(spec, false, f.pos, null, cm);
    if (!n) return f;
    if (jin) n.weightJin = jin;
    this.fishList.pop();
    this.fishList[i] = n;
    n.yaw = f.yaw; n.owner = f.owner; n.hold = f.hold; n.follow = f.follow; n.home = f.home; n.slot = f.slot; n.goto = f.goto; n.sent = f.sent; if (f.act?.k === 'show' || f.act?.k === 'drive') { n.act = f.act; n.pitch = f.pitch; n.bank = f.bank; } f.act = null; n.bold = f.bold; n.play = f.play; n.greed = f.greed;
    if (puff) this.world.bubbles(n.pos, Math.round(30 * puff), 0.05 + Math.max(f.lengthCm, n.lengthCm) * 0.0028, 0.022, 0.05);
    f.actor.dispose();
    return n;
  }

  // 巨物：一条比平时都大的鱼，出现在看不见的深处
  spawnBoss() {
    const spec = this._getRealmSpecies().find((s) => s.tier === 'boss' && this.loadedSet.has(s.id)); if (!spec) return null;
    const f = this._spawnFish(spec, false, new THREE.Vector3(-0.05, 0.05, -3.4), null, 128); if (!f) return null;
    f.weightJin = Math.round(rnd(68, 128)); f.boss = true; f.follow = false; f.bold = 1; return f;
  }
  retire(f) { const i = this.fishList.indexOf(f); if (i < 0) return; this.fishList.splice(i, 1); f.actor.dispose(); }

  // 鱼背上方一点在画面里的位置，给名字和气泡当锚点
  fishAnchor(f, out) {
    const p = this.world.at(f.pos);
    this._tmpA.set(p.x, p.y + (f.aiState === 'air' ? 0.52 : 0.17 * this.pond.scale.y) * f.actor.length + 0.03, p.z).project(this.camera);
    out.x = (this._tmpA.x * 0.5 + 0.5) * this.W;
    out.y = (-this._tmpA.y * 0.5 + 0.5) * this.H;
    return out;
  }

  // ==================== 5. 钓获状态机 ====================
  _startBite(h, fish, forceGiant = false, paidUser = null) {
    const isGiant = forceGiant || fish.spec.tier === 'giant' || fish.spec.tier === 'boss' || fish.weightJin >= 15;
    const isBoss = forceGiant || h.baitId === 'sunglasses';
    const displayWeight = isBoss
      ? Math.max(fish.weightJin, +(fish.spec.baseKg * 2 * (1.5 + Math.random() * 0.6) * this.params.weightMult).toFixed(1)) // 比这种鱼平常的个头大一半到一倍，懂鱼的人看着也不离谱
      : fish.weightJin;

    h.strike = null;
    fish.trick = null; fish.act = null; if (!isGiant) this.social?.startle(h.basePos.x, h.basePos.y, h.basePos.z, 0.8); // 旁边的鱼吓一跳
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
      owner: fish.owner, // 被钓上来的是哪位观众的鱼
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

  // ---- 对决：咬住、拉上来、切线。什么时候分胜负由 duel 决定，不走定时器 ----
  freeze(sec) { this.freezeT = Math.max(this.freezeT, sec); }
  hookUp(h, fish, card) {
    h.strike = null; fish.trick = null; h.phase = 'hooked'; h.phaseTimer = 99; h.tension = 0.9; h.assist = 0;
    h.hooked = { fish, user: card.angler?.name || h.user, weightJin: fish.weightJin, speciesCn: fish.spec.cn, isGiant: true, isBoss: false, owner: fish.owner, paid: false, duel: true, cinematic: this.autoDirector, breached: false, breakRate: 0 };
    fish.targetHookId = h.id; this._syncBaitVisual(h);
    this.cb.onBite?.({ hookId: h.id, user: h.hooked.user, speciesCn: fish.spec.cn, weightJin: fish.weightJin, isGiant: true, duel: true, phase: 'bite' });
  }
  landDuel(h) {
    const f = h.hooked.fish; h.phase = 'tired'; h.phaseTimer = 0.95; h.tension = 0.4; f.aiState = 'tired'; f.actor.setMotion('tired');
    if (this.autoDirector) { this.cameraMode = 'climax'; this.lastClimaxAt = this.time; }
  }
  snapDuel(h) {
    const f = h.hooked.fish; f.actor.object.updateMatrixWorld(true); h.whip = { t: 0, p: f.actor.getMouth(new THREE.Vector3()).applyMatrix4(f.actor.object.matrixWorld) };
    this._finishBreak(h);
  }
  // 对决结束后镜头静静回到常驻机位，不闪白
  _goHome() { if (this.cameraMode === 'climax') { this.cameraMode = this.homeCam; this.transitionTimer = 0.9; } }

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
        h.phaseTimer = info.isGiant ? 3.0 : this.duel ? 2.6 : 1.55;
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
      if (info.duel) return;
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
          h.phaseTimer = info.duel ? AIR_SECONDS + 0.8 : AIR_SECONDS;
          h.tension = 0.62;
          fish.aiState = 'air';
          fish.actor.setMotion('air');
          this.world.setAir(fish.actor.object, fish.actor, true);
          this.world.focusX = h.basePos.x;
          this._emitFightBubble(fish.pos, 8);
        } else {
          this._finishCatch(h);
        }
      }
    } else if (h.phase === 'air') {
      // 鱼头真正穿过水面的那一刻：慢动作 + 涟漪 + 水花
      if (!info.breached && fish.pos.y + fish.actor.length * 0.42 > WATER_TOP_Y) {
        info.breached = true;
        this.world.breach(fish.pos.x, fish.pos.z + this.pond.position.z, fish.actor.length);
        info.dripT = 0;
        if (info.cinematic) this.slowMoTimer = info.duel ? 0.85 : 0.55;
        this.cb.onSplash?.({ cinematic: info.cinematic });
      } else if (info.breached) {
        // 水顺着鱼身流下来，从尾尖和肚皮成串滴落，刚出水时最密
        info.dripT += dt;
        if (fish.pos.y - fish.actor.length * 0.45 < WATER_TOP_Y) this.world.ripple(fish.pos.x + (Math.random() - 0.5) * 0.08, fish.pos.z + this.pond.position.z + (Math.random() - 0.5) * 0.06, 0.06, 0.004, 0.10); // 鱼身还在破水：贴着身体泛起碎沫
        const L = fish.actor.length, n = dt * (150 * Math.exp(-info.dripT * 1.5) + 16);
        for (let k = Math.floor(n) + (Math.random() < n % 1 ? 1 : 0); k > 0; k--) {
          const t = Math.random() ** 0.6;
          this.world.drops(fish.pos.x + (Math.random() - 0.5) * L * 0.12, fish.pos.y + L * (0.36 - t * 0.86), fish.pos.z + this.pond.position.z + 0.03, 1, { out: 0.16, v0: -0.5, v1: 0.25, r: L * 0.05, size: 0.0036 });
        }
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
    if (!info?.duel) this.shakeTime = 0.24;
    if (info?.fish) {
      info.fish.aiState = 'flee';
      info.fish.targetHookId = -1;
      info.fish.fleeDir = info.fish.pos.x >= 0 ? 1 : -1;
      info.fish.actor.setMotion('power');
    }
    if (info?.duel) this._goHome();
    else if (this.autoDirector && !this.hooks.some((x) => x.hooked?.cinematic)) {
      this.transitionTimer = 0.9;
      this.setCameraMode(this.homeCam);
    }
    this.cb.onBreak?.({
      duel: Boolean(info?.duel),
      hookId: h.id,
      user: info?.user || h.user,
      speciesCn: info?.speciesCn || '巨物',
      weightJin: info?.weightJin || 0,
      owner: info?.owner || null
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

    if (info?.duel) this._goHome();
    else if (this.autoDirector && !this.hooks.some((x) => x.hooked?.cinematic)) {
      this.transitionTimer = 0.9;
      this.setCameraMode(this.homeCam);
    }

    this.cb.onCatch?.({
      duel: Boolean(info?.duel), paid: Boolean(info?.paid),
      hookId: h.id,
      user: info?.user || h.user,
      speciesCn: info?.speciesCn || '海鱼',
      weightJin: info?.weightJin || 0,
      isGiant: Boolean(info?.isGiant),
      isBoss: Boolean(info?.isBoss),
      cinematic: Boolean(info?.cinematic),
      owner: info?.owner || null
    });
    if (info?.duel) this.duel?.landed();
  }

  // ==================== 6. 每帧更新与鱼嘴挂线 ====================
  _updateLineGeometry(hook, target, vib = 0) {
    const b = hook.basePos, dry = this.world.fullView, fl = hook.float.position, duel = hook.hooked?.duel && hook.phase === 'hooked', w = hook.whip;
    if (w && hook.phase === 'broken') { // 断线：整根线弹回去，像鞭子一样甩
      const k = Math.min(1, w.t / 0.75), e = 1 - (1 - k) ** 3;
      this.tackle.setLine(hook.line, (t, o) => { const c = t * t * (1 - k) * 0.5; o.set(THREE.MathUtils.lerp(b.x, THREE.MathUtils.lerp(w.p.x, b.x, e), t) + Math.sin(t * 11 - w.t * 26) * c, THREE.MathUtils.lerp(LINE_TOP_Y, THREE.MathUtils.lerp(w.p.y, 2.7, e), t) + Math.cos(t * 9 - w.t * 21) * c * 0.5, THREE.MathUtils.lerp(b.z, w.p.z, t * (1 - e))); });
      hook.line.color.setHex(0xe8fff6); hook.line.opacity = 0.75 * (1 - k); return;
    }
    if (duel && this.duel.shot === 'rod') { // 钓手视角：竿梢 → 入水点 → 鱼嘴
      const T = this.duel.rod.tip, W = hook.enter ?? target, hum = 0.010 * hook.tension;
      this.tackle.setLine(hook.line, (t, o) => { if (t < 0.6) { const k = t / 0.6; o.lerpVectors(T, W, k); o.x += Math.sin(this.time * 58 + k * 9) * hum * Math.sin(k * Math.PI); } else o.lerpVectors(W, target, (t - 0.6) / 0.4); });
      hook.line.color.setHex(hook.tension > 0.86 ? 0xffb08e : 0xf4fffb); hook.line.opacity = 0.9; return;
    }
    if (duel && hook.tip) { // 水下搏鱼：线绷直，斜着拉向竿子那边，越紧抖得越细越快
      const T = hook.tip, hum = 0.004 + 0.012 * hook.tension, sag = (1 - hook.tension) * 0.10;
      this.tackle.setLine(hook.line, (t, o) => { const k = Math.sin(t * Math.PI); o.lerpVectors(T, target, t); o.x += Math.sin(this.time * (46 + 26 * hook.tension) + t * 15) * hum * k; o.y -= sag * k; });
      hook.line.color.setHex(hook.tension > 0.86 ? 0xff9a7c : 0xfff2cf); hook.line.opacity = 0.9; return;
    }
    this.tackle.setLine(hook.line, (t, o) => {
      if (dry && hook.float.visible) { // 水面视角：竿梢 → 浮漂 → 钩
        if (t < 0.6) { const k = t / 0.6; o.set(THREE.MathUtils.lerp(b.x * 2.1, fl.x, k), THREE.MathUtils.lerp(WATER_TOP_Y + 1.75, fl.y + 0.15, k) - Math.sin(k * Math.PI) * 0.10, THREE.MathUtils.lerp(2.6, fl.z, k)); }
        else { const k = (t - 0.6) / 0.4; o.set(THREE.MathUtils.lerp(fl.x, target.x, k), THREE.MathUtils.lerp(fl.y - 0.15, target.y, k), THREE.MathUtils.lerp(fl.z, target.z, k)); }
        return;
      }
      const w = Math.sin(t * Math.PI), sway = w * (vib > 0 ? Math.sin(this.time * 42 + t * LINE_SEGMENTS) * vib : 0.032 * Math.sin(this.time * 1.4 + hook.id));
      o.set(THREE.MathUtils.lerp(b.x, target.x, t) + sway, THREE.MathUtils.lerp(LINE_TOP_Y, target.y, t), THREE.MathUtils.lerp(b.z, target.z, t) + (vib > 0 ? 0 : w * 0.04));
    });
    const tight = hook.phase === 'bite' || hook.phase === 'hooked' || hook.phase === 'air', hot = tight && hook.tension > 0.65, gold = hook.hooked?.paid || hook.strike?.paidUser;
    if (gold) hook.line.color.setRGB(2.6, 1.55, 0.42); // 金竿：线本身在发光
    else hook.line.color.setHex(hot ? 0xff8a72 : tight ? 0xfff0c4 : 0xcfeee6);
    hook.line.opacity = gold || hot ? 0.95 : tight ? 0.85 : 0.5;
  }

  // 浮漂：平时随水轻晃，试探时点动，中鱼黑漂
  _updateFloat(h, dt) {
    const f = h.float, on = Boolean(this.world.fullView) && !h.far && h.lift < 0.5 && ['waiting', 'bite', 'hooked'].includes(h.phase);
    f.visible = on;
    if (!on) return;
    const near = h.phase === 'waiting' && !h.duel && this.fishList.some((q) => (q.aiState === 'inspect' || q.aiState === 'range') && q.pos.distanceTo(h.group.position) < 0.45);
    const want = h.phase === 'waiting' ? (near ? -0.022 - 0.018 * Math.sin(this.time * 7 + h.id) : 0) : h.phase === 'bite' ? -0.10 : -0.20;
    if (h.duel) { h.dipV += (((h.phase === 'hooked' ? -0.46 : 0) - h.dip) * 150 - h.dipV * 8) * Math.min(dt, 0.02); h.dip = Math.max(-0.5, h.dip + h.dipV * Math.min(dt, 0.02)); }
    else h.dip += (want - h.dip) * Math.min(1, dt * (h.phase === 'waiting' ? 6 : 9));
    const pull = h.phase === 'hooked' && !h.duel ? 0.10 : 0;
    f.position.set(h.basePos.x + Math.sin(this.time * 0.8 + h.id * 2) * 0.012 + Math.sin(this.time * 4.4 + h.id) * pull, WATER_TOP_Y - 0.03 + h.dip + h.lift * 1.8 + Math.sin(this.time * 1.7 + h.id) * 0.005, h.basePos.z - 0.35 + Math.cos(this.time * 3.2) * pull);
    f.rotation.set(Math.sin(this.time * 1.1 + h.id) * 0.05, 0, Math.sin(this.time * 1.3 + h.id * 1.7) * 0.06 - h.dip * 0.8);
    h.rip = (h.rip ?? 0) - dt;
    if (h.duel && h.phase === 'waiting' && Math.abs(h.dipV) > 0.08 && h.rip < 0.8) { h.rip = 0.9; this.world.ripple(f.position.x, f.position.z, 0.032, 0.020, 0); }
    if (h.rip <= 0) { h.rip = h.phase === 'waiting' ? (near ? 0.16 : 0.9) : 0.09; this.world.ripple(f.position.x, f.position.z, 0.035, h.phase === 'waiting' ? (near ? 0.010 : 0.003) : 0.022, h.phase === 'hooked' ? 0.05 : 0); }
  }

  _updateCameraGoals() {
    if (this.duel?.frame()) { this._camTargetPos.copy(this.duel.goal.pos); this._camTargetLook.copy(this.duel.goal.look); this._breachCam = false; return; }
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
      // 航拍：升到水面上方俯看四个钓位，清水里能看到鱼影和湖底
      this._camTargetPos.set(Math.sin(this.time * 0.17) * 0.12, WATER_TOP_Y + 1.12, 2.95);
      this._camTargetLook.set(0, WATER_TOP_Y - 0.12, -1.0);
    } else if (this.cameraMode === 'firstperson') {
      // 钓手视角：坐在岸边贴着水面看漂
      this._camTargetPos.set(Math.sin(this.time * 0.21) * 0.05, WATER_TOP_Y + 0.52 + Math.sin(this.time * 0.33) * 0.015, 2.45);
      this._camTargetLook.set(0, WATER_TOP_Y + 0.10, -1.2);
    } else if (this.cameraMode === 'climax' && breachHook) {
      // 出水机位：镜头升到湖面之上，跟拍鱼被提出水面
      const len = breachHook.hooked.fish.actor.length;
      const bx = breachHook.basePos.x;
      this._camTargetPos.set(bx * 0.85 + Math.sin(this.time * 0.5) * 0.08, WATER_TOP_Y + 0.34 + len * 0.3, 0.5 + Math.max(1.5, len * 1.5 + 0.85));
      this._camTargetLook.set(bx * 0.85, WATER_TOP_Y + 0.17 + len * 0.42, 0.5);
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
    if (this.tripV && !this.showcase) { this._camTargetLook.x += THREE.MathUtils.clamp(this.tripV, -1.6, 1.6) * 0.26; this._camTargetPos.y += 0.05 * Math.min(1, Math.abs(this.tripV)); } // 游动的时候微微侧过去，看着前面
  }

  update(rawDt) {
    // 破水瞬间 0.45x 慢动作演出，其余时刻 1.0x
    let timeScale = 1.0;
    if (this.slowMoTimer > 0) {
      this.slowMoTimer = Math.max(0, this.slowMoTimer - rawDt);
      timeScale = THREE.MathUtils.lerp(0.45, 1.0, 1.0 - Math.min(1, this.slowMoTimer / 0.55));
    }
    if (this.freezeT > 0) { this.freezeT -= rawDt; timeScale = 0.03; }
    const dt = rawDt * timeScale;

    this.time += dt;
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

    this._travel(dt); this._balance(dt);
    this.duel?.tick(dt, rawDt); this.social?.tick(dt);

    // 鱼钩状态、红蚯蚓微光与窝料更新
    for (const h of this.hooks) {
      if (h.chumTimer > 0) h.chumTimer = Math.max(0, h.chumTimer - dt);
      if (h.chumTimer > 0 && !h.far && !this.duel?.close && Math.random() < dt * 7) { // 窝料持续雾化：细碎颗粒往下飘
        this.tackle.crumb(h.basePos.x + (Math.random() - 0.5) * 0.24, h.basePos.y + 0.26, h.basePos.z - 0.06, 1, { r: 0.05, v: 0.05 });
        if (Math.random() < 0.10) this.world.puffs(h.basePos.x, this.world.at(h.basePos).y + 0.05, h.basePos.z + this.pond.position.z - 0.08, 1, { r: 0.08, size: 0.24, v: 0.04, up: 0.02, life: 4, color: [0.165, 0.098, 0.040], alpha: 0.16 });
      }
      if (h.worm) h.worm.mixer.update(dt * 1.25);

      const bob = h.phase === 'waiting' ? Math.sin(this.time * 1.9 + h.id) * 0.018 : 0;
      const q = h.sway, sd = Math.min(dt, 0.02); q.vx += (-q.x * 120 - q.vx * 5) * sd; q.vy += (-q.y * 150 - q.vy * 7) * sd; q.x += q.vx * sd; q.y += q.vy * sd; // 饵被啄一下：荡开再慢慢停
      if (h.whip && (h.whip.t += dt) > 0.8) h.whip = null;
      h.lift += ((this.duel?.clear && !h.duel && h.phase === 'waiting' && !h.strike ? 1 : 0) - h.lift) * (1 - Math.exp(-dt * 2.6)); if (h.lift < 0.002) h.lift = 0; // 有人中了大鱼：别的钓位把线收起来让开，打完再放下去
      h.group.position.set(h.basePos.x + q.x, h.basePos.y + bob + q.y + h.lift * 2.6, h.basePos.z); h.line.mesh.visible = h.group.visible = h.lift < 0.96 && !h.far;
      this._advanceHookPhase(h, dt);
      this._updateFloat(h, dt);
    }

    // 闹窝小龙虾
    if (this.crayfish && this.crayfish.root.visible) {
      this.crayfish.root.position.x -= dt * 0.46;
      this.crayfish.mixer.update(dt * 1.4);
      if (this.disturbTimer <= 0) this.crayfish.root.visible = false;
    }

    // 冲过来的鱼万一没了（换水域、被移走），换一条接着冲：付费特效不会白送
    for (const h of this.hooks) if (h.strike && (h.strike.fish.trick?.kind !== 'strike' || !this.fishList.includes(h.strike.fish))) { if (h.strike.paidUser) this.owed.push({ user: h.strike.paidUser, hookIdx: h.id }); h.strike = null; }
    if (this.owed.length && this.triggerDemoBite(true, this.owed[0].hookIdx, this.owed[0].user)) this.owed.shift();

    for (let i = this.lures.length - 1; i >= 0; i--) if (this.lures[i].dead || (this.lures[i].t -= dt) <= 0) this.lures.splice(i, 1);

    const showing = this.fishList.some((f) => f.act?.k === 'show');
    // 轻度 Boids 防穿模（仅对自由游动鱼）
    for (let i = 0; i < this.fishList.length; i++) {
      const a = this.fishList[i];
      if (a.far || BUSY.has(a.aiState)) continue;
      for (let j = i + 1; j < this.fishList.length; j++) {
        const b = this.fishList[j];
        if (b.far || BUSY.has(b.aiState) || (a.act && b.act && (a.act.m === b || b.act.m === a || a.act.m === b.act.m))) continue; // 正在互相打招呼、结队的，本来就要靠近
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

      f.far = Math.abs(f.pos.x) > FAR && !BUSY.has(f.aiState); a.object.visible = !f.far;
      if (f.aiState === 'duel') continue; // 对决里的鱼由 duel.js 指挥
      if (f.far) { this._swimFar(f, dt); continue; }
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
        f.yaw += wrapAngle((Math.sin(f.yaw) >= 0 ? 1 : -1) * Math.PI / 2 - f.yaw) * Math.min(1, dt * 7); // 咬住时顺势摆正，侧面对着镜头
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
        const up = lockedHook.hooked?.duel; f.pos.lerp(this._tmpA.set(lockedHook.basePos.x, up ? 1.22 : 0.3, 0.5), Math.min(1, dt * (up ? 2 : 3.2)));
      } else if (f.aiState === 'air' && lockedHook) {
        a.drive = null;
        f.pos.lerp(
          this._tmpA.set(
            lockedHook.basePos.x + Math.sin(this.time * 6) * 0.03, // 各走各的钩位，不会叠在一起
            WATER_TOP_Y + a.length * 0.5 + 0.17 + Math.sin(this.time * 9) * 0.02,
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
        let lure = null;
        if (f.hold > 0) f.hold -= dt;
        if (f.bored > 0) f.bored -= dt * (this.hooks.some((h) => h.chumTimer > 0) ? 4 : 1);
        const tr = f.trick;
        if (this.duel?.hush && tr?.kind !== 'strike') { // 大鱼来了：小鱼先是一惊，再远远退到后面看
          const sx = f.pos.x >= 0 ? 1 : -1, back = a.length < 0.42, tx = sx * (back ? 0.35 + (f.bobPhase % 1) * 0.7 : 1.65 + (f.bobPhase % 1) * 0.4), tz = back ? -2.7 - (f.bobPhase % 1) * 0.7 : -0.9 - (f.bobPhase % 1.7) * 0.3, far = Math.hypot(tx - f.pos.x, tz - f.pos.z);
          f.aiState = 'patrol'; f.scare = Math.max(0, (f.scare ?? 1.1) - dt);
          f.turnRate = far > 0.35 ? THREE.MathUtils.clamp(wrapAngle(Math.atan2(tx - f.pos.x, tz - f.pos.z) - f.yaw) * 3, -3.2, 3.2) : Math.sin(this.time * 0.5 + f.bobPhase) * 0.7;
          f.desiredSpeed = f.scare > 0 ? 1.0 + a.length * 0.4 : far > 0.35 ? 0.62 : 0.14; f.pos.y += (Math.max(0.05, f.preferY) - f.pos.y) * dt * 0.8;
          a.setMotion(f.scare > 0 ? 'power' : 'swim'); this._swimFree(f, dt, -3.5); continue;
        }
        f.scare = undefined;
        if (f.act && this.social) { // 正在和别的鱼互动；贪吃的看见有东西掉下来就顾不上了
          if (!['startle', 'chase', 'flee', 'show', 'drive'].includes(f.act.k) && f.greed > 0.25 && this.lures.some((l) => f.pos.distanceTo(l.pos) < l.r * 0.8)) this.social._end(f); else if (this.social.steer(f, dt)) continue;
        }
        if (tr) {
          tr.t -= dt;
          if (tr.kind === 'strike') {
            const h = this.hooks.find((x) => x.strike?.fish === f);
            if (!h) f.trick = null;
            else {
              const k = a.length * 0.44, dx = h.group.position.x - f.pos.x, dy = h.group.position.y - f.pos.y, dz = h.group.position.z - f.pos.z, d = Math.hypot(dx, dy, dz);
              if (d < k + 0.10 || tr.t <= 0) { this._startBite(h, f, h.strike.forceGiant, h.strike.paidUser); a.object.position.copy(f.pos); a.update(dt); continue; }
              f.turnRate = THREE.MathUtils.clamp(wrapAngle(Math.atan2(dx, dz) - f.yaw) * 5, -5, 5);
              f.desiredSpeed = Math.min(2.4, 0.9 + d * 1.6);
              f.pos.y += dy * Math.min(1, dt * 3.4);
              a.setMotion('power');
              this._swimFree(f, dt);
              continue;
            }
          } else if (tr.t <= 0) f.trick = null;
          else if (tr.kind !== 'bite') { // 冲刺、转圈
            const out = Math.abs(f.pos.x) > 0.42 && Math.sign(f.pos.x) === Math.sign(Math.sin(f.yaw)), dash = tr.kind === 'dash';
            f.turnRate = dash ? (out ? tr.dir * 5.2 : wrapAngle((Math.sin(f.yaw) >= 0 ? 1 : -1) * Math.PI / 2 - f.yaw) * 3) : tr.dir * 3.5;
            f.desiredSpeed = dash ? Math.max(1.05, f.baseSpeed * 3) : 0.36 + a.length * 0.3;
            a.setMotion('power');
            this._swimFree(f, dt);
            continue;
          }
        }
        if (!this.disturbTimer) {
          let ld = 9;
          for (const l of this.lures) { const d = f.pos.distanceTo(l.pos); if (d < l.r && d < ld) { ld = d; lure = l; } }
        }
        if (this.disturbTimer > 0 && !this.trip && f.pos.length() < 0.72) {
          f.aiState = 'flee';
          f.fleeDir = f.pos.x >= 0 ? 1 : -1;
          a.setMotion('power');
        } else {
          for (const h of this.hooks) {
            if (h.phase !== 'waiting' || h.strike || h.duel || (this.duel && f.bored > 0)) continue;
            const d = f.pos.distanceTo(h.group.position);
            const bm = BAIT_CONFIG[h.baitId].attractMult;
            const radius = (0.48 + 0.34 * bm * this.params.baitAttract) + (h.chumTimer > 0 ? 0.55 : 0) + (tr?.kind === 'bite' ? 2 : 0);
            if (d < radius) {
              const s = (radius - d) * bm * (h.chumTimer > 0 ? 1.65 : 1.0);
              if (s > bestScore) { bestScore = s; bestHook = h; }
            }
          }
        }

        f.lure = lure; if (lure && f.aiState !== 'inspect' && f.aiState !== 'range') { // 抢食：直奔正在落下来的蚯蚓和碎饵
          const dx = lure.pos.x - f.pos.x, dy = lure.pos.y - f.pos.y, dz = lure.pos.z - f.pos.z, d = Math.hypot(dx, dy, dz), k = a.length * 0.47;
          f.aiState = 'patrol';
          f.turnRate = THREE.MathUtils.clamp(wrapAngle(Math.atan2(dx, dz) - f.yaw) * 3.4, -2.8, 2.8);
          f.desiredSpeed = f.baseSpeed * (d > k + 0.12 ? 1.9 : 0.7) * this.params.fishSpeed;
          f.pos.y += THREE.MathUtils.clamp(dy, -0.5, 0.5) * dt * 1.8;
          if (d < k + 0.08) f.turnRate *= 0.15; // 已经到嘴边：不原地打转
          a.setMotion(d > 0.45 ? 'power' : 'swim');
          if (lure.eat && Math.hypot(f.pos.x + Math.sin(f.yaw) * k - lure.pos.x, dy, f.pos.z + Math.cos(f.yaw) * k - lure.pos.z) < 0.06 + a.length * 0.05) { lure.dead = true; lure.eat(f); this.social?.ate(f); } else this.social?.contest(f, lure);
        } else if (bestHook) {
          const d = f.pos.distanceTo(bestHook.group.position);
          const dx = bestHook.group.position.x - f.pos.x;
          const dy = bestHook.group.position.y - f.pos.y;
          const dz = bestHook.group.position.z - f.pos.z;
          const desiredYaw = Math.atan2(dx, dz);
          const yawErr = wrapAngle(desiredYaw - f.yaw);
          f.turnRate = THREE.MathUtils.clamp(yawErr * 2.4, -1.6, 1.6);

          if (d < 0.36 && f.aiState !== 'inspect' && f.aiState !== 'range') {
            f.aiState = 'inspect';
            f.stateTimer = this.duel ? rnd(1.2, 2.2) : 0.55;
            a.setMotion('hover');
          } else if (f.aiState === 'inspect') {
            f.stateTimer -= dt;
            f.desiredSpeed = 0.08;
            if (f.stateTimer <= 0) {
              f.aiState = 'range';
              f.stateTimer = this.duel ? 1.1 : 0.58;
              a.setMotion('range'); // 张大嘴、掀鳃盖、展鳍！
            }
          } else if (f.aiState === 'range') {
            f.stateTimer -= dt;
            f.desiredSpeed = 0.05;
            if (f.stateTimer <= 0) {
              if (bestHook.phase === 'waiting' && (this.duel ? this.duel.snack(bestHook, f) : Math.random() < this.params.biteProb * 0.62)) {
                this._startBite(bestHook, f, false);
              } else {
                f.aiState = 'patrol'; f.bored = rnd(14, 30);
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
          const v = this.tripV, hx = f.follow ? 0 : this.spotX(f.home), rx = f.pos.x - hx, moving = f.follow && Math.abs(v) > 0.12; // rx：离自己那片水的中心多远
          f.desiredSpeed = f.baseSpeed * this.params.fishSpeed * (this.duel ? (Math.abs(rx) > 1.0 || f.pos.z < -1 ? 2.2 : 0.82) : 1); // 平时游得慢一点；刚才躲远的鱼先快点游回来
          // 柔和边界回转（始终留在自己那片水里往返巡游）；主人正在说话的鱼不出画，并且往前靠一点
          let goalYaw = f.yaw;
          const edge = f.hold > 0 ? 0.34 : f.follow ? 0.86 : 1.05;
          if (showing && !f.owner && !(f.hold > 0) && Math.abs(f.pos.x) < 0.75 && f.pos.z > -1.1) f.pos.z -= dt * 0.55; // 有鱼正在镜头前吃东西：别的鱼往后让
          if (f.hold > 0) f.pos.z += (0.46 - a.length * 0.62 - f.pos.z) * Math.min(1, dt * 0.9);
          if (moving) { // 镜头在走：跟着它一起游，谁落后了谁快一点
            const dir = Math.sign(v); goalYaw = dir * (Math.PI / 2 - 0.10 * Math.sin(this.time * 0.7 + f.bobPhase)); f.desiredSpeed = Math.max(0.12, Math.abs(v) * 1.02 + THREE.MathUtils.clamp(((f.hold > 0 ? f.slot * 0.4 : f.slot) - f.pos.x) * dir * 1.1, -0.6, 0.9)); a.setMotion(f.desiredSpeed > 0.75 + a.length * 0.3 ? 'power' : 'swim');
          } else if (rx > edge) goalYaw = -Math.PI / 2;
          else if (rx < -edge) goalYaw = Math.PI / 2;
          else if (Math.abs(f.pos.z) > 0.58) goalYaw = Math.atan2(Math.sin(f.yaw), -Math.sign(f.pos.z) * 0.6);
          else goalYaw = (Math.sin(f.yaw) >= 0 ? Math.PI / 2 : -Math.PI / 2) + Math.sin(this.time * 0.45 + f.bobPhase) * 0.14;
          if (f.goto && Math.abs(rx) < 0.6) f.goto = false;

          const err = wrapAngle(goalYaw - f.yaw);
          f.turnRate = THREE.MathUtils.clamp(err * 1.45, -1.35, 1.35);
          f.pos.y += ((this.duel ? Math.min(0.30, f.preferY) : f.preferY) + Math.sin(this.time * 0.6 + f.bobPhase) * 0.11 - f.pos.y) * dt * 0.65; // 上面留给记分牌
        }

        this._swimFree(f, dt);
        continue;
      }

      // 处于 bite/hooked/tired/air 状态的鱼统一更新
      a.object.position.copy(f.pos);
      this._level(f, dt);
      a.object.rotation.y = f.yaw;
      if (f.aiState === 'air') { // 岸上视角：水下是压浅的，鱼一出水就恢复原来的身高
        const k = this.pond.scale.y, b = THREE.MathUtils.smoothstep(f.pos.y + a.length * 0.5, WATER_TOP_Y, WATER_TOP_Y + a.length * 0.6);
        a.object.scale.y = 1 + (1 / k - 1) * b;
        a.object.position.y = (this.world.at(f.pos).y - this.pond.position.y) / k;
      }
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
        h.line.color.setHex(this.showcase.motionId === 'hooked' ? 0xff9f68 : 0xffe8a6);
        h.line.opacity = 0.92;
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
        this._updateLineGeometry(h, this.world.at(h.group.position), 0);
      }
    }
    const duelHook = this.duel?.shot === 'rod' && this.hooks.find((h) => h.hooked?.duel && h.phase === 'hooked'); // 钓手视角：线把水面划开
    if (duelHook?.enter && Math.random() < dt * 34) { const e = duelHook.enter, k = this.duel.show; this.world.ripple(e.x, e.z, 0.032, 0.016 + 0.02 * k, 0.05 + 0.12 * k); if (Math.random() < 0.25 + 0.5 * k) this.world.drops(e.x, WATER_TOP_Y + 0.01, e.z, 1 + Math.floor(k * 5), { out: 0.35 + 0.5 * k, v0: 0.3, v1: 0.9 + 1.1 * k, r: 0.02 + 0.06 * k, size: 0.0028 }); }

    // 气泡上升 + 战斗气泡尾迹 + 破水水面涟漪环 + 特写避让闲鱼
    const fightingHook = this.hooks.find((h) => h.phase === 'hooked' || (h.phase === 'air' && !h.hooked?.breached));
    if (fightingHook?.hooked?.fish && Math.random() < dt * 16) {
      this._emitFightBubble(fightingHook.hooked.fish.pos, fightingHook.phase === 'air' ? 3 : 1);
    }
    if (this.cameraMode === 'climax' && (fightingHook || this.showcase)) {
      for (const f of this.fishList) {
        if (BUSY.has(f.aiState)) continue;
        if (f.pos.z > -0.58) {
          f.pos.z = THREE.MathUtils.lerp(f.pos.z, -0.62, Math.min(1, dt * 2.2));
          f.actor.object.position.z = f.pos.z;
        }
      }
    }
    // 聚光灯平滑追随巨物或破水鱼 / 特写展示鱼
    const spotHook = this.hooks.find((h) => h.phase === 'air' || (h.phase === 'hooked' && h.hooked?.isGiant) || (h.phase === 'bite' && h.hooked?.isGiant));
    if (this.showcase?.fish) {
      this.spotLight.intensity = THREE.MathUtils.lerp(this.spotLight.intensity, 6.2, dt * 4);
      this.spotLight.target.position.lerp(this.showcase.fish.pos, Math.min(1, dt * 6));
    } else if (spotHook?.hooked?.fish) {
      const targetPos = spotHook.hooked.fish.pos;
      this.spotLight.intensity = THREE.MathUtils.lerp(this.spotLight.intensity, spotHook.phase === 'air' ? 1.6 : 4.6, dt * 3.5);
      this.spotLight.target.position.lerp(targetPos, Math.min(1, dt * 5));
    } else if (this.duel?.lit > 0 && this.duel.f) {
      const h = this.duel.h; this.spotLight.intensity = THREE.MathUtils.lerp(this.spotLight.intensity, this.duel.lit, dt * 2);
      this.spotLight.target.position.lerp(this._tmpA.set(h.basePos.x - this.duel.side * 0.14, h.basePos.y, h.basePos.z), Math.min(1, dt * 5));
    } else {
      this.spotLight.intensity = THREE.MathUtils.lerp(this.spotLight.intensity, 0, dt * 2.5);
    }

    // 相机平滑推镜 + 切线微震
    this._updateCameraGoals();
    const D = this.duel, shot = D?.shot, camLerp = shot ? D.goal.rate : this._breachCam ? 5.5 : this.transitionTimer > 0 ? 4.2 : 2.6, k1 = D?.jump ? 1 : 1 - Math.exp(-camLerp * (shot ? rawDt : dt));
    if (D) D.jump = false;
    this.camera.position.sub(this._shake); // 先拿掉上一帧的震动，镜头本身的位置不受它影响
    this.camera.position.lerp(this._camTargetPos, k1);
    this._camLookCur.lerp(this._camTargetLook, k1);
    if (!Number.isFinite(this.camera.position.x + this.camera.position.y + this.camera.position.z + this._camLookCur.x + this._camLookCur.y)) { this.camera.position.set(0, 0.02, 3.35); this._camLookCur.set(0, -0.04, 0); } // 万一算出坏数，镜头回到默认位置，不会一直黑下去
    if (this.shakeTime > 0) {
      this.camera.position.x += (Math.random() - 0.5) * 0.032;
      this.camera.position.y += (Math.random() - 0.5) * 0.032;
    }
    this._shake.set(0, 0, 0); if (D) this._shake.copy(D.shake);
    this.camera.position.add(this._shake);
    this.camera.lookAt(this._camLookCur);
    if (D) { D.roll += ((shot ? D.goal.roll : 0) - D.roll) * Math.min(1, rawDt * 4); this.camera.rotateZ(D.roll + (D.shakeRoll ?? 0)); const fov = shot ? D.goal.fov : 42; if (Math.abs(this.camera.fov - fov) > 0.02) { this.camera.fov += (fov - this.camera.fov) * (k1 === 1 ? 1 : Math.min(1, rawDt * 4)); this.camera.updateProjectionMatrix(); } }
    this.world.fullView = shot ? D.above : (this.cameraMode === 'aerial' || this.cameraMode === 'firstperson') && !this.showcase;
    const dry = this.camera.position.y > WATER_TOP_Y && this.world.fullView, k = dry ? 0.36 : 1;
    this.pond.scale.y = k; this.pond.position.set(0, WATER_TOP_Y * (1 - k), dry ? -1.05 : 0);
    this.world.cut = k1 === 1; this.world.pov = shot === 'fish' ? 1 : k1 === 1 || this.world.pov < 0.004 ? 0 : this.world.pov * Math.exp(-rawDt * 3); this.world.mood = D?.mood ?? 0; this.world.beat = D?.beat ?? 0; this.world.focus = D?.focus;
    this.world.update(dt, rawDt, shot === 'face' || (shot === 'fish' && D.phase === 'tease') ? 2.6 : shot === 'push' ? 0.35 + 1.9 * (D.x ?? 0) : shot ? 1.1 : this.cameraMode === 'climax' ? 2.2 : 0.35);
    this.tackle.update(dt, this.time);
    this.gifts.update(dt, this.time);
    this._watchSpeed(rawDt);
  }

  // 画面外的鱼：只挪位置，不算动作
  _swimFar(f, dt) {
    const hx = f.follow ? 0 : this.spotX(f.home), off = hx - f.pos.x, away = Math.abs(off) > 0.9; if (away) f.yaw = Math.sign(off) * Math.PI / 2; f.aiState = 'patrol'; f.trick = null; f.act = null;
    if (f.follow && Math.abs(this.tripV) < 0.3 && Math.abs(f.pos.x) > FAR + 0.4) f.pos.x = Math.sign(f.pos.x) * (FAR + 0.4); // 掉队的：从画面边上不远的地方跟回来
    f.pos.x += Math.sin(f.yaw) * f.baseSpeed * (away ? 2.4 : 0.8) * dt; if (Math.abs(off) < 0.6) f.goto = false; f.actor.object.position.copy(f.pos);
  }

  // 按 desiredSpeed / turnRate 游一步：用 fish.currentSpeed 真实驱动前进（含一冲一滑的变速）
  _swimFree(f, dt, zMin = -0.78) {
    const a = f.actor; this._level(f, dt);
    a.drive = { speed: f.desiredSpeed, turnRate: f.turnRate };
    f.yaw = wrapAngle(f.yaw + f.turnRate * dt);
    a.object.rotation.y = f.yaw;
    a.update(dt);
    f.pos.x += Math.sin(f.yaw) * a.currentSpeed * dt;
    f.pos.z = THREE.MathUtils.clamp(f.pos.z + Math.cos(f.yaw) * a.currentSpeed * dt, Math.min(zMin, f.pos.z), 0.72); // 退到远处的鱼自己游回来，不会一下跳回来
    f.pos.y = THREE.MathUtils.clamp(f.pos.y, -0.76, Math.max(0.76, f.pos.y - dt * 0.5));
    a.object.position.copy(f.pos);
  }

  // 对决里低头、侧倾过的鱼，回到平时慢慢摆正
  _level(f, dt) {
    if (!f.pitch && !f.bank) return;
    const k = Math.exp(-dt * 4); f.pitch = Math.abs(f.pitch) < 0.004 ? 0 : f.pitch * k; f.bank = Math.abs(f.bank) < 0.004 ? 0 : f.bank * k; f.actor.object.rotation.x = f.pitch; f.actor.object.rotation.z = f.bank;
  }

  render() {
    this.world.render();
  }

  // 用户上传了自己的背景视频：视频画在最远处，鱼和钩在它前面
  setVideoBackdrop(on, video) {
    this.world.setVideoMode(Boolean(on), video);
  }

  _projectToScreen(worldVec) {
    this._tmpA.copy(worldVec).project(this.camera);
    return {
      x: (this._tmpA.x * 0.5 + 0.5) * this.W,
      y: (-this._tmpA.y * 0.5 + 0.5) * this.H
    };
  }

  // 画面上沿在某个深度处的高度：礼物直接从画面边上落进来，不用等它从更高的水面慢慢沉下来
  topY(z) {
    const c = this.camera, e = c.matrixWorld.elements, t = Math.tan(THREE.MathUtils.degToRad(c.fov / 2)), y = c.position.y + (e[5] * t - e[9]) * (z - c.position.z) / (e[6] * t - e[10]);
    return this.world.above ? WATER_TOP_Y - 0.02 : Math.min(WATER_TOP_Y - 0.02, y + 0.04);
  }

  getHookScreenPos(hookIdx) {
    const h = this.hooks[hookIdx];
    if (!h) return { x: this.W * 0.5, y: 120 };
    return this._projectToScreen(h.float.visible ? h.float.position : this.world.at(h.basePos));
  }

  // 钓位在水面上的固定位置：浮漂被鱼拖走、收竿时都不变，全景的钓位牌挂在这里
  getSpotScreenPos(i) {
    const b = this.hooks[i].basePos;
    return this._projectToScreen((this._spot ??= new THREE.Vector3()).set(b.x, WATER_TOP_Y - 0.03, b.z - 0.35));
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
    this._disposed = true;
    this.clearShowcase(false);
    for (const f of this.fishList) f.actor.dispose();
    this.fishList = [];
    for (const h of this.hooks) { h.line.mesh.geometry.dispose(); h.line.mesh.material.dispose(); }
    this.tackle.dispose();
    this.gifts.dispose();
    this.world.dispose();
    this.renderer.dispose();
  }
}
