/**
 * 观众鱼：每位说话的观众在水里都有一条自己的鱼，头顶带名字，说的话从鱼那里冒出来。
 * 鱼的总数不变，只是换主人；十分钟不说话就让给别人，但鱼记在养鱼簿里（fish-book.js），回来还是原来那条、原来那么大。发鱼名换鱼种，发「转圈」「打招呼」「追」「看镜头」鱼会照做，发「去3号」就游去那片水。
 * 没人认领的人机鱼也会互相说两句（chat），话少、字小，不抢观众的。
 */
import { screenText } from './gateway/live-events.js?v=34';
import { FISH_SPECIES } from './fish-stage.js?v=34';
import { jin } from './fish-book.js?v=34';

const FONT = '"PingFang SC","Microsoft YaHei",sans-serif';
const IDLE = 600, TALK = 4.8, MAX_BUBBLES = 6;
const SPECIES = [
  [/锦鲤|红鲤|红白/, 'kohaku_koi'], [/青鱼|巨青|大青/, 'black_carp'], [/草鱼|草混/, 'grass_carp'], [/鲫/, 'crucian'], [/白条|餐条/, 'sharpbelly'], [/黄辣丁|黄颡|昂刺|黄骨鱼/, 'yellow_catfish'], [/鳑鲏/, 'bitterling'],
  [/金枪|吞拿/, 'kihada'], [/真鲷|红鲷|加吉/, 'madai'], [/黑鲷/, 'kurodai'], [/海鲈|鲈鱼/, 'seabass'], [/带鱼/, 'tachiuo'], [/青花|鲐/, 'saba'], [/马鲛|鲅/, 'sawara'], [/梭/, 'kamasu'], [/平政/, 'hiramasa'], [/青甘|鰤/, 'buri'], [/竹荚/, 'aji'],
  [/石九公/, 'kasago'], [/眼张/, 'mebaru'], [/鲬/, 'magochi'], [/鳀/, 'katakuchi'], [/鸡鱼/, 'isaki'], [/尾长/, 'onagagure'], [/黑毛|口太/, 'kuchibuto'], [/笛鲷/, 'shibudai']
];
const TRICKS = [[/^(冲|快跑|快游|加速|起飞)/, 'dash'], [/转圈|打转|翻滚|旋转|转一/, 'spin'], [/^(咬|上钩|吃饵|开吃)/, 'bite'],
  [/^(追|抢|抓它|撵)/, 'chase'], [/^(躲|藏)|躲起来|藏起来/, 'hide'], [/打(个)?招呼|^(你们?好|大家好|哈喽|哈罗|嗨|嗨嗨|hi|hello|早上好|晚上好)/i, 'greet'], [/看镜头|露个?脸|^(看我|看这里|过来|凑近)/, 'peek'], [/拱泥|翻泥|找吃的|觅食/, 'dig'], [/一起游|组队|陪我游|^(跟着|跟上)/, 'pair']];
const SOCIAL = new Set(['chase', 'hide', 'greet', 'peek', 'dig', 'pair']); // 和别的鱼、和湖底有关的动作，由 fish-social.js 来演
const BUSY = new Set(['bite', 'hooked', 'tired', 'air', 'duel']);
const SPEC = new Map(FISH_SPECIES.map((s) => [s.id, s])), BIG = new Set(['hero', 'giant', 'boss']);
// 几斤的鱼有多长：按这种鱼平常的长短和重量推算，鱼苗稍微放大一点才看得清；小型鱼养得再重也不会长成怪物
export const cmOf = (id, w) => { const s = SPEC.get(id), mid = (s.minCm + s.maxCm) / 2; return Math.min(Math.max(s.maxCm, 40) * 1.25, 130, Math.hypot(18, mid * Math.cbrt(w / (2 * s.baseKg)))); };
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const TONES = { talk: ['#a9ead9', 'rgba(255,255,255,.20)'], event: ['#a9ead9', 'rgba(169,234,217,.38)'], gift: ['#ffd98a', 'rgba(255,206,110,.55)'], bot: ['#9cc4bd', 'rgba(255,255,255,.10)'] };

// 文字先画到自己的小画布上，每帧只贴图：高分辨率下也不卡。画布重复使用，挂一整天也不增加
class Sprite {
  constructor() { this.c = document.createElement('canvas'); this.g = this.c.getContext('2d'); this.w = this.h = 0; }
  paint(w, h, R, fn) { this.w = w; this.h = h; this.c.width = Math.ceil(w * R); this.c.height = Math.ceil(h * R); this.g.setTransform(R, 0, 0, R, 0, 0); fn(this.g); return this; }
  put(ctx, x, y, a = 1, s = 1, oy = 1) { if (a <= 0.01) return; ctx.globalAlpha = a; ctx.drawImage(this.c, x + this.w * (1 - s) * 0.5, y + this.h * (1 - s) * oy, this.w * s, this.h * s); }
}

export class ViewerFish {
  constructor(stage, { book = null, quiet = () => true, seatOf = () => -1, seatX = () => 270, chipY = () => 114 } = {}) {
    this.stage = stage; this.book = book; this.quiet = quiet; this.cards = []; this.gains = []; this.dressIn = 0; this.begIn = 9; // quiet()：现在适合放卡片、喂鱼吗
    this.seatOf = seatOf; this.seatX = seatX; this.chipY = chipY;
    this.owners = new Map(); // key → { key, name, fish, last, guest, tag, swapAt }
    this.bubbles = []; this.wait = []; this.labels = []; this.pool = [];
    this.avoid = []; // 提示行等文字占着的地方，气泡绕开
    this.time = 0; this.R = 1; this.swapAt = -9; this.tagK = 1; this._a = { x: 0, y: 0 };
  }
  _sprite() { return this.pool.pop() ?? new Sprite(); }

  // ---------- 观众和鱼的对应关系 ----------
  _entry(v, guest) {
    let e = this.owners.get(v.key);
    if (!e) { e = { key: v.key, name: v.name, fish: null, last: 0, guest, tag: null, swapAt: -99 }; this.owners.set(v.key, e); }
    e.last = this.time; if (!guest) e.guest = false; e.p = this.book?.get(v.key) ?? null;
    return e;
  }
  _has(e) { return Boolean(e.fish) && e.fish.owner === e && this.stage.fishList.includes(e.fish); }
  _give(e, spec, steal = true) {
    if (e.p) spec = this.book.species(e.p, this.stage.realm);
    let best = null, bs = -99;
    for (const f of this.stage.fishList) { // 优先挑画面中间、靠前、大小适中的鱼
      if (f.owner || f.boss || BUSY.has(f.aiState) || f.trick?.kind === 'strike') continue;
      const L = f.actor.length, s = Math.random() * 0.5 - Math.abs(f.pos.x) * 0.9 + f.pos.z * 0.5 - Math.max(0, L - 0.45) * 1.2 - Math.max(0, 0.17 - L) * 4 + (f.spec.id === spec ? 5 : 0) - (f.far ? 3 : 0);
      if (s > bs) { bs = s; best = f; }
    }
    if (!best && !steal) return;
    if (!best) { // 每条鱼都有主人了：请最久没说话的让位
      let old = null;
      for (const o of this.owners.values()) if (o !== e && this._has(o) && !BUSY.has(o.fish.aiState) && !this.bubbles.some((b) => b.e === o) && (!old || (o.guest && !old.guest) || (o.guest === old.guest && o.last < old.last))) old = o;
      if (!old) return;
      best = old.fish; this._drop(old);
    }
    best.owner = e; e.fish = best; if (Math.abs(best.pos.x) < 1.5) best.follow = true; // 跟着镜头走，主人一直看得到它
  }
  _drop(e) { if (e.fish?.owner === e) e.fish.owner = null; e.fish = null; if (e.tag) this.pool.push(e.tag); e.tag = null; this.owners.delete(e.key); }

  // ---------- 按养鱼簿给鱼换上它自己的样子 ----------
  _look(e) { const id = this.book.species(e.p, this.stage.realm); return { id, cm: cmOf(id, e.p.w) }; }
  _dress(e, puff = 1) { // 返回 true = 换了
    const f = e.fish, { id, cm } = this._look(e); f.weightJin = +e.p.w.toFixed(1); if ((f.spec.id === id && Math.abs(cm / f.lengthCm - 1) < 0.045) || !this.stage.loadedSet.has(id)) return false;
    const n = this.stage.swapSpecies(f, id, cm, f.weightJin, puff); if (n === f) return false; e.fish = n; return true;
  }
  // 轮到它上场：小型鱼换成能上场的大鱼种，个头也要撑得住近景；重量还是它自己的
  suit(e, f) {
    if (!e.p) return f; const S = this.stage; let id = this.book.species(e.p, S.realm);
    if (!BIG.has(SPEC.get(id).tier)) { const L = S._getRealmSpecies().filter((s) => BIG.has(s.tier) && S.loadedSet.has(s.id)); if (L.length) id = L[Math.floor(Math.random() * L.length)].id; }
    const s = SPEC.get(id), n = S.swapSpecies(f, id, Math.max(cmOf(id, e.p.w), (s.minCm + s.maxCm) * 0.46), +e.p.w.toFixed(1)); e.fish = n; return n;
  }
  settle(e) { if (e.p && this._has(e) && !BUSY.has(e.fish.aiState)) { const w = e.p.w; e.p.w = e.w ?? 0.5; if (e.p.w > w) e.p.w = w; this._dress(e); e.p.w = w; } } // 先换成喂之前的个头，吃下去再长
  grown(e) { if (this._has(e) && !BUSY.has(e.fish.aiState)) { if (e.fish.act?.k === 'show') e.fish.act.ate ??= e.fish.act.t; this._dress(e, 0.8); } }
  // 喂到、长大时飘一行小字
  gain(key, text, color = '#ffd76e') { const e = this.owners.get(key); if (!e || !this._has(e) || e.fish.far || this.gains.length > 14) return; const s = this._sprite(), g = s.g, f = `800 21px ${FONT}`; g.font = f; const w = Math.ceil(g.measureText(text).width + 12); s.paint(w, 30, this.R, (c) => { c.font = f; c.textBaseline = 'middle'; c.lineJoin = 'round'; c.lineWidth = 4; c.strokeStyle = 'rgba(30,16,2,.7)'; c.strokeText(text, 6, 15.5); c.fillStyle = color; c.fillText(text, 6, 15.5); }); this.gains.push({ e, s, t: 0 }); }
  // 小卡片：{ main, sub, k(进度 0~1), title }。画面紧张时先排着，等平静了再给他看
  card(v, c, delay = 0) {
    const old = this.cards.find((x) => x.key === v.key), it = { key: v.key, name: v.name, at: this.time + delay, till: this.time + 75, c };
    if (old) Object.assign(old, it); else { this.cards.push(it); if (this.cards.length > 9) this.cards.shift(); }
  }
  _playCards() {
    if (!this.cards.length || this.stage.duel?.still || !this.quiet() || this.bubbles.filter((b) => b.card).length >= 2) return;
    const i = this.cards.findIndex((x) => x.at <= this.time); if (i < 0) return; const x = this.cards.splice(i, 1)[0]; if (x.till < this.time) return; if (typeof x.c === 'function') x.c = x.c(); // 轮到了才写字：排队的时候鱼可能又长了
    let e = null; if (this.seatOf(x.key) < 0) { e = this.adopt(x); if (e?.fish.far && !e.fish.sent) this.stage.summon(e.fish); if (e && !BUSY.has(e.fish.aiState) && !(e.fish.act?.food && !e.fish.act.ate) && !(e.fish.sent && !x.c.come)) { /* 他让鱼去了别处：卡片照放，鱼不拽回来 */ this._dress(e); const k = e.fish.act?.k; if (k === 'show') e.fish.act.stay += 2.5; else if (k !== 'drive' || x.c.come) this.stage.social?.command(e.fish, 'show'); /* 主人正在指挥：卡片跟着鱼走，不抢方向 */ } }
    const it = { key: x.key, name: x.c.title ?? (e?.fish?.far ? `${x.name} · 在${e.fish.home + 1}号` : x.name), text: x.c.main, tone: 'gift', e, card: x.c, life: 5.4 }, old = this.bubbles.find((b) => b.key === x.key);
    if (old) { Object.assign(old, it, { t: 0.18 }); this._paint(old); return; }
    if (this.bubbles.length >= MAX_BUBBLES) this.pool.push(this.bubbles.splice(Math.max(0, this.bubbles.findIndex((b) => b.e?.bot)), 1)[0].s); this._pop(it);
  }
  // 饿了的鱼自己讨吃的：主人刚说过话、鱼在画面里，一次只有一条开口
  _beg() {
    if (!this.book || !this.quiet() || this.stage.duel?.still || this.bubbles.length > 2) return; let b = null;
    for (const e of this.owners.values()) if (e.p && e.p.total > 0 && !e.guest && this.time - e.last > 20 && this.time - e.last < 300 && this.time - (e.begAt ?? -99) > 75 && this._has(e) && !e.fish.far && !BUSY.has(e.fish.aiState) && this.book.hungryIn(e.p) === 0 && (!b || (e.begAt ?? 0) < (b.begAt ?? 0))) b = e;
    if (b) { b.begAt = this.time; this._pop({ key: b.key, name: b.name, text: '我饿了，发「喂」', tone: 'event', e: b }); }
  }

  // 选了当鱼：不说话也有自己的鱼；坐上钓位、离开：把鱼还给人机
  adopt(v) { const e = this._entry(v, false); if (!this._has(e)) this._give(e, null); return e.fish ? e : null; }
  // 「去3号」：让自己的鱼游到那片水里去，待在那儿。返回 true = 出发了
  go(v, i) { const e = this.adopt(v); return Boolean(e) && this.stage.sendTo(e.fish, i); }
  // 「左」「往上游」：指挥自己的鱼。大鱼在场时先记着，等它走了再游
  steer(v, s) {
    const e = this.adopt(v); if (!e) return false; if (e.p) this._dress(e, 0.5); const r = this.stage.social?.drive(e.fish, s.steps); if (!r) { e.way = { s, till: this.time + 30 }; return false; }
    e.way = null; const old = this.gains.findIndex((g) => g.e === e && g.way); if (old >= 0) this.pool.push(this.gains.splice(old, 1)[0].s); this.gain(v.key, r === 'edge' ? '到边上了' : s.word, '#9ff0dc'); if (this.gains.at(-1)?.e === e) this.gains.at(-1).way = true; return true;
  }
  // 人机鱼说一句：观众的话多了就不说
  chat(f, text) { if (this.stage.duel?.still || this.wait.length || this.bubbles.length > 3 || this.bubbles.filter((b) => b.e?.bot).length > 1 || this.bubbles.some((b) => b.e?.fish === f)) return; this._pop({ key: `bot:${this.botN = ((this.botN ?? 0) + 1) % 1000}`, name: `人机 · ${f.spec.cn.replace(/^(野生|水库|银亮|彩鳞)/, '')}`, text, tone: 'bot', e: { fish: f, bot: true } }); }
  release(key) { const e = this.owners.get(key); if (e && !(e.fish && BUSY.has(e.fish.aiState))) this._drop(e); }

  // ---------- 说话 ----------
  // 返回这句话触发了什么：'swap' | 'trick' | ''
  say(v, raw, { tone = 'talk', guest = false } = {}) {
    const text = tone === 'talk' ? screenText(raw) : raw;
    if (!text) return '';
    const seat = this.seatOf(v.key); let did = '', e = null;
    const spec = tone === 'talk' ? SPECIES.find(([r]) => r.test(text))?.[1] : null, trick = tone === 'talk' ? TRICKS.find(([r]) => r.test(text))?.[1] : null;
    if (seat < 0 || spec || trick) {
      e = this._entry(v, guest);
      if (!this._has(e)) this._give(e, spec);
      if (e.fish) {
        if (spec && e.p && this.stage._getRealmSpecies().some((s) => s.id === spec)) this.book.setSpecies(e.p, this.stage.realm, spec); // 记住他挑的鱼种，下次来还是这种
        if (spec && e.fish.spec.id !== spec && this.time - e.swapAt > 8 && this.time - this.swapAt > 0.7) {
          const n = e.p ? (this._dress(e) ? e.fish : null) : this.stage.swapSpecies(e.fish, spec);
          if (n && (e.p || n !== e.fish)) { e.fish = n; e.swapAt = this.swapAt = this.time; did = 'swap'; }
        }
        if (e.fish.far && !e.fish.sent) this.stage.summon(e.fish); // 自己没发「去几号」，鱼却落在别处：叫到眼前来
        if (trick && (SOCIAL.has(trick) && this.stage.social ? this.stage.social.command(e.fish, trick) : this.stage.fishTrick(e.fish, SOCIAL.has(trick) ? 'spin' : trick))) did = 'trick';
        if (!trick && !guest) this.stage.social?.hear(e.fish);
      }
    }
    if (this._mute(e)) return did; // 大鱼靠近、特写的时候不弹气泡，抖音自己的评论区看得到
    const old = this.bubbles.find((b) => b.key === v.key), item = { key: v.key, name: v.name, text, tone, e, card: null, life: 0 };
    if (e?.fish?.far) item.name = `${v.name} · 在${e.fish.home + 1}号`; // 鱼在别的钓位：气泡贴着画面边上，写明在哪
    const bot = !old && this.bubbles.length >= MAX_BUBBLES ? this.bubbles.findIndex((b) => b.e?.bot) : -1; if (bot >= 0) this.pool.push(this.bubbles.splice(bot, 1)[0].s); // 位置不够：人机鱼先闭嘴
    if (old) { Object.assign(old, item, { t: 0.18 }); this._paint(old); }
    else if (this.bubbles.length < MAX_BUBBLES) this._pop(item);
    else { const w = this.wait.findIndex((x) => x.key === v.key); if (w >= 0) this.wait[w] = item; else { this.wait.push(item); if (this.wait.length > 10) this.wait.shift(); } }
    return did;
  }
  // 该安静的时候：只有上场的那条鱼能说话，而且要等它亮出真身
  _mute(e) { const D = this.stage.duel; return Boolean(D?.still) && !(e?.fish?.aiState === 'duel' && D.phase !== 'approach'); }
  _pop(b) { b.t = 0; b.s = this._sprite(); b.x = NaN; this._paint(b); this.bubbles.push(b); }
  _paint(b) {
    if (b.card) { this._paintCard(b); return; }
    const g = b.s.g, [nc, line] = TONES[b.tone], bot = b.tone === 'bot', big = `600 ${bot ? 15 : 17}px ${FONT}`, small = `600 ${bot ? 11.5 : 12.5}px ${FONT}`, rows = [''];
    g.font = big; const all = g.measureText(b.text).width, max = all <= 190 ? 999 : all * 0.5 + 6; // 长句分成差不多长的两行
    for (const ch of b.text) { const k = rows.length - 1; if (!k && g.measureText(rows[0] + ch).width > max) rows.push(ch); else rows[k] += ch; }
    const tw = Math.max(...rows.map((r) => g.measureText(r).width)); g.font = small;
    const w = Math.ceil(Math.max(tw, g.measureText(b.name).width) + 24), h = 31 + rows.length * 22;
    b.s.paint(w, h, this.R, (c) => {
      const gr = c.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, bot ? 'rgba(14,40,46,.50)' : 'rgba(14,40,46,.74)'); gr.addColorStop(1, bot ? 'rgba(5,19,24,.58)' : 'rgba(5,19,24,.80)');
      c.beginPath(); c.roundRect(0.75, 0.75, w - 1.5, h - 1.5, 13); c.fillStyle = gr; c.fill(); c.lineWidth = 1; c.strokeStyle = line; c.stroke();
      c.textBaseline = 'middle'; c.font = small; c.fillStyle = nc; c.fillText(b.name, 12, 15.5); c.font = big; c.fillStyle = bot ? '#dcebe6' : '#fff'; rows.forEach((r, i) => c.fillText(r, 12, 36 + i * 22));
    });
  }

  _paintCard(b) {
    const { main, sub = '', k = null } = b.card, g = b.s.g, F = [`600 12.5px ${FONT}`, `800 18px ${FONT}`, `600 14px ${FONT}`], wide = [b.name, main, sub].map((t, i) => { g.font = F[i]; return g.measureText(t).width; });
    const w = Math.ceil(Math.max(...wide) + 28), bar = k === null ? 0 : 13, h = 54 + (sub ? 21 : 0) + bar;
    b.s.paint(w, h, this.R, (c) => {
      const gr = c.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, 'rgba(20,44,46,.86)'); gr.addColorStop(1, 'rgba(6,22,26,.88)');
      c.beginPath(); c.roundRect(0.75, 0.75, w - 1.5, h - 1.5, 14); c.fillStyle = gr; c.fill(); c.lineWidth = 1.2; c.strokeStyle = 'rgba(255,206,110,.62)'; c.stroke(); c.textBaseline = 'middle';
      c.font = F[0]; c.fillStyle = '#a9ead9'; c.fillText(b.name, 14, 16.5); c.font = F[1]; c.fillStyle = '#fff'; c.fillText(main, 14, 37);
      if (bar) { const x = 14, y = 53, bw = w - 28; c.fillStyle = 'rgba(255,255,255,.16)'; c.beginPath(); c.roundRect(x, y, bw, 5, 2.5); c.fill(); c.fillStyle = '#ffc24d'; c.beginPath(); c.roundRect(x, y, Math.max(5, bw * clamp(k, 0, 1)), 5, 2.5); c.fill(); }
      if (sub) { c.font = F[2]; c.fillStyle = '#ffe2a3'; c.fillText(sub, 14, 60 + bar); }
    });
  }

  // 礼物标签：跟着正在下落的蚯蚓、饵团走，落定后停一会儿。follow() 返回水里的坐标，返回空就停在最后的位置
  label(text, at, follow, life = 3.4) {
    const s = this._sprite(), g = s.g; g.font = `700 15px ${FONT}`; const w = Math.ceil(g.measureText(text).width + 26);
    s.paint(w, 30, this.R, (c) => { c.beginPath(); c.roundRect(0.75, 0.75, w - 1.5, 28.5, 14.2); c.fillStyle = 'rgba(38,24,4,.74)'; c.fill(); c.lineWidth = 1; c.strokeStyle = 'rgba(255,206,110,.62)'; c.stroke(); c.font = `700 15px ${FONT}`; c.textBaseline = 'middle'; c.fillStyle = '#ffe2a3'; c.fillText(text, 13, 15.8); });
    if (this.labels.length >= 5) this.pool.push(this.labels.shift().s);
    this.labels.push({ s, follow, p: { x: at.x, y: at.y, z: at.z }, t: 0, life, x: NaN, y: 0 });
  }

  clear() { [...this.owners.values()].forEach((e) => this._drop(e)); [...this.bubbles, ...this.labels, ...this.gains].forEach((b) => this.pool.push(b.s)); this.bubbles = []; this.gains = []; this.cards = []; this.labels = []; this.wait = []; }

  // ---------- 每帧 ----------
  tick(dt) {
    this.time += dt;
    const dx = this.stage.ox - (this.ox ?? this.stage.ox); this.ox = this.stage.ox; for (const l of this.labels) if (!l.follow) l.p.x -= dx; // 镜头往前游，落定的标签留在原地
    const S = this.stage, hidden = S.world.above && !S.world.fullView; // 镜头在水面上跟拍出水：气泡先停住，回到水里再继续
    for (const e of this.owners.values()) {
      if (this.time - e.last > IDLE && !(e.fish && BUSY.has(e.fish.aiState))) { this._drop(e); continue; }
      if (!this._has(e)) { e.fish = null; e.back = (e.back ?? 1.6) - dt; if (e.back <= 0) { e.back = undefined; this._give(e, null, false); if (e.p && e.fish) this._dress(e, 0.3); } } // 鱼被钓走：过一会儿换一条新鱼回来
    }
    if (!S.duel?.hush) for (const e of this.owners.values()) if (e.way) { const w = e.way; if (this.time > w.till) e.way = null; else if (this._has(e) && !BUSY.has(e.fish.aiState)) this.steer(e, w.s); }
    if (this.book && (this.dressIn -= dt) <= 0 && S.assetsReady) { // 长了个头、刚换了主人的鱼：一次换一条，不挤在同一帧
      this.dressIn = 0.12; for (const e of this.owners.values()) if (e.p && this._has(e) && !BUSY.has(e.fish.aiState) && e.fish.trick?.kind !== 'strike' && !(e.fish.act?.food && !e.fish.act.ate) && this._dress(e, e.fish.far ? 0 : 0.7)) break;
      this._playCards(); if ((this.begIn -= 0.12) <= 0) { this.begIn = 7; this._beg(); }
    }
    for (let i = this.gains.length - 1; i >= 0; i--) if ((this.gains[i].t += dt) > 1.7 || !this._has(this.gains[i].e)) { this.pool.push(this.gains[i].s); this.gains.splice(i, 1); }
    if (!hidden) {
      const life = this.wait.length > 2 ? 2.3 : TALK;
      for (let i = this.bubbles.length - 1; i >= 0; i--) {
        const b = this.bubbles[i]; b.t += this._mute(b.e) ? dt * 8 : dt; if (b.e?.fish && !b.e.bot) b.e.fish.hold = 0.6;
        if (b.t > (b.life || (b.e?.bot ? 3 : life)) || (b.e?.bot && (b.e.fish.owner || b.e.fish.far))) { this.pool.push(b.s); this.bubbles.splice(i, 1); }
      }
      if (S.duel?.still) this.wait.length = 0; // 正在排队的话不再冒出来闪一下
      while (this.wait.length && this.bubbles.length < MAX_BUBBLES) this._pop(this.wait.shift());
    }
    for (let i = this.labels.length - 1; i >= 0; i--) { const l = this.labels[i], q = l.follow?.(); if (q) { l.p.x = q.x; l.p.y = q.y; l.p.z = q.z; } else l.follow = null; if ((l.t += dt) > l.life) { this.pool.push(l.s); this.labels.splice(i, 1); } }
    if (this.pool.length > 40) this.pool.length = 40;
    this.tagK += ((hidden || S.cameraMode === 'climax' || S.showcase || S.duel?.close || (S.duel?.phase === 'approach' && S.duel.x > 0.26) ? 0 : 1) - this.tagK) * Math.min(1, dt * 5); // 巨物特写时收起名字，不抢画面
    this.dt = dt;
  }

  // 被别的字占着就往上或往下挪，直到有空位。was：现在在什么高度；原来排在谁上面就还在谁上面，不会互相穿过
  _clear(put, x, y, w, h, top, was = y) {
    for (let k = 0, dir = 0; k < 14; k++) { // 选定往上还是往下，就一直朝那边找，不来回弹
      const q = put.find((r) => x < r.x + r.w + 6 && x + w + 6 > r.x && y < r.y + r.h + 6 && y + h + 6 > r.y); if (!q) break;
      dir ||= was + h / 2 < q.y + q.h / 2 ? -1 : 1; if (dir < 0 && q.y - h - 8 < top) dir = 1; // 上面放不下，改往下
      y = dir < 0 ? q.y - h - 8 : q.y + q.h + 8;
    }
    return y;
  }

  draw(ctx, R) {
    const S = this.stage, { W, H } = S, a = this._a, follow = Math.min(1, (this.dt ?? 0.016) * 9), hidden = S.world.above && !S.world.fullView, top = this.chipY() + 84;
    if (Math.abs(R - this.R) > 0.01) { this.R = R; for (const e of this.owners.values()) if (e.tag) { this.pool.push(e.tag); e.tag = null; } this.bubbles.forEach((b) => this._paint(b)); }
    ctx.save();
    // 有一条鱼正停在镜头前给主人看：四周暗下来一点，一眼就找到它
    const shown = hidden ? [] : S.social?.shown ?? [], one = shown.length === 1 && shown[0].owner ? shown[0] : null; this.spotK = (this.spotK ?? 0) + ((one ? 1 : 0) - (this.spotK ?? 0)) * Math.min(1, (this.dt ?? 0.016) * 3.2);
    if (one) { S.fishAnchor(one, a); const q = this.spot ??= { x: a.x, y: a.y + 30 }, k = Math.min(1, (this.dt ?? 0.016) * 5); q.x += (a.x - q.x) * k; q.y += (a.y + 26 - q.y) * k; }
    if (this.spotK > 0.02 && this.spot) { const q = this.spot, g = ctx.createRadialGradient(q.x, q.y, 120, q.x, q.y, 430); g.addColorStop(0, 'rgba(1,14,18,0)'); g.addColorStop(1, `rgba(1,14,18,${(0.50 * this.spotK).toFixed(3)})`); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H); } else this.spot = null;
    const box = (o, h) => ({ x: o.x, y: o.y, w: o.s.w, h }), used = [...this.avoid]; // 名字不压在气泡、礼物标签和别人的名字上：挤在一起时只留先来的那个
    for (const l of this.labels) if (!Number.isNaN(l.x)) used.push(box(l, 30));
    if (!hidden) for (const b of this.bubbles) if (!Number.isNaN(b.x)) used.push(box(b, b.s.h));
    const led = (e) => e.fish?.act?.k === 'drive', L = [...this.owners.values()]; if (L.some(led)) L.sort((p, q) => led(q) - led(p)); // 正在被指挥的鱼：名字先占位置、最亮，主人一眼找得到
    for (const e of L) {
      if (!e.fish || this.tagK < 0.02 || e.fish.far) { e.k = 0; continue; }
      if (e.p && !(e.fish.act?.food && !e.fish.act.ate)) e.w = e.p.w; // 蚯蚓吃到嘴里，数字才变
      const kg = e.p && !e.guest ? `${jin(e.w ?? e.p.w)}斤` : ''; if (e.tag && e.kg !== kg) { this.pool.push(e.tag); e.tag = null; }
      if (!e.tag) { e.kg = kg; const s = this._sprite(), f = `600 13px ${FONT}`; s.g.font = f; const nw = s.g.measureText(e.name).width, w = Math.ceil(nw + (kg ? s.g.measureText(kg).width + 5 : 0) + 10); e.tag = s.paint(w, 20, R, (c) => { c.font = f; c.textBaseline = 'middle'; c.lineJoin = 'round'; c.lineWidth = 3; c.strokeStyle = 'rgba(3,18,22,.62)'; c.strokeText(e.name, 5, 10.5); if (kg) c.strokeText(kg, nw + 10, 10.5); c.fillStyle = '#e8fff6'; c.fillText(e.name, 5, 10.5); c.fillStyle = '#ffd98a'; if (kg) c.fillText(kg, nw + 10, 10.5); }); }
      S.fishAnchor(e.fish, a); const talking = this.bubbles.some((b) => b.e === e);
      const x = a.x - e.tag.w / 2, y = clamp(a.y - 20, top - 6, H - 60), m = e.hid ? 7 : -3; // 藏起来以后要多拉开一点才再出现，避免闪
      e.hid = !talking && used.some((r) => x < r.x + r.w + m && x + e.tag.w + m > r.x && y < r.y + r.h + m && y + 20 + m > r.y);
      if (!talking && !e.hid) used.push({ x, y, w: e.tag.w, h: 20 });
      e.k = (e.k ?? 0) + ((talking || e.hid ? 0 : 1) - (e.k ?? 0)) * follow;
      const edge = clamp(Math.min(a.x, W - a.x) / 40, 0, 1);
      e.tx = x; e.ty = y; e.tag.put(ctx, x, y, e.k * edge * this.tagK * (led(e) ? 1 : clamp(0.92 + e.fish.pos.z * 0.45, 0.5, 0.95)));
      if (led(e) && !e.hid && this.tagK > 0.5) { ctx.globalAlpha = 0.9 * e.k * edge; ctx.fillStyle = '#9ff0dc'; ctx.beginPath(); ctx.arc(x - 3, y + 10.5, 3, 0, Math.PI * 2); ctx.fill(); }
    }
    if (this.tagK > 0.02 && S.duel) { // 没人认领的鱼：标上「人机」，小一点、淡一点
      if (!this.bot || this.bot.R !== R) { const f = `600 11.5px ${FONT}`, s = this.bot?.s ?? new Sprite(); this.bot = { R, s: s.paint(32, 17, R, (c) => { c.font = f; c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineJoin = 'round'; c.lineWidth = 2.5; c.strokeStyle = 'rgba(3,18,22,.5)'; c.strokeText('人机', 16, 9); c.fillStyle = '#cfe6df'; c.fillText('人机', 16, 9); }) }; }
      for (const f of S.fishList) {
        if (f.owner || f.far || f.aiState === 'air' || f.actor.length < 0.16 || this.bubbles.some((b) => b.e?.fish === f)) continue;
        S.fishAnchor(f, a); const x = a.x - 16, y = clamp(a.y - 17, top - 6, H - 60), m = f.noTag ? 6 : -2; f.noTag = used.some((r) => x < r.x + r.w + m && x + 32 + m > r.x && y < r.y + r.h + m && y + 17 + m > r.y);
        if (!f.noTag) used.push({ x, y, w: 32, h: 17 });
        f.tagK = (f.tagK ?? 0) + ((f.noTag ? 0 : 1) - (f.tagK ?? 0)) * follow; this.bot.s.put(ctx, x, y, f.tagK * clamp(Math.min(a.x, W - a.x) / 40, 0, 1) * this.tagK * clamp(0.55 + f.pos.z * 0.4, 0.16, 0.62));
      }
    }
    const put = [...this.avoid], low = this.avoid.reduce((m, r) => (r.h < 40 && r.y < top + 90 ? Math.max(m, r.y + r.h + 8) : m), top - 8); // 有提示行时，礼物标签从提示行下面开始
    for (const l of this.labels) {
      const q = S._projectToScreen(S.world.at(l.p)), x = clamp(q.x - l.s.w / 2, 8, W - 8 - l.s.w); let y = clamp(q.y + (S.cameraMode === 'aerial' ? 14 : -52), low, 640); // 全景里浮漂上方挂着钓位牌，标签放下面
      y = this._clear(put, x, y, l.s.w, 30, low, Number.isNaN(l.x) ? y : l.y);
      if (Number.isNaN(l.x)) { l.x = x; l.y = y; } else { l.x += (x - l.x) * follow; l.y += (y - l.y) * follow; }
      put.push({ x: l.x, y: l.y, w: l.s.w, h: 30 });
    }
    if (!hidden) {
      for (const b of this.bubbles) {
        const seat = b.e ? -1 : this.seatOf(b.key), { w, h } = b.s; let ax, ay, down = true;
        if (b.e?.fish) { S.fishAnchor(b.e.fish, a); ax = clamp(a.x, 26, W - 26); ay = a.y; }
        else if (seat >= 0) { ax = this.seatX(seat); ay = this.chipY() + 78; down = false; }
        else { ax = W * 0.5; ay = 560; }
        let x = clamp(ax - w * 0.42, 8, W - 8 - w), y = down ? clamp(ay - h - 13, top, 650 - h) : ay + 9;
        y = this._clear(put, x, y, w, h, top, Number.isNaN(b.x) ? y : b.y);
        put.push({ x, y, w, h });
        if (Number.isNaN(b.x)) { b.x = x; b.y = y; } else { b.x += (x - b.x) * follow; b.y += (y - b.y) * follow; }
        const life = b.life || (b.e?.bot ? 3 : this.wait.length > 2 ? 2.3 : TALK), in_ = clamp(b.t / 0.22, 0, 1), al = Math.min(in_ * 1.4, clamp((life - b.t) / 0.35, 0, 1)), s = 1 - 0.22 * (1 - in_) ** 3;
        ctx.globalAlpha = al * 0.8; ctx.fillStyle = 'rgb(6,21,26)'; ctx.beginPath(); const tx = clamp(ax, b.x + 14, b.x + w - 14), ty = down ? b.y + h - 1 : b.y + 1, ey = down ? Math.max(ty + 5, Math.min(ay - 2, ty + 16)) : ty - 9; ctx.moveTo(tx - 6, ty); ctx.lineTo(tx + 6, ty); ctx.lineTo(clamp(ax, tx - 12, tx + 12), ey); ctx.fill();
        b.s.put(ctx, b.x, b.y, al, s, down ? 1 : 0);
      }
    }
    if (!hidden && this.tagK > 0.02) for (const q of this.gains) { S.fishAnchor(q.e.fish, a);
      if (q.way) { // 「往左」跟在名字后面走；名字这会儿没显示（他在说话，或者被挡住），就写在鱼背上
        const e = q.e, on = e.tag && !e.hid && (e.k ?? 0) > 0.4 && !this.bubbles.some((b) => b.e === e), r = on ? e.tx + e.tag.w - 2 : a.x - q.s.w / 2, x = r + q.s.w > W - 4 ? (on ? e.tx - q.s.w - 8 : W - 4 - q.s.w) : Math.max(4, r), b = on ? null : this.bubbles.find((o) => o.e === e && !Number.isNaN(o.y)), y = on ? e.ty - 5 : Math.max(top + 24, a.y + 4, b ? b.y + b.s.h + 10 : 0);
        q.s.put(ctx, x, y, Math.min(1, q.t * 6) * clamp((1.7 - q.t) * 3, 0, 1) * this.tagK, 1 + 0.2 * Math.max(0, 1 - q.t * 5), 0.5); continue;
      }
      const x = clamp(a.x - q.s.w / 2, 6, W - 6 - q.s.w), y0 = Math.max(top + 24, a.y - 40); q.off ??= this._clear(put, x, y0, q.s.w, 26, top + 24) - y0; put.push({ x, y: y0 + q.off, w: q.s.w, h: 26 }); /* 几个人同时喂，数字错开放，不叠在一起也不压卡片 */ q.s.put(ctx, x, y0 + q.off - 30 * Math.min(1, q.t / 1.2), Math.min(1, q.t * 6) * clamp((1.7 - q.t) * 3, 0, 1) * this.tagK, 1 + 0.25 * Math.max(0, 1 - q.t * 5), 1); }
    for (const l of this.labels) {
      l.s.put(ctx, l.x, l.y, hidden ? 0 : Math.min(clamp(l.t / 0.2, 0, 1), clamp((l.life - l.t) / 0.4, 0, 1)));
    }
    ctx.restore();
  }
}
