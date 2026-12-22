import { FishStage, FISH_SPECIES, MOTION_LIST, BAIT_CONFIG, SPOT_DEFS } from './fish-stage.js?v=16';

// ==================== 1. 常量与配置 ====================
const CAM_META = {
  aerial:      '🗺️ 全景选位',
  firstperson: '🎣 第一人称岸钓',
  underwater:  '🌊 水下 4钩PK',
  climax:      '🔥 巨物高光特写',
  paid:        '🔥 巨物高光特写'
};

const BAIT_LABELS = {
  dough: '面团',
  flower: '🌸红蚯蚓',
  lollipop: '🍭打重窝',
  sunglasses: '🕶️金竿特效'
};

const BAIT_COST = { dough: 0, flower: 1, lollipop: 9, sunglasses: 50 };

const FORBIDDEN_WORDS = ['包钓到', '100%', '百分之百', '送实物', '寄真蚯蚓', '现金', '返现', '稳赚', '抽奖'];
const MOCK_NAMES = ['野钓老王', '空军总司令', '江南夜钓人', '爱养花的李姐', '贵州阿强', '杭州老周', '海钓小周'];
const MOCK_CHATS = [
  '这 20 款 fish-kit 鱼的鳞片光泽和鳃盖呼吸太真了！',
  '切到 Tab 3 点「石九公 + 咬钩摇头挂线」简直和官方图库一模一样！',
  '点点赞帮老王降张力稳钩防切线！',
  '3 号打重窝雾化效果一下子就把大鱼聚过来了！',
  '北方都封床了，贵州大棚反季节颗粒饵真香'
];

const $ = (id) => document.getElementById(id);
const bgCanvas = $('bg-canvas');
const bgCtx = bgCanvas.getContext('2d');
const fxCanvas = $('fx-canvas');
const fxCtx = fxCanvas.getContext('2d');
const threeCanvas = $('three-canvas');
const W = 540, H = 960;

const els = {
  appShell: $('app-shell'),
  stageFrame: $('stage-frame'),
  sceneVideo: $('scene-video'),
  safeZoneGuide: $('safe-zone-guide'),
  transOverlay: $('transition-overlay'),
  transKicker: $('trans-kicker'),
  transTitle: $('trans-title'),
  kingList: $('king-list'),
  roundTimer: $('round-timer'),
  viewerPill: $('viewer-pill'),
  glbStatusPill: $('glb-status-pill'),
  brandWatermark: $('brand-watermark'),
  wmBrandText: $('wm-brand-text'),
  promoCopyText: $('promo-copy-text'),
  camStatusMode: $('cam-status-mode'),
  camStatusSpot: $('cam-status-spot'),
  basePip: $('base-pip'),
  baseVideo: $('base-video'),
  baseFallback: $('base-pip-fallback'),
  pipLabel: $('pip-label'),
  pipClock: $('pip-clock'),
  struggleCta: $('struggle-cta'),
  struggleCtaText: $('struggle-cta-text'),
  giantBanner: $('giant-banner'),
  bannerKicker: $('banner-kicker'),
  bannerMain: $('banner-main'),
  snapAlert: $('snap-alert'),
  snapDesc: $('snap-desc'),
  danmakuFeed: $('danmaku-feed'),
  aiText: $('ai-text'),
  spotGrid: $('spot-grid'),
  goalCard: $('goal-progress-card'),
  goalTitle: $('goal-title'),
  goalCount: $('goal-count'),
  goalFill: $('goal-fill'),
  goalSub: $('goal-sub'),
  cartPopup: $('cart-popup'),
  cartIdxBadge: $('cart-idx-badge'),
  cartReason: $('cart-reason'),
  cartName: $('cart-name'),
  cartPrice: $('cart-price'),
  cartStock: $('cart-stock'),
  cartCta: $('cart-cta'),
  statDiamonds: $('stat-diamonds'),
  statInteractions: $('stat-interactions'),
  statGiants: $('stat-giants'),
  statBreaks: $('stat-breaks'),
  perfFps: $('perf-fps'),
  perfCalls: $('perf-calls'),
  exitClean: $('exit-clean-btn')
};

// ==================== 2. 全局状态 ====================
const state = {
  time: 0,
  roundRemainSec: 29 * 60 + 59,
  selectedHookIdx: 1,
  selectedSpeciesId: 'black_carp',
  selectedMotionId: 'bite',
  realmFilter: 'freshwater',
  autoSim: true,
  sfxOn: true,
  ttsOn: false,
  pipPinned: false,
  pipTimer: 0,
  bannerTimer: 0,
  snapTimer: 0,
  simTimer: 4.5,
  perfTimer: 0,
  goalTarget: 20,
  caughtCount: 0,
  unlocked: false,
  prodIdx: 0,
  products: [
    { name: '贵州大棚反季节红蚯蚓颗粒饵 试钓装', price: '¥9.9', stock: 100 },
    { name: '野钓窝料套装（颗粒+蚯蚓粉窝料）', price: '¥19.9', stock: 60 },
    { name: '贵州大棚纯牛粪高有机质蚯蚓粪 10斤装', price: '¥29.9', stock: 45 }
  ],
  stats: { diamonds: 0, interactions: 0, giants: 0, breaks: 0 },
  leaderboard: new Map([
    ['野钓老王', 34.2],
    ['贵州阿强', 18.6]
  ]),
  videoUrls: { aerial: null, firstperson: null, underwater: null, paid: null },
  particles: [],
  floats: [],
  dust: Array.from({ length: 48 }, () => ({
    x: Math.random() * W,
    y: Math.random() * H,
    r: 0.7 + Math.random() * 1.9,
    vx: (Math.random() - 0.5) * 6,
    vy: -4 - Math.random() * 10,
    a: 0.1 + Math.random() * 0.28
  }))
};

// ==================== 3. Web Audio 音效与合规语音 ====================
let audioCtx = null;
function playSfx(type) {
  if (!state.sfxOn) return;
  try {
    if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    if (audioCtx.state === 'suspended') audioCtx.resume().catch(() => {});
    const now = audioCtx.currentTime;
    const osc = audioCtx.createOscillator();
    const g = audioCtx.createGain();
    osc.connect(g); g.connect(audioCtx.destination);
    if (type === 'bite') {
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(520, now);
      osc.frequency.exponentialRampToValueAtTime(240, now + 0.14);
      g.gain.setValueAtTime(0.08, now); g.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
      osc.start(now); osc.stop(now + 0.16);
    } else if (type === 'catch') {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(587, now);
      osc.frequency.setValueAtTime(880, now + 0.08);
      g.gain.setValueAtTime(0.09, now); g.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
      osc.start(now); osc.stop(now + 0.28);
    } else {
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(260, now);
      osc.frequency.exponentialRampToValueAtTime(95, now + 0.2);
      g.gain.setValueAtTime(0.06, now); g.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
      osc.start(now); osc.stop(now + 0.22);
    }
  } catch { /* ignore */ }
}

function speakAI(raw) {
  let clean = String(raw || '');
  FORBIDDEN_WORDS.forEach((w) => { clean = clean.replaceAll(w, ''); });
  els.aiText.textContent = clean;
  if (!state.ttsOn || !('speechSynthesis' in window)) return;
  try {
    window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(clean);
    u.lang = 'zh-CN'; u.rate = 1.08;
    window.speechSynthesis.speak(u);
  } catch { /* ignore */ }
}

// ==================== 4. 初始化 FishStage（20鱼种 × 10动作） ====================
function recordLeaderboard(user, weightJin) {
  const prev = state.leaderboard.get(user) || 0;
  if (weightJin > prev) state.leaderboard.set(user, weightJin);
  if (state.leaderboard.size > 50) {
    state.leaderboard = new Map(
      Array.from(state.leaderboard.entries()).sort((a, b) => b[1] - a[1]).slice(0, 50)
    );
  }
}

const stage = new FishStage(threeCanvas, {
  onLoadingChange: (isLoading, count) => {
    els.glbStatusPill.textContent = isLoading ? `加载${count}款鱼…` : `${stage.loadedSpecies.length}鱼种就绪`;
  },
  onReady: ({ speciesCount, fishCount }) => {
    els.glbStatusPill.textContent = `${speciesCount}鱼种就绪`;
    pushDanmaku('系统', `贵州淡水 ${speciesCount} 款着色器 3D 鱼已秒开（同屏 ${fishCount} 条，切海洋按需加载其余 20 款）`, 'system');
  },
  onBite: ({ hookId, user, speciesCn, weightJin, isGiant, phase }) => {
    playSfx('bite');
    if (isGiant) {
      els.struggleCtaText.textContent = `【${user}】${hookId + 1}号钩疑似 ${weightJin}斤 ${speciesCn} · 点赞助力防切线`;
      els.struggleCta.hidden = false;
      if (phase === 'hooked') pushDanmaku(user, `${hookId + 1}号钩中巨物 ${speciesCn}（约 ${weightJin}斤）`, 'gift');
    }
  },
  onSplash: () => spawnFireworks(270, 300, 36, ['#e6fbff', '#9ce6ff', '#ffe6a3', '#ffffff']),
  onCatch: ({ hookId, user, speciesCn, weightJin, isGiant }) => {
    els.struggleCta.hidden = true;
    playSfx('catch');
    state.caughtCount++;
    recordLeaderboard(user, weightJin);
    if (isGiant) {
      state.stats.giants++;
      spawnFireworks(W * 0.5, 340, 48);
      showBanner('👑 镇海巨物出水', `【${user}】拉起 ${weightJin} 斤 ${speciesCn}！`);
      speakAI(`恭喜${user}拉起${weightJin}斤${speciesCn}，欢迎点击下方小黄车了解同源活饵产品`);
    } else {
      state.floats.push({ x: W * (0.2 + hookId * 0.2), y: 420, text: `+${weightJin}斤 ${speciesCn}`, color: '#e6fbff', size: 14, life: 1.4, maxLife: 1.4 });
    }
    if (state.caughtCount >= state.goalTarget && !state.unlocked) unlockDeal();
    pushDanmaku(user, `起鱼啦！${speciesCn} ${weightJin}斤`, isGiant ? 'gift' : 'normal');
    renderLeaderboard(); renderGoalAndCart(); updateStatsUI();
  },
  onBreak: ({ hookId, user, speciesCn, weightJin }) => {
    els.struggleCta.hidden = true;
    state.stats.breaks++;
    playSfx('break');
    els.snapDesc.textContent = `【${user}】${hookId + 1}号钩跑了 ${weightJin}斤 ${speciesCn}，换红蚯蚓大幅提升稳钩率`;
    els.snapAlert.hidden = false;
    state.snapTimer = 2.8;
    pushDanmaku(user, `切线跑鱼！可惜了 ${weightJin}斤${speciesCn}`, 'warn');
    updateStatsUI();
  },
  onCamChange: (mode) => {
    const btnKey = mode === 'climax' ? 'paid' : mode;
    document.querySelectorAll('[data-cam]').forEach((b) => b.classList.toggle('active', b.dataset.cam === btnKey));
    els.camStatusMode.textContent = CAM_META[mode] || CAM_META.underwater;
    syncSceneVideo(btnKey);
    els.transTitle.textContent = CAM_META[mode] || '水下 4钩PK';
    els.transOverlay.hidden = false;
    setTimeout(() => { els.transOverlay.hidden = true; }, 420);
  },
  onLog: (msg) => {
    els.camStatusSpot.textContent = msg;
    pushDanmaku('导播', msg, 'system');
  }
});

// ==================== 5. 背景渲染（深海电影级光影） ====================
function renderBackground() {
  const g = bgCtx.createRadialGradient(W * 0.5, H * 0.34, 40, W * 0.5, H * 0.52, H * 0.72);
  if (stage.cameraMode === 'firstperson') {
    g.addColorStop(0, '#174863');
    g.addColorStop(0.32, '#0c2d42');
    g.addColorStop(0.76, '#051522');
    g.addColorStop(1, '#020910');
  } else if (stage.realm === 'marine') {
    g.addColorStop(0, '#0f364d');
    g.addColorStop(0.42, '#071f30');
    g.addColorStop(0.78, '#03111c');
    g.addColorStop(1, '#02090f');
  } else {
    g.addColorStop(0, '#0e3c3f');
    g.addColorStop(0.42, '#062226');
    g.addColorStop(0.78, '#031317');
    g.addColorStop(1, '#020a0d');
  }
  bgCtx.fillStyle = g;
  bgCtx.fillRect(0, 0, W, H);

  // 顶部柔和海面反光
  const sg = bgCtx.createLinearGradient(0, 0, 0, 140);
  sg.addColorStop(0, 'rgba(130, 212, 240, 0.24)');
  sg.addColorStop(1, 'rgba(7, 31, 48, 0)');
  bgCtx.fillStyle = sg;
  bgCtx.fillRect(0, 0, W, 140);

  // 3 道宽幅柔和丁达尔光束（不抢鱼体鳞片质感）
  for (let i = 0; i < 3; i++) {
    const bx = 92 + i * 172 + Math.sin(state.time * 0.28 + i * 1.9) * 26;
    const rg = bgCtx.createLinearGradient(bx, 0, bx + 48, 690);
    rg.addColorStop(0, 'rgba(182, 232, 248, 0.12)');
    rg.addColorStop(0.65, 'rgba(120, 200, 230, 0.03)');
    rg.addColorStop(1, 'rgba(0, 0, 0, 0)');
    bgCtx.fillStyle = rg;
    bgCtx.beginPath();
    bgCtx.moveTo(bx - 36, 0); bgCtx.lineTo(bx + 72, 0);
    bgCtx.lineTo(bx + 178, 720); bgCtx.lineTo(bx - 32, 720);
    bgCtx.closePath(); bgCtx.fill();
  }

  // 深海浮游微粒
  bgCtx.fillStyle = '#c8f0ff';
  for (const d of state.dust) {
    bgCtx.globalAlpha = d.a;
    bgCtx.beginPath(); bgCtx.arc(d.x, d.y, d.r, 0, Math.PI * 2); bgCtx.fill();
  }
  bgCtx.globalAlpha = 1;

  // 底部暗角增强立体层次
  const vg = bgCtx.createLinearGradient(0, H * 0.72, 0, H);
  vg.addColorStop(0, 'rgba(2, 9, 15, 0)');
  vg.addColorStop(1, 'rgba(1, 5, 10, 0.78)');
  bgCtx.fillStyle = vg;
  bgCtx.fillRect(0, H * 0.72, W, H * 0.28);
}

// ==================== 6. 顶层轻盈钩标与粒子叠层 ====================
function renderFxOverlay() {
  fxCtx.clearRect(0, 0, W, H);
  const hooks = stage.getHookSummary();

  // 水面上沿 4 根钩轻盈圆标（不挡中央 3D 鱼群！）
  if (stage.cameraMode !== 'aerial' && !stage.showcase) {
    const topY = 212;
    for (const h of hooks) {
      const sx = Math.max(46, Math.min(W - 46, h.screen.x));
      const isHit = h.phase === 'bite' || h.phase === 'hooked' || h.phase === 'air';
      fxCtx.save();
      fxCtx.strokeStyle = isHit ? 'rgba(255, 118, 102, 0.85)' : 'rgba(220, 244, 255, 0.22)';
      fxCtx.lineWidth = isHit ? 1.8 : 1;
      fxCtx.beginPath(); fxCtx.moveTo(sx, topY + 26); fxCtx.lineTo(sx, topY + 62); fxCtx.stroke();

      fxCtx.fillStyle = isHit ? 'rgba(254,44,85,0.92)' : 'rgba(0,0,0,0.48)';
      fxCtx.beginPath(); fxCtx.arc(sx, topY + 13, 14, 0, Math.PI * 2); fxCtx.fill();
      fxCtx.fillStyle = h.color;
      fxCtx.beginPath(); fxCtx.arc(sx, topY + 13, 11.5, 0, Math.PI * 2); fxCtx.fill();
      fxCtx.fillStyle = '#fff'; fxCtx.font = 'bold 10px sans-serif'; fxCtx.textAlign = 'center'; fxCtx.textBaseline = 'middle';
      fxCtx.fillText(h.user.slice(0, 1), sx, topY + 13.5);

      fxCtx.font = '10px sans-serif';
      fxCtx.fillText((BAIT_CONFIG[h.baitId] || BAIT_CONFIG.dough).icon, sx + 12, topY + 21);

      fxCtx.font = 'bold 10px sans-serif';
      fxCtx.fillStyle = isHit ? '#ffe082' : 'rgba(255,255,255,0.9)';
      fxCtx.shadowColor = 'rgba(0,0,0,0.85)'; fxCtx.shadowBlur = 4;
      fxCtx.fillText(isHit ? `${Math.round(h.tension * 100)}% 咬钩` : `${h.id + 1}号 ${h.user.slice(0, 2)}`, sx, topY + 36);
      fxCtx.restore();
    }
  }

  for (const p of state.particles) {
    fxCtx.save(); fxCtx.globalAlpha = Math.max(0, p.life / p.maxLife); fxCtx.fillStyle = p.color;
    fxCtx.beginPath(); fxCtx.arc(p.x, p.y, p.r, 0, Math.PI * 2); fxCtx.fill(); fxCtx.restore();
  }
  for (const ft of state.floats) {
    fxCtx.save(); fxCtx.globalAlpha = Math.max(0, ft.life / ft.maxLife);
    fxCtx.font = `900 ${ft.size}px sans-serif`; fxCtx.textAlign = 'center';
    fxCtx.strokeStyle = 'rgba(0,0,0,0.7)'; fxCtx.lineWidth = 3; fxCtx.strokeText(ft.text, ft.x, ft.y);
    fxCtx.fillStyle = ft.color; fxCtx.fillText(ft.text, ft.x, ft.y); fxCtx.restore();
  }
}

function spawnFireworks(x, y, n, pal = ['#ffd166', '#ff9f1c', '#fff4b8', '#fe2c55', '#6fffe9']) {
  for (let i = 0; i < n; i++) {
    const a = (Math.PI * 2 * i) / n;
    const sp = 70 + Math.random() * 160;
    state.particles.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, g: 105, r: 2 + Math.random() * 3.1, color: pal[i % pal.length], life: 0.85 + Math.random() * 0.4, maxLife: 1.25 });
  }
}

// ==================== 7. UI 渲染与互动 ====================
function esc(s) { return String(s).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;'); }
function pushDanmaku(u, t, kind = 'normal') {
  const d = document.createElement('div');
  d.className = `dm-item ${kind}`;
  d.innerHTML = `<span class="dm-user">${esc(u)}:</span> ${esc(t)}`;
  els.danmakuFeed.appendChild(d);
  while (els.danmakuFeed.children.length > 5) els.danmakuFeed.removeChild(els.danmakuFeed.firstElementChild);
}
function showBanner(k, m) {
  els.bannerKicker.textContent = k;
  els.bannerMain.textContent = m;
  els.giantBanner.hidden = false;
  state.bannerTimer = 3.5;
}
function popBasePip(sec = 15) {
  state.pipTimer = sec;
  els.basePip.classList.remove('collapsed');
}
function syncSceneVideo(camKey) {
  const url = state.videoUrls[camKey];
  if (url) {
    els.sceneVideo.src = url;
    els.sceneVideo.hidden = false;
    els.sceneVideo.play().catch(() => {});
  } else {
    els.sceneVideo.hidden = true;
  }
}
function unlockDeal() {
  state.unlocked = true;
  spawnFireworks(W * 0.5, 320, 56);
  showBanner('🎉 本轮钓获挑战达标', '感谢大家一起完成本轮虚拟钓鱼挑战！');
  popBasePip(15);
  renderGoalAndCart();
}
function renderLeaderboard() {
  const top = Array.from(state.leaderboard.entries()).sort((a, b) => b[1] - a[1]).slice(0, 3);
  els.kingList.innerHTML = '';
  for (let i = 0; i < 3; i++) {
    const row = top[i];
    const li = document.createElement('li');
    li.className = `king-item ${row ? '' : 'empty'}`;
    li.innerHTML = `<span class="rank">${i + 1}</span><span class="name">${esc(row ? row[0] : '虚位以待')}</span><span class="score">${row ? `${row[1].toFixed(1)} 斤` : '-- 斤'}</span>`;
    els.kingList.appendChild(li);
  }
}
function renderGoalAndCart() {
  const pct = Math.min(100, Math.round((state.caughtCount / state.goalTarget) * 100));
  els.goalCount.textContent = `${Math.min(state.caughtCount, state.goalTarget)}/${state.goalTarget}`;
  els.goalFill.style.inlineSize = `${pct}%`;
  els.goalTitle.textContent = state.unlocked ? '🎉 挑战已达标！' : `🎯 钓满 ${state.goalTarget} 条完成挑战`;
  els.goalSub.textContent = state.unlocked ? '本轮虚拟钓鱼挑战完成' : `还差 ${Math.max(0, state.goalTarget - state.caughtCount)} 条 → 完成本轮挑战`;
  els.goalCard.classList.toggle('unlocked', state.unlocked);
  const p = state.products[state.prodIdx];
  els.cartIdxBadge.textContent = `${state.prodIdx + 1}号链接`;
  els.cartName.textContent = p.name;
  els.cartPrice.textContent = p.price;
  els.cartStock.textContent = `余 ${p.stock}`;
}
function updateStatsUI() {
  els.statDiamonds.textContent = String(state.stats.diamonds);
  els.statInteractions.textContent = String(state.stats.interactions);
  els.statGiants.textContent = String(state.stats.giants);
  els.statBreaks.textContent = String(state.stats.breaks);
}
function updateHookSelectorButtons() {
  const hooks = stage.getHookSummary();
  document.querySelectorAll('[data-hook-idx]').forEach((b) => {
    const idx = Number(b.dataset.hookIdx);
    const h = hooks[idx];
    b.classList.toggle('active', idx === state.selectedHookIdx);
    if (h) b.textContent = `${idx + 1}号钩 · ${BAIT_LABELS[h.baitId] || '面团'}`;
  });
}
function handleGift(user, baitId, idx = state.selectedHookIdx) {
  stage.clearShowcase(false);
  stage.setBait(idx, baitId, user);
  state.stats.diamonds += BAIT_COST[baitId] || 0;
  state.stats.interactions++;
  const cfg = BAIT_CONFIG[baitId] || BAIT_CONFIG.flower;
  pushDanmaku(user, `${idx + 1}号钩换上${cfg.name}`, baitId === 'dough' ? 'normal' : 'gift');
  if (baitId === 'sunglasses') stage.triggerDemoBite(true, idx);
  updateHookSelectorButtons(); updateStatsUI();
}

// ==================== 8. 渲染 20 鱼种 & 10 动作面板 ====================
function renderSpots() {
  els.spotGrid.innerHTML = '';
  SPOT_DEFS.forEach((sp, i) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `spot-btn ${i === 1 ? 'active' : ''}`;
    btn.innerHTML = `<strong>${sp.name}</strong><small>${sp.depth} · ${sp.tag}</small>`;
    btn.addEventListener('click', () => {
      document.querySelectorAll('.spot-btn').forEach((x) => x.classList.remove('active'));
      btn.classList.add('active');
      stage.clearShowcase(false);
      stage.selectSpot(i);
    });
    els.spotGrid.appendChild(btn);
  });
}

function renderFishKitCatalog() {
  const spGrid = $('fk-species-grid');
  spGrid.innerHTML = '';
  const list = state.realmFilter === 'all'
    ? FISH_SPECIES
    : FISH_SPECIES.filter((s) => s.realm === state.realmFilter);
  list.forEach((sp) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `fk-species-btn ${sp.id === state.selectedSpeciesId ? 'active' : ''}`;
    btn.dataset.speciesId = sp.id;
    const tag = sp.realm === 'freshwater' ? '淡水' : '海鱼';
    btn.innerHTML = `<strong>${sp.cn} · ${sp.ja}</strong><small>${tag} · ${sp.minCm}-${sp.maxCm}cm</small>`;
    btn.addEventListener('click', () => {
      state.selectedSpeciesId = sp.id;
      document.querySelectorAll('.fk-species-btn').forEach((b) => b.classList.toggle('active', b.dataset.speciesId === sp.id));
      stage.showcaseSpecies(sp.id, state.selectedMotionId);
    });
    spGrid.appendChild(btn);
  });

  const mGrid = $('fk-motion-grid');
  mGrid.innerHTML = '';
  MOTION_LIST.forEach((m) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `fk-motion-btn ${m.onLine ? 'on-line' : ''} ${m.id === state.selectedMotionId ? 'active' : ''}`;
    btn.dataset.motionId = m.id;
    btn.innerHTML = `<strong>${m.cn}${m.onLine ? ' · 挂线' : ''}</strong><small>${m.ja}</small>`;
    btn.addEventListener('click', () => {
      state.selectedMotionId = m.id;
      document.querySelectorAll('.fk-motion-btn').forEach((b) => b.classList.toggle('active', b.dataset.motionId === m.id));
      stage.showcaseSpecies(state.selectedSpeciesId, m.id);
    });
    mGrid.appendChild(btn);
  });
}

// ==================== 9. 事件绑定 ====================
function bindEvents() {
  // Tab 切换
  document.querySelectorAll('.tab-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.tab-btn').forEach((b) => {
        const active = b === btn;
        b.classList.toggle('active', active);
        b.setAttribute('aria-selected', String(active));
      });
      document.querySelectorAll('.tab-pane').forEach((p) => { p.hidden = p.id !== `pane-${btn.dataset.tab}`; });
    });
  });

  // 机位按钮
  document.querySelectorAll('[data-cam]').forEach((btn) => {
    btn.addEventListener('click', () => {
      stage.clearShowcase(false);
      stage.setCameraMode(btn.dataset.cam);
    });
  });

  // 开关按钮
  const bindToggle = (id, getLabel, onFlip) => {
    const el = $(id);
    el.addEventListener('click', () => {
      const next = el.getAttribute('aria-pressed') !== 'true';
      el.setAttribute('aria-pressed', String(next));
      el.classList.toggle('active', next);
      el.textContent = getLabel(next);
      onFlip(next);
    });
  };
  bindToggle('toggle-autodir', (v) => `🎥 智能导播：${v ? '开' : '关'}`, (v) => stage.setAutoDirector(v));
  bindToggle('toggle-autosim', (v) => `🔥 热场模拟：${v ? '开' : '关'}`, (v) => { state.autoSim = v; });
  bindToggle('toggle-sfx', (v) => `🔊 游戏音效：${v ? '开' : '关'}`, (v) => { state.sfxOn = v; });
  bindToggle('toggle-tts', (v) => `🗣️ AI语音：${v ? '开' : '关'}`, (v) => { state.ttsOn = v; });
  bindToggle('toggle-ad-watermark', (v) => `🏷️ 场景品牌水印：${v ? '开' : '关'}`, (v) => { els.brandWatermark.hidden = !v; });
  bindToggle('toggle-pip-pin', (v) => `📌 画中画常驻：${v ? '开' : '关'}`, (v) => {
    state.pipPinned = v;
    if (v) els.basePip.classList.remove('collapsed');
    else if (state.pipTimer <= 0) els.basePip.classList.add('collapsed');
  });

  // 真机安全区 & 纯净推流
  $('btn-dy-mode').addEventListener('click', (e) => {
    const on = els.stageFrame.classList.toggle('douyin-live-mode');
    e.currentTarget.setAttribute('aria-pressed', String(on));
    els.safeZoneGuide.hidden = !on;
  });
  const setClean = (on) => {
    els.appShell.classList.toggle('clean-mode', on);
    els.exitClean.hidden = !on;
  };
  $('btn-clean-mode').addEventListener('click', () => setClean(true));
  els.exitClean.addEventListener('click', () => setClean(false));
  window.addEventListener('keydown', (e) => { if (e.key === 'Escape') setClean(false); });

  // 钩位与礼物
  document.querySelectorAll('[data-hook-idx]').forEach((b) => {
    b.addEventListener('click', () => { state.selectedHookIdx = Number(b.dataset.hookIdx); updateHookSelectorButtons(); });
  });
  $('btn-send-danmaku').addEventListener('click', () => {
    const u = $('input-nickname').value.trim() || '钓友';
    const t = $('input-danmaku').value.trim();
    if (!t) return;
    const m = t.match(/^([1-4])/);
    if (m) { state.selectedHookIdx = Number(m[1]) - 1; updateHookSelectorButtons(); }
    pushDanmaku(u, t, 'normal');
    state.stats.interactions++; updateStatsUI();
  });
  $('btn-like-assist').addEventListener('click', () => {
    const n = stage.applyLikeAssist();
    state.stats.interactions++;
    if (n > 0) state.floats.push({ x: W * 0.5, y: 380, text: '❤️ 助力降张力', color: '#ffe38a', size: 15, life: 1.2, maxLife: 1.2 });
    updateStatsUI();
  });
  fxCanvas.addEventListener('click', () => { stage.applyLikeAssist(); state.stats.interactions++; updateStatsUI(); });
  $('btn-gift-dough').addEventListener('click', () => handleGift($('input-nickname').value.trim() || '钓友', 'dough'));
  $('btn-gift-flower').addEventListener('click', () => handleGift($('input-nickname').value.trim() || '钓友', 'flower'));
  $('btn-gift-lollipop').addEventListener('click', () => handleGift($('input-nickname').value.trim() || '钓友', 'lollipop'));
  $('btn-gift-sunglasses').addEventListener('click', () => handleGift($('input-nickname').value.trim() || '钓友', 'sunglasses'));
  $('btn-gift-crayfish').addEventListener('click', () => {
    stage.clearShowcase(false);
    stage.triggerCrayfish();
    pushDanmaku($('input-nickname').value.trim() || '钓友', '投放 3D 闹窝小龙虾！', 'warn');
  });

  // fish-kit 水域筛选与特写控制
  document.querySelectorAll('[data-realm-filter]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const r = btn.dataset.realmFilter;
      state.realmFilter = r;
      document.querySelectorAll('[data-realm-filter]').forEach((b) => b.classList.toggle('active', b === btn));
      stage.setRealm(r);
      renderFishKitCatalog();
    });
  });
  $('btn-exit-showcase').addEventListener('click', () => {
    stage.clearShowcase(true);
    els.camStatusSpot.textContent = 'fish-kit 20鱼种自由PK';
  });
  $('btn-spawn-selected').addEventListener('click', () => {
    stage.clearShowcase(true);
    stage.spawnSpecies(state.selectedSpeciesId);
  });

  // 滑块与商业配置
  const bindRange = (id, vid, fmt, key, xf = (v) => v) => {
    const el = $(id);
    el.addEventListener('input', () => {
      const v = Number(el.value);
      $(vid).textContent = fmt(v);
      stage.setParams({ [key]: xf(v) });
    });
  };
  bindRange('range-bite-prob', 'val-bite-prob', (v) => `${v}%`, 'biteProb', (v) => v / 100);
  bindRange('range-fish-density', 'val-fish-density', (v) => `${v} 条`, 'fishDensity');
  bindRange('range-weight-mult', 'val-weight-mult', (v) => `${v.toFixed(1)}x`, 'weightMult');
  bindRange('range-fish-speed', 'val-fish-speed', (v) => `${v.toFixed(1)}x`, 'fishSpeed');
  bindRange('range-bait-attract', 'val-bait-attract', (v) => `${v.toFixed(1)}x`, 'baitAttract');
  $('btn-reset-params').addEventListener('click', () => {
    stage.setParams({ biteProb: 0.65, fishDensity: 14, weightMult: 1.0, fishSpeed: 1.0, baitAttract: 1.3 });
    $('range-bite-prob').value = '65'; $('val-bite-prob').textContent = '65%';
    $('range-fish-density').value = '14'; $('val-fish-density').textContent = '14 条';
    $('range-weight-mult').value = '1.0'; $('val-weight-mult').textContent = '1.0x';
    $('range-fish-speed').value = '1.0'; $('val-fish-speed').textContent = '1.0x';
    $('range-bait-attract').value = '1.3'; $('val-bait-attract').textContent = '1.3x';
  });
  $('range-goal-count').addEventListener('input', (e) => {
    state.goalTarget = Number(e.target.value);
    $('val-goal-count').textContent = `${state.goalTarget} 条`;
    renderGoalAndCart();
  });
  $('input-ad-brand').addEventListener('input', (e) => { els.wmBrandText.textContent = e.target.value; });
  $('input-ad-banner').addEventListener('input', (e) => { els.promoCopyText.textContent = e.target.value; });
  $('btn-unlock-now').addEventListener('click', () => { state.caughtCount = state.goalTarget; unlockDeal(); });
  $('btn-cycle-product').addEventListener('click', () => { state.prodIdx = (state.prodIdx + 1) % state.products.length; renderGoalAndCart(); });
  [0, 1, 2].forEach((i) => {
    $(`input-prod-name-${i}`).addEventListener('input', (e) => { state.products[i].name = e.target.value; renderGoalAndCart(); });
    $(`input-prod-price-${i}`).addEventListener('input', (e) => { state.products[i].price = e.target.value; renderGoalAndCart(); });
  });

  // 视频上传与画中画
  document.querySelectorAll('[data-video-slot]').forEach((inp) => {
    inp.addEventListener('change', (e) => {
      const f = e.target.files?.[0];
      if (!f) return;
      const slot = inp.dataset.videoSlot;
      if (state.videoUrls[slot]) URL.revokeObjectURL(state.videoUrls[slot]);
      state.videoUrls[slot] = URL.createObjectURL(f);
      $(`vslot-${slot}`).textContent = f.name;
      syncSceneVideo(stage.cameraMode === 'climax' ? 'paid' : stage.cameraMode);
    });
  });
  $('btn-pop-base').addEventListener('click', () => popBasePip(15));
  $('btn-pop-base-2').addEventListener('click', () => popBasePip(15));
  document.querySelectorAll('.pip-btn').forEach((b) => {
    b.addEventListener('click', () => {
      document.querySelectorAll('.pip-btn').forEach((x) => x.classList.remove('active'));
      b.classList.add('active');
      els.baseVideo.src = b.dataset.src;
      els.pipLabel.textContent = b.dataset.label;
      els.baseVideo.play().catch(() => {});
      popBasePip(15);
    });
  });
  els.baseVideo.addEventListener('error', () => { els.baseFallback.hidden = false; });
  els.baseVideo.addEventListener('loadeddata', () => { els.baseFallback.hidden = true; });

  $('btn-reset-room').addEventListener('click', () => {
    state.stats = { diamonds: 0, interactions: 0, giants: 0, breaks: 0 };
    state.caughtCount = 0; state.unlocked = false;
    stage.clearShowcase(true);
    updateStatsUI(); renderGoalAndCart();
  });
}

// ==================== 10. 启动 ====================
renderLeaderboard();
renderGoalAndCart();
renderSpots();
renderFishKitCatalog();
updateStatsUI();
updateHookSelectorButtons();
bindEvents();
stage.init();
window.FishingDirectorV4 = stage;

let last = performance.now();
function loop(ts) {
  const dt = Math.min(0.05, Math.max(0.001, (ts - last) / 1000));
  last = ts;
  state.time += dt;

  if (state.bannerTimer > 0 && (state.bannerTimer -= dt) <= 0) els.giantBanner.hidden = true;
  if (state.snapTimer > 0 && (state.snapTimer -= dt) <= 0) els.snapAlert.hidden = true;
  if (state.pipTimer > 0 && (state.pipTimer -= dt) <= 0 && !state.pipPinned) els.basePip.classList.add('collapsed');

  for (const d of state.dust) {
    d.x += d.vx * dt; d.y += d.vy * dt;
    if (d.y < -6) { d.y = H + 6; d.x = Math.random() * W; }
    if (d.x < -6) d.x = W + 6; if (d.x > W + 6) d.x = -6;
  }

  if (state.autoSim && !stage.showcase) {
    state.simTimer -= dt;
    if (state.simTimer <= 0) {
      state.simTimer = 4.6 + Math.random() * 3.0;
      const u = MOCK_NAMES[Math.floor(Math.random() * MOCK_NAMES.length)];
      if (Math.random() < 0.55) pushDanmaku(u, MOCK_CHATS[Math.floor(Math.random() * MOCK_CHATS.length)], 'normal');
      else handleGift(u, Math.random() < 0.72 ? 'flower' : 'lollipop', Math.random() < 0.5 ? 1 : 2);
    }
  }

  for (let i = state.particles.length - 1; i >= 0; i--) {
    const p = state.particles[i]; p.life -= dt; p.vy += p.g * dt; p.x += p.vx * dt; p.y += p.vy * dt;
    if (p.life <= 0) state.particles.splice(i, 1);
  }
  for (let i = state.floats.length - 1; i >= 0; i--) {
    const ft = state.floats[i]; ft.life -= dt; ft.y -= 28 * dt;
    if (ft.life <= 0) state.floats.splice(i, 1);
  }

  stage.update(dt);
  renderBackground();
  stage.render();
  renderFxOverlay();

  state.perfTimer += dt;
  if (state.perfTimer >= 0.45) {
    state.perfTimer = 0;
    const st = stage.getStats();
    els.perfFps.textContent = String(st.fps);
    els.perfCalls.textContent = String(st.drawCalls);
    state.roundRemainSec = Math.max(0, state.roundRemainSec - 0.45);
    const mm = String(Math.floor(state.roundRemainSec / 60)).padStart(2, '0');
    const ss = String(Math.floor(state.roundRemainSec % 60)).padStart(2, '0');
    els.roundTimer.textContent = `${mm}:${ss}`;
    els.pipClock.textContent = '录制画面'; // 循环录像不得叠加实时时间
  }

  requestAnimationFrame(loop);
}
requestAnimationFrame(loop);

document.addEventListener('visibilitychange', () => {
  if (!document.hidden) last = performance.now();
});
window.addEventListener('beforeunload', () => {
  Object.values(state.videoUrls).forEach((u) => { if (u) URL.revokeObjectURL(u); });
  stage.dispose();
});
