/**
 * 对决的记分牌、对阵条、字幕、结果和中场。只负责显示：胜负看 match.js，鱼和镜头看 duel.js
 * 版面按 540×960 设计，--u 是一个设计像素；上方和下方三分之一留给抖音自己的界面
 */
const FONT = '"PingFang SC","Microsoft YaHei",sans-serif';
export const BOT = '人机';
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const pick = (a) => a[Math.floor(Math.random() * a.length)];

// 字幕：每种情况准备几句，挂一整天也不显得死板
const SAY = {
  far: ['水底有动静…', '深处有个黑影…', '小鱼都散开了…'],
  near: ['大家伙靠过来了…', '它绕到钩子边上了…'],
  creep: ['它在试探…', '慢慢凑近…', '它盯着蚯蚓…'],
  eye: ['咬，还是不咬？', '它在犹豫…', '就差一点…'],
  peck: ['碰了一下！', '轻轻一啄！'],
  back: ['又退开了…', '还不放心…'],
  hush: ['别出声…', '要来了…'],
  stare: ['它看过来了…'],
  leave: ['走了，虚惊一场', '太精了，没上当'],
  low: ['要钻沉木了，快拉！', '线快撑不住了，快拉！'],
  high: ['头露出来了，鱼队快冲！', '快被拖上岸了，鱼队快冲！'],
  snap: ['切线，跑了！', '线断了，跑了！'],
  // 巨物来袭：全场一起拉
  bossFar: ['巨物来了…', '好大的黑影…'],
  bossNear: ['水都在晃…', '小鱼全躲起来了…'],
  bossLow: ['它在往回拽，都来拉！', '快撑不住了，都来拉！'],
  bossHigh: ['快上来了，别松劲！', '看见头了，再加把劲！'],
  bossSnap: ['劲太大，跑了！']
};
const AD = {
  worm: { src: 'assets/base-worms.mp4', title: '红蚯蚓', sub: '刚才钩上挂的就是它' },
  soil: { src: 'assets/base-beds.mp4', title: '蚯蚓粪', sub: '养花种菜也用它' }
};

// 蚯蚓堆只在片头一秒多：放慢看清楚，后面的大棚正常速度
export const slowWorms = (v) => { const r = v.src.endsWith('base-worms.mp4') && v.currentTime < 1.2 ? 0.35 : 1; if (v.playbackRate !== r) v.playbackRate = r; };

const HTML = `
<div class="hd-score"><span class="a"><em>钓手队</em><b data-k="a">0</b></span><i data-k="rule"></i><span class="f"><b data-k="f">0</b><em>鱼队</em></span></div>
<div class="hd-vs">
  <div class="hd-names"><div class="a"><b data-k="an"></b><small data-k="as"></small></div><strong data-k="clock"></strong><div class="f"><b data-k="fn"></b><small data-k="fs"></small></div></div>
  <div class="hd-bar"><i data-k="fill"></i><u data-k="knob"></u></div>
  <div class="hd-keys"><span class="a">发<kbd>拉</kbd><em data-k="al">帮钓手</em><b data-k="ac"></b></span><span class="f"><b data-k="fc"></b>发<kbd>冲</kbd>帮鱼</span></div>
</div>
<div class="hd-cap"><em data-k="view"></em><b data-k="big"></b><small data-k="small"></small></div>
<div class="hd-end"><small data-k="r0"></small><b data-k="r1"></b><strong><i data-k="ra"></i><u>:</u><i data-k="rf"></i></strong><p data-k="r2"></p><p data-k="r3"></p></div>
<div class="hd-ad"><video data-k="video" muted loop playsinline preload="none"></video><div><span>贵州基地实拍</span><b data-k="adt"></b><small data-k="ads"></small></div></div>
<div class="hd-board"><b>谁的鱼最大</b><ol data-k="board"></ol><small data-k="bs"></small></div>`;

export class DuelHud {
  constructor(root, { match, duel, top = 112, sfx = null }) {
    Object.assign(this, { root, match, duel, sfx });
    root.innerHTML = HTML;
    this.el = {}; root.querySelectorAll('[data-k]').forEach((e) => { this.el[e.dataset.k] = e; });
    this.box = { score: root.querySelector('.hd-score'), vs: root.querySelector('.hd-vs'), cap: root.querySelector('.hd-cap'), end: root.querySelector('.hd-end'), ad: root.querySelector('.hd-ad'), board: root.querySelector('.hd-board') };
    this.bossIn = Infinity; // 离巨物来还有多少秒：和「先到5分」轮着显示
    this.was = {}; this.key = ''; this.event = null; this.nextEvent = 0; this.time = 0; this.leader = ''; this.view = ''; this.viewAt = 0;
    this.lanes = { a: [], f: [] }; // 两边喊口令的名字：各四行，满了就等
    this.top = top; this.score();
  }

  // 只有真的变了才改页面
  _set(k, v) { if (this.was[k] === v) return false; this.was[k] = v; this.el[k].textContent = v; return true; }
  _on(name, on) { const k = `on-${name}`; if (this.was[k] !== on) { this.was[k] = on; this.box[name].classList.toggle('on', on); } }
  _pop(e) { e.classList.remove('pop'); void e.offsetWidth; e.classList.add('pop'); }

  // ---------- 比分 ----------
  score() {
    const M = this.match; for (const s of ['a', 'f']) if (this._set(s, String(M[s]))) this._pop(this.el[s]);
    this._rule();
  }
  _rule() {
    const M = this.match, point = M.win > 1 && (M.a === M.win - 1 || M.f === M.win - 1), s = Math.max(0, Math.ceil(this.bossIn)), near = s <= 60, boss = s < 3600 && !this.duel.card?.boss && (near || Math.floor(this.time / 6) % 2 === 1);
    this._set('rule', boss ? (s > 0 ? `巨物 ${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')} 后来` : '巨物就要来了') : point ? '赛点' : `第${M.no}局 · 先到${M.win}分`);
    const hot = boss ? near : point; if (this.was.ruleHot !== hot) { this.was.ruleHot = hot; this.el.rule.classList.toggle('hot', hot); }
  }

  // ---------- 谁的鱼最大 ----------
  // rows: [{ name, title, w }]；空 = 收起。big：中场时放大放在正中
  board(rows, big = false, note = '') {
    const on = Boolean(rows?.length); this._on('board', on); if (!on) return;
    this.box.board.classList.toggle('big', big); this._set('bs', note); const key = rows.map((r) => r.name + r.title + r.w).join('|') + big; if (this.was.rows === key) return; this.was.rows = key;
    this.el.board.replaceChildren(...rows.map((r) => { const li = document.createElement('li'); for (const [k, t] of [['i', r.no], ['b', r.name], ['em', r.title], ['strong', `${r.w}斤`]]) { const e = document.createElement(k); e.textContent = t; li.append(e); } return li; }));
  }

  // ---------- 口令 ----------
  // 谁喊了什么：名字从两边往对阵条里飘。送礼的用金色、停得久一点，满了就顶掉一行喊口令的
  cheer(side, name, word, gold = false) {
    this.sfx?.shout(side); const L = this.lanes[side], n = name.length > 7 ? `${name.slice(0, 6)}…` : name; let i = 0; while (i < 4 && L[i] && L[i].t < (L[i].gold ? 1.5 : 0.55)) i++;
    if (i > 3 && gold) { i = L.findIndex((q) => !q.gold); if (i < 0) i = L.reduce((b, q, k) => (q.t > L[b].t ? k : b), 0); }
    if (i < 4) L[i] = { t: 0, gold, text: side === 'a' || gold ? `${n} ${word}` : `${word} ${n}` };
  }

  // ---------- 字幕 ----------
  _say(key, big, small = '', tone = '') {
    if (this.key === key) return;
    this.key = key; const e = this.box.cap; this._set('big', big); this._set('small', small); e.dataset.tone = tone; this._on('cap', Boolean(big || small)); if (big) this._pop(this.el.big);
  }
  _shout(big, small, tone, sec = 2.2) { if (this.time < this.nextEvent) return; this.nextEvent = this.time + 4.6; this.event = { key: `e${this.time.toFixed(1)}`, big, small, tone, until: this.time + sec }; }

  phase(p, card) {
    if (p === 'approach' || p === 'strike' || p === 'fight') { this.event = null; this.nextEvent = 0; }
    if (p === 'approach') { this.line = {}; this.leader = ''; this.view = ''; }
    if (p === 'fight') { this.leader = ''; this.warned = {}; }
    if (card) this.card = card;
  }
  _line(k) { return (this.line ??= {})[k] ??= pick(SAY[k]); }

  // ---------- 一场打完 ----------
  result({ side, helper, boss, n }, card, note = '') {
    this.box.end.classList.toggle('boss', Boolean(boss)); if (boss) { this._bossEnd(side, helper, n, card, note); return; }
    const M = this.match, a = card?.angler?.name || BOT, o = card?.owner?.name || BOT, fish = card ? `${card.species} ${card.jin} 斤` : '';
    this._set('r0', side === 'a' ? '钓手队 得 1 分' : '鱼队 得 1 分'); this._set('r1', side === 'a' ? `${a} 钓起${fish}` : `${o === BOT ? '' : `${o} 的`}${card?.species ?? '大鱼'}逃走了`);
    this._set('ra', String(M.a)); this._set('rf', String(M.f)); this._set('r2', helper ? `出力最多：${helper.name}，喊了 ${helper.n} 声` : side === 'a' ? '发「拉」就能帮钓手' : '发「冲」就能帮鱼'); this._set('r3', note || '这一场的钩上挂的是红蚯蚓');
    this.box.end.dataset.side = side; this._on('end', true); this._pop(this.box.end); this.score();
  }
  _bossEnd(side, helper, n, card, note) {
    const won = side === 'a'; this._set('r0', won ? '全场合力' : '就差一点'); this._set('r1', won ? `拉上来了！${card.species} ${card.jin} 斤` : `${card.jin} 斤的${card.species}跑了`);
    this._set('r2', helper ? `${n} 人出力，最多的是 ${helper.name}` : '发「拉」就能帮忙'); this._set('r3', note); this.box.end.dataset.side = side; this._on('end', true); this._pop(this.box.end);
  }
  // 一局打完：谁赢了、两队各自出力最多的人
  round(win) {
    this.box.end.classList.remove('boss'); const M = this.match, m = (s) => M.mvp(s)?.name; this._set('r0', `第 ${M.no} 局`); this._set('r1', win === 'a' ? '钓手队拿下这一局！' : '鱼队拿下这一局！'); this._set('ra', String(M.a)); this._set('rf', String(M.f));
    this._set('r2', m('a') ? `钓手队出力最多：${m('a')}` : ''); this._set('r3', m('f') ? `鱼队出力最多：${m('f')}` : ''); this.box.end.dataset.side = win; this._on('end', true); this._pop(this.box.end);
  }
  next(no) { this._on('end', false); this.score(); if (no) this._say(`n${no}`, `第 ${no} 局开始`, '站队：发「钓手」或「鱼」'); else { this._say('', ''); } }
  closeEnd() { this._on('end', false); }

  // 中场：基地实拍。蚯蚓堆只在片头一秒多，这一段放慢看清楚，后面大棚正常速度
  ad(kind) {
    const v = this.el.video, d = AD[kind]; this.adKind = d ? kind : ''; this._on('ad', Boolean(d)); this._on('end', false);
    if (!d) { v.pause(); return; }
    this._set('adt', d.title); this._set('ads', `${d.sub}，点下方小黄车看看`); if (!v.src.endsWith(d.src)) v.src = d.src;
    v.loop = true; v.playbackRate = kind === 'worm' ? 0.35 : 0.9; try { v.currentTime = 0; } catch { /* 还没加载好，从头播 */ } v.play().catch(() => {});
  }

  // ---------- 每帧 ----------
  tick(dt) {
    this.time += dt; const { duel: D, match: M } = this, p = D.phase, c = D.card, live = p === 'fight', on = Boolean(c) && ['approach', 'tease', 'strike', 'fight'].includes(p);
    if (this.adKind === 'worm') slowWorms(this.el.video);
    this._rule(); this._on('vs', on);
    if (on) {
      const boss = Boolean(c.boss); if (this.was.vsBoss !== boss) { this.was.vsBoss = boss; this.box.vs.classList.toggle('boss', boss); this._set('al', boss ? '全场一起拉' : '帮钓手'); }
      this._set('an', boss ? '全场钓友' : c.angler?.name || BOT); this._set('fn', boss ? '巨物' : c.owner?.name || BOT); this._set('as', boss ? (M.who.size ? `${M.who.size} 人在出力` : '喊一声就算出力') : `${c.hook + 1}号钩 · 红蚯蚓`); this._set('fs', p === 'approach' ? '看不清是什么鱼' : `${c.species} ${c.jin}斤`);
      this._set('ac', M.count.a ? `×${M.count.a}` : ''); this._set('fc', M.count.f ? `×${M.count.f}` : '');
      const pull = live ? D.show : 0.5, x = pull.toFixed(3); if (this.was.pull !== x) { this.was.pull = x; this.el.fill.style.transform = `scaleX(${x})`; this.el.knob.style.insetInlineStart = `${(pull * 100).toFixed(1)}%`; }
      const left = Math.ceil(M.left), hot = live && left <= 8; if (this._set('clock', hot ? String(left) : 'VS') && hot && left <= 5) this.sfx?.tick(0.7 + 0.1 * (5 - left)); if (this.was.hot !== hot) { this.was.hot = hot; this.el.clock.classList.toggle('hot', hot); }
    }
    this._caption(p, c, live);
    for (const L of Object.values(this.lanes)) for (const q of L) if (q) q.t += dt;
    if (this.was['on-end'] && p === 'calm' && !D.hold) this._on('end', false);
  }

  _caption(p, c, live) {
    const D = this.duel, M = this.match, s = D.steps[0]?.k, n = c ? c.hook + 1 : 0;
    // 换到谁的视角：标出来
    const v = D.shot === 'fish' ? (c?.boss ? '巨物的视角' : `鱼的视角 · ${c?.owner?.name || BOT}`) : D.above ? (c?.boss ? '钓手视角' : `钓手视角 · ${c?.angler?.name || BOT}`) : ''; if (this._set('view', v)) this.el.view.classList.toggle('f', D.shot === 'fish');
    if (live) {
      const w = D.show, t = M.t, side = w > 0.53 ? 'a' : w < 0.47 ? 'f' : this.leader;
      if (this.leader && side !== this.leader && t > 3) this._shout(c.boss ? (side === 'a' ? '拉动它了！' : '它又拽回去了！') : side === 'a' ? '钓手队反超！' : '鱼队反超！', '', side, 1.8);
      if (side) this.leader = side;
      if (w < 0.17 && !this.warned.low) { this.warned.low = true; this._shout(pick(c.boss ? SAY.bossLow : SAY.low), '发「拉」', 'a'); } else if (w > 0.4) this.warned.low = false;
      if (w > 0.83 && !this.warned.high) { this.warned.high = true; this._shout(pick(c.boss ? SAY.bossHigh : SAY.high), c.boss ? '发「拉」' : '发「冲」', c.boss ? 'a' : 'f'); } else if (w < 0.6) this.warned.high = false;
      if (M.left < 5.4 && !this.warned.last) { this.warned.last = true; this.nextEvent = 0; this._shout('最后 5 秒！', c.boss ? '全场一起发「拉」' : '谁占上风谁赢', 'hot', 2.4); }
      const e = this.event; if (e && this.time < e.until) this._say(e.key, e.big, e.small, e.tone); else if (t < 2.8) this._say('go', c.boss ? '巨物上钩了！' : '中大鱼了！', c.boss ? '全场一起发「拉」' : '发「拉」帮钓手，发「冲」帮鱼'); else this._say('quiet', '', '');
      return;
    }
    if (p === 'approach') {
      const point = M.win > 1 ? (M.a === M.win - 1 && M.f === M.win - 1 ? '决胜场：谁赢谁拿下这一局' : M.a === M.win - 1 ? '赛点：钓手队再赢一场就拿下这一局' : M.f === M.win - 1 ? '赛点：鱼队再赢一场就拿下这一局' : '') : '', early = c.boss ? '这一场不分队，全场一起发「拉」' : '现在就能喊，先喊先攒劲', aid = M.edge ? `${M.edge > 0 ? '钓手队' : '鱼队'}落后 ${Math.abs(M.a - M.f)} 分，人机来帮忙` : '';
      if (D.x < 0.36) this._say('p1', this._line(c.boss ? 'bossFar' : 'far'), c.boss ? early : point || aid || early); else if (D.x < 0.74) this._say('p2', this._line(c.boss ? 'bossNear' : 'near'), c.boss ? early : aid || point || early); else this._say('p3', `盯上了 ${n} 号钩的红蚯蚓`, early);
    } else if (p === 'tease') {
      const own = c?.owner && s !== 'hush' && s !== 'stare' ? `${c.owner.name}，发「咬」上钩，发「跑」溜走` : ''; this._say(`t${D.steps.length}${s}`, this._pick(s, D.steps.length), own);
    } else if (p === 'leave') this._say('leave', this._line('leave'), '等它下次再来');
    else if (p === 'strike') { if (D.hit) this._say('hit', D.shot === 'float' ? '黑漂！' : '咬死了！', '', 'hot'); }
    else if (p === 'snap') this._say('snap', this._line(c?.boss ? 'bossSnap' : 'snap'), '', 'f');
    else if (this.key && !this.key.startsWith('n')) this._say('', '', '');
  }
  _pick(k, n) { return (this.line ??= {})[`${k}${n}`] ??= pick(SAY[k] ?? ['']); }

  // 喊口令的名字占着的地方：水里的名字和气泡绕开
  taken() { return ['a', 'f'].flatMap((s) => { const n = this.lanes[s].reduce((m, q, i) => (q && q.t < (q.gold ? 3 : 1.7) ? i + 1 : m), 0); return n ? [{ x: s === 'a' ? 48 : 296, y: this.top + 186, w: 196, h: n * 25 + 4 }] : []; }); }

  // 画在特效画布上的部分：喊口令的名字
  draw(ctx) {
    if (!this.was['on-vs']) { this.lanes.a.length = this.lanes.f.length = 0; return; }
    ctx.save(); ctx.lineJoin = 'round'; ctx.lineWidth = 4; ctx.textBaseline = 'middle'; ctx.strokeStyle = 'rgba(3,16,20,.62)';
    for (const side of ['a', 'f']) this.lanes[side].forEach((q, i) => {
      const life = q?.gold ? 3 : 1.7; if (!q || q.t > life) return;
      const k = clamp(q.t / 0.28, 0, 1), d = 26 * (1 - k) ** 3, x = side === 'a' ? 56 - d : 484 + d, y = this.top + 200 + i * 25; ctx.font = `${q.gold ? 800 : 700} ${q.gold ? 19 : 17}px ${FONT}`; ctx.globalAlpha = Math.min(1, q.t * 9) * clamp((life - q.t) * 2.6, 0, 1); ctx.textAlign = side === 'a' ? 'left' : 'right';
      ctx.strokeText(q.text, x, y); ctx.fillStyle = q.gold ? '#ffe45c' : side === 'a' ? '#ffd38a' : '#9ff3e6'; ctx.fillText(q.text, x, y);
    });
    ctx.restore();
  }

  dispose() { this.el.video.pause(); this.el.video.removeAttribute('src'); }
}
