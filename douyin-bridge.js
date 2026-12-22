/**
 * 抖音直播弹幕/礼物 WebSocket 桥接适配器
 * - 默认 mock 模式（零外网连接，完全离线安全）
 * - 支持主动配置 ws:// 网关地址切换 live 模式：指数退避自动重连 + 心跳 + 礼物去重 + 弹幕限流队列
 * - 标准化输出至 window.DouyinAdapter ({ onComment, onLike, onGift })
 */
const GIFT_NAME_MAP = {
  '小红花': 'flower',
  '小心心': 'flower',
  '棒棒糖': 'lollipop',
  '啤酒': 'lollipop',
  '墨镜': 'sunglasses',
  '跑车': 'sunglasses',
  '小龙虾': 'crayfish'
};

// 未登记的礼物按钻石价值归档，避免大额礼物被当成最低档
function mapGift(m) {
  if (m.giftType) return m.giftType;
  if (GIFT_NAME_MAP[m.giftName]) return GIFT_NAME_MAP[m.giftName];
  const diamonds = Number(m.diamondCount) || 0;
  return diamonds >= 50 ? 'sunglasses' : diamonds >= 9 ? 'lollipop' : 'flower';
}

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

    // 礼物消息 ID 去重（TTL 30 秒）
    this.seenIds = new Map();
    // 弹幕/礼物限流队列（防止高并发刷屏卡顿 WebGL）
    this.queue = [];
    this.giftQueue = []; // 付费礼物独立队列：永不因刷屏被丢弃
    this.pendingLikes = 0; // 点赞合并计数，不占弹幕队列
    this.drainTimer = setInterval(() => this._drainQueue(), 120);
  }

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
      const ws = new WebSocket(this.wsUrl);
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
    let msg;
    try { msg = typeof raw === 'string' ? JSON.parse(raw) : raw; } catch { return; }
    if (!msg || typeof msg !== 'object') return;
    if (msg.type === 'pong') return;
    if (this._isDuplicate(msg.msgId || msg.id)) return;
    if (msg.type === 'gift') { this.giftQueue.push(msg); return; }
    if (msg.type === 'like') { this.pendingLikes += Math.max(1, Number(msg.count) || 1); return; }
    if (this.queue.length >= 60) this.queue.shift();
    this.queue.push(msg);
  }

  _drainQueue() {
    if (!this.adapter) return;
    if (this.pendingLikes > 0) {
      const count = this.pendingLikes;
      this.pendingLikes = 0;
      this.adapter.onLike?.({ count });
    }
    const batch = [...this.giftQueue.splice(0, 3), ...this.queue.splice(0, 3)];
    for (const m of batch) {
      const nickname = String(m.nickname || m.user || '抖音钓友').slice(0, 10);
      if (m.type === 'comment' || m.type === 'chat') {
        const content = String(m.content || m.text || '').slice(0, 24);
        if (content) this.adapter.onComment?.({ nickname, content });
      } else if (m.type === 'gift') {
        const count = Math.max(1, Math.floor(Number(m.count) || 1));
        const hookIdx = Number.isInteger(m.hookIdx) ? m.hookIdx : undefined;
        this.adapter.onGift?.({ nickname, giftType: mapGift(m), hookIdx, count });
      }
    }
  }

  dispose() {
    this.disconnect(false);
    clearInterval(this.drainTimer);
    this.seenIds.clear();
    this.queue.length = 0;
    this.giftQueue.length = 0;
  }
}
