/**
 * 抖音直播弹幕/礼物 WebSocket 桥接适配器
 * - 默认 mock 模式（零外网连接，完全离线安全）
 * - 支持主动配置 ws:// 网关地址切换 live 模式：指数退避自动重连 + 心跳 + 礼物去重 + 弹幕限流队列
 * - 消息格式的识别在 gateway/live-events.js（网关和页面共用），这里统一交给 window.DouyinAdapter
 *   ({ ready, onShout, onComment, onGift, onLike, onEnter, onFollow, onShare, onStats })
 * - onShout：搏鱼时喊的「拉」「冲」走快车道，返回 true 就不进评论队列；人再多也不漏算、不延迟
 */
import { normalizeMessage } from './gateway/live-events.js?v=35';

export class DouyinBridge {
  constructor(adapter, onStatus = () => {}, { production = false } = {}) {
    this.adapter = adapter;
    this.onStatus = onStatus;
    // 正式开播时绝不回落到 mock，否则假观众会混进真实直播间
    this.idleMode = production ? 'idle' : 'mock';
    this.mode = this.idleMode; // 'mock' | 'idle' | 'live'
    this.wsUrl = '';
    this.ws = null;
    this.reconnectDelay = 1500;
    this.maxReconnectDelay = 20000;
    this.reconnectTimer = null;
    this.heartbeatTimer = null;

    // 网关给每个礼物编了号：重连时报上收到的最后一个，断线期间的礼物会补发过来
    this.gotGift = 0;  // 收到的最后一个
    this.lastGift = 0; // 已经播出的最后一个，由页面存盘；刷新后从这里接着要
    // 礼物消息 ID 去重（TTL 30 秒）
    this.seenIds = new Map();
    // 限流队列：评论再多也不会卡住画面；礼物单独排队，永不丢弃
    this.queue = [];
    this.giftQueue = [];
    this.likes = new Map(); // 点赞按人合并
    this.enters = [];       // 进直播间的人：只留最新几位
    this.drainTimer = setInterval(() => this._drainQueue(), 120);
  }

  resumeFrom(n) { this.gotGift = this.lastGift = Number(n) || 0; }

  connect(url) {
    const trimmed = String(url || '').trim();
    if (!trimmed.startsWith('ws://') && !trimmed.startsWith('wss://')) {
      this.onStatus({ mode: this.mode, state: 'invalid', text: '请输入 ws:// 或 wss:// 网关地址' });
      return false;
    }
    this.disconnect(false);
    this.mode = 'live';
    this.wsUrl = trimmed;
    this.reconnectDelay = 1500;
    this._openSocket();
    return true;
  }

  disconnect(notify = true) {
    this.mode = this.idleMode;
    clearTimeout(this.reconnectTimer);
    clearInterval(this.heartbeatTimer);
    this.reconnectTimer = null;
    this.heartbeatTimer = null;
    if (this.ws) {
      try {
        this.ws.onclose = null;
        this.ws.onerror = null;
        this.ws.close();
      } catch { /* ignore */ }
      this.ws = null;
    }
    if (notify) this.onStatus({ mode: this.mode, state: this.mode, text: this.mode === 'mock' ? 'Mock 模拟中（本地零外网）' : '未连接弹幕网关' });
  }

  _openSocket() {
    if (this.mode !== 'live' || !this.wsUrl) return;
    this.onStatus({ mode: 'live', state: 'connecting', text: '正在连接弹幕网关…' });
    try {
      const u = new URL(this.wsUrl); if (this.gotGift) u.searchParams.set('since', String(this.gotGift));
      const ws = new WebSocket(u.href);
      this.ws = ws;
      ws.onopen = () => {
        this.reconnectDelay = 1500;
        this.onStatus({ mode: 'live', state: 'connected', text: '已连接实盘弹幕网关' });
        clearInterval(this.heartbeatTimer);
        this.heartbeatTimer = setInterval(() => {
          if (ws.readyState === WebSocket.OPEN) {
            try { ws.send(JSON.stringify({ type: 'ping', ts: Date.now() })); } catch { /* ignore */ }
          }
        }, 15000);
      };
      ws.onmessage = (ev) => this._handleRawMessage(ev.data);
      ws.onerror = () => {
        this.onStatus({ mode: 'live', state: 'error', text: '网关连接异常，准备重连…' });
      };
      ws.onclose = () => {
        clearInterval(this.heartbeatTimer);
        if (this.mode !== 'live') return;
        const wait = this.reconnectDelay;
        this.reconnectDelay = Math.min(this.maxReconnectDelay, Math.round(this.reconnectDelay * 1.6));
        this.onStatus({ mode: 'live', state: 'reconnecting', text: `${(wait / 1000).toFixed(1)}s 后自动重连…` });
        this.reconnectTimer = setTimeout(() => this._openSocket(), wait);
      };
    } catch {
      this.onStatus({ mode: 'live', state: 'error', text: 'WebSocket 初始化失败' });
    }
  }

  _isDuplicate(msgId) {
    if (!msgId) return false;
    const now = Date.now();
    if (this.seenIds.size > 400) {
      for (const [k, ts] of this.seenIds) {
        if (now - ts > 30000) this.seenIds.delete(k);
      }
    }
    if (this.seenIds.has(msgId)) return true;
    this.seenIds.set(msgId, now);
    return false;
  }

  _handleRawMessage(raw) {
    for (const e of normalizeMessage(raw)) {
      if (e.type === 'hello') { if (!this.gotGift) this.resumeFrom(e.n); continue; } // 第一次连上：以前的礼物不算，从现在开始
      if (e.type === 'gift' && e.n) { if (e.n <= this.gotGift) continue; this.gotGift = e.n; }
      if (e.id && this._isDuplicate(`${e.type}:${e.id}`)) continue;
      if (e.type === 'gift') this.giftQueue.push(e);
      else if (e.type === 'like') { const k = e.uid || e.nickname, o = this.likes.get(k); if (o) o.count += e.count; else if (this.likes.size < 500) this.likes.set(k, { ...e }); }
      else if (e.type === 'stats') this.adapter?.onStats?.(e);
      else if (e.type === 'enter') { this.enters.push(e); if (this.enters.length > 3) this.enters.shift(); }
      else if (e.type === 'comment' && this._shout(e)) continue;
      else { if (this.queue.length >= 60) this.queue.shift(); this.queue.push(e); }
    }
  }

  _shout(e) {
    const A = this.adapter; if (!A?.onShout || A.ready?.() === false) return false;
    try { return A.onShout(e) === true; } catch (err) { console.error('[弹幕] 处理失败', err); return false; }
  }

  _drainQueue() {
    const A = this.adapter;
    if (!A || A.ready?.() === false) return; // 鱼和模型还没加载完：消息先排着，礼物不会白送
    if (this.likes.size) { const all = [...this.likes.values()]; this.likes.clear(); A.onLike?.({ count: all.reduce((n, e) => n + e.count, 0), users: all }); }
    for (const e of [...this.giftQueue.splice(0, 3), ...this.queue.splice(0, 3)]) {
      if (e.n) this.lastGift = e.n;
      try { ({ comment: A.onComment, gift: A.onGift, follow: A.onFollow, share: A.onShare })[e.type]?.(e); } catch (err) { console.error('[弹幕] 处理失败', err); } // 一条消息出错不影响后面的
    }
    if (!this.queue.length && this.enters.length) A.onEnter?.(this.enters.shift());
  }

  dispose() {
    this.disconnect(false);
    clearInterval(this.drainTimer);
    this.seenIds.clear();
    this.queue.length = 0;
    this.giftQueue.length = 0;
    this.likes.clear();
    this.enters.length = 0;
  }
}
