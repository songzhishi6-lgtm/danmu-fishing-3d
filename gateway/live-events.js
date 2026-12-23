/**
 * 直播消息统一格式（网关和游戏页面共用这一份）
 * 能认三种来源，统一成：
 *   { type: 'comment', id, uid, nickname, content }     hide: true = 口令照样生效，但文字不上屏（网关按屏蔽词打的标记）
 *   { type: 'gift',    id, uid, nickname, giftName, giftType, count, diamonds }   diamonds = 单个礼物的抖币
 *   { type: 'like',    id, uid, nickname, count }
 *   { type: 'enter' | 'follow' | 'share', id, uid, nickname }
 *   { type: 'stats',   online, total }
 *   { type: 'hello',   n }        网关和画面刚连上时的问候；n = 目前最后一个礼物的编号，礼物消息里也带 n，断线重连后按它补发
 */
const GIFT_NAME_MAP = { 小红花: 'flower', 小心心: 'flower', 玫瑰: 'flower', 棒棒糖: 'lollipop', 啤酒: 'lollipop', 墨镜: 'sunglasses', 跑车: 'sunglasses', 小龙虾: 'crayfish' };
const GIFT_TYPES = ['dough', 'flower', 'lollipop', 'sunglasses', 'crayfish'];

// 没登记名字的礼物按抖币价值归档，大额礼物不会被当成最低档
export function giftTypeOf(name, diamonds, given) {
  if (GIFT_TYPES.includes(given)) return given;
  if (GIFT_NAME_MAP[name]) return GIFT_NAME_MAP[name];
  return diamonds >= 50 ? 'sunglasses' : diamonds >= 9 ? 'lollipop' : 'flower';
}

const int = (v, d = 0) => { const n = Math.floor(Number(v)); return Number.isFinite(n) ? n : d; };
const str = (v, n) => String(v ?? '').replace(/[\u0000-\u001f\u007f\u200b-\u200f\u202a-\u202e\u2060-\u206f\ufeff]/g, '').trim().slice(0, n);
const pick = (o, ...keys) => { for (const k of keys) if (o[k] !== undefined && o[k] !== null && o[k] !== '') return o[k]; return undefined; };

// 消息编号常常是 19 位整数，直接解析会丢精度、把两条不同的消息当成同一条；先把这类数字变成文字
export function parseJson(text) {
  try { return JSON.parse(String(text).replace(/"(?:[^"\\]|\\.)*"|(?<![\d.])-?\d{16,}(?![\d.eE])/g, (m) => (m[0] === '"' ? m : `"${m}"`))); } catch { return null; }
}

const make = (type, o, extra) => ({ type, id: str(pick(o, 'msgId', 'msg_id', 'MsgId', 'id'), 64), uid: '', nickname: '', ...extra });

// 自己的简单格式：{ type:'comment', nickname, content }、{ type:'gift', nickname, giftName, count, diamondCount } …
function fromOwn(m) {
  const who = { uid: str(pick(m, 'uid', 'userId', 'openid'), 80), nickname: str(pick(m, 'nickname', 'user', 'name'), 16) };
  switch (m.type) {
    case 'comment': case 'chat': return [make('comment', m, { ...who, content: str(pick(m, 'content', 'text'), 60), ...(m.hide === true ? { hide: true } : {}) })];
    case 'gift': {
      const giftName = str(pick(m, 'giftName', 'gift'), 20), diamonds = int(pick(m, 'diamondCount', 'diamonds'));
      return [make('gift', m, { ...who, giftName, diamonds, giftType: giftTypeOf(giftName, diamonds, m.giftType), count: Math.max(1, int(m.count, 1)), ...(Number.isInteger(m.hookIdx) ? { hookIdx: m.hookIdx } : {}), ...(int(m.n) > 0 ? { n: int(m.n) } : {}) })];
    }
    case 'like': return [make('like', m, { ...who, count: Math.max(1, int(m.count, 1)) })];
    case 'enter': case 'follow': case 'share': return [make(m.type, m, who)];
    case 'stats': return [{ type: 'stats', online: int(m.online), total: int(m.total) }];
    case 'hello': return [{ type: 'hello', n: int(m.n) }];
    default: return [];
  }
}

// 抖音开放平台「直播小玩法」推送格式：msg_id、sec_openid、nickname + content / sec_gift_id… / like_num
function fromOfficial(m, msgType) {
  const who = { uid: str(m.sec_openid, 80), nickname: str(m.nickname, 16) };
  if (msgType === 'live_comment' || (m.content !== undefined && !msgType)) return [make('comment', m, { ...who, content: str(m.content, 60) })];
  if (msgType === 'live_gift' || m.sec_gift_id !== undefined) {
    const count = Math.max(1, int(m.gift_num, 1)), diamonds = Math.round(int(m.gift_value) / 10 / count); // gift_value 是这一次的总价，单位分；1 抖币 = 10 分
    return [make('gift', m, { ...who, giftName: str(m.gift_name, 20), diamonds, giftType: giftTypeOf(str(m.gift_name, 20), diamonds, m.giftType), count })];
  }
  if (msgType === 'live_like' || m.like_num !== undefined) return [make('like', m, { ...who, count: Math.max(1, int(m.like_num, 1)) })];
  return [];
}

// 本机采集类程序常见的格式：{ Type: 1..9, Data: "<json>" }
const PACK = { 1: 'comment', 2: 'like', 3: 'enter', 4: 'follow', 5: 'gift', 6: 'stats', 8: 'share' };
function fromPack(m) {
  const type = PACK[m.Type], d = typeof m.Data === 'string' ? parseJson(m.Data) : m.Data;
  if (!type || !d) return [];
  const u = d.User || {}, who = { uid: str(pick(u, 'SecUid', 'Id', 'DisplayId'), 80), nickname: str(u.Nickname, 16) };
  if (type === 'comment') return [make(type, d, { ...who, content: str(d.Content, 60) })];
  if (type === 'like') return [make(type, d, { ...who, count: Math.max(1, int(d.Count, 1)) })];
  if (type === 'stats') return [{ type, online: int(d.OnlineUserCount), total: int(d.TotalUserCount) }];
  if (type === 'gift') {
    const count = int(d.GiftCount), giftName = str(d.GiftName, 20), diamonds = int(d.DiamondCount);
    if (count < 1) return []; // 连击结束的汇总包，本次增量为 0，不能重复算
    const e = make(type, d, { ...who, giftName, diamonds, giftType: giftTypeOf(giftName, diamonds), count });
    e.id = [e.id, d.GroupId, d.RepeatCount].filter((x) => x !== undefined && x !== '').join('-'); // 连击的每一下都是新礼物
    return [e];
  }
  return [make(type, d, who)];
}

export function normalizeMessage(raw, msgType = '') {
  const m = typeof raw === 'string' ? parseJson(raw) : raw;
  if (!m || typeof m !== 'object') return [];
  if (Array.isArray(m)) return m.slice(0, 500).flatMap((x) => normalizeMessage(x, msgType));
  if (m.Type !== undefined && m.Data !== undefined) return fromPack(m);
  if (typeof m.msg_type === 'string' && (m.payload || m.data)) return normalizeMessage(m.payload || m.data, m.msg_type);
  if (typeof m.type === 'string') return fromOwn(m);
  return fromOfficial(m, msgType);
}

// 要画到直播画面上的文字：去掉联系方式和引流内容；整句有问题就不上屏（返回空），口令照常生效
const CONTACT = /微\s*信|薇\s*信|威\s*信|(^|[^a-z])(v\s*信|vx|wx|weixin|qq|tg|telegram)([^a-z]|$)|加\s*[我vV微薇]|扣\s*扣|[qQ]\s*群|电话|手机号|私聊|私信|二维码|https?:|www\.|\.(com|cn|net|top|vip)\b|\d(?:[\s\-._]*\d){6,}/i;
let blockWords = [];
export function setBlockWords(list) { blockWords = (list || []).map((w) => String(w).trim().toLowerCase()).filter(Boolean); }
export function isSafeText(t) { const s = String(t).toLowerCase(); return !CONTACT.test(s) && !blockWords.some((w) => s.includes(w)); }
export function screenText(t, max = 18) {
  const s = str(t, 80).replace(/\[[^\]\s]{1,6}\]/g, '').replace(/\s+/g, ' ').trim(); // [赞] [笑哭] 这类表情代码去掉
  if (!s || !isSafeText(s)) return '';
  const a = Array.from(s); return a.length > max ? `${a.slice(0, max - 1).join('')}…` : s;
}
export function screenName(n) { const s = str(n, 16); return s && isSafeText(s) ? Array.from(s).slice(0, 8).join('') : '钓友'; }
