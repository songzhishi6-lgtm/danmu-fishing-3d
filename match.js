/**
 * 鱼对钓鱼佬：胜负规则（不碰画面，浏览器和 node 都能跑，测试见 gateway/test.mjs）
 * - 观众发「拉」帮钓手队，发「冲」帮鱼队；钓位上的人、鱼的主人，说一句顶两句
 * - 没人玩的一边由人机顶上，一个人进来也能玩；两边都没人时也有来有回，画面不会冷场
 * - 人多的一队占便宜，但不会稳赢；落后两分以上的一队，人机会来帮忙。比分咬得紧才有看头
 * - 巨物来袭：不分队，全场一起拉，喊「拉」「冲」都算；它的力气按最近几场大家喊得多热闹来定，人多人少都有得打，不计入比分
 * - pull：0 = 鱼跑掉，1 = 鱼上岸。先到 win 分的队赢下一局
 */
const ANGLER = /^(?:[拉拽]{1,20}(?=$|[^\u4e00-\u9fa5]|住|他|它|起|上)|收线|收竿|收[!！]|稳住|用力|顶住|助力|使劲|遛|溜鱼|提竿|起竿|别让它?跑|别跑|钓上来|钓(?:手|鱼佬|鱼人)队?(?:加油|冲|必胜|赢))/;
const FISH = /^(?:冲|快?跑(?!步)|快游|逃|溜走|挣|甩|钻|游走|加速|咬断|断线|切线|放生|鱼(?:儿|队)?(?:加油|快跑|冲|必胜|赢))/;
const CHEER = /^(?:加油|必胜|顶|干|上啊)/;
const TEAM_A = /^(?:我?[要选帮当站加入支持是做]{0,3})?(?:钓手|钓鱼佬|钓鱼人)队?$/;
const TEAM_F = /^(?:我?[要选帮当站加入支持是做]{0,3})?(?:鱼队|鱼|小鱼|大鱼)$/;

// 指挥自己的鱼往哪边游：「左」「往上游」「左左」「左上」「后退」「↑」都听得懂。只认整句都在说方向的，「上车」「下单」「后来」不算
// 前 = 朝镜头游过来，后 = 往深处退。返回 { steps: [[x, y, z]…]（最多四步，连着说几个就走远一点）, word: 往哪边 }，不是方向就返回 null
const WAY = { 左: [-1, 0, 0], 右: [1, 0, 0], 上: [0, 1, 0], 下: [0, -1, 0], 前: [0, 0, 1], 后: [0, 0, -1], '←': [-1, 0, 0], '→': [1, 0, 0], '↑': [0, 1, 0], '↓': [0, -1, 0] };
const STEER = /^(?:我的?鱼|小?鱼儿?|你|再|快|赶紧){0,2}(?:往|向|朝|去|到|靠)?([左右上下前后←→↑↓]{1,20})(?:边|面|方|侧|角)?(?:一?点儿?|一些)?(?:游|走|转|冲|靠|飞|移|动|拐|进|退|浮|潜|升|沉){0,2}(?:过?[来去])?(?:弯)?(?:一?点儿?|一些|一下)?[了吧呀啊呗!~。.…\s]*$/;
const ALIAS = [[/上浮|浮上[来去]|上升|升上[来去]/g, '上'], [/下潜|潜下去|下沉|沉下去/g, '下'], [/前进/g, '前'], [/后退|退后|往后退/g, '后'], [/[⬅👈]/gu, '←'], [/[➡👉]/gu, '→'], [/[⬆👆]/gu, '↑'], [/[⬇👇]/gu, '↓'], [/\ufe0f|[\u{1f3fb}-\u{1f3ff}]|[,，、\s]+/gu, '']];
export function steerOf(text) {
  let t = String(text).normalize('NFKC').trim(); if (!t || t.length > 24 || /^(?:[后前]来|上+啊)/.test(t)) return null;
  if (/^[wasd]{1,8}$/i.test(t)) t = t.toLowerCase().replace(/./g, (c) => ({ w: '上', a: '左', s: '下', d: '右' })[c]); for (const [r, w] of ALIAS) t = t.replace(r, w);
  const m = t.match(STEER); if (!m) return null; const steps = [];
  for (const c of m[1]) { // 「左左」走两步，「左上」斜着走一步，「左右」先左后右
    const w = WAY[c], s = steps.at(-1), i = w.findIndex(Boolean);
    if (s && !s[i]) s[i] = w[i]; else if (steps.length < 4) steps.push([...w]);
  }
  const [x, y, z] = steps[0]; return { steps, word: `往${x < 0 ? '左' : x > 0 ? '右' : ''}${y > 0 ? '上' : y < 0 ? '下' : ''}${z > 0 ? '前' : z < 0 ? '后' : ''}` };
}

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const rnd = (a, b) => a + Math.random() * (b - a);
const cap = (map, n) => { while (map.size > n) map.delete(map.keys().next().value); };

export const T_MIN = 14, T_MAX = 28, T_BOSS = 36; // 一场搏鱼最短、最长多少秒：直播有几秒延迟，太短观众来不及发弹幕

export class Match {
  constructor({ win = 5 } = {}) {
    this.win = clamp(Math.round(win) || 5, 1, 50);
    this.a = 0; this.f = 0; this.no = 1; this.heat = null; // heat：最近几场平均有多热闹，还没打过就是 null
    this.camp = new Map();  // key → 'a' | 'f'：观众站在哪一队
    this.total = new Map(); // key → { name, side, n }：这一局谁出力最多
    this._begin();
  }

  _begin() {
    this.live = false; this.t = 0; this.edge = this.aid; this.pull = 0.5; this.sum = 0; this.done = ''; this.turned = false; this.boss = 0; this.beast = 0; this.max = T_MAX; this._hot = 0; this._plan();
    this.E = { a: 0, f: 0 }; this.count = { a: 0, f: 0 }; this.gift = { a: 0, f: 0 };
    this.who = new Map(); // key → { name, side, n, at, sum }
    this.star = { a: '', f: '' }; // 这一场的主角：钓位上的人、鱼的主人
  }

  // 这句话在帮谁：'a' 钓手队，'f' 鱼队，'' 不相干。team = 只是选队
  parse(key, text) {
    const t = String(text).normalize('NFKC').trim();
    if (TEAM_A.test(t)) return { side: 'a', team: true };
    if (TEAM_F.test(t)) return { side: 'f', team: true };
    if (ANGLER.test(t)) return { side: 'a' };
    if (FISH.test(t)) return { side: 'f' };
    if (CHEER.test(t)) return { side: this.sideOf(key) || 'a' };
    return null;
  }
  sideOf(key) { return key === this.star.a ? 'a' : key === this.star.f ? 'f' : this.camp.get(key) || ''; }
  join(key, side) { this.camp.delete(key); this.camp.set(key, side); cap(this.camp, 4000); }

  // 开打前就能喊：靠近、试探时喊的话先攒一点力气
  open({ angler = '', owner = '', boss = 0 } = {}) { this._begin(); this.star = { a: angler, f: owner }; if (boss > 0) { this.boss = boss; this.beast = this.heat === null ? 0.5 + 0.08 * Math.min(400, boss) : Math.max(0.5, 0.12 + 0.8 * this.heat); /* 巨物有多大劲：全场按平时的劲头一起喊，六七成能拉上来 */ this.max = T_BOSS; this.luck *= 0.6; } }
  start() { this.live = true; this.t = 0; this.E.a = Math.min(this.E.a, 2.5); this.E.f = Math.min(this.E.f, 2.5); }

  // 落后的一队得到多少帮手：正数帮钓手，负数帮鱼，0 = 比分接近，谁也不帮
  get aid() { const d = this.f - this.a, n = Math.abs(d); return n < 2 ? 0 : Math.sign(d) * Math.min(0.30, n * 0.08); }

  // 观众喊了一声。返回这一声有多大劲；喊得太密返回 0
  cheer({ key, name }, side, base = 1, now = this.t) {
    if (this.done) return 0; if (this.boss) side = 'a';
    let w = this.who.get(key);
    if (!w) { w = { name, side, n: 0, at: -9, sum: 0 }; this.who.set(key, w); cap(this.who, 3000); }
    if (now - w.at < 0.9) return 0;
    const k = base * (key === this.star[side] ? 2 : 1) / (1 + 0.16 * w.n); // 一个人刷屏越往后越不顶用，人多才力量大
    w.at = now; w.n++; w.sum += k; w.side = side; w.name = name;
    this.E[side] += k; this.count[side]++;
    if (this.live) this._kick(side, 0.010 * Math.min(2, k) / (1 + (this.E.a + this.E.f) / 5)); // 每喊一声指针都动一下；人越多每一声越轻，不会十几秒就一边倒
    return k;
  }
  // 点赞：有队的帮自己队，没选队的帮落后的那一队
  like(users) {
    const out = { a: 0, f: 0 };
    for (const u of users) {
      const side = this.boss ? 'a' : this.sideOf(u.key) || (this.pull >= 0.5 ? 'f' : 'a'), k = Math.min(0.6, (u.count || 1) * 0.03);
      if (this.done || out[side] > 1.6) continue; // 每一批点赞最多算这么多，压不过发弹幕的人
      this.E[side] += k; out[side] += k;
    }
    return out;
  }
  // 礼物只给一点临时的力气，每队每场最多顶这么多，买不来胜利
  help(side, k = 0.03) {
    if (this.boss) side = 'a';
    const add = Math.min(k, 0.09 - this.gift[side]);
    if (!this.live || this.done || add <= 0) return 0;
    this.gift[side] += add; this._kick(side, add); return add;
  }
  _kick(side, k) { this.sum += side === 'a' ? k : -k; this._place(); }

  // 每场都有起伏：鱼先冲一波，钓手拉回来，中段给落后的一队一次反扑。起伏最后归零，胜负还是看两队的力气
  _plan() {
    const g = Math.sqrt(-2 * Math.log(1 - Math.random())) * Math.cos(6.2832 * Math.random());
    this.luck = clamp(g, -2.2, 2.2);
    this.waves = [[0, 0], [rnd(3, 4.4), -rnd(0.17, 0.26)], [rnd(7.2, 8.8), rnd(0.08, 0.17)], [rnd(12, 13.8), 0], [rnd(17, 19), 0], [22.5, 0]];
  }
  _wave(t) {
    const k = this.waves; let i = 0; while (i < k.length - 2 && t > k[i + 1][0]) i++;
    const x = clamp((t - k[i][0]) / (k[i + 1][0] - k[i][0]), 0, 1); return k[i][1] + (k[i + 1][1] - k[i][1]) * x * x * (3 - 2 * x);
  }

  tick(dt) {
    if (!this.live || this.done) return;
    const { E } = this, t = (this.t += dt), fade = Math.exp(-dt / 4.5);
    E.a *= fade; E.f = this.boss ? this.beast : E.f * fade; this._hot += (E.a + E.f) * dt;
    if (!this.turned && t > 9.4) { // 反扑：这时候落后的一队突然来劲
      this.turned = true; const s = this.pull >= 0.5 ? -1 : 1, big = Math.random() < 0.65;
      this.waves[3][1] = s * (big ? rnd(0.20, 0.32) : rnd(0.04, 0.12)); this.waves[4][1] = -s * rnd(0.02, 0.10);
    }
    // 两队力气的比例决定往哪边走，人机给两边各垫一点。人越多，人数差距压得越平：十个人对二十个人，少的一队也有两三成机会
    const few = 1 / (1 + (E.a + E.f) / 4), push = Math.log((E.a + 0.8) / (E.f + 0.8)) * (0.35 + 0.65 * few) + this.luck * (0.45 + 0.36 * few) + this.edge;
    let v = 0.046 * Math.tanh(push * 1.25);
    if (t < this.max) v *= 0.4 + 0.6 * Math.min(1, (v > 0 ? 1 - this.pull : this.pull) / 0.3); // 越到边上越难拉动
    else v = (this.pull >= 0.5 ? 1 : -1) * 0.9; // 时间到：谁占上风谁赢
    this.sum += v * dt; this._place();
    if (t >= T_MIN) { if (this.pull >= 0.995) this.done = 'a'; else if (this.pull <= 0.005) this.done = 'f'; }
  }
  _place() { // 太早不会分胜负；顶到头就停在那里，不越界累积
    const w = this._wave(this.t), lo = this.t < T_MIN ? 0.06 : 0, hi = 1 - lo, p = 0.5 + this.sum + w;
    this.pull = clamp(p, lo, hi); if (p !== this.pull) this.sum = this.pull - 0.5 - w;
  }
  get left() { return Math.max(0, this.max - this.t); }

  best(side) { let b = null; for (const w of this.who.values()) if (w.side === side && w.n && (!b || w.sum > b.sum)) b = w; return b; }

  // 一场结束：记分。返回 { side, over, helper }，over = 这一局打完了
  score(side) {
    this.live = false; this.done = side; if (this.boss) return { side, boss: true, over: false, helper: this.best('a'), n: this.who.size };
    this[side]++; const hot = this._hot / Math.max(1, this.t); this.heat = this.heat === null ? hot : this.heat * 0.6 + hot * 0.4;
    for (const [key, w] of this.who) { const o = this.total.get(key); if (o) { o.n += w.n; o.sum += w.sum; o.side = w.side; o.name = w.name; } else this.total.set(key, { ...w }); }
    cap(this.total, 2000);
    return { side, helper: this.best(side), over: this[side] >= this.win };
  }
  mvp(side) { let b = null; for (const w of this.total.values()) if (w.side === side && (!b || w.sum > b.sum)) b = w; return b; }
  nextRound() { this.a = this.f = 0; this.no++; this.total.clear(); }

  save() { return { a: this.a, f: this.f, no: this.no, heat: this.heat }; }
  load(d) {
    if (!d) return;
    const n = (v, hi) => clamp(Math.floor(Number(v)) || 0, 0, hi);
    this.a = n(d.a, this.win - 1); this.f = n(d.f, this.win - 1); this.no = Math.max(1, n(d.no, 1e6)); this.heat = Number.isFinite(d.heat) ? clamp(d.heat, 0, 1e4) : null;
  }
}
