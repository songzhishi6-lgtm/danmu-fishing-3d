/**
 * 养鱼簿：每位观众一条自己的鱼，走了还在，回来接着长（不碰画面，浏览器和 node 都能跑，测试见 gateway/test.mjs）
 * - 长大只靠互动：喂红蚯蚓、帮忙喊、上场。送礼物只算喂一次，和免费的一样，花钱买不来
 * - 越大长得越慢，新来的总追得上前面的人；每天喂够了就长得慢，不用一直刷
 * - 只记平台给的观众编号、昵称、鱼的样子，存在本机；太久不来的自动清掉
 */
export const FIGHT = 3; // 长到几斤能上场咬钩
export const STAGES = [0, 1, FIGHT, 8, 20, 50]; // 鱼苗 → 小鱼 → 能上场 → 大鱼 → 巨物 → 鱼王
const NICK = {
  black_carp: '青鱼', kohaku_koi: '锦鲤', grass_carp: '草鱼', crucian: '鲫鱼', sharpbelly: '白条', yellow_catfish: '黄辣丁', bitterling: '鳑鲏',
  aji: '竹荚鱼', seabass: '海鲈', mebaru: '眼张', kasago: '石九公', saba: '青花鱼', tachiuo: '带鱼', sawara: '马鲛', kamasu: '梭鱼', buri: '青甘', hiramasa: '平政', kihada: '金枪鱼', magochi: '鲬鱼', kurodai: '黑鲷', madai: '真鲷', katakuchi: '鳀鱼', isaki: '鸡鱼', isaki_young: '鸡鱼', onagagure: '尾长', kuchibuto: '黑毛', shibudai: '笛鲷'
};
const FIRST = { freshwater: ['grass_carp', 'kohaku_koi', 'grass_carp', 'black_carp'], marine: ['madai', 'seabass', 'buri', 'madai'] }; // 新来的分到哪种：都是能长大的
export const nick = (id) => NICK[id] ?? '鱼';
export const stageOf = (w) => { let i = 0; while (i < STAGES.length - 1 && w >= STAGES[i + 1]) i++; return i; };
export const titleOf = (id, w) => { const n = nick(id); return [`${n}苗`, `小${n}`, n, `大${n}`, `巨物${n}`, `${n}王`][stageOf(w)]; };
export const jin = (w) => (w < 100 ? w.toFixed(1) : String(Math.round(w)));

const MIN = 60000, HOUR = 60 * MIN, VISIT = 30 * MIN; // 隔半小时以上再说话，算又来了一次
const SIM = /^sim-/; // 控制面板里的模拟观众：只用来彩排，不进记录、不算人数
const HAND = /^hand-/; // 弹幕没接通时，主播在控制面板里替真实观众发的：按昵称认人，照常存盘、算人数
const dayOf = (t) => new Date(t).toLocaleDateString('sv');
const hash = (s) => { let h = 7; for (const c of String(s)) h = (h * 31 + c.codePointAt(0)) >>> 0; return h; };
const num = (v, lo, hi, d) => (Number.isFinite(Number(v)) ? Math.min(hi, Math.max(lo, Number(v))) : d);

export class FishBook {
  constructor({ max = 4000, now = () => Date.now() } = {}) {
    this.max = max; this.clock = now; this.skew = 0; // skew：测试时把钟拨快
    this.all = new Map(); this.days = []; this.dirty = false; this.savedAt = 0; this._sorted = null;
  }
  now() { return this.clock() + this.skew; }
  get(key) { return this.all.get(key) ?? null; }
  here(sec) { const t = this.now() - sec * 1000; let n = 0; for (const p of this.all.values()) if (p.seen > t) n++; return n; } // 最近这么多秒里说过话的人
  get size() { return this.all.size; }

  // 观众开口了。返回 { p, kind }：'new' 第一次来，'back' 隔了一阵又来，'' 一直在
  meet({ key, name }) {
    const t = this.now(); let p = this.all.get(key) ?? this._claim(key, name);
    if (!p) {
      p = { key, name, w: 0.5, sp: '', sea: '', day: dayOf(t), streak: 1, born: t, seen: t, from: t, ate: 0, feeds: 0, total: 0, grew: 0 };
      this.all.set(key, p); this._count('fresh', 1, key); this._count('talk', 1, key); this._touch(); if (this.all.size > this.max) this._trim(); return { p, kind: 'new' };
    }
    if (name && p.name !== name) p.name = name;
    const gap = t - p.seen, d = dayOf(t), out = { p, kind: '', hours: 0, grew: 0, day: false };
    if (gap > VISIT) { // 不在的时候自己找吃的：按时间长一点，一天封顶
      this._leave(p);
      out.kind = 'back'; out.hours = gap / HOUR; out.grew = +(Math.min(24, out.hours) / 24 * (0.4 + 0.02 * Math.min(30, p.w))).toFixed(1); p.w = Math.round((p.w + out.grew) * 10) / 10; p.from = t; this._count('back', 1, key);
    }
    if (d !== p.day) { p.streak = dayOf(new Date(`${d}T12:00:00`).getTime() - 24 * HOUR) === p.day ? p.streak + 1 : 1; p.day = d; p.feeds = 0; p.grew = 0; out.day = true; this._count('talk', 1, key); }
    p.seen = Math.max(p.seen, t); this._touch(out.grew > 0); return out;
  }

  // 接通弹幕以后，本人第一次带着平台编号来：按昵称把主播代发时养的鱼认回去。有重名的不认，免得给错人；刚代发过的先不动，画面还在用
  _claim(key, name) {
    if (HAND.test(key) || SIM.test(key) || !name || name === '钓友') return null;
    const L = [...this.all.values()].filter((p) => p.name === name && HAND.test(p.key)), p = L[0]; if (L.length !== 1 || this.now() - p.seen < 10 * MIN) return null;
    this.all.delete(p.key); p.key = key; this.all.set(key, p); this._touch(true); return p;
  }

  // 这位观众的鱼是什么种：淡水、海水各记一种
  species(p, realm) { const k = realm === 'marine' ? 'sea' : 'sp'; if (!NICK[p[k]]) { const L = FIRST[k === 'sea' ? 'marine' : 'freshwater']; p[k] = L[hash(p.key) % L.length]; } return p[k]; }
  setSpecies(p, realm, id) { if (NICK[id]) { p[realm === 'marine' ? 'sea' : 'sp'] = id; this._touch(); } }

  // 还要多少秒才饿：刚开始胃口大，头三口隔得短
  hungryIn(p) { return Math.max(0, Math.ceil((p.ate + (p.total < FIRST_BITES.length ? 12 : 45) * 1000 - this.now()) / 1000)); }
  // 喂一口。返回 { ok, gain, wait, up, unlocked, passed }
  feed(key) {
    const p = this.all.get(key); if (!p) return { ok: false, wait: 0 };
    const wait = this.hungryIn(p); if (wait > 0) return { ok: false, wait };
    p.ate = this.now(); const k = p.total < FIRST_BITES.length ? FIRST_BITES[p.total] : bite(p.w, p.feeds); p.total++; p.feeds++; this._count('feeds', 1, key);
    return { ok: true, ...this.grow(key, k, true) };
  }
  // 长 k 斤。scale：按个头打折，越大长得越慢
  grow(key, k, exact = false) {
    const p = this.all.get(key); if (!p) return { gain: 0, up: false, unlocked: false, passed: null };
    const was = p.w, above = this.ahead(key), gain = Math.max(0.1, Math.round((exact ? k : k * (0.2 + 4 / (5 + p.w))) * 10) / 10);
    p.w = Math.round((p.w + gain) * 10) / 10; p.grew = Math.round((p.grew + gain) * 10) / 10; this._touch(true);
    return { gain, up: stageOf(p.w) > stageOf(was), unlocked: was < FIGHT && p.w >= FIGHT, passed: above && p.w > above.w ? above : null };
  }

  // ---------- 排名：三天内来过的才算 ----------
  _list() {
    if (this._sorted && this.now() - this._at < 1500) return this._sorted;
    const from = this.now() - 72 * HOUR; this._at = this.now(); this._sorted = [...this.all.values()].filter((p) => p.seen > from && p.w >= 1 && (!SIM.test(p.key) || p.seen > this._at - 10 * MIN)).sort((a, b) => b.w - a.w || a.born - b.born); return this._sorted;
  }
  top(n = 5) { return this._list().slice(0, n); }
  rank(key) { return this._list().findIndex((p) => p.key === key) + 1; } // 0 = 还没上榜
  ahead(key) { const p = this.all.get(key), L = this._list(); if (!p) return null; let b = null; for (const q of L) { if (q.key !== key && q.w >= p.w) b = q; else if (q.w < p.w) break; } return b; }
  // 下一个小目标：写给鱼主人看的一句话，和进度条
  goal(p, id = p.sp) {
    if (p.w < FIGHT) { const n = this._bites(p, FIGHT); return { text: `再喂 ${n} 次就能上场咬钩`, k: p.w / FIGHT }; }
    const a = this.ahead(p.key), next = STAGES[stageOf(p.w) + 1] ?? Infinity, five = (Math.floor(p.w / 5 + 1e-6) + 1) * 5, to = Math.min(next, five), d = a ? a.w - p.w + 0.1 : Infinity, up = Math.max(0.1, to - p.w); // 目标总在五斤以内，够得着
    if (d <= up) return { text: `再长 ${jin(d)} 斤就超过 ${a.name}`, k: p.w / (a.w + 0.1) };
    return { text: to === next ? `再长 ${jin(up)} 斤就是${titleOf(id, next)}` : `再长 ${jin(up)} 斤就满 ${to} 斤`, k: p.w / to };
  }
  _bites(p, to) { let w = p.w, n = 0, t = p.total; while (w < to - 0.001 && n < 40) { w += t < FIRST_BITES.length ? FIRST_BITES[t] : bite(w, p.feeds + n); t++; n++; } return Math.max(1, n); }

  // ---------- 每天的数：看大家留不留得住 ----------
  // 走了半小时没再说话，这一趟才算完：记下他待了多久。from = 0 表示已经记过
  _leave(p) { if (!p.from) return; this._count('mins', Math.round((p.seen - p.from) / MIN), p.key); this._count('visits', 1, p.key); p.from = 0; }
  _count(k, n = 1, key = '') { if (SIM.test(key)) return; const d = dayOf(this.now()); let r = this.days.at(-1); if (r?.d !== d) { r = { d, talk: 0, fresh: 0, back: 0, feeds: 0, mins: 0, visits: 0 }; this.days.push(r); if (this.days.length > 30) this.days.shift(); } r[k] += n; }

  // ---------- 存盘 ----------
  _touch(order = false) { this.dirty = true; if (order) this._sorted = null; }
  _trim() { // 满了：先清掉最久没来的，喂得多的多留几天
    const L = [...this.all.values()].sort((a, b) => a.seen + Math.min(60, a.total) * 12 * HOUR - (b.seen + Math.min(60, b.total) * 12 * HOUR)); for (const p of L.slice(0, Math.ceil(this.max * 0.05))) this.all.delete(p.key); this._sorted = null;
  }
  save() { const t = this.savedAt = this.now(); this.dirty = false; for (const p of this.all.values()) if (p.from && t - p.seen > VISIT) this._leave(p); return { v: 1, at: t, days: this.days, all: [...this.all.values()].filter((p) => !SIM.test(p.key)).map((p) => [p.key, p.name, +p.w.toFixed(1), p.sp, p.sea, p.day, p.streak, p.born, p.seen, p.from, p.ate, p.feeds, p.total, p.grew]) }; }
  // 坏了的、改坏的存档一条条跳过，不影响开播。返回读进来几条
  load(d) {
    if (!d || d.v !== 1 || !Array.isArray(d.all)) return 0; const t = this.now() + MIN; let n = 0;
    for (const r of d.all.slice(-this.max)) {
      if (!Array.isArray(r) || typeof r[0] !== 'string' || !r[0]) continue; const at = (v) => num(v, 0, t, 0);
      this.all.set(r[0], { key: r[0], name: String(r[1] ?? '').slice(0, 16) || '钓友', w: num(r[2], 0.5, 999, 0.5), sp: NICK[r[3]] ? r[3] : '', sea: NICK[r[4]] ? r[4] : '', day: String(r[5] ?? '').slice(0, 10), streak: num(r[6], 1, 9999, 1), born: at(r[7]), seen: at(r[8]), from: at(r[9]), ate: at(r[10]), feeds: num(r[11], 0, 1e5, 0), total: num(r[12], 0, 1e6, 0), grew: num(r[13], 0, 999, 0) }); n++;
    }
    if (Array.isArray(d.days)) this.days = d.days.filter((x) => x && typeof x.d === 'string').slice(-30).map((x) => ({ d: x.d.slice(0, 10), talk: num(x.talk, 0, 1e7, 0), fresh: num(x.fresh, 0, 1e7, 0), back: num(x.back, 0, 1e7, 0), feeds: num(x.feeds, 0, 1e8, 0), mins: num(x.mins, 0, 1e9, 0), visits: num(x.visits, 0, 1e7, 0) }));
    this._sorted = null; this.dirty = false; this.savedAt = num(d.at, 0, t, 0); return n;
  }
}
const bite = (w, today) => Math.max(w < 50 ? 0.3 : w < 100 ? 0.2 : 0.1, 5.5 / (6 + w)) * (today < 25 ? 1 : 0.35); // 之后每口：越大长得越慢，一天喂过 25 口就只长三成
const FIRST_BITES = [0.7, 0.9, 1.0]; // 头三口：0.5 → 1.2 → 2.1 → 3.1 斤，三口就能上场
