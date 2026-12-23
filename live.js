import { FishStage, BAIT_CONFIG, SPOT_DEFS, PHONE } from './fish-stage.js?v=35';
import { SoundFX } from './sound-fx.js?v=35';
import { DouyinBridge } from './douyin-bridge.js?v=35';
import { ViewerFish } from './viewer-fish.js?v=35';
import { FishBook, FIGHT, titleOf, jin } from './fish-book.js?v=35';
import { Match, steerOf } from './match.js?v=35';
import { Duel } from './duel.js?v=35';
import { Social } from './fish-social.js?v=35';
import { Garden, isSoil } from './garden.js?v=35';
import { GardenFx } from './world/garden-fx.js?v=35';
import { DuelHud, BOT, slowWorms } from './duel-hud.js?v=35';
import { screenName } from './gateway/live-events.js?v=35';

// 正式开播：live.html?live=1&ws=ws://127.0.0.1:9001/douyin&win=5
// 关闭一切模拟数据，自动进入纯净画面并连接网关；boss = 每隔几分钟来一条全场一起拉的巨物（0 = 不要）
// win = 先到几分赢下一局；pace = 节奏快慢（1 是标准，0.8 更慢，1.3 更快）；top = 画面上方给抖音界面留多高（按 960 高算）
const QUERY = new URLSearchParams(location.search);
const PROD = QUERY.has('live');
const num = (k, d, lo, hi) => { const v = Number(QUERY.get(k)); return QUERY.get(k) && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d; };
const TOP = num('top', 112, 40, 260);

// ==================== 1. 常量与商品 ====================
const PRODUCTS = [
  { id: 1, title: '贵州大棚红蚯蚓颗粒饵', price: '9.9' },
  { id: 2, title: '野钓窝料套装', price: '19.9' },
  { id: 3, title: '纯牛粪高有机质蚯蚓粪', price: '29.9' }
];
const MOCK_USERS = ['野钓老王', '贵州阿强', '江南夜钓人', '爱养花的李姐', '杭州阿明', '阳台种菜叔', '不挂底不回家', '海钓小周'];
const MOCK_LINES = ['施肥', '施肥', '施肥', '种草', '左', '右', '往上游', '前', '下', '喂', '喂', '喂', '喂蚯蚓', '我的鱼', '这水也太真了', '锦鲤', '鱼', '我那条鱼呢', '转圈', '哈哈哈那条好肥', '草鱼', '刚进来，这是游戏吗', '好解压', '鲫鱼', '咬', '这光影绝了'];
const MOCK_CALLS = ['拉', '拉拉拉', '冲', '冲啊', '稳住', '快跑', '拉', '冲'];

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
  strikeQueue: [], // 已付费、等待空钩执行的黄金神竿
  half: null,      // 一局打完的中场：{ t, win, done }
  adNo: 0,         // 轮到播哪一段基地实拍
  calls: 2,        // 模拟观众：多久喊一声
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
  seatK: 1,     // 钓位头像的明暗：对决时收起
  king: '',     // 今日最大的一条
  notice: null, // 提示行临时换成一条消息：{ text, until }
  ask: '',      // 有观众问货：'worm' | 'soil' | 'all'，等画面空下来就回应
  askAt: -99,
  later: [],    // 画面正紧张时送来的饵：{ key, name, giftId, hookIdx, count }，等平静了再一份份撒
  laterIn: 0,
  chipX: [68, 203, 337, 472], // 四个钓位头像的横坐标：和下面的水路图对齐
  boats: [0, 0, 0, 0],        // 每个钓位离镜头有多近（1 = 就在眼前），用来调明暗
  feeds: [],    // 画面正紧张时喂的：鱼已经长了，蚯蚓等平静了再落下来：{ v, r }
  feedIn: 0,
  pours: [], pourIn: 0, // 画面正紧张时施的肥：已经算数了，等平静了再撒下来：{ v, k }
  soilAdAt: -99,
  bossAt: Infinity, bossCall: 0, // 下一条巨物什么时候来
  boardT: 0,    // 排行还要亮几秒
  gains: [], gainIn: 0, // 一场打完，各人的鱼长了多少：一条条飘出来
  boardOn: false,
  overAt: -99,  // 上次说「谁超过了谁」
};

// ==================== 3. 初始化 FishStage + SoundFX ====================
const sfx = new SoundFX();
if (PROD) sfx.unlock(); // OBS 浏览器源允许自动播放
sfx.listen();
document.documentElement.classList.toggle('on-phone', PHONE);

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

// 平静的时候放几秒基地实拍小窗：红蚯蚓、蚯蚓粪轮着来
function basePip(seconds, soil = state.adNo++ % 2 === 1) {
  const src = soil ? 'assets/base-beds.mp4' : 'assets/base-worms.mp4', vid = $('base-pip-video');
  if (!vid.src.endsWith(src)) vid.src = src;
  $('base-pip-label').textContent = soil ? '贵州基地 · 蚯蚓粪' : '贵州基地 · 红蚯蚓'; try { vid.currentTime = 0; } catch { /* 还没加载好，从头播 */ }
  showBasePip(seconds);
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
    pins.forEach((b, i) => { b.querySelector('strong').textContent = `${i + 1}号 · ${stage.spotName(i)}`; });
    document.querySelectorAll('[data-realm]').forEach((b) => b.classList.toggle('active', b.dataset.realm === realm));
  },
  onBite: ({ hookId, user: rawUser, speciesCn, weightJin, isGiant, phase, duel: isDuel }) => {
    const user = angler(rawUser, hookId);
    if (phase === 'bite' && !isDuel) sfx.playBite();
    if (isGiant) {
      pushComment(user, `${hookId + 1}号钩${phase === 'bite' ? '咬口' : '中鱼'}！疑似 ${weightJin}斤 ${speciesCn}`, true);
    }
  },
  onSplash: () => sfx.playSplash(),
  onCatch: ({ hookId, user: rawUser, speciesCn, weightJin, isGiant, cinematic, owner, duel: isDuel }) => {
    const user = angler(rawUser, hookId);
    if (!isDuel) sfx.playCatch(isGiant); // 对决有自己的胜负音效
    state.caughtCount++;
    if (!duel.card?.boss || !isDuel) recordLeaderboard(rawUser, weightJin); // 全场一起拉的巨物不算个人的
    if (weightJin >= 18) applyProduct(1);
    else if (state.caughtCount >= 16) applyProduct(2);

    if (isDuel) { /* 结果由记分牌显示 */ } else if (isGiant) {
      if (!cinematic) showWinToast(`${user} 拉起 ${weightJin}斤 ${speciesCn}！`); // 有出水特写的，字幕已经打在画面上
    } else {
      state.floats.push({ x: hookX(hookId), y: 420, text: `+${weightJin}斤 ${speciesCn}`, color: '#e6fbff', size: 13, life: 1.4, maxLife: 1.4 });
    }
    saveProgress();
    if (owner && owner.name !== user) pushComment(user, `钓起了 ${owner.name} 的${speciesCn} ${weightJin}斤`, true);
    else pushComment(user, `起鱼啦！${speciesCn} ${weightJin}斤`, isGiant);
    updateTopBar();
  },
  onBreak: ({ hookId, user: rawUser, speciesCn, weightJin, duel: isDuel }) => {
    const user = angler(rawUser, hookId);
    pushComment(user, `${hookId + 1}号钩切线跑了 ${weightJin}斤${speciesCn}`, false);
    if (isDuel) return;
    sfx.playSnap();
    state.floats.push({ x: hookX(hookId), y: 410, text: '切线跑鱼!', color: '#ff8a9b', size: 15, life: 1.4, maxLife: 1.4 });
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
}, { roam: true });
const hookX = (i) => THREE_CLAMP(stage.getHookScreenPos(i).x, 90, W - 90);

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
  state.king = top ? `今日最大 ${top[0]} ${top[1].toFixed(1)} 斤` : '';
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

function triggerLike({ count = 1, users = null } = {}) {
  state.likesCount += Number(count) || 1;
  if (calling()) { // 对决里：有队的帮自己队，没队的帮落后的一队
    const got = match.like(users?.length ? users.map((u) => ({ key: u.uid || String(u.nickname || ''), count: u.count })) : [{ key: '', count }]);
    for (const s of ['a', 'f']) if (got[s] > 0) for (let i = 0; i < 2; i++) spawnHeart(s === 'a' ? 96 : 444, (TOP + 190));
    updateTopBar();
    return;
  }
  for (let i = 0; i < 3; i++) spawnHeart();
  const helped = stage.applyLikeAssist();
  if (helped === 0 && state.time - state.sprinkleAt > 0.8 && !stage.showcase && duel.phase === 'calm') { state.sprinkleAt = state.time; stage.gifts.sprinkle(); } // 没人中鱼时，点赞变成一把碎饵撒进水里
  if (helped > 0) {
    state.floats.push({ x: W * 0.5, y: 390, text: '❤️ 助力降张力', color: '#ffe38a', size: 15, life: 1.15, maxLife: 1.15 });
  }
  updateTopBar();
}

const asViewer = (u) => (typeof u === 'string' ? { key: u, name: u } : u);

// ---- 养鱼：人人有一条自己的鱼，喂红蚯蚓就长大，走了还在，回来认得出 ----
const book = new FishBook();
const fishOf = (p) => book.species(p, stage.realm);
const quietNow = () => !state.half && (duel.phase === 'calm' || duel.phase === 'away' || (duel.phase === 'rest' && duel.t > 2.6)) && !stage.showcase && !stage.hooks.some((h) => h.hooked?.cinematic);
// 给他看的卡片：现在多大、排第几、下一个小目标是什么
function fishCard(p, r = null) {
  const id = fishOf(p), t = titleOf(id, p.w), no = book.rank(p.key), g = book.goal(p, id);
  if (r?.unlocked) return { main: `长到 ${jin(p.w)} 斤，能上场了`, sub: '发「咬」，下一个上场就是它', k: 1 };
  if (r?.up) return { main: `长成${t}了，${jin(p.w)} 斤`, sub: g.text, k: g.k };
  return { main: `${t} ${jin(p.w)} 斤${no && p.w >= FIGHT ? ` · 第 ${no} 名` : ''}`, sub: g.text, k: g.k };
}
// 他开口了（或进来了）：新来的给一条鱼苗，回来的把原来那条还给他
function meet(v, { quietly = false } = {}) {
  const m = book.meet(v), p = m.p; if (quietly || seatOf(v.key) >= 0) return m;
  if (m.kind === 'new') crowd.card(v, () => ({ main: `养了一条${titleOf(fishOf(p), p.w)} ${jin(p.w)} 斤`, sub: '发「喂」，喂它红蚯蚓就长大', k: p.w / FIGHT }), 1.6);
  else if (m.kind === 'back') crowd.card(v, welcomeBack(m), 0.4);
  return m;
}
function welcomeBack({ p, hours, grew }) {
  const far = hours >= 36 ? `${Math.round(hours / 24)} 天` : hours >= 1 ? `${Math.round(hours)} 小时` : '', no = book.rank(p.key);
  return { title: p.streak > 1 ? `${p.name} 回来了 · 连着第 ${p.streak} 天` : `${p.name} 回来了`, main: `你的${titleOf(fishOf(p), p.w)} ${jin(p.w)} 斤${no && p.w >= FIGHT ? ` · 第 ${no} 名` : ''}`, sub: grew >= 0.1 && far ? `不在的 ${far}，它自己长了 ${jin(grew)} 斤` : book.goal(p, fishOf(p)).text, k: book.goal(p, fishOf(p)).k };
}
// 「喂」：先记账，再让蚯蚓落下来；正在搏鱼就先在旁边报一声，等平静了再补上画面
function feed(v) {
  const m = meet(v, { quietly: true }), r = book.feed(v.key); if (seatOf(v.key) < 0) crowd.adopt(v);
  if (!r.ok) { if (calling()) hud.cheer('f', v.name, `${r.wait} 秒后再喂`); else crowd.say(v, `刚吃过，${r.wait} 秒后再喂`, { tone: 'event' }); return; }
  if (r.passed) overtake(m.p, r.passed);
  if (quietNow()) serve(v, r); else { const L = state.feeds, o = L.find((x) => x.v.key === v.key); if (o) { o.r.gain += r.gain; o.r.up ||= r.up; o.r.unlocked ||= r.unlocked; } else { L.push({ v, r }); if (L.length > 12) L.shift(); } if (calling()) hud.cheer('f', v.name, `喂 +${jin(r.gain)}斤`); }
}
function serve(v, r) {
  const e = seatOf(v.key) < 0 ? crowd.adopt(v) : null, done = () => {
    const p = book.get(v.key); if (!p) return; if (e?.fish && crowd.owners.get(v.key) === e) crowd.grown(e); crowd.gain(v.key, `+${jin(r.gain)}斤`); sfx.bubble?.(0.9);
    if (r.up) { if (e?.fish && stage.fishList.includes(e.fish)) stage.gifts.shine(e.fish); sfx.playCatch(false); }
    crowd.card(v, () => fishCard(p, r), 1.6);
  };
  if (!e?.fish) { done(); return; }
  e.w ??= Math.max(0.5, book.get(v.key).w - r.gain); crowd.settle(e); if (social.command(e.fish, 'show')) e.fish.act.food = (f, side) => { const w = stage.gifts.feed(f, done, side); if (w) sfx.playPlop(); else done(); return w; }; else done(); // 游到镜头前来吃，主人看得清
}
function playFeeds(dt) { if (state.feeds.length && (state.feedIn -= dt) <= 0 && quietNow() && stage.assetsReady) { state.feedIn = 0.7; const { v, r } = state.feeds.shift(); serve(v, r); } }
// 「施肥」：撒一把蚯蚓粪，大家的水草长高一截；撒够了开花，出过力的人鱼都长一点
const garden = new Garden(), gardenFx = new GardenFx(stage), GRASS = () => (stage.realm === 'marine' ? '海草' : '水草');
function soil(v) {
  meet(v); const r = garden.pour(v.key, v.name, book.here(180));
  if (!r.ok) { if (calling()) hud.cheer('f', v.name, `${r.wait} 秒后再施肥`); else crowd.say(v, `刚施过，${r.wait} 秒后再来`, { tone: 'event' }); return; }
  if (calling()) hud.cheer('f', v.name, '施肥 +1');
  const L = state.pours, o = L.find((x) => x.v.key === v.key), k = r.full ? 1 : garden.k; if (o) o.k = k; else { L.push({ v, k }); if (L.length > 8) L.shift(); } // 人太多时只撒最近几把，前面的已经算进去了
}
function tickGarden(dt) {
  if (garden.tick(dt)) gardenFx.reset(garden.k);
  if (quietNow() && !stage.world.above && stage.assetsReady) {
    if (state.pours.length && (state.pourIn -= dt) <= 0) { state.pourIn = 0.55; const { v, k } = state.pours.shift(), at = gardenFx.pour(garden.blooming ? 1 : k, () => sfx.bubble?.(0.7)); if (at) { sfx.playPlop(); crowd.label(`${v.name} 施了一把蚯蚓粪`, at, () => (at.on ? at : null), 3.4); } }
    else if (!state.pours.length && !gardenFx.busy) {
      gardenFx.goal = garden.k;
      if (garden.due && gardenFx.k > 0.93) { // 长满了：开花，鱼围过来，出过力的都有份
        const d = garden.bloom(), n = d.who.size; gardenFx.bloom(); sfx.playCatch(false); state.notice = { text: `第 ${d.no} 茬${GRASS()}${stage.realm === 'marine' ? '长满了' : '开花了'}，${n ? `${n} 个人` : '大家'}用蚯蚓粪养的`, until: state.time + 5.5 };
        for (const key of d.who.keys()) { if (!book.get(key)) continue; const g = book.grow(key, 0.8); state.gains.push({ key, text: `+${jin(g.gain)}斤` }); }
        state.soilAdAt = state.time + 5; saveProgress();
      }
    }
    if (state.soilAdAt > 0 && state.time > state.soilAdAt && $('base-pip-card').hidden) { state.soilAdAt = -99; if (duel.phase === 'calm') basePip(8, true); } // 花开着的时候，放几秒蚯蚓粪的实拍
  }
  gardenFx.update(dt);
}
function overtake(p, q) { // 前十名里有人被超过：说一声，两边都有事做
  const no = book.rank(p.key); if (!no || no > 10 || p.w < FIGHT || state.time - state.overAt < 9 || duel.phase !== 'calm') return;
  state.overAt = state.time; state.notice = { text: `${p.name} 的鱼超过了 ${q.name}，排到第 ${no}`, until: state.time + 3.4 };
}
// 一场打完：喊过的人，鱼都长一点；赢的一队长得多，上场的和坐钓位的最多
function reward(r, card) {
  for (const [key, w] of match.who) {
    if (!w.n || !book.get(key)) continue; const star = key === card?.owner?.key || key === card?.angler?.key, won = r.boss ? r.side === 'a' : w.side === r.side;
    const g = book.grow(key, r.boss ? (won ? 1.6 : 0.6) : (won ? 0.9 : 0.35) * (star ? 1.8 : 1)); state.gains.push({ key, text: `+${jin(g.gain)}斤` }); if ((g.up || g.unlocked) && crowd.owners.has(key)) crowd.card({ key, name: w.name }, () => fishCard(book.get(key), g), 1);
  }
  const o = card?.owner; if (o && !match.who.has(o.key) && book.get(o.key)) { const g = book.grow(o.key, r.side === 'f' ? 1.2 : 0.5); state.gains.push({ key: o.key, text: `+${jin(g.gain)}斤` }); }
  if (state.gains.length > 60) state.gains.length = 60;
}
function playGains(dt) { if (state.gains.length && (state.gainIn -= dt) <= 0 && quietNow()) { state.gainIn = 0.16; const g = state.gains.shift(); crowd.gain(g.key, g.text); } }

// ---- 巨物来袭：每隔一阵来一条，全场一起拉；画面上一直看得到还有多久 ----
const BOSS = num('boss', 12, 0, 120) * 60;
if (BOSS) state.bossAt = Math.min(BOSS, 300);
function tickBoss() {
  if (!BOSS) return; const left = state.bossAt - state.time, busy = duel.bossDue || duel.card?.boss; hud.bossIn = busy ? 0 : left;
  if (busy) return;
  if (left < 60 && state.bossCall !== state.bossAt && duel.phase === 'calm' && !state.half && !state.notice) { state.bossCall = state.bossAt; state.notice = { text: left > 8 ? `巨物还有 ${Math.ceil(left / 5) * 5} 秒就来，全场一起拉` : '巨物就要来了，全场一起拉', until: state.time + 4.5 }; }
  if (left <= 0 && !state.half) { duel.bossDue = true; duel.hurry(4); }
}

// ---- 谁的鱼最大：平静的时候亮几秒，和基地小窗轮着来 ----
const boardRows = (n) => book.top(n).map((p, i) => ({ no: i + 1, name: p.name, title: titleOf(fishOf(p), p.w), w: jin(p.w) }));
function tickBoard(dt) {
  if (state.half) return; if (state.boardT > 0) state.boardT -= dt;
  const show = state.boardT > 0 && duel.phase === 'calm' && $('base-pip-card').hidden && $('gift-combo').hidden && stage.cameraMode !== 'aerial' && book.top(2).length > 1;
  if (show !== state.boardOn) { state.boardOn = show; hud.board(show ? boardRows(5) : null, false, '发「喂」，你的鱼也能上榜'); }
}

const SENT = { flower: '送红蚯蚓', lollipop: '打重窝', sunglasses: '送金竿', crayfish: '放小龙虾' };
// 大鱼正在咬、正在搏，付费金竿正在出鱼，或者中场：这时候撒的饵看不清，还会挡住关键画面
const tense = () => Boolean(state.half) || !['calm', 'away'].includes(duel.phase) || stage.hooks.some((h) => h.hooked?.cinematic);

function triggerGift(who, giftId, hookIdx = state.selectedHook, count = 1) {
  const v = asViewer(who), user = v.name, times = count > 1 ? ` ×${count}` : '';
  if (calling()) { // 礼物只添一点力气，每队每场有上限，买不来胜利；名字马上亮在自己队那边
    const side = giftId === 'crayfish' ? 'f' : match.sideOf(v.key) || 'a'; match.help(side, giftId === 'sunglasses' || giftId === 'lollipop' ? 0.045 : 0.03);
    hud.cheer(side, user, `${SENT[giftId] ?? '送饵'}${times}`, true);
  }
  if (giftId === 'crayfish') {
    showGiftCombo(user, '小龙虾', '🦞', count);
    pushComment(user, '丢了只小龙虾闹窝！', true);
    if (duel.flee() || !tense()) dropGift({ name: user, giftId, hookIdx, count }); else putOff(v, giftId, hookIdx, count); // 小龙虾一来，试探的鱼就吓跑了
    return;
  }
  if (giftId === 'sunglasses') {
    for (let i = 0; i < count; i++) state.strikeQueue.push({ user, hookIdx });
    showGiftCombo(user, BAIT_CONFIG.sunglasses.name, BAIT_CONFIG.sunglasses.icon, count);
    saveProgress();
    pushComment(user, `金竿特效 ×${count} 已排队，依次播放`, true);
    if (!tense()) crowd.label(`${user} 的金竿${times}`, stage.near(stage.hooks[hookIdx]), null, 4);
    return;
  }
  // 有空位就让送礼人坐下；否则只给该钩换饵，不抢走别人的位子
  if (seats[hookIdx]?.key !== v.key && match.sideOf(v.key) !== 'f' && seatOpen(hookIdx) && seatQueue.length === 0 && !stage.hooks[hookIdx].duel) takeSeat(hookIdx, v); // 当鱼的人送饵，不会被换成钓手
  const cfg = BAIT_CONFIG[giftId] || BAIT_CONFIG.flower;
  showGiftCombo(user, cfg.name, cfg.icon, count);
  pushComment(user, `在 ${hookIdx + 1} 号钩换上${cfg.name}`, giftId !== 'dough');
  if (tense()) putOff(v, giftId, hookIdx, count); else dropGift({ name: user, giftId, hookIdx, count });
  if (giftId === 'flower') { meet(v, { quietly: true }); if (book.hungryIn(book.get(v.key)) === 0) feed(v); } // 送红蚯蚓算喂了一次，和免费的一样：花钱买不来更大的鱼
}

// 先记下：同一个人送的同一种饵并成一份；攒得太多时，后面的人和前面同一种饵并在一起，名字已经在画面上谢过了
function putOff(v, giftId, hookIdx, count) {
  const L = state.later, g = L.find((x) => x.key === v.key && x.giftId === giftId) ?? (L.length >= 9 ? L.find((x) => x.giftId === giftId) : null);
  if (!g) { L.push({ key: v.key, name: v.name, giftId, hookIdx, count }); return; }
  g.count += count; if (g.key !== v.key) g.more = true; else g.hookIdx = hookIdx;
}
function playLater(dt) {
  if (!state.later.length || !stage.assetsReady || tense() || (state.laterIn -= dt) > 0) return; // 刚刷新时等画面加载好再撒
  state.laterIn = 0.8; dropGift(state.later.shift()); if (!state.later.length) saveProgress();
}

// 饵真的落进水里
function dropGift({ name, giftId, hookIdx, count, more = false }) {
  const user = more ? `${name} 等人` : name, times = count > 1 ? ` ×${count}` : '';
  if (giftId === 'crayfish') {
    stage.triggerCrayfish();
    crowd.label(`${user} 放了只小龙虾`, stage.crayfish?.root.position ?? stage.near(stage.hooks[3]), () => (stage.crayfish?.root.visible ? stage.crayfish.root.position : null), 4.4);
  } else if (giftId === 'flower') { // 蚯蚓真的从水面落下来，落到钩上才换饵；数量越多落得越多
    const lead = stage.gifts.dropWorms(stage.hooks[hookIdx], Math.min(7, 2 + count), () => stage.setBait(hookIdx, giftId));
    crowd.label(`${user} 送来红蚯蚓${times}`, lead.pos, () => (lead.on ? lead.pos : null));
    sfx.playPlop();
  } else if (giftId === 'lollipop') {
    const ball = stage.setBait(hookIdx, giftId);
    for (let i = 1; i < Math.min(3, count); i++) stage.gifts.after(i * 0.4, () => { stage.triggerChum(hookIdx); sfx.playPlop(); });
    crowd.label(`${user} 打重窝${times}`, ball?.m.position ?? stage.near(stage.hooks[hookIdx]), () => (ball?.on ? ball.m.position : null));
    sfx.playPlop();
  } else stage.setBait(hookIdx, giftId);
}

// 有空钩才执行，执行成功才出队：付费效果不会因为四钩全忙而消失。一根一根来，每根都有自己的出水特写；积压多了才同时放
function drainStrikes() {
  if (state.half || duel.locked) return; // 正在搏鱼、正在中场：等这一段放完
  const next = state.strikeQueue[0], playing = stage.owed.length + stage.hooks.filter((h) => h.hooked?.paid || h.strike?.paidUser).length;
  if (next && playing < (state.strikeQueue.length > 5 ? 3 : 1) && stage.triggerDemoBite(true, next.hookIdx, next.user)) state.strikeQueue.shift();
}

// ---- 钩位：占位保护 90 秒，满员自动排队 ----
const SEAT_SECONDS = 90;
const SEAT_WAIT = 300; // 坐下以后还没轮到上场：最多等这么久
const SEAT_AFTER = 20; // 打完一场，有人排队就在这么久之后让位
const QUEUE_MAX = 30;
const QUEUE_TTL = 300; // 排队超过 5 分钟视为已离开
const seats = [null, null, null, null]; // { key, user, at, until, played }：key 是平台给的用户编号，重名的观众不会串位
const seatQueue = []; // { key, name, at }

function takeSeat(idx, v) {
  const old = seats.findIndex((x) => x?.key === v.key);
  if (old >= 0 && old !== idx) { seats[old] = null; stage.claimHook(old, EMPTY_SEAT); }
  const isNew = seats[idx]?.key !== v.key;
  if (isNew) seats[idx] = { key: v.key, user: v.name, at: state.time, until: 0, played: false };
  seats[idx].until = state.time + SEAT_SECONDS;
  stage.claimHook(idx, v.name);
  match.join(v.key, 'a'); crowd.release(v.key); // 坐上钓位就是钓手队，原来那条鱼还给人机
  const q = seatQueue.findIndex((x) => x.key === v.key);
  if (q >= 0) seatQueue.splice(q, 1);
  if (isNew) {
    stage.setBait(idx, 'flower', v.name); // 钩上默认挂红蚯蚓
    state.notice = { text: `${v.name} 坐上 ${idx + 1}号 · ${stage.spotName(idx)}`, until: state.time + 2.4 }; sfx.playCast();
    if (duel.phase === 'calm' && duel.next && !duel.anglerOf(duel.next.id)) duel.next = null; // 镜头正要去没人的钓位：改去有人坐的
  }
}

const seatOpen = (i) => { const s = seats[i]; return !s || (s.until <= state.time && (s.played || state.time - s.at > SEAT_WAIT)); }; // 没轮到上场之前不会被换下去
function leaveSeat(key) { const i = seatOf(key); if (i < 0 || stage.hooks[i].duel) return; seats[i] = null; stage.claimHook(i, EMPTY_SEAT); }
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
    if (seatOpen(i) && stage.hooks[i].phase === 'waiting' && !stage.hooks[i].strike && !stage.hooks[i].duel) takeSeat(i, seatQueue[0]);
  }
}

// ---- 进度存盘：刷新或显卡重置后恢复；榜单每天零点清空（仅正式模式） ----
const SAVE_KEY = 'danmu-fishing-live-v1';
const today = () => new Date().toLocaleDateString('sv');
let saveDay = today();

// 养鱼簿单独存：本机浏览器一份，网关再写一份到硬盘（清了浏览器缓存也不会丢）。demo 页只记「我」自己
const BOOK_KEY = PROD ? 'danmu-fishing-book-v1' : 'danmu-fishing-book-demo', BOOK_URL = PROD && location.pathname.startsWith('/game/') ? '/book' : '';
let bookReady = false, bookIn = 20;
async function loadBook() {
  let a = null, b = null; try { a = JSON.parse(localStorage.getItem(BOOK_KEY)); } catch { /* 没有存过，或者存坏了 */ }
  if (BOOK_URL) try { const r = await fetch(BOOK_URL, { signal: AbortSignal.timeout(4000) }); if (r.ok) b = await r.json(); } catch { /* 网关没开：用浏览器里那份 */ }
  try { book.load((b?.at ?? 0) > (a?.at ?? 0) ? b : a); } catch (e) { console.error('[养鱼簿] 读不出来，重新开始', e); }
  bookReady = true;
}
function saveBook(leaving = false) {
  if (!bookReady || (!book.dirty && !leaving)) return; const d = book.save(); if (!PROD) d.all = d.all.filter((r) => r[0] === 'self');
  const t = JSON.stringify(d); try { localStorage.setItem(BOOK_KEY, t); } catch { /* 存不下：网关那份还在 */ }
  if (BOOK_URL) fetch(BOOK_URL, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: t }).catch(() => { book.dirty = true; });
}

function saveProgress() {
  if (!PROD) return;
  const inFlight = stage.hooks.filter((h) => h.hooked?.paid || h.strike?.paidUser).map((h) => ({ user: h.hooked?.user || h.strike.paidUser, hookIdx: h.id }));
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify({
      day: saveDay,
      leaderboard: [...state.leaderboard],
      likesCount: state.likesCount,
      caughtCount: state.caughtCount,
      match: state.half && !state.half.done ? { a: 0, f: 0, no: match.no + 1 } : match.save(), // 中场时刷新：直接进下一局
      strikes: [...inFlight, ...stage.owed, ...state.strikeQueue],
      garden: garden.save(),
      later: state.later,
      bossLeft: BOSS ? Math.max(20, Math.round(state.bossAt - state.time)) : null, // 刷新以后接着倒数，不重新等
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
    state.later.push(...(d.later || []));
    bridge.resumeFrom(d.giftNo); garden.load(d.garden);
    match.load(d.match); if (BOSS && Number.isFinite(d.bossLeft)) state.bossAt = state.time + Math.min(BOSS, Math.max(20, d.bossLeft));
    if (d.day !== saveDay) return;
    state.leaderboard = new Map(d.leaderboard);
    state.likesCount = d.likesCount || 0;
    state.caughtCount = d.caughtCount || 0;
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
const chipY = () => TOP + 68;
const crowd = new ViewerFish(stage, { book, quiet: quietNow, seatOf, chipY, seatX: (i) => state.chipX[i] });
// 鱼和鱼的来往：人机鱼自己会说话；观众的鱼只写一行谁找谁，不替主人开口
const social = new Social(stage, {
  sfx, say: (f, text) => crowd.chat(f, text),
  note: (f, a, g, b) => { if (duel.phase === 'calm') state.notice = { text: `${f.owner.name} ${a} ${g.owner ? g.owner.name : g.spec.cn.replace(/^(野生|水库|银亮|彩鳞)/, '')} ${b}`, until: state.time + 2.6 }; }
});
// 「去3号」「去石洞」：返回第几个钓位，不是这种话就返回 -1
const PLACES = [/芦苇|浅滩|珊瑚|花园/, /老村|村子|拱门|石拱/, /石洞|深潭|山洞|沉船/, /沉木|木湾|海扇|礁石/];
function placeOf(text) {
  const m = text.normalize('NFKC').match(/^(?:我要|我想|想|快)?(?:去|游去|游到|前往|搬到|搬去|到)\s*(.{1,8})$/); if (!m) return -1;
  const n = m[1].match(/^([1-4一二两三四])\s*(?:号|号位|号钓位|号钩|号那边|那边)?$/); if (n) return '1234'.includes(n[1]) ? Number(n[1]) - 1 : { 一: 0, 二: 1, 两: 1, 三: 2, 四: 3 }[n[1]];
  return PLACES.findIndex((r) => r.test(m[1]));
}
const HINTS = {
  freshwater: ['发「喂」，在水里养一条自己的鱼', '发 1~4，坐上钓位当钓手', '发「左」「右」「上」「下」，指挥自己的鱼', '发「喂」，喂它红蚯蚓就长大', '发「施肥」，撒一把蚯蚓粪，水草就长高', '大鱼来了：发「拉」帮钓手，发「冲」帮鱼', '发「我的鱼」，看它几斤、排第几', '发「锦鲤」「草鱼」，换成那种鱼', '发「喂」，在水里养一条自己的鱼', '长到 3 斤发「咬」，下一个上场就是你', '鱼会一直留着，下次来接着养', '一起「施肥」，长满了就开花，鱼也跟着长', '发「前」，鱼游到镜头前；发「后」，游回深处', '发「打招呼」「追」「看镜头」，鱼会照做', '发「去3号」，鱼就游到石洞那边'],
  marine: ['发「喂」，在水里养一条自己的鱼', '发 1~4，坐上钓位当钓手', '发「左」「右」「上」「下」，指挥自己的鱼', '发「喂」，喂它红蚯蚓就长大', '发「施肥」，撒一把蚯蚓粪，海草就长高', '大鱼来了：发「拉」帮钓手，发「冲」帮鱼', '发「我的鱼」，看它几斤、排第几', '发「真鲷」「金枪鱼」，换成那种鱼', '发「喂」，在水里养一条自己的鱼', '长到 3 斤发「咬」，下一个上场就是你', '鱼会一直留着，下次来接着养', '一起「施肥」，长满了，鱼也跟着长', '发「前」，鱼游到镜头前；发「后」，游回深处', '发「打招呼」「追」「看镜头」，鱼会照做', '发「去3号」，鱼就游到沉船那边']
};

// ==================== 6. 鱼对钓鱼佬 ====================
// 先到 win 分的队拿下一局，然后中场放一段基地实拍，再开下一局
const match = new Match({ win: num('win', 5, 1, 50) });
const duel = new Duel(stage, match, {
  anglerOf: (i) => (seats[i] ? { key: seats[i].key, name: seats[i].user } : null), sfx, pace: num('pace', 1, 0.5, 2),
  fit: (o) => (book.get(o.key)?.w ?? 0) >= FIGHT, suit: (o, f) => crowd.suit(o, f), crowd: () => book.here(180),
  on: {
    go: (i) => { if (!state.notice) state.notice = { text: `游向 ${i + 1}号 · ${stage.spotName(i)}`, until: state.time + 3.2 }; },
    phase: (p, card) => {
      hud.phase(p, card);
      if (p === 'calm' && duel.n && !state.half) { if (duel.n % 3 === 2) basePip(8); else state.boardT = 9; } // 每隔几场，平静的时候放几秒基地画面；其余时候亮排行
    },
    result: (r, card) => {
      reward(r, card); const own = card?.owner?.name; hud.result(r, card, r.boss ? (r.n ? `出力的 ${r.n} 人，鱼都长了一截` : `${Math.round(BOSS / 60)} 分钟后它还会来`) : r.side === 'a' && own ? `${own} 的鱼放回水里，接着长` : duel.n % 2 ? '喊过的人，自己的鱼都长了一点' : ''); sfx.result(r.side);
      if (r.boss) { state.bossAt = state.time + BOSS; if (r.side === 'a') spawnFireworks(W * 0.5, 260, 60); }
      const s = card && seats[card.hook]; if (s && s.key === card.angler?.key) { s.played = true; s.until = seatQueue.length ? state.time + SEAT_AFTER : Math.max(s.until, state.time + SEAT_SECONDS); }
      if (r.side === 'a') spawnFireworks(W * 0.5, 330, 40, ['#ffd98a', '#ffb84d', '#fff4d6']); else spawnFireworks(W * 0.5, 330, 40, ['#8ff3e4', '#4fd6c6', '#e8fffa']);
      if (r.over) { duel.hold = true; state.half = { t: -4.4, win: r.side, done: false }; }
      saveProgress();
    }
  }
});
const hud = new DuelHud($('hud'), { match, duel, top: TOP, sfx });
const tensionOff = () => duel.phase !== 'calm'; // 对决有自己的对阵条，旧的张力条只给金竿和小鱼用
const calling = () => ['approach', 'tease', 'strike', 'fight'].includes(duel.phase); // 这时候喊的「拉」「冲」才算数

const HALF = { board: 6.2, soil: 13.8, ad: 21.4, rank: 27.4, end: 30.6 }; // 中场：先亮结果，再放基地实拍，然后看谁的鱼最大，最后开下一局
function tickHalf(dt) {
  const h = state.half; if (!h) return;
  const was = h.t, hit = (x) => was < x && h.t >= x; h.t += dt;
  if (hit(0)) { hideBasePip(); hud.round(h.win); }
  if (hit(HALF.board)) { hud.ad('worm'); applyProduct(0); } // 两样货都露一遍：先红蚯蚓，再蚯蚓粪
  if (hit(HALF.soil)) { hud.ad('soil'); applyProduct(2); }
  if (hit(HALF.ad)) { hud.ad(''); hud.board(boardRows(8), true, '发「喂」养一条自己的鱼，下次来还在'); }
  if (hit(HALF.rank)) { hud.board(null); state.boardOn = false; match.nextRound(); h.done = true; hud.next(match.no); saveProgress(); }
  if (h.t >= HALF.end) { state.half = null; hud.next(0); duel.hold = false; duel.left = 3; }
}

// 有观众问「蚯蚓怎么卖」：等画面平静下来，提示行指路小黄车，同时放几秒对应的基地实拍。一分钟最多一次，不刷屏
const SOIL = /粪|肥料|化肥|有机肥|底肥|施肥|种菜|养花|花土|营养土/, GOODS = new RegExp(`蚯蚓|鱼饵|饵料|窝料|${SOIL.source}`); // 「那条鱼好肥」不算问货
const ASK = /怎么|咋|哪里|哪儿|在哪|多少|几块|几元|价格|什么价|卖|买|链接|下单|发货|包邮|一斤|能|可以|好用|管用|效果|有没有|吗/;
const ASK_ALONE = /^(?:多少钱|什么价|价格|怎么(?:买|卖|下单)|哪里(?:买|有卖|下单)|哪儿买|在哪(?:买|下单)|几块钱?|求?链接|小黄车|购买|想买|我要买|下单|包邮吗?|发货吗?)/;
function askGoods(text) {
  if (!(GOODS.test(text) && ASK.test(text)) && !ASK_ALONE.test(text)) return;
  state.ask = SOIL.test(text) ? 'soil' : /蚯蚓|饵|窝料/.test(text) ? 'worm' : 'all';
}
function answerAsk() {
  if (!state.ask || state.half || duel.phase !== 'calm' || duel.left < 3 || stage.showcase || state.notice || state.time - state.askAt < 60) return;
  const k = state.ask; state.ask = ''; state.askAt = state.time;
  state.notice = { text: k === 'soil' ? '有人问蚯蚓粪：在下方小黄车' : k === 'worm' ? '有人问红蚯蚓：在下方小黄车' : '红蚯蚓、蚯蚓粪，都在下方小黄车', until: state.time + 5 };
  basePip(8, k === 'all' ? undefined : k === 'soil');
}

// 对决里的口令。返回 true = 已经算进比赛，不用再当聊天显示
const RUN = /^(?:跑(?!步)|溜|逃|撤|[走闪](?:了|吧|人|$)|[不别](?:咬|吃)|不上当)/; // 鱼的主人在试探时这么说：这口不咬。「冲」「快跑」只算给鱼队攒劲
function campWord(v, text) {
  if (match.boss) meet(v, { quietly: true });
  if (duel.phase === 'tease' && duel.card?.owner?.key === v.key && RUN.test(text)) { duel.flee(true); hud.cheer('f', v.name, '溜了！'); return true; }
  const c = match.parse(v.key, text); if (!c) return false;
  if (c.team) {
    if (c.side === 'f') { leaveSeat(v.key); if (seatOf(v.key) >= 0) return true; crowd.adopt(v); }
    match.join(v.key, c.side); state.notice = { text: c.side === 'f' ? `${v.name} 变成了一条鱼` : `${v.name} 加入钓手队，发 1~4 上钓位`, until: state.time + 2.6 };
    if (calling()) hud.cheer(c.side, v.name, '加入'); else crowd.say(v, c.side === 'f' ? '来了' : '加入钓手队', { tone: 'event' });
    return true;
  }
  if (!calling()) return duel.phase !== 'calm' && duel.phase !== 'away' || (duel.phase === 'calm' && duel.n > 0 && duel.t < 6); // 直播有延迟：打完以后几秒还会有人在喊，不算数也不当聊天
  const card = duel.card, mine = card?.owner?.key === v.key, seat = card?.angler?.key === v.key;
  const k = match.cheer(v, c.side, 1, state.time); if (!k) return true; // 喊得太快，这一声不算
  if (match.boss) { hud.cheer(match.who.size % 2 ? 'a' : 'f', v.name, '拉！'); if (Math.random() < 0.4) duel.pump(); return true; }
  if (!match.sideOf(v.key)) match.join(v.key, c.side);
  hud.cheer(c.side, v.name, c.side === 'a' ? '拉！' : '冲！');
  if (mine && c.side === 'f') duel.burst(); else if (seat && c.side === 'a') duel.pump();
  return true;
}
// 「左」「右」「上」「下」「前」「后」：平时指挥自己的鱼；大鱼在场时算给自己那队喊一声，还能指挥上场的那条——有主人的只听主人，人机的谁喊都听
function wayWord(v, s) {
  const card = duel.card, mine = card?.owner?.key === v.key, way = s.steps[0];
  if (calling()) {
    if (duel.phase === 'tease' && mine && way[2]) { if (way[2] > 0) duel.bite(); else duel.flee(true); hud.cheer('f', v.name, way[2] > 0 ? '咬！' : '溜了！'); return; } // 试探时，主人往前就是咬，往后就是走
    const side = match.boss ? 'a' : match.sideOf(v.key) || (seatOf(v.key) >= 0 ? 'a' : 'f'); if (!match.cheer(v, side, 1, state.time)) return;
    if (!match.boss && !match.sideOf(v.key)) match.join(v.key, side); if (side === 'f') crowd.adopt(v);
    hud.cheer(match.boss && match.who.size % 2 === 0 ? 'f' : side, v.name, side === 'a' ? `${s.word}拉！` : `${s.word}！`);
    if (side === 'a') { if (match.boss || !card?.angler || card.angler.key === v.key) duel.pump(way); } else if (mine || !card?.owner) duel.burst(way);
    return;
  }
  if (seatOf(v.key) >= 0) { if (!state.notice) state.notice = { text: `${v.name} 在钓位上，发「鱼」才能下水游`, until: state.time + 2.6 }; return; }
  crowd.steer(v, s);
}
// 「咬」：正在试探的那条鱼的主人说了算；别的鱼报名，下一个上场
function wantBite(v) {
  if (seatOf(v.key) >= 0) return false;
  if (duel.card?.owner?.key === v.key && duel.phase !== 'calm') { duel.bite(); return true; }
  const e = crowd.adopt(v); if (!e) return false;
  const p = book.get(v.key); if (p && p.w < FIGHT) { crowd.card(v, { main: `还小，才 ${jin(p.w)} 斤`, sub: book.goal(p, fishOf(p)).text, k: p.w / FIGHT }); return true; } // 长到 3 斤才上得了场
  match.join(v.key, 'f'); if (!e.vol) state.notice = { text: `${v.name} 的鱼报名，下一个上场`, until: state.time + 2.6 };
  e.vol = true; duel.hurry(2); return true;
}

// ==================== 7. 顶层 HUD 浮标与粒子 ====================
function renderFx() {
  const R = Math.max(1, stage.textRatio || 1); // 文字和画面用同一精度，1080×1920 下不糊
  if (fxCanvas.width !== Math.round(W * R)) { fxCanvas.width = Math.round(W * R); fxCanvas.height = Math.round(H * R); }
  fxCtx.setTransform(R, 0, 0, R, 0, 0);
  fxCtx.clearRect(0, 0, W, H);

  const hooks = stage.getHookSummary();
  const topChipY = chipY();

  // 同步张力条（若任意钩正在咬钩或挣扎）
  const active = tensionOff() ? null : hooks.find((h) => h.phase === 'bite' || h.phase === 'hooked' || h.phase === 'air');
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

  // 水面上沿 4 根钩极简头像（零遮挡中央 3D 鱼群）；对决开始就收起来，把位置让给对阵条
  state.seatK += ((duel.phase === 'calm' || duel.phase === 'away' ? 1 : 0) * (state.half ? 0 : 1) - state.seatK) * 0.12;
  if (state.seatK > 0.02) {
    const Y = topChipY, X = state.chipX, C = fxCtx, laneY = Y + 73, at = (mx) => THREE_CLAMP(270 + mx * (404 / 10.2), 34, W - 34); // 大地图横着 10.2 米，正好对上四个头像
    C.save(); C.textAlign = 'center'; C.textBaseline = 'middle'; C.lineJoin = 'round';
    // 水路图：一条线、四个钓位；亮点 = 镜头现在在哪，小点 = 观众的鱼各自在哪
    C.globalAlpha = state.seatK; C.lineWidth = 3; C.strokeStyle = 'rgba(3,18,22,.38)'; C.beginPath(); C.moveTo(X[0] - 26, laneY); C.lineTo(X[3] + 26, laneY); C.stroke(); C.lineWidth = 1.2; C.strokeStyle = 'rgba(214,240,234,.42)'; C.stroke();
    for (const f of stage.fishList) if (f.owner) { C.fillStyle = 'rgba(169,234,217,.95)'; C.beginPath(); C.arc(at(stage.ox + f.pos.x), laneY + 5 * Math.sin(f.bobPhase * 9), 2.1, 0, Math.PI * 2); C.fill(); }
    const cx = at(stage.ox), v = THREE_CLAMP(stage.tripV, -1, 1); C.fillStyle = 'rgba(255,214,122,.22)'; C.beginPath(); C.arc(cx, laneY, 9, 0, Math.PI * 2); C.fill(); C.fillStyle = '#ffd67a'; C.beginPath(); C.ellipse(cx, laneY, 4.4 + Math.abs(v) * 3.4, 4.4 - Math.abs(v) * 1.2, 0, 0, Math.PI * 2); C.fill();
    for (const h of hooks) {
      const sx = X[h.id], isHit = h.phase === 'bite' || h.phase === 'hooked' || h.phase === 'air', empty = h.user === EMPTY_SEAT;
      const here = state.boats[h.id] += (THREE_CLAMP(1.35 - Math.abs(stage.spotX(h.id)) / 1.5, 0, 1) - state.boats[h.id]) * 0.12; C.globalAlpha = state.seatK * (isHit ? 1 : 0.55 + 0.45 * here);
      if (here > 0.02) { C.strokeStyle = `rgba(255,214,122,${(0.85 * here).toFixed(3)})`; C.lineWidth = 1.6; C.beginPath(); C.arc(sx, Y + 13, 17.4, 0, Math.PI * 2); C.stroke(); }
      C.fillStyle = isHit ? 'rgba(254,44,85,0.92)' : 'rgba(0,0,0,0.48)'; C.beginPath(); C.arc(sx, Y + 13, 15, 0, Math.PI * 2); C.fill();
      C.fillStyle = empty ? '#33505a' : h.color; C.beginPath(); C.arc(sx, Y + 13, 12.2, 0, Math.PI * 2); C.fill();
      C.fillStyle = '#fff'; C.font = 'bold 11px sans-serif'; C.fillText(empty ? '机' : h.user.slice(0, 1), sx, Y + 13.5);
      C.lineWidth = 3; C.strokeStyle = 'rgba(3,18,22,.62)'; const put = (t, y, c) => { C.strokeText(t, sx, y); C.fillStyle = c; C.fillText(t, sx, y); };
      C.font = `700 13px ${FONT}`; put(isHit ? '咬钩!' : empty ? `发${h.id + 1}上场` : h.user.slice(0, 5), Y + 39, isHit ? '#ffe082' : empty ? '#e9fbf5' : '#ffd38a');
      C.font = `600 12px ${FONT}`; put(stage.spotName(h.id), Y + 56, here > 0.5 ? '#ffe2a3' : 'rgba(214,234,228,.86)');
    }
    C.restore();
  }

  // 全景：钓位牌挂在各自的浮漂上方，一高一低错开，互不遮挡
  if (stage.cameraMode === 'aerial') {
    const px = viewport.clientHeight / H;
    pins.forEach((b, i) => {
      const s = stage.getSpotScreenPos(i), up = i % 2 ? 170 : 84;
      b.hidden = Boolean(stage.hooks[i].far); b.style.insetInlineStart = `${(THREE_CLAMP(s.x, 72, W - 72) / W * 100).toFixed(2)}%`;
      b.style.insetBlockStart = `${(THREE_CLAMP(s.y - up, 190, 620) / H * 100).toFixed(2)}%`;
      b.style.setProperty('--stem', `${Math.round((up - 50) * px)}px`);
    });
  }

  // 排队提示与玩法提示（纯净推流画面看不到评论区，必须画在主画面上）
  const tips = [...(HINTS[stage.realm] || HINTS.freshwater), ...(state.king ? [state.king] : [])], tipT = state.time % 7, calm = !state.half && ['calm', 'away'].includes(duel.phase);
  if (state.notice && state.notice.until < state.time) state.notice = null;
  const strong = Boolean(state.notice) || seatQueue.length > 0;
  const line = !calm ? '' : state.notice ? state.notice.text : seatQueue.length > 0 ? `排队 ${seatQueue.length} 人 · 下一位 ${seatQueue[0].name}` : tw.hidden && stage.cameraMode !== 'aerial' && !stage.hooks.some((h) => h.hooked?.cinematic) ? tips[Math.floor(state.time / 7) % tips.length] : '';
  crowd.avoid.length = 0;
  const k = W / viewport.clientWidth, box = (e) => ({ x: e.offsetLeft * k, y: e.offsetTop * k, w: e.offsetWidth * k, h: e.offsetHeight * k });
  if (!$('gift-combo').hidden) crowd.avoid.push(state.comboRect ??= box($('gift-combo'))); // 礼物卡片、张力条占着的地方，气泡也绕开
  if (!tw.hidden) crowd.avoid.push(state.tensionRect ??= box(tw)); else state.tensionRect = null;
  const pip = $('base-pip-card'); if (!pip.hidden) crowd.avoid.push(state.pipRect ??= box(pip)); else state.pipRect = null; // 基地小窗、结果卡片下面也不放名字
  if (hud.was['on-board']) crowd.avoid.push(state.boardRect ??= box(hud.box.board)); else state.boardRect = null;
  if (hud.was['on-end']) crowd.avoid.push(state.endRect ??= box(hud.box.end)); else state.endRect = null;
  if (hud.was['on-vs']) crowd.avoid.push(state.vsRect ??= box(hud.box.vs), ...hud.taken()); else state.vsRect = null; // 对阵条、喊口令的名字
  if (state.time - state.assistAt < 1.2) crowd.avoid.push({ x: 90, y: 330, w: 360, h: 50 }); // 「某某 帮忙稳住」那一行
  if (line) {
    fxCtx.save();
    fxCtx.font = `700 18px ${FONT}`;
    const lw = fxCtx.measureText(line).width + 16, ly = topChipY + (tw.hidden ? 108 : 140); // 有张力条时让到它下面
    crowd.avoid.push({ x: (W - lw) / 2, y: ly - 15, w: lw, h: 30 });
    fxCtx.textAlign = 'center';
    fxCtx.globalAlpha = strong ? 1 : Math.min(1, tipT * 2.5, (7 - tipT) * 2.5) * 0.9;
    fxCtx.lineWidth = 4; fxCtx.lineJoin = 'round'; fxCtx.strokeStyle = 'rgba(2,16,20,0.6)'; fxCtx.textBaseline = 'middle';
    fxCtx.strokeText(line, W * 0.5, ly);
    fxCtx.fillStyle = strong ? '#ffe6a3' : '#e9fbf5';
    fxCtx.fillText(line, W * 0.5, ly);
    fxCtx.restore();
  }

  if (!state.half) crowd.draw(fxCtx, R);
  hud.draw(fxCtx);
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
  const k = Math.min(1, (state.time - state.titleAt) / 0.35), a = 1 - (1 - k) ** 3, y = 604 + (1 - a) * 16, who = i.user === EMPTY_SEAT ? `${BOT}（${h.id + 1} 号钩）` : i.user;
  fxCtx.save();
  fxCtx.globalAlpha = a; fxCtx.textAlign = 'center'; fxCtx.textBaseline = 'alphabetic'; fxCtx.lineJoin = 'round';
  fxCtx.save(); fxCtx.translate(W * 0.5, y - 14); fxCtx.scale(230, 74); const sh = fxCtx.createRadialGradient(0, 0, 0, 0, 0, 1); sh.addColorStop(0, 'rgba(4,20,26,.50)'); sh.addColorStop(0.55, 'rgba(4,20,26,.30)'); sh.addColorStop(1, 'rgba(4,20,26,0)'); fxCtx.fillStyle = sh; fxCtx.fillRect(-1, -1, 2, 2); fxCtx.restore(); // 白浪前面垫一层暗影，字才看得清
  const put = (t, font, yy, fill, lw) => { fxCtx.font = font; fxCtx.lineWidth = lw; fxCtx.strokeStyle = 'rgba(6,20,24,0.50)'; fxCtx.strokeText(t, W * 0.5, yy); fxCtx.fillStyle = fill; fxCtx.fillText(t, W * 0.5, yy); };
  put(duel.card?.boss && i.duel ? '全场一起拉上来的' : `${who} 钓起`, `600 19px ${FONT}`, y - 44, '#f4fbf8', 4);
  put(`${i.speciesCn} ${i.weightJin} 斤`, `800 36px ${FONT}`, y, i.paid ? '#ffd98a' : '#ffffff', 6);
  if (i.owner && i.owner.name !== who) put(`这是 ${i.owner.name} 的鱼`, `600 16px ${FONT}`, y + 28, '#a9ead9', 4);
  fxCtx.restore();
}

function THREE_CLAMP(v, a, b) {
  return Math.max(a, Math.min(b, v));
}

// ==================== 8. 事件绑定 ====================
// 一个设计像素有多大：记分牌、字幕都按它缩放，推流 1080×1920 和小窗里比例一样
viewport.style.setProperty('--top', String(TOP));
const setUnit = () => viewport.style.setProperty('--u', `${(viewport.clientWidth / W).toFixed(4)}px`);
new ResizeObserver(setUnit).observe(viewport); setUnit();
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
  duel.hurry(0.2);
  pushComment('导播', '马上开一场人鱼对决', true);
});
$('btn-demo-breach').addEventListener('click', () => {
  triggerGift('榜一大哥', 'sunglasses', 1);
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
$('range-pace').value = String(duel.pace); $('val-pace').textContent = `${duel.pace.toFixed(1)}x`;
$('range-pace').addEventListener('input', (e) => { duel.pace = Number(e.target.value); $('val-pace').textContent = `${duel.pace.toFixed(1)}x`; });

// 广告冠名与视频上传
$('input-brand-text').addEventListener('input', (e) => {
  state.brand = e.target.value.trim(); state.brandNow = '';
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

const FEED = /^(?:喂{1,6}(?=$|[^\u4e00-\u9fa5]|鱼|食|它|我|蚯蚓|一)|投喂|开饭|吃蚯蚓|来(?:一)?条蚯蚓)/, MINE = /^(?:看看?)?(?:我的鱼|我那条鱼|我鱼|查鱼|签到|打卡|(?:我)?(?:排)?第几名?|几斤了?|多重了?|我(?:的鱼)?(?:多重|几斤|多大)了?)/;
function handleComment(v, content, { isSelf = false, hide = false } = {}) {
  const text = String(content || '').trim();
  if (!text) return;
  if (v.key.startsWith('hand-')) bookIn = Math.min(bookIn, 2); // 主播代发：两秒内存盘，控制面板马上看得到几斤
  const plain = text.normalize('NFKC'), m = plain.match(/^([1-4])\s*(?:号|号位|号钩)?$/); // 全角的１２３４也认
  if (FEED.test(plain)) { feed(v); if (!hide) pushComment(v.name, text, isSelf); return; }
  if (isSoil(plain)) { soil(v); if (!hide) pushComment(v.name, text, isSelf); return; }
  if (MINE.test(plain)) { meet(v, { quietly: true }); crowd.adopt(v); crowd.card(v, { ...fishCard(book.get(v.key)), come: true, title: book.get(v.key).streak > 1 ? `${v.name} · 连着来了 ${book.get(v.key).streak} 天` : v.name }); if (!hide) pushComment(v.name, text, isSelf); return; }
  meet(v, { quietly: Boolean(m) });
  const way = m ? null : steerOf(plain); if (way) { wayWord(v, way); if (!hide) pushComment(v.name, text, isSelf); return; }
  if (m) {
    const idx = Number(m[1]) - 1;
    if (isSelf) state.selectedHook = idx;
    if (stage.cameraMode === 'aerial') stage.selectSpot(idx);
    const r = requestSeat(idx, v); if (calling()) hud.cheer('a', v.name, r === 'seated' ? `坐上 ${seatOf(v.key) + 1} 号钩` : r === 'queued' ? '排队等位' : '等下一轮');
  } else if (placeOf(text) >= 0 && seatOf(v.key) < 0 && crowd.go(v, placeOf(text))) {
    const i = placeOf(text); state.notice = { text: `${v.name} 的鱼游去 ${i + 1}号 · ${stage.spotName(i)}`, until: state.time + 2.6 }; if (!hide) pushComment(v.name, text, isSelf); return;
  } else if (campWord(v, text)) {
    return;
  } else if (/^(咬|上钩|吃饵|开吃|我来|报名)/.test(text) && wantBite(v)) {
    if (!hide) pushComment(v.name, text, isSelf);
    if (duel.phase === 'calm' && !hide) crowd.say(v, '我来！', { tone: 'event' });
    return;
  } else if (/^(加油|稳住|拉|收线|用力|顶住|助力)/.test(text) && state.time - state.assistAt > 0.3 && stage.applyLikeAssist() > 0) {
    state.assistAt = state.time;
    state.floats.push({ x: W * 0.5 + (Math.random() - 0.5) * 150, y: 372, text: `${v.name} 帮忙稳住`, color: '#ffe38a', size: 15, life: 1.2, maxLife: 1.2 });
  }
  if (hide) return; // 网关标记过的内容：口令有效，文字不上屏
  askGoods(text);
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
  ready: () => stage.assetsReady && bookReady,
  onShout: (e) => { // 只收「拉」「冲」这类口令，其余的话照常排队
    if (!calling()) return false;
    const v = viewerOf(e), t = String(e.content || '').trim(), c = match.parse(v.key, t); if (!c || c.team) return false; meet(v); return campWord(v, t);
  },
  onComment: (e) => handleComment(viewerOf(e), e.content, { hide: e.hide }),
  onLike: triggerLike,
  onGift: (e) => { const v = viewerOf(e); triggerGift(v, e.giftType || 'flower', e.hookIdx ?? hookOf(v), e.count); saveProgress(); },
  onEnter: (e) => {
    if (state.time - state.enterAt < 1.4 || stage.cameraMode === 'climax' || duel.phase !== 'calm' || state.half) return; // 人多时只挑着欢迎，不刷屏
    state.enterAt = state.time; const v = viewerOf(e);
    if (book.get(v.key)) { const m = meet(v, { quietly: true }); if (m.kind === 'back' || !crowd.owners.has(v.key)) crowd.card(v, welcomeBack(m), 0.2); return; } // 老朋友：认得出，鱼还在
    crowd.say(v, '来了', { tone: 'event', guest: true });
    if (!state.notice && state.time - (state.greetAt ?? -99) > 14) { state.greetAt = state.time; state.notice = { text: `${v.name}，发「喂」养一条自己的鱼`, until: state.time + 4 }; } // 点名告诉第一次来的人：现在就能做什么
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
window.FishingDuel = duel;
window.FishingHud = hud;
window.FishingSfx = sfx;
window.FishingBook = book;

// ==================== 9. 启动主循环 ====================
applyProduct(0);
updateTopBar();
stage.hooks.forEach((h) => { h.user = EMPTY_SEAT; h.baitId = 'flower'; }); // 四根钩都挂红蚯蚓
if (!PROD) {
  pushComment('野钓老王', '发「喂」养一条自己的鱼，发 1~4 坐钓位', true);
  [23.4, 31.6, 5.2, 12.8, 2.1, 7.9, 1.2, 4.4].forEach((w, i) => { const { p } = book.meet({ key: MOCK_USERS[i], name: MOCK_USERS[i] }); p.w = w; p.total = 3 + i; }); book._sorted = null;
  takeSeat(1, { key: '贵州阿强', name: '贵州阿强' }); takeSeat(2, { key: '海钓小周', name: '海钓小周' });
}
if (PROD) {
  loadProgress();
  hud.score();
  updateTopBar();
  toggleObsMode();
  if (QUERY.get('ws')) bridge.connect(QUERY.get('ws'));
}
loadBook();
stage.init();

let last = performance.now(), badFrames = 0, closed = false;
function loop(ts) {
  if (closed) return; // 页面正在关：画面已经释放，不再画下一帧
  requestAnimationFrame(loop); // 先约好下一帧：哪一帧出了错都不会让整场直播停在那里
  try { frame(ts); badFrames = 0; } catch (e) {
    if (!badFrames++) console.error('[主循环] 这一帧出错，已跳过', e);
    if (badFrames % 180 === 0 && PROD && Date.now() - Number(sessionStorage.getItem('fishing-reload') || 0) > 600000) {
      sessionStorage.setItem('fishing-reload', String(Date.now())); location.reload(); // 连着出错 3 秒才刷新，进度存在本机不会丢
    }
  }
}
const soundTip = $('sound-tip');
function frame(ts) {
  const dt = Math.min(0.05, Math.max(0.001, (ts - last) / 1000));
  last = ts;
  state.time += dt;
  if (state.winToastTimer > 0 && (state.winToastTimer -= dt) <= 0) $('win-toast').hidden = true;
  if (state.pipTimer > 0 && ((state.pipTimer -= dt) <= 0 || stage.cameraMode === 'climax' || duel.phase === 'tease')) hideBasePip(); // 出水特写和咬钩前的关键时刻，把画面让出来
  if (state.pipTimer > 0) slowWorms($('base-pip-video'));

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
    if (calling() && (state.calls -= dt) <= 0) { // 模拟两队喊口令
      state.calls = 0.35 + Math.random() * 1.1;
      const u = MOCK_USERS[Math.floor(Math.random() * MOCK_USERS.length)], side = match.sideOf(u);
      handleComment({ key: u, name: u }, side ? (side === 'a' ? '拉' : '冲') : MOCK_CALLS[Math.floor(Math.random() * MOCK_CALLS.length)]);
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
  tickHalf(dt);
  answerAsk();
  playLater(dt); playFeeds(dt); playGains(dt); tickGarden(dt);
  tickBoss(); tickBoard(dt);
  if (!PROD && !state.selfMet && state.time > 2.5 && stage.assetsReady && bookReady && quietNow()) { state.selfMet = true; const v = { key: 'self', name: '我' }; if (book.get('self')) crowd.card(v, welcomeBack(meet(v, { quietly: true })), 0.2); } // 演示页：上次养的鱼还认得你
  if ((bookIn -= dt) <= 0) { bookIn = 30; saveBook(); }
  stage.update(dt);
  crowd.tick(dt);
  hud.tick(dt);
  if (state.brandOff !== (duel.phase !== 'calm' && duel.phase !== 'away' || Boolean(state.half))) $('brand-chip').classList.toggle('away', state.brandOff = !state.brandOff);
  { // 冠名那行小字：基地名字和水草进度轮着来，两样货都一直在画面上
    const t = state.time % 14 < 7 ? state.brand ?? $('input-brand-text').value : garden.blooming ? `蚯蚓粪养的${GRASS()}，${stage.realm === 'marine' ? '长满了' : '开花了'}` : `蚯蚓粪养${GRASS()} ${garden.n}/${garden.goal} · 发「施肥」`;
    if (t !== state.brandNow) $('brand-chip').textContent = state.brandNow = t;
  }
  sfx.ambient(dt, stage.world.above);
  const tInfo = stage.getActiveTension();
  sfx.tickTension(dt, tInfo.tension, tInfo.active && tInfo.phase !== 'bite' && !tensionOff());
  stage.render();
  renderFx();

  state.perfTimer += dt;
  if (state.perfTimer >= 0.4) {
    state.perfTimer = 0;
    soundTip.hidden = sfx.on || sfx.muted || state.time < 1.2 || (PROD && !PHONE); // 声音还没开：提醒点一下。直播画面里永远不出现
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
window.addEventListener('pagehide', () => {
  if (closed) return; closed = true; saveBook(true);
  if (state.videoUrl) URL.revokeObjectURL(state.videoUrl);
  hideBasePip();
  bridge.dispose();
  sfx.dispose();
  stage.dispose();
});
window.addEventListener('pageshow', (e) => { if (e.persisted) location.reload(); }); // 按「后退」回来时画面已经释放过，重新开一次
