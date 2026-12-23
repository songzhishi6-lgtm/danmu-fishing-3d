import { FishStage, BAIT_CONFIG, SPOT_DEFS } from './fish-stage.js?v=26';
import { SoundFX } from './sound-fx.js?v=26';
import { DouyinBridge } from './douyin-bridge.js?v=26';
import { ViewerFish } from './viewer-fish.js?v=26';
import { screenName } from './gateway/live-events.js?v=26';

// 正式开播：live.html?live=1&ws=ws://127.0.0.1:9001/douyin&goal=200
// 关闭一切模拟数据，自动进入纯净画面并连接网关
const QUERY = new URLSearchParams(location.search);
const PROD = QUERY.has('live');

// ==================== 1. 常量与商品 ====================
const PRODUCTS = [
  { id: 1, title: '贵州大棚红蚯蚓颗粒饵', price: '9.9' },
  { id: 2, title: '野钓窝料套装', price: '19.9' },
  { id: 3, title: '纯牛粪高有机质蚯蚓粪', price: '29.9' }
];
const MOCK_USERS = ['野钓老王', '贵州阿强', '江南夜钓人', '爱养花的李姐', '杭州阿明', '阳台种菜叔', '不挂底不回家', '海钓小周'];
const MOCK_LINES = ['这水也太真了', '锦鲤', '冲', '我那条鱼呢', '转圈', '哈哈哈那条好肥', '草鱼', '刚进来，这是游戏吗', '好解压', '鲫鱼', '加油', '这光影绝了'];

const $ = (id) => document.getElementById(id);
const viewport = $('phone-viewport');
const threeCanvas = $('three-canvas');
const fxCanvas = $('fx-canvas');
const fxCtx = fxCanvas.getContext('2d');
const sceneVideo = $('scene-video');
const W = 540, H = 960;
const FONT = '"PingFang SC","Microsoft YaHei",sans-serif';

// ==================== 2. 状态 ====================
const state = {
  time: 0,
  likesCount: PROD ? 0 : 126000,
  audienceCount: PROD ? 0 : 18420,
  caughtCount: PROD ? 0 : 12,
  goalTarget: Math.max(1, Number(QUERY.get('goal')) || 20),
  strikeQueue: [], // 已付费、等待空钩执行的黄金神竿
  welfareRound: 1,
  roundResetTimer: 0,
  unlocked: false,
  prodIdx: 0,
  selectedHook: 1,
  winToastTimer: 0,
  pipTimer: 0,
  simTimer: 4.5,
  perfTimer: 0,
  videoUrl: null,
  leaderboard: new Map(PROD ? [] : [
    ['贵州阿强', 68.5],
    ['野钓老王', 34.2],
    ['爱养花的李姐', 18.6]
  ]),
  hearts: [],
  particles: [],
  floats: [],
  sprinkleAt: -9,
  assistAt: -9,
  enterAt: -9,
  notice: null, // 提示行临时换成一条消息：{ text, until }
  chipX: [68, 203, 337, 472], // 四个钩位头像当前的横坐标
};

// ==================== 3. 初始化 FishStage + SoundFX ====================
const sfx = new SoundFX();
if (PROD) sfx.unlock(); // OBS 浏览器源允许自动播放
window.addEventListener('pointerdown', () => sfx.unlock(), { once: true });
window.addEventListener('keydown', () => sfx.unlock(), { once: true });

function showBasePip(seconds = 12) {
  const card = $('base-pip-card');
  const vid = $('base-pip-video');
  card.hidden = false;
  state.pipTimer = seconds;
  vid.play().catch(() => {});
}

function hideBasePip() {
  const card = $('base-pip-card');
  const vid = $('base-pip-video');
  card.hidden = true;
  state.pipTimer = 0;
  try { vid.pause(); } catch { /* ignore */ }
}

const EMPTY_SEAT = '空位';

function recordLeaderboard(user, weightJin) {
  if (user === EMPTY_SEAT) return; // 无人占位的钩不上榜
  const prev = state.leaderboard.get(user) || 0;
  if (weightJin > prev) state.leaderboard.set(user, weightJin);
  // 24h 挂机防膨胀：仅保留前 50 名高分钓友
  if (state.leaderboard.size > 50) {
    const top = Array.from(state.leaderboard.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 50);
    state.leaderboard = new Map(top);
  }
}

const angler = (user, hookId) => (user === EMPTY_SEAT ? `${hookId + 1}号空钩` : user);

const stage = new FishStage(threeCanvas, {
  onLoadingChange: (isLoading, count) => {
    const pill = $('loading-pill');
    if (isLoading) {
      pill.textContent = `正在按需加载 ${count} 款 3D 鱼模型…`;
      pill.classList.remove('done');
    } else {
      pill.classList.add('done');
    }
  },
  onReady: ({ speciesCount, fishCount }) => {
    $('loading-pill').classList.add('done');
    pushComment('系统提示', `贵州淡水 ${speciesCount} 款着色器 3D 鱼已秒开（当前同屏 ${fishCount} 条，切海洋按需加载其余 20 款）`, true);
  },
  onRealmChange: (realm) => {
    document.querySelectorAll('[data-realm]').forEach((b) => b.classList.toggle('active', b.dataset.realm === realm));
  },
  onBite: ({ hookId, user: rawUser, speciesCn, weightJin, isGiant, phase }) => {
    const user = angler(rawUser, hookId);
    if (phase === 'bite') sfx.playBite();
    if (isGiant) {
      pushComment(user, `${hookId + 1}号钩${phase === 'bite' ? '咬口' : '中鱼'}！疑似 ${weightJin}斤 ${speciesCn}`, true);
    }
  },
  onSplash: () => sfx.playSplash(),
  onCatch: ({ hookId, user: rawUser, speciesCn, weightJin, isGiant, cinematic, owner }) => {
    const user = angler(rawUser, hookId);
    sfx.playCatch(isGiant);
    state.caughtCount++;
    recordLeaderboard(rawUser, weightJin);
    if (weightJin >= 18) applyProduct(1);
    else if (state.caughtCount >= 16) applyProduct(2);

    if (state.caughtCount >= state.goalTarget && !state.unlocked) {
      state.unlocked = true;
      state.roundResetTimer = 15;
      spawnFireworks(W * 0.5, 320, 52);
      showWinToast(`🎉 第${state.welfareRound}轮钓满 ${state.goalTarget} 条！本轮挑战达标`);
      showBasePip(12);
    } else if (isGiant) {
      if (!cinematic) showWinToast(`${user} 拉起 ${weightJin}斤 ${speciesCn}！`); // 有出水特写的，字幕已经打在画面上
    } else {
      state.floats.push({ x: W * (0.2 + hookId * 0.2), y: 420, text: `+${weightJin}斤 ${speciesCn}`, color: '#e6fbff', size: 13, life: 1.4, maxLife: 1.4 });
    }
    saveProgress();
    if (owner && owner.name !== user) pushComment(user, `钓起了 ${owner.name} 的${speciesCn} ${weightJin}斤`, true);
    else pushComment(user, `起鱼啦！${speciesCn} ${weightJin}斤`, isGiant);
    updateTopBar();
  },
  onBreak: ({ hookId, user: rawUser, speciesCn, weightJin }) => {
    const user = angler(rawUser, hookId);
    sfx.playSnap();
    pushComment(user, `${hookId + 1}号钩切线跑了 ${weightJin}斤${speciesCn}`, false);
    state.floats.push({ x: W * (0.2 + hookId * 0.2), y: 410, text: '切线跑鱼!', color: '#ff8a9b', size: 15, life: 1.4, maxLife: 1.4 });
  },
  onCamChange: (mode) => {
    document.querySelectorAll('[data-cam]').forEach((b) => b.classList.toggle('active', b.dataset.cam === mode));
    $('spot-overlay').hidden = mode !== 'aerial';
    const flash = $('cam-flash');
    flash.hidden = false;
    flash.style.animation = 'none';
    void flash.offsetWidth;
    flash.style.animation = '';
    setTimeout(() => { flash.hidden = true; }, 560);
  },
  onLog: (msg) => pushComment('导播', msg, true)
});

// ==================== 4. 声呐钓位针 ====================
const pinsLayer = $('spot-pins-layer');
const pins = SPOT_DEFS.map((sp, idx) => {
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'spot-pin';
  btn.innerHTML = `<strong>${sp.name}</strong><small>${sp.depth} · ${sp.tag}</small>`;
  btn.addEventListener('click', () => {
    stage.selectSpot(idx);
    pushComment('我', `切换至 ${sp.name}（${sp.depth}）`, true);
  });
  pinsLayer.appendChild(btn);
  return btn;
});

// ==================== 5. 互动与 UI ====================
function esc(s) {
  return String(s).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
}

function pushComment(user, text, highlight = false) {
  const box = $('native-comments');
  const d = document.createElement('div');
  d.className = `nc-line ${highlight ? 'highlight' : ''}`;
  d.innerHTML = `<span class="nc-user">${esc(user)}</span>${esc(text)}`;
  box.appendChild(d);
  while (box.children.length > 4) box.removeChild(box.firstElementChild);
}

function showWinToast(text) {
  $('win-toast-text').textContent = text;
  $('win-toast').hidden = false;
  state.winToastTimer = 3.2;
}

let comboTimer = null;
function showGiftCombo(user, label, icon, count = 1) {
  $('gc-avatar').textContent = user.slice(0, 1);
  $('gc-user').textContent = user;
  $('gc-desc').textContent = `送出 ${label}`;
  $('gc-icon').textContent = icon;
  $('gc-count').textContent = `×${count}`;
  $('gift-combo').hidden = false;
  state.comboRect = null;
  clearTimeout(comboTimer);
  comboTimer = setTimeout(() => { $('gift-combo').hidden = true; }, 2600);
}

function spawnHeart(x = W * 0.88, y = H * 0.86) {
  const colors = ['#fe2c55', '#ff6b81', '#ffd166', '#ffa3b5'];
  state.hearts.push({
    x: x + (Math.random() - 0.5) * 28,
    y,
    vx: (Math.random() - 0.5) * 38,
    vy: -92 - Math.random() * 64,
    s: 12 + Math.random() * 10,
    color: colors[Math.floor(Math.random() * colors.length)],
    life: 1.4, maxLife: 1.4
  });
}

function spawnFireworks(x, y, n, pal = ['#ffd166', '#ff9f1c', '#fff4b8', '#fe2c55', '#6fffe9']) {
  for (let i = 0; i < n; i++) {
    const a = (Math.PI * 2 * i) / n;
    const sp = 70 + Math.random() * 160;
    state.particles.push({
      x, y,
      vx: Math.cos(a) * sp,
      vy: Math.sin(a) * sp,
      g: 105,
      r: 2 + Math.random() * 3.1,
      color: pal[i % pal.length],
      life: 0.85 + Math.random() * 0.4,
      maxLife: 1.25
    });
  }
}

function updateTopBar() {
  const top = Array.from(state.leaderboard.entries()).sort((a, b) => b[1] - a[1])[0];
  if (!top) {
    $('king-name').textContent = '等你上榜';
    $('king-weight').textContent = '';
  } else {
    $('king-name').textContent = top[0];
    $('king-weight').textContent = `${top[1].toFixed(1)}斤`;
  }
  $('goal-progress').textContent = `${Math.min(state.caughtCount, state.goalTarget)}/${state.goalTarget}`;
  $('goal-pill').classList.toggle('unlocked', state.unlocked);
  $('goal-label').textContent = state.unlocked ? `第${state.welfareRound}轮挑战达标!` : `第${state.welfareRound}轮满${state.goalTarget}条开新一轮`;
  $('host-likes').textContent = `${(state.likesCount / 10000).toFixed(1)}万本场点赞`;
  $('audience-pill').textContent = `${(state.audienceCount / 10000).toFixed(1)}万`;
}

function applyProduct(idx) {
  state.prodIdx = idx % PRODUCTS.length;
  const p = PRODUCTS[state.prodIdx];
  $('npc-num').textContent = String(p.id);
  $('npc-title').textContent = p.title;
  $('npc-price').innerHTML = `<small>¥</small>${p.price}`;
}

function triggerLike({ count = 1 } = {}) {
  state.likesCount += Number(count) || 1;
  for (let i = 0; i < 3; i++) spawnHeart();
  const helped = stage.applyLikeAssist();
  if (helped === 0 && state.time - state.sprinkleAt > 0.8 && !stage.showcase) { state.sprinkleAt = state.time; stage.gifts.sprinkle(); } // 没人中鱼时，点赞变成一把碎饵撒进水里
  if (helped > 0) {
    state.floats.push({ x: W * 0.5, y: 390, text: '❤️ 助力降张力', color: '#ffe38a', size: 15, life: 1.15, maxLife: 1.15 });
  }
  updateTopBar();
}

const asViewer = (u) => (typeof u === 'string' ? { key: u, name: u } : u);

function triggerGift(who, giftId, hookIdx = state.selectedHook, count = 1) {
  const v = asViewer(who), user = v.name, times = count > 1 ? ` ×${count}` : '';
  if (giftId === 'crayfish') {
    stage.triggerCrayfish();
    crowd.label(`${user} 放了只小龙虾`, stage.crayfish?.root.position ?? stage.hooks[3].basePos, () => (stage.crayfish?.root.visible ? stage.crayfish.root.position : null), 4.4);
    showGiftCombo(user, '小龙虾', '🦞', count);
    pushComment(user, '丢了只小龙虾闹窝！', true);
    return;
  }
  if (giftId === 'sunglasses') {
    for (let i = 0; i < count; i++) state.strikeQueue.push({ user, hookIdx });
    showGiftCombo(user, BAIT_CONFIG.sunglasses.name, BAIT_CONFIG.sunglasses.icon, count);
    saveProgress();
    pushComment(user, `金竿特效 ×${count} 已排队，依次播放`, true);
    crowd.label(`${user} 的金竿${times}`, stage.hooks[hookIdx].basePos, null, 4);
    return;
  }
  // 有空位就让送礼人坐下；否则只给该钩换饵，不抢走别人的位子
  if (seats[hookIdx]?.key !== v.key && seatOpen(hookIdx) && seatQueue.length === 0) takeSeat(hookIdx, v);
  const cfg = BAIT_CONFIG[giftId] || BAIT_CONFIG.flower;
  showGiftCombo(user, cfg.name, cfg.icon, count);
  pushComment(user, `在 ${hookIdx + 1} 号钩换上${cfg.name}`, giftId !== 'dough');
  if (giftId === 'flower') { // 蚯蚓真的从水面落下来，落到钩上才换饵；数量越多落得越多
    const lead = stage.gifts.dropWorms(stage.hooks[hookIdx], Math.min(7, 2 + count), () => stage.setBait(hookIdx, giftId));
    crowd.label(`${user} 送来红蚯蚓${times}`, lead.pos, () => (lead.on ? lead.pos : null));
    sfx.playPlop();
  } else if (giftId === 'lollipop') {
    const ball = stage.setBait(hookIdx, giftId);
    for (let i = 1; i < Math.min(3, count); i++) stage.gifts.after(i * 0.4, () => { stage.triggerChum(hookIdx); sfx.playPlop(); });
    crowd.label(`${user} 打重窝${times}`, ball?.m.position ?? stage.hooks[hookIdx].basePos, () => (ball?.on ? ball.m.position : null));
    sfx.playPlop();
  } else stage.setBait(hookIdx, giftId);
}

// 有空钩才执行，执行成功才出队：付费效果不会因为四钩全忙而消失。一根一根来，每根都有自己的出水特写；积压多了才同时放
function drainStrikes() {
  const next = state.strikeQueue[0], playing = stage.owed.length + stage.hooks.filter((h) => h.hooked?.paid || h.strike?.paidUser).length;
  if (next && playing < (state.strikeQueue.length > 5 ? 3 : 1) && stage.triggerDemoBite(true, next.hookIdx, next.user)) state.strikeQueue.shift();
}

// ---- 钩位：占位保护 90 秒，满员自动排队 ----
const SEAT_SECONDS = 90;
const QUEUE_MAX = 30;
const QUEUE_TTL = 300; // 排队超过 5 分钟视为已离开
const seats = [null, null, null, null]; // { key, user, until }：key 是平台给的用户编号，重名的观众不会串位
const seatQueue = []; // { key, name, at }

function takeSeat(idx, v) {
  const old = seats.findIndex((x) => x?.key === v.key);
  if (old >= 0 && old !== idx) { seats[old] = null; stage.claimHook(old, EMPTY_SEAT); }
  const isNew = seats[idx]?.key !== v.key;
  seats[idx] = { key: v.key, user: v.name, until: state.time + SEAT_SECONDS };
  stage.claimHook(idx, v.name);
  const q = seatQueue.findIndex((x) => x.key === v.key);
  if (q >= 0) seatQueue.splice(q, 1);
  if (isNew) {
    stage.setBait(idx, 'dough', v.name); // 换人后从免费饵开始
    state.notice = { text: `${v.name} 坐上 ${idx + 1} 号钩`, until: state.time + 2.4 };
  }
}

const seatOpen = (i) => !seats[i] || seats[i].until <= state.time;
const seatOf = (key) => seats.findIndex((x) => x?.key === key);

// 返回 'seated' | 'queued' | 'full'
function requestSeat(idx, v) {
  if (seats[idx]?.key === v.key) { // 自己的位子：无人排队时可续时
    if (seatQueue.length === 0) seats[idx].until = state.time + SEAT_SECONDS;
    return 'seated';
  }
  if (seatOpen(idx) && seatQueue.length === 0) { takeSeat(idx, v); return 'seated'; }
  if (seatOf(v.key) >= 0) return 'seated'; // 已有位子，不重复排队
  if (seatQueue.some((x) => x.key === v.key)) return 'queued';
  if (seatQueue.length >= QUEUE_MAX) return 'full';
  seatQueue.push({ key: v.key, name: v.name, at: state.time });
  return 'queued';
}

function tickSeats() {
  while (seatQueue.length && state.time - seatQueue[0].at > QUEUE_TTL) seatQueue.shift();
  for (let i = 0; i < 4 && seatQueue.length; i++) {
    // 正在搏鱼的钩等这条鱼结束再换人
    if (seatOpen(i) && stage.hooks[i].phase === 'waiting' && !stage.hooks[i].strike) takeSeat(i, seatQueue[0]);
  }
}

// ---- 进度存盘：刷新或显卡重置后恢复；榜单每天零点清空（仅正式模式） ----
const SAVE_KEY = 'danmu-fishing-live-v1';
const today = () => new Date().toLocaleDateString('sv');
let saveDay = today();

function saveProgress() {
  if (!PROD) return;
  const inFlight = stage.hooks.filter((h) => h.hooked?.paid || h.strike?.paidUser).map((h) => ({ user: h.hooked?.user || h.strike.paidUser, hookIdx: h.id }));
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify({
      day: saveDay,
      leaderboard: [...state.leaderboard],
      likesCount: state.likesCount,
      caughtCount: state.unlocked ? 0 : state.caughtCount,
      welfareRound: state.welfareRound + (state.unlocked ? 1 : 0),
      strikes: [...inFlight, ...stage.owed, ...state.strikeQueue],
      giftNo: bridge.lastGift // 播到第几个礼物；刷新后网关从这里往后补发
    }));
  } catch { /* 存储不可用时不影响直播 */ }
}

function loadProgress() {
  if (!PROD) return;
  try {
    const d = JSON.parse(localStorage.getItem(SAVE_KEY));
    if (!d) return;
    state.strikeQueue.push(...(d.strikes || [])); // 未兑现的付费神竿跨天也保留
    bridge.resumeFrom(d.giftNo);
    if (d.day !== saveDay) return;
    state.leaderboard = new Map(d.leaderboard);
    state.likesCount = d.likesCount || 0;
    state.caughtCount = d.caughtCount || 0;
    state.welfareRound = d.welfareRound || 1;
  } catch { /* 存档损坏则从零开始 */ }
}

function rollDay() {
  if (!PROD || today() === saveDay) return;
  saveDay = today();
  state.leaderboard.clear();
  saveProgress();
  updateTopBar();
}

// 送礼人占着哪根钩就作用在哪根；没占钩则随机
function hookOf(v) {
  const idx = seatOf(v.key);
  return idx >= 0 ? idx : Math.floor(Math.random() * 4);
}

// ---- 观众鱼、气泡、礼物标签 ----
const chipY = () => (viewport.classList.contains('obs-mode') ? 68 : 114);
const crowd = new ViewerFish(stage, { seatOf, chipY, seatX: (i) => state.chipX[i] });
const HINTS = {
  freshwater: ['发条弹幕，变成水里的一条鱼', '发 1~4，坐上钓位', '发「锦鲤」「草鱼」，变成那种鱼', '发「冲」「转圈」，你的鱼会照做', '有人中鱼时发「加油」，帮他稳住线'],
  marine: ['发条弹幕，变成水里的一条鱼', '发 1~4，坐上钓位', '发「真鲷」「金枪鱼」，变成那种鱼', '发「冲」「转圈」，你的鱼会照做', '有人中鱼时发「加油」，帮他稳住线']
};

// ==================== 7. 顶层 HUD 浮标与粒子 ====================
function renderFx() {
  const R = Math.max(1, stage.ratio || 1); // 文字和画面用同一精度，1080×1920 下不糊
  if (fxCanvas.width !== Math.round(W * R)) { fxCanvas.width = Math.round(W * R); fxCanvas.height = Math.round(H * R); }
  fxCtx.setTransform(R, 0, 0, R, 0, 0);
  fxCtx.clearRect(0, 0, W, H);

  const hooks = stage.getHookSummary();
  const topChipY = chipY();

  // 同步张力条（若任意钩正在咬钩或挣扎）
  const active = hooks.find((h) => h.phase === 'bite' || h.phase === 'hooked' || h.phase === 'air');
  const tw = $('tension-wrap');
  if (active && active.phase !== 'air') { // 破水高潮时让出画面，不遮鱼头
    const pct = Math.round(Math.min(100, Math.max(0, active.tension * 100)));
    tw.hidden = false;
    tw.classList.toggle('danger', pct >= 68);
    $('tension-label').textContent = `⚡ ${active.user === EMPTY_SEAT ? '' : `${active.user} `}${active.id + 1}号钩 · ${active.phase === 'air' ? '破水拉起!' : active.speciesCn || '咬钩'}`;
    $('tension-pct').textContent = `${pct}%`;
    $('tension-fill').style.inlineSize = `${pct}%`;
  } else {
    tw.hidden = true;
  }

  // 水面上沿 4 根钩极简头像（零遮挡中央 3D 鱼群）
  if (stage.cameraMode !== 'aerial') {
    // 镜头推近时钩位会挤到一边：头像之间至少留 66，不叠在一起
    const order = hooks.map((h) => ({ i: h.id, x: THREE_CLAMP(h.screen.x, 42, W - 42) })).sort((a, b) => a.x - b.x);
    order.forEach((c, i) => { if (i) c.x = Math.max(c.x, order[i - 1].x + 66); });
    for (let i = order.length - 1, max = W - 42; i >= 0; i--, max -= 66) state.chipX[order[i].i] = Math.min(order[i].x, max);
    for (const h of hooks) {
      const sx = state.chipX[h.id];
      const isHit = h.phase === 'bite' || h.phase === 'hooked' || h.phase === 'air';

      fxCtx.save();
      fxCtx.strokeStyle = isHit ? 'rgba(255, 118, 102, 0.85)' : 'rgba(220, 244, 255, 0.24)';
      fxCtx.lineWidth = isHit ? 1.8 : 1;
      fxCtx.beginPath();
      fxCtx.moveTo(sx, topChipY + 28);
      fxCtx.lineTo(sx, topChipY + 76);
      fxCtx.stroke();

      fxCtx.fillStyle = isHit ? 'rgba(254,44,85,0.92)' : 'rgba(0,0,0,0.48)';
      fxCtx.beginPath(); fxCtx.arc(sx, topChipY + 13, 15, 0, Math.PI * 2); fxCtx.fill();
      fxCtx.fillStyle = h.color;
      fxCtx.beginPath(); fxCtx.arc(sx, topChipY + 13, 12.2, 0, Math.PI * 2); fxCtx.fill();
      fxCtx.fillStyle = '#fff';
      fxCtx.font = 'bold 11px sans-serif';
      fxCtx.textAlign = 'center';
      fxCtx.textBaseline = 'middle';
      fxCtx.fillText(h.user.slice(0, 1), sx, topChipY + 13.5);

      fxCtx.font = '11px sans-serif';
      fxCtx.fillText((BAIT_CONFIG[h.baitId] || BAIT_CONFIG.dough).icon, sx + 12, topChipY + 22);

      fxCtx.font = 'bold 10px sans-serif';
      fxCtx.fillStyle = isHit ? '#ffe082' : 'rgba(255,255,255,0.92)';
      fxCtx.shadowColor = 'rgba(0,0,0,0.85)';
      fxCtx.shadowBlur = 4;
      const label = h.user === EMPTY_SEAT ? `发${h.id + 1}抢位` : h.user.slice(0, 4);
      fxCtx.fillText(isHit ? '咬钩!' : label, sx, topChipY + 37);
      fxCtx.restore();
    }
  }

  // 全景：钓位牌挂在各自的浮漂上方，一高一低错开，互不遮挡
  if (stage.cameraMode === 'aerial') {
    const px = viewport.clientHeight / H;
    pins.forEach((b, i) => {
      const s = stage.getSpotScreenPos(i), up = i % 2 ? 170 : 84;
      b.style.insetInlineStart = `${(THREE_CLAMP(s.x, 72, W - 72) / W * 100).toFixed(2)}%`;
      b.style.insetBlockStart = `${(THREE_CLAMP(s.y - up, 190, 620) / H * 100).toFixed(2)}%`;
      b.style.setProperty('--stem', `${Math.round((up - 50) * px)}px`);
    });
  }

  // 排队提示与玩法提示（纯净推流画面看不到评论区，必须画在主画面上）
  const tips = HINTS[stage.realm] || HINTS.freshwater, tipT = state.time % 7;
  if (state.notice && state.notice.until < state.time) state.notice = null;
  const strong = Boolean(state.notice) || seatQueue.length > 0;
  const line = state.notice ? state.notice.text : seatQueue.length > 0 ? `排队 ${seatQueue.length} 人 · 下一位 ${seatQueue[0].name}` : tw.hidden && stage.cameraMode !== 'aerial' && !stage.hooks.some((h) => h.hooked?.cinematic) ? tips[Math.floor(state.time / 7) % tips.length] : '';
  crowd.avoid.length = 0;
  const k = W / viewport.clientWidth, box = (e) => ({ x: e.offsetLeft * k, y: e.offsetTop * k, w: e.offsetWidth * k, h: e.offsetHeight * k });
  if (!$('gift-combo').hidden) crowd.avoid.push(state.comboRect ??= box($('gift-combo'))); // 礼物卡片、张力条占着的地方，气泡也绕开
  if (!tw.hidden) crowd.avoid.push(state.tensionRect ??= box(tw)); else state.tensionRect = null;
  if (state.time - state.assistAt < 1.2) crowd.avoid.push({ x: 90, y: 330, w: 360, h: 50 }); // 「某某 帮忙稳住」那一行
  if (line) {
    fxCtx.save();
    fxCtx.font = `600 14px ${FONT}`;
    const lw = fxCtx.measureText(line).width + 16;
    crowd.avoid.push({ x: (W - lw) / 2, y: topChipY + 84, w: lw, h: 25 });
    fxCtx.textAlign = 'center';
    fxCtx.globalAlpha = strong ? 1 : Math.min(1, tipT * 2.5, (7 - tipT) * 2.5) * 0.9;
    fxCtx.lineWidth = 3.5; fxCtx.lineJoin = 'round'; fxCtx.strokeStyle = 'rgba(2,16,20,0.55)';
    fxCtx.strokeText(line, W * 0.5, topChipY + 96);
    fxCtx.fillStyle = strong ? '#ffe6a3' : '#e9fbf5';
    fxCtx.fillText(line, W * 0.5, topChipY + 96);
    fxCtx.restore();
  }

  crowd.draw(fxCtx, R);
  drawCatchTitle();

  for (const h of state.hearts) {
    fxCtx.save();
    fxCtx.globalAlpha = Math.max(0, h.life / h.maxLife);
    fxCtx.fillStyle = h.color;
    fxCtx.font = `${h.s}px sans-serif`;
    fxCtx.fillText('❤', h.x, h.y);
    fxCtx.restore();
  }
  for (const p of state.particles) {
    fxCtx.save();
    fxCtx.globalAlpha = Math.max(0, p.life / p.maxLife);
    fxCtx.fillStyle = p.color;
    fxCtx.beginPath();
    fxCtx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
    fxCtx.fill();
    fxCtx.restore();
  }
  for (const ft of state.floats) {
    fxCtx.save();
    fxCtx.globalAlpha = Math.max(0, ft.life / ft.maxLife);
    fxCtx.font = `900 ${ft.size}px sans-serif`;
    fxCtx.textAlign = 'center';
    fxCtx.strokeStyle = 'rgba(0,0,0,0.7)';
    fxCtx.lineWidth = 3;
    fxCtx.strokeText(ft.text, ft.x, ft.y);
    fxCtx.fillStyle = ft.color;
    fxCtx.fillText(ft.text, ft.x, ft.y);
    fxCtx.restore();
  }
}

// 巨物出水的字幕：谁钓的、什么鱼、多重；如果这条鱼是某位观众的，也写上
function drawCatchTitle() {
  const h = stage.hooks.find((x) => x.phase === 'air' && x.hooked?.cinematic && x.hooked.breached), i = h?.hooked;
  if (!i) { state.titleAt = 0; return; }
  state.titleAt ||= state.time;
  const k = Math.min(1, (state.time - state.titleAt) / 0.35), a = 1 - (1 - k) ** 3, y = 662 + (1 - a) * 16, who = i.user === EMPTY_SEAT ? `${h.id + 1} 号空钩` : i.user;
  fxCtx.save();
  fxCtx.globalAlpha = a; fxCtx.textAlign = 'center'; fxCtx.textBaseline = 'alphabetic'; fxCtx.lineJoin = 'round';
  const put = (t, font, yy, fill, lw) => { fxCtx.font = font; fxCtx.lineWidth = lw; fxCtx.strokeStyle = 'rgba(6,20,24,0.50)'; fxCtx.strokeText(t, W * 0.5, yy); fxCtx.fillStyle = fill; fxCtx.fillText(t, W * 0.5, yy); };
  put(`${who} 钓起`, `600 19px ${FONT}`, y - 44, '#f4fbf8', 4);
  put(`${i.speciesCn} ${i.weightJin} 斤`, `800 36px ${FONT}`, y, i.paid ? '#ffd98a' : '#ffffff', 6);
  if (i.owner && i.owner.name !== who) put(`这是 ${i.owner.name} 的鱼`, `600 16px ${FONT}`, y + 28, '#a9ead9', 4);
  fxCtx.restore();
}

function THREE_CLAMP(v, a, b) {
  return Math.max(a, Math.min(b, v));
}

// ==================== 8. 事件绑定 ====================
function toggleObsMode() {
  const active = viewport.classList.toggle('obs-mode');
  document.body.classList.toggle('obs-active', active);
  document.documentElement.classList.toggle('obs-root', active); // 推流画面多大，文字就跟着多大（1080×1920 下不会变成蚂蚁字）
}
$('btn-obs-mode').addEventListener('click', toggleObsMode);
$('btn-obs-quick').addEventListener('click', toggleObsMode);
window.addEventListener('keydown', (e) => {
  if (e.target.tagName === 'INPUT') return;
  if (e.key === 's' || e.key === 'S') toggleObsMode();
});

// 窗外导播参数抽屉
function setDrawerOpen(open) {
  $('director-drawer').hidden = !open;
  $('btn-drawer-toggle').setAttribute('aria-expanded', String(open));
}
$('btn-drawer-toggle').addEventListener('click', () => setDrawerOpen($('director-drawer').hidden));
$('btn-drawer-close').addEventListener('click', () => setDrawerOpen(false));

document.querySelectorAll('[data-realm]').forEach((btn) => {
  btn.addEventListener('click', () => stage.setRealm(btn.dataset.realm));
});
document.querySelectorAll('[data-cam]').forEach((btn) => {
  btn.addEventListener('click', () => stage.setCameraMode(btn.dataset.cam));
});
$('btn-auto-director').addEventListener('click', (e) => {
  const next = e.currentTarget.getAttribute('aria-pressed') !== 'true';
  e.currentTarget.setAttribute('aria-pressed', String(next));
  e.currentTarget.classList.toggle('active', next);
  e.currentTarget.textContent = `🎥 自动导播推镜：${next ? '开' : '关'}`;
  stage.setAutoDirector(next);
});

$('btn-demo-giant').addEventListener('click', () => {
  stage.triggerDemoBite(true, 1);
  pushComment('导播', '已触发巨物咬钩特写，观察鱼线挂嘴细节', true);
});
$('btn-demo-breach').addEventListener('click', () => {
  stage.setBait(1, 'sunglasses', '榜一大哥');
  stage.triggerDemoBite(true, 1);
  showGiftCombo('榜一大哥', '金竿特效', '🕶️');
});
$('btn-demo-crayfish').addEventListener('click', () => triggerGift('导播', 'crayfish', 1));
$('btn-pop-base-pip').addEventListener('click', () => showBasePip(12));
$('btn-close-pip').addEventListener('click', hideBasePip);
document.querySelectorAll('[data-base-src]').forEach((btn) => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('[data-base-src]').forEach((b) => b.classList.toggle('active', b === btn));
    $('base-pip-video').src = btn.dataset.baseSrc;
    $('base-pip-label').textContent = btn.dataset.baseLabel;
    showBasePip(12);
  });
});
$('btn-sound-toggle').addEventListener('click', (e) => {
  sfx.unlock();
  const next = e.currentTarget.getAttribute('aria-pressed') !== 'true';
  e.currentTarget.setAttribute('aria-pressed', String(next));
  e.currentTarget.classList.toggle('active', next);
  e.currentTarget.textContent = `🔊 拟真音效：${next ? '开' : '关'}`;
  sfx.setMuted(!next);
});

// 5 个实时物理参数滑块
function bindSlider(id, valId, fmt, key, transform = (v) => v) {
  const el = $(id);
  el.addEventListener('input', () => {
    const raw = Number(el.value);
    $(valId).textContent = fmt(raw);
    stage.setParams({ [key]: transform(raw) });
  });
}
bindSlider('range-bite-prob', 'val-bite-prob', (v) => `${v}%`, 'biteProb', (v) => v / 100);
bindSlider('range-fish-density', 'val-fish-density', (v) => `${v} 条`, 'fishDensity');
bindSlider('range-weight-mult', 'val-weight-mult', (v) => `${v.toFixed(1)}x`, 'weightMult');
bindSlider('range-fish-speed', 'val-fish-speed', (v) => `${v.toFixed(1)}x`, 'fishSpeed');
bindSlider('range-bait-attract', 'val-bait-attract', (v) => `${v.toFixed(1)}x`, 'baitAttract');

// 广告冠名与视频上传
$('input-brand-text').addEventListener('input', (e) => {
  $('brand-chip').textContent = e.target.value.trim();
});
$('input-scene-video').addEventListener('change', (e) => {
  const file = e.target.files?.[0];
  if (!file) return;
  if (state.videoUrl) URL.revokeObjectURL(state.videoUrl);
  state.videoUrl = URL.createObjectURL(file);
  sceneVideo.src = state.videoUrl;
  sceneVideo.hidden = false;
  stage.setVideoBackdrop(true, sceneVideo);
  sceneVideo.play().catch(() => {});
  $('btn-clear-video').hidden = false;
});
$('btn-clear-video').addEventListener('click', () => {
  if (state.videoUrl) URL.revokeObjectURL(state.videoUrl);
  state.videoUrl = null;
  sceneVideo.removeAttribute('src');
  sceneVideo.hidden = true;
  stage.setVideoBackdrop(false);
  $('btn-clear-video').hidden = true;
});

// 抖音原生互动控件
$('btn-follow').addEventListener('click', (e) => {
  e.target.classList.toggle('followed');
  e.target.textContent = e.target.classList.contains('followed') ? '已关注' : '关注';
});
$('btn-like').addEventListener('click', () => triggerLike());
fxCanvas.addEventListener('click', () => triggerLike());
$('btn-close-card').addEventListener('click', () => { $('native-product-card').hidden = true; });
$('btn-toggle-cart').addEventListener('click', () => {
  const c = $('native-product-card');
  if (c.hidden) c.hidden = false;
  else applyProduct((state.prodIdx + 1) % PRODUCTS.length);
});
$('btn-buy-card').addEventListener('click', () => {
  const p = PRODUCTS[state.prodIdx];
  pushComment('我', `已点开 ${p.id} 号小黄车【${p.title}】`, true);
});
$('btn-toggle-gifts').addEventListener('click', () => { $('gift-drawer').hidden = !$('gift-drawer').hidden; });
$('btn-close-gifts').addEventListener('click', () => { $('gift-drawer').hidden = true; });
document.querySelectorAll('[data-gift]').forEach((btn) => {
  btn.addEventListener('click', () => {
    $('gift-drawer').hidden = true;
    triggerGift('我', btn.dataset.gift, state.selectedHook);
  });
});
// 平台来的观众：认人用编号，上屏用检查过的昵称
const viewerOf = (e) => ({ key: e.uid || String(e.nickname || ''), name: screenName(e.nickname) });

function handleComment(v, content, { isSelf = false, hide = false } = {}) {
  const text = String(content || '').trim();
  if (!text) return;
  const m = text.normalize('NFKC').match(/^([1-4])\s*(?:号|号位|号钩)?$/); // 全角的１２３４也认
  if (m) {
    const idx = Number(m[1]) - 1;
    if (isSelf) state.selectedHook = idx;
    if (stage.cameraMode === 'aerial') stage.selectSpot(idx);
    requestSeat(idx, v);
  } else if (/^(加油|稳住|拉|收线|用力|顶住|助力)/.test(text) && state.time - state.assistAt > 0.3 && stage.applyLikeAssist() > 0) {
    state.assistAt = state.time;
    state.floats.push({ x: W * 0.5 + (Math.random() - 0.5) * 150, y: 372, text: `${v.name} 帮忙稳住`, color: '#ffe38a', size: 15, life: 1.2, maxLife: 1.2 });
  }
  if (hide) return; // 网关标记过的内容：口令有效，文字不上屏
  if (!m) crowd.say(v, text);
  pushComment(v.name, text, isSelf || Boolean(m));
}

$('comment-form').addEventListener('submit', (e) => {
  e.preventDefault();
  const v = $('comment-input').value.trim();
  if (!v) return;
  $('comment-input').value = '';
  handleComment({ key: 'self', name: '我' }, v, { isSelf: true });
});

window.DouyinAdapter = {
  ready: () => stage.assetsReady,
  onComment: (e) => handleComment(viewerOf(e), e.content, { hide: e.hide }),
  onLike: triggerLike,
  onGift: (e) => { const v = viewerOf(e); triggerGift(v, e.giftType || 'flower', e.hookIdx ?? hookOf(v), e.count); saveProgress(); },
  onEnter: (e) => {
    if (state.time - state.enterAt < 1.4 || stage.cameraMode === 'climax') return; // 人多时只挑着欢迎，不刷屏
    state.enterAt = state.time;
    crowd.say(viewerOf(e), '来了', { tone: 'event', guest: true });
  },
  onFollow: (e) => crowd.say(viewerOf(e), '关注了直播间', { tone: 'event' }),
  onShare: (e) => crowd.say(viewerOf(e), '分享了直播间', { tone: 'event' }),
  onStats: ({ online }) => { state.audienceCount = online; updateTopBar(); }
};

// 抖音弹幕 WebSocket 桥接（默认 Mock 离线，仅在主动连接时打开 WebSocket）
const bridge = new DouyinBridge(window.DouyinAdapter, ({ mode, state: st, text }) => {
  const el = $('ws-status-text');
  el.textContent = text;
  el.className = `dd-ws-status ${st === 'connected' ? 'connected' : (st === 'error' || st === 'invalid') ? 'error' : ''}`;
  $('btn-ws-toggle').textContent = mode === 'live' ? '断开' : '连接';
  $('btn-ws-toggle').classList.toggle('active', mode === 'live');
}, { production: PROD });
$('btn-ws-toggle').addEventListener('click', () => {
  if (bridge.mode === 'live') bridge.disconnect();
  else bridge.connect($('input-ws-url').value);
});

// 暴露调试钩子方便验证与自动化测试
window.FishingV4 = stage;
window.DouyinBridgeInstance = bridge;
window.FishingSeats = { seats, seatQueue, state };
window.FishingCrowd = crowd;

// ==================== 9. 启动主循环 ====================
applyProduct(0);
updateTopBar();
if (!PROD) pushComment('野钓老王', '发 1~4 抢钓位，右上角可展开导播参数试巨物咬钩！', true);
if (PROD) {
  stage.hooks.forEach((h) => { h.user = EMPTY_SEAT; });
  loadProgress();
  updateTopBar();
  toggleObsMode();
  if (QUERY.get('ws')) bridge.connect(QUERY.get('ws'));
}
stage.init();

let last = performance.now(), badFrames = 0;
function loop(ts) {
  requestAnimationFrame(loop); // 先约好下一帧：哪一帧出了错都不会让整场直播停在那里
  try { frame(ts); badFrames = 0; } catch (e) {
    if (!badFrames++) console.error('[主循环] 这一帧出错，已跳过', e);
    if (badFrames % 180 === 0 && PROD && Date.now() - Number(sessionStorage.getItem('fishing-reload') || 0) > 600000) {
      sessionStorage.setItem('fishing-reload', String(Date.now())); location.reload(); // 连着出错 3 秒才刷新，进度存在本机不会丢
    }
  }
}
function frame(ts) {
  const dt = Math.min(0.05, Math.max(0.001, (ts - last) / 1000));
  last = ts;
  state.time += dt;
  if (state.winToastTimer > 0 && (state.winToastTimer -= dt) <= 0) $('win-toast').hidden = true;
  if (state.pipTimer > 0 && (state.pipTimer -= dt) <= 0) hideBasePip();
  if (state.unlocked && state.roundResetTimer > 0 && (state.roundResetTimer -= dt) <= 0) {
    state.welfareRound++;
    state.caughtCount = 0;
    state.unlocked = false;
    pushComment('系统提示', `第 ${state.welfareRound} 轮钓鱼挑战开启！钓满 ${state.goalTarget} 条进入下一轮`, true);
    updateTopBar();
  }

  // 自然模拟观众互动（连接实盘 WebSocket 时自动暂停模拟）
  if (bridge.mode === 'mock') {
    state.simTimer -= dt;
    if (state.simTimer <= 0) {
      state.simTimer = 4.2 + Math.random() * 3.0;
      const u = MOCK_USERS[Math.floor(Math.random() * MOCK_USERS.length)];
      const r = Math.random();
      if (r < 0.62) handleComment({ key: u, name: u }, MOCK_LINES[Math.floor(Math.random() * MOCK_LINES.length)]);
      else if (r < 0.78) triggerGift(u, 'flower', Math.random() < 0.5 ? 1 : 2);
      else if (r < 0.94) triggerLike();
    }
  }

  for (let i = state.hearts.length - 1; i >= 0; i--) {
    const h = state.hearts[i]; h.life -= dt; h.x += h.vx * dt; h.y += h.vy * dt; h.vx *= 0.98;
    if (h.life <= 0) state.hearts.splice(i, 1);
  }
  for (let i = state.particles.length - 1; i >= 0; i--) {
    const p = state.particles[i]; p.life -= dt; p.vy += p.g * dt; p.x += p.vx * dt; p.y += p.vy * dt;
    if (p.life <= 0) state.particles.splice(i, 1);
  }
  for (let i = state.floats.length - 1; i >= 0; i--) {
    const ft = state.floats[i]; ft.life -= dt; ft.y -= 28 * dt;
    if (ft.life <= 0) state.floats.splice(i, 1);
  }

  drainStrikes();
  tickSeats();
  stage.update(dt);
  crowd.tick(dt);
  const tInfo = stage.getActiveTension();
  sfx.tickTension(dt, tInfo.tension, tInfo.active && tInfo.phase !== 'bite');
  stage.render();
  renderFx();

  state.perfTimer += dt;
  if (state.perfTimer >= 0.4) {
    state.perfTimer = 0;
    rollDay();
    const st = stage.getStats();
    $('perf-fps').textContent = String(st.fps);
    $('perf-calls').textContent = String(st.drawCalls);
  }
}
requestAnimationFrame(loop);

// 24h 挂机稳定性：切后台静音防爆音/防大 dt 跳帧，页面关闭释放全部 GPU 与视频资源
document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    sfx.setMuted(true);
  } else {
    last = performance.now();
    const soundBtn = $('btn-sound-toggle');
    if (soundBtn?.getAttribute('aria-pressed') === 'true') sfx.setMuted(false);
  }
});
window.addEventListener('beforeunload', () => {
  if (state.videoUrl) URL.revokeObjectURL(state.videoUrl);
  hideBasePip();
  bridge.dispose();
  sfx.dispose();
  stage.dispose();
});
