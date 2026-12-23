/**
 * 大家一起养的水草（不碰画面，浏览器和 node 都能跑，测试见 gateway/test.mjs）
 * - 观众发「施肥」，撒一把蚯蚓粪，水草长高一截；免费，每人隔一会儿能撒一把
 * - 撒够数就长满、开花，出过力的人鱼都长一点，然后接着养下一茬
 * - 一茬要多少把，按最近有多少人在说话来定：人少也养得成，人多不会一眨眼就满
 */
export const SOIL_WAIT = 25, BLOOM = 24; // 每人隔多少秒能再撒一把；开花开多少秒
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const goalFor = (here) => Math.round(clamp(8 + (Number(here) || 0) * 3, 10, 60));
// 只认整句都在说施肥的；「施肥怎么弄」「蚯蚓粪多少钱」不算，那是问货
const WORD = /^(?:(?:我(?:要|来|也)?|来|快|给(?:它|水草|草|海草))?(?:(?:施肥|撒肥|上肥|追肥|浇肥|加肥){1,8}|种(?:水|海)?草|养(?:水|海)?草|[撒施加](?:一?[把点]|点儿)?(?:蚯蚓)?[粪肥]|蚯蚓粪))[了吧呀啊呗!~。.…\s]*$/;
export const isSoil = (text) => WORD.test(String(text).normalize('NFKC').trim());

export class Garden {
  constructor() { this.t = 0; this.no = 1; this.goal = goalFor(0); this.left = 0; this.due = null; this._open(); this.last = new Map(); }
  _open() { this.n = 0; this.sim = 0; this.who = new Map(); }
  get k() { return this.left > 0 || this.due ? 1 : clamp(this.n / this.goal, 0, 1); } // 画面上长到几成；开着花就一直是满的
  get blooming() { return this.left > 0; }
  // 撒一把。返回 { ok, wait } 或 { ok, n, goal, full }。正开着花时撒的，算给下一茬
  pour(key, name, here = 0) {
    const wait = Math.ceil(SOIL_WAIT - (this.t - (this.last.get(key) ?? -1e9))); if (wait > 0) return { ok: false, wait };
    this.last.delete(key); this.last.set(key, this.t); while (this.last.size > 2000) this.last.delete(this.last.keys().next().value);
    const w = this.who.get(key) ?? { name, n: 0 }; w.name = name; w.n++; this.who.set(key, w); this.n++; if (key.startsWith('sim-')) this.sim++;
    const r = { ok: true, n: this.n, goal: this.goal, full: false }; if (this.n < this.goal || this.due || this.left > 0) return r;
    this.due = { no: this.no, who: this.who }; this.no++; this.goal = goalFor(here); this._open(); r.full = true; return r;
  }
  bloom() { const d = this.due; if (!d) return null; this.due = null; this.left = BLOOM; return d; } // 画面空下来了，开花
  tick(dt) { this.t += dt; if (this.left > 0 && (this.left -= dt) <= 0) { this.left = 0; return true; } return false; } // 花谢了，返回 true
  // 彩排用的模拟观众不存
  save() { const real = [...this.who].filter(([k]) => !k.startsWith('sim-')); return { no: this.no, n: this.n - this.sim, goal: this.goal, who: real.slice(-300).map(([k, w]) => [k, w.name, w.n]) }; }
  load(d) {
    if (!d || typeof d !== 'object') return; const int = (v, a, b, or) => (Number.isFinite(v) ? Math.round(clamp(v, a, b)) : or);
    this.no = int(d.no, 1, 1e6, 1); this.goal = int(d.goal, 10, 60, goalFor(0)); this._open(); this.n = int(d.n, 0, this.goal - 1, 0);
    for (const x of Array.isArray(d.who) ? d.who.slice(0, 300) : []) if (Array.isArray(x) && typeof x[0] === 'string' && typeof x[1] === 'string') this.who.set(x[0], { name: x[1], n: int(x[2], 1, 999, 1) });
  }
}
