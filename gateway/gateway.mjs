#!/usr/bin/env node
/**
 * 弹幕网关：把抖音直播间的评论、礼物、点赞转发给游戏画面。零依赖，只需要 Node.js 18 以上（用 --upstream 时要 22 以上）。
 *   node gateway.mjs                         启动；控制面板 http://127.0.0.1:9001/ ，游戏连 ws://127.0.0.1:9001/douyin
 *   node gateway.mjs --upstream ws://127.0.0.1:8888   再从本机另一个弹幕程序接消息
 * 官方推送：把 config.example.json 复制成 config.json 并填好密钥，抖音服务器把消息 POST 到 /push
 */
import http from 'node:http';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { normalizeMessage, setBlockWords, isSafeText } from './live-events.js';

const DIR = path.dirname(fileURLToPath(import.meta.url));
const arg = (k) => { const i = process.argv.indexOf(`--${k}`); return i > 0 ? process.argv[i + 1] : undefined; };
const readJson = (f) => { try { return JSON.parse(fs.readFileSync(path.join(DIR, f), 'utf8')); } catch (e) { if (e.code !== 'ENOENT') { console.error(`[配置] ${f} 读不了：${e.message}`); process.exit(2); } return {}; } };
const cfg = { host: '127.0.0.1', port: 9001, path: '/douyin', officialSecret: '', wsKey: '', upstream: '', ...readJson('config.json') };
cfg.port = Number(arg('port') ?? cfg.port); cfg.host = arg('host') ?? cfg.host; cfg.upstream = arg('upstream') ?? cfg.upstream; cfg.officialSecret = process.env.DOUYIN_PUSH_SECRET || cfg.officialSecret; cfg.wsKey = process.env.GATEWAY_WS_KEY || cfg.wsKey;
const wsPath = cfg.path + (cfg.wsKey ? `?key=${encodeURIComponent(cfg.wsKey)}` : '');
try { setBlockWords(fs.readFileSync(path.join(DIR, 'blocklist.txt'), 'utf8').split(/\r?\n/).filter((l) => l && !l.startsWith('#'))); } catch { /* 没有屏蔽词文件就只用内置规则 */ }

const stat = { startedAt: Date.now(), clients: 0, comment: 0, gift: 0, like: 0, enter: 0, follow: 0, share: 0, stats: 0, duplicate: 0, rejected: 0, lastAt: 0, upstream: cfg.upstream ? '连接中' : '未启用', recent: [] };
const log = (...a) => console.log(new Date().toLocaleTimeString('zh-CN', { hour12: false }), ...a);

// ---------- 消息进出 ----------
const seen = new Map();
function isDuplicate(id) {
  if (!id) return false;
  const now = Date.now();
  if (seen.size > 20000) for (const [k, t] of seen) { if (now - t > 600000 || seen.size > 15000) seen.delete(k); else break; }
  if (seen.has(id)) return true;
  seen.set(id, now); return false;
}
// 礼物是观众花钱送的：最近 10 分钟的都留着，画面刷新或断线重连以后，把它没收到的补发过去
const KEEP = 600000, kept = []; let giftNo = Date.now() * 1000; // 编号只增不减，网关重启后也比以前的大
let likePool = new Map(); // 点赞量大：每半秒按人合并一次
function accept(events, from) {
  let n = 0;
  for (const e of events) {
    if (e.type === 'hello') continue; // 上游如果也是网关，它的问候不用往下传
    if (e.id && isDuplicate(`${e.type}:${e.id}`)) { stat.duplicate++; continue; }
    stat[e.type] = (stat[e.type] ?? 0) + (e.type === 'like' ? e.count : 1); stat.lastAt = Date.now(); n++;
    if (e.type === 'comment' && !isSafeText(e.content)) e.hide = true; // 口令照样生效，但不上屏
    if (e.nickname && !isSafeText(e.nickname)) { e.uid ||= e.nickname; e.nickname = ''; } // 昵称违规：画面上显示「钓友」，仍按编号认人
    if (e.type === 'like') { const k = e.uid || e.nickname, o = likePool.get(k); if (o) o.count += e.count; else likePool.set(k, { ...e }); continue; }
    if (e.type !== 'stats' && e.type !== 'enter') { stat.recent.unshift({ at: Date.now(), from, type: e.type, nickname: e.nickname, text: e.content ?? (e.giftName ? `${e.giftName} ×${e.count}` : '') }); stat.recent.length = Math.min(stat.recent.length, 30); }
    if (e.type === 'gift') { e.n = ++giftNo; kept.push({ e, at: Date.now() }); while (kept.length > 500 || Date.now() - kept[0].at > KEEP) kept.shift(); }
    broadcast(e);
  }
  return n;
}
setInterval(() => { if (likePool.size) { const p = likePool; likePool = new Map(); for (const e of p.values()) broadcast(e); } }, 500).unref();

// ---------- WebSocket 服务端（只实现网页需要的部分） ----------
const clients = new Set();
function frame(op, data) {
  const b = Buffer.isBuffer(data) ? data : Buffer.from(data), n = b.length;
  const h = n < 126 ? Buffer.from([0x80 | op, n]) : n < 65536 ? Buffer.from([0x80 | op, 126, n >> 8, n & 255]) : (() => { const q = Buffer.alloc(10); q[0] = 0x80 | op; q[1] = 127; q.writeBigUInt64BE(BigInt(n), 2); return q; })();
  return Buffer.concat([h, b]);
}
function broadcast(e) {
  const f = frame(1, JSON.stringify(e));
  for (const s of clients) { if (s.writableLength > 4e6) { s.destroy(); continue; } s.write(f); }
}
const sameText = (a, b) => { const x = Buffer.from(String(a)), y = Buffer.from(String(b)); return x.length === y.length && crypto.timingSafeEqual(x, y); };
// 连接是不是从本机来的：Host 头可以伪造，不能只看它；经过转发的也不算本机
const isNear = (remote, h) => /^(127\.|::1$|::ffff:127\.)/.test(remote ?? '') && !h['x-forwarded-for'] && !h['x-real-ip'] && !h.forwarded && !h.via;
const LOCAL = /^https?:\/\/(localhost|127\.0\.0\.1|\[::1\]|absolute)(:\d+)?$/; // absolute = 直播软件「本地文件」方式打开网页时的来源名
function upgrade(req, sock) {
  const [url, query] = req.url.split('?'), key = req.headers['sec-websocket-key'], origin = req.headers.origin;
  const pass = cfg.wsKey ? sameText(new URLSearchParams(query).get('key') ?? '', cfg.wsKey) : isNear(req.socket.remoteAddress, req.headers); // 设了钥匙就必须带；没设就只收本机的，外面的人读不到观众昵称
  if (url !== cfg.path || !key || !pass || !(!origin || LOCAL.test(origin) || (cfg.allowOrigins || []).includes(origin))) { stat.rejected++; sock.end('HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n'); return; }
  sock.write(`HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ${crypto.createHash('sha1').update(`${key}258EAFA5-E914-47DA-95CA-C5AB0DC85B11`).digest('base64')}\r\n\r\n`);
  sock.setNoDelay(true); sock.alive = true; clients.add(sock); stat.clients = clients.size; log(`[画面] 已连接（共 ${clients.size} 个）`);
  const since = Number(new URLSearchParams(query).get('since')) || 0, miss = since ? kept.filter((k) => k.e.n > since && Date.now() - k.at < KEEP) : [];
  for (const k of miss) sock.write(frame(1, JSON.stringify(k.e)));
  sock.write(frame(1, JSON.stringify({ type: 'hello', n: giftNo }))); if (miss.length) log(`[画面] 补发断线期间的礼物 ${miss.length} 个`);
  let buf = Buffer.alloc(0);
  const bye = () => { if (clients.delete(sock)) { stat.clients = clients.size; log(`[画面] 已断开（剩 ${clients.size} 个）`); } };
  sock.on('close', bye); sock.on('error', bye);
  sock.on('data', (d) => {
    sock.alive = true; buf = Buffer.concat([buf, d]); if (buf.length > 1 << 20) { sock.destroy(); return; }
    while (buf.length >= 2) {
      const op = buf[0] & 15; let n = buf[1] & 127, o = 2; const masked = buf[1] & 128;
      if (n === 126) { if (buf.length < 4) return; n = buf.readUInt16BE(2); o = 4; } else if (n === 127) { if (buf.length < 10) return; n = Number(buf.readBigUInt64BE(2)); o = 10; }
      if (!masked || n > 1 << 20) { sock.destroy(); return; }
      if (buf.length < o + 4 + n) return;
      const mask = buf.subarray(o, o + 4), body = Buffer.from(buf.subarray(o + 4, o + 4 + n)); for (let i = 0; i < n; i++) body[i] ^= mask[i & 3];
      buf = buf.subarray(o + 4 + n);
      if (op === 8) { sock.end(frame(8, body.subarray(0, 2))); return; }
      if (op === 9) sock.write(frame(10, body));
      if (op === 1 && body.length < 200 && body.includes('"ping"')) sock.write(frame(1, '{"type":"pong"}'));
    }
  });
}
setInterval(() => { for (const s of clients) { if (!s.alive) { s.destroy(); continue; } s.alive = false; s.write(frame(9, '')); } }, 30000).unref();

// ---------- 官方推送的签名校验：头部按名字排序拼接 + 请求体 + 密钥，MD5 后 Base64 ----------
export function pushSignature(headers, body, secret) {
  const keys = ['x-msg-type', 'x-nonce-str', 'x-roomid', 'x-timestamp'];
  return crypto.createHash('md5').update(keys.map((k) => `${k}=${headers[k] ?? ''}`).join('&') + body + secret, 'utf8').digest('base64');
}
// 控制面板、模拟消息、游戏页面只给本机用
export function isLocalRequest(remote, headers) {
  return isNear(remote, headers) && /^(127\.0\.0\.1|localhost|\[::1\])(:\d+)?$/.test(headers.host ?? '') && (!headers.origin || LOCAL.test(headers.origin));
}
const cleanName = (s) => s.replace(/\s+/g, ' ').replace(/^[@＠]\s*/, '').replace(/\s*[:：]$/, '').trim(); // 从评论里抄来的昵称，常带着 @ 和冒号
const readBody = (req, max) => new Promise((ok, no) => { const c = []; let n = 0; req.on('data', (d) => { n += d.length; if (n > max) { no(new Error('too large')); req.destroy(); } else c.push(d); }); req.on('end', () => ok(Buffer.concat(c).toString('utf8'))); req.on('error', no); });
const send = (res, code, body, type = 'application/json; charset=utf-8') => { res.writeHead(code, { 'Content-Type': type, 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' }); res.end(typeof body === 'string' || Buffer.isBuffer(body) ? body : JSON.stringify(body)); };

// ---------- 游戏页面（只读，只给本机；网关目录里只放行网页要用的那一个文件，配置和密钥不外露） ----------
const ROOT = path.resolve(DIR, '..'), OPEN = new Set(['assets', 'models', 'vendor', 'world']);
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.glb': 'model/gltf-binary', '.bin': 'application/octet-stream', '.mp4': 'video/mp4', '.mp3': 'audio/mpeg', '.txt': 'text/plain; charset=utf-8', '.md': 'text/plain; charset=utf-8' };
function serveGame(req, res, url) {
  let rel; try { rel = decodeURIComponent(url.slice('/game/'.length)) || 'live.html'; } catch { return send(res, 400, { err: 'bad path' }); }
  const f = path.resolve(ROOT, rel), inside = path.relative(ROOT, f), parts = inside.split(path.sep), type = MIME[path.extname(f).toLowerCase()];
  const open = parts.length === 1 ? /\.(html|js|css)$/i.test(inside) : OPEN.has(parts[0]) || inside === path.join('gateway', 'live-events.js'); // 白名单：其余一律当作不存在
  if (!open || !type || parts.some((x) => x.startsWith('.'))) return send(res, 404, { err: 'not found' });
  fs.stat(f, (e, st) => {
    if (e || !st.isFile()) return send(res, 404, { err: 'not found' });
    const m = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range ?? ''), head = { 'Content-Type': type, 'Cache-Control': 'no-cache', 'Last-Modified': st.mtime.toUTCString(), 'Accept-Ranges': 'bytes', 'X-Content-Type-Options': 'nosniff' };
    if (!m && req.headers['if-modified-since'] === head['Last-Modified']) { res.writeHead(304, head); return res.end(); }
    let a = 0, b = st.size - 1;
    if (m && (m[1] || m[2])) { if (m[1]) { a = Number(m[1]); if (m[2]) b = Math.min(b, Number(m[2])); } else a = Math.max(0, st.size - Number(m[2])); if (a > b) { res.writeHead(416, { 'Content-Range': `bytes */${st.size}` }); return res.end(); } res.writeHead(206, { ...head, 'Content-Range': `bytes ${a}-${b}/${st.size}`, 'Content-Length': b - a + 1 }); } else res.writeHead(200, { ...head, 'Content-Length': st.size });
    if (req.method === 'HEAD' || !st.size) return res.end();
    const rs = fs.createReadStream(f, { start: a, end: b }); rs.on('error', () => res.destroy()); res.on('close', () => rs.destroy()); rs.pipe(res);
  });
}

// ---------- 养鱼簿：观众的鱼存一份在硬盘上，清了直播软件的缓存、换了电脑都还在（data/fish-book.json，只有昵称和编号） ----------
const BOOK = path.resolve(process.env.FISH_BOOK || path.join(DIR, 'data', 'fish-book.json')); let bookBusy = Promise.resolve();
const readBook = () => fs.promises.readFile(BOOK, 'utf8').then((t) => { JSON.parse(t); return t; }).catch(() => fs.promises.readFile(`${BOOK}.bak`, 'utf8').then((t) => { JSON.parse(t); return t; }).catch(() => 'null')); // 主文件坏了就用备份
// 主播代发过的观众，最近来的在前：控制面板用来一点就发
const hands = async () => { const L = JSON.parse(await readBook())?.all ?? []; return L.filter((r) => Array.isArray(r) && String(r[0]).startsWith('hand-')).sort((a, b) => b[8] - a[8]).slice(0, 200).map((r) => ({ name: r[0].slice(5), w: r[2], streak: r[6], seen: r[8], ate: r[10], total: r[12] })); };
async function writeBook(text) {
  const d = JSON.parse(text); if (d?.v !== 1 || !Array.isArray(d.all)) throw new Error('不是养鱼簿');
  await fs.promises.mkdir(path.dirname(BOOK), { recursive: true }); const old = await fs.promises.stat(`${BOOK}.bak`).catch(() => null);
  if (!old || Date.now() - old.mtimeMs > 12 * 3600e3) await fs.promises.copyFile(BOOK, `${BOOK}.bak`).catch(() => {}); // 每半天留一份备份
  await fs.promises.writeFile(`${BOOK}.tmp`, text); await fs.promises.rename(`${BOOK}.tmp`, BOOK); // 先写完再换名：写到一半断电也不会坏
}

const server = http.createServer(async (req, res) => {
  const url = req.url.split('?')[0];
  try {
    if (req.method === 'POST' && url === '/push') {
      const body = await readBody(req, 1 << 20);
      if (!cfg.officialSecret) { stat.rejected++; return send(res, 403, { err: '还没有配置推送密钥' }); }
      if (!sameText(req.headers['x-signature'] ?? '', pushSignature(req.headers, body, cfg.officialSecret))) { stat.rejected++; log('[官方推送] 签名不对，已拒收'); return send(res, 401, { err: 'bad signature' }); }
      accept(normalizeMessage(body, String(req.headers['x-msg-type'] ?? '')), '官方推送');
      return send(res, 200, { err_no: 0 });
    }
    if (!isLocalRequest(req.socket.remoteAddress, req.headers)) { stat.rejected++; return send(res, 403, { err: 'local only' }); } // 别的网站、别的电脑都不能往直播间塞假消息
    if (req.method === 'GET' && url === '/') return send(res, 200, fs.readFileSync(path.join(DIR, 'panel.html')), 'text/html; charset=utf-8');
    if ((req.method === 'GET' || req.method === 'HEAD') && url.startsWith('/game/')) return serveGame(req, res, url);
    if (req.method === 'GET' && url === '/status') return send(res, 200, { ...stat, uptimeSec: Math.round((Date.now() - stat.startedAt) / 1000), official: Boolean(cfg.officialSecret), ws: wsPath });
    if (url === '/book' && req.method === 'GET') return send(res, 200, await readBook());
    if (url === '/days' && req.method === 'GET') return send(res, 200, JSON.parse(await readBook())?.days ?? []); // 控制面板用：每天来了多少人、留了多久
    if (url === '/book' && req.method === 'PUT') {
      if (!String(req.headers['content-type']).startsWith('application/json')) return send(res, 415, { err: 'json only' });
      const t = await readBody(req, 4 << 20), job = bookBusy.then(() => writeBook(t)); bookBusy = job.catch(() => {}); await job; return send(res, 200, { ok: true });
    }
    if (url === '/hands' && req.method === 'GET') return send(res, 200, await hands());
    if (req.method === 'POST' && url === '/relay') { // 主播替真实观众发：只收评论和礼物，编号按昵称定，同一个昵称永远是同一条鱼
      if (!String(req.headers['content-type']).startsWith('application/json')) return send(res, 415, { err: 'json only' });
      const L = normalizeMessage(await readBody(req, 1 << 16)).filter((e) => e.type === 'comment' || e.type === 'gift').map((e) => { const nickname = cleanName(e.nickname); return { ...e, nickname, uid: `hand-${nickname}` }; });
      if (!L.length || L.some((e) => !e.nickname || (e.type === 'comment' && !e.content))) return send(res, 400, { err: '要有昵称和内容' });
      return send(res, 200, { accepted: accept(L, '代发'), clients: clients.size });
    }
    if (req.method === 'POST' && url === '/sim') {
      if (!String(req.headers['content-type']).startsWith('application/json')) return send(res, 415, { err: 'json only' });
      const n = accept(normalizeMessage(await readBody(req, 1 << 18)), '模拟'); return send(res, 200, { accepted: n, clients: clients.size });
    }
    send(res, 404, { err: 'not found' });
  } catch (e) { send(res, 400, { err: String(e.message) }); }
});
server.on('upgrade', (req, sock) => { sock.on('error', () => {}); upgrade(req, sock); });
server.on('error', (e) => { console.error(e.code === 'EADDRINUSE' ? `端口 ${cfg.port} 已被占用：网关可能已经在运行，或换一个端口 --port 9002` : e.message); process.exit(e.code === 'EADDRINUSE' ? 2 : 1); }); // 退出码 2 = 要人来处理，启动脚本不会反复重启

// ---------- 从本机另一个弹幕程序接消息（断线自动重连） ----------
let delay = 1500;
function connectUpstream() {
  if (typeof WebSocket === 'undefined') { stat.upstream = '需要 Node.js 22 以上'; log(`[上游] ${stat.upstream}`); return; }
  const ws = new WebSocket(cfg.upstream);
  ws.onopen = () => { delay = 1500; stat.upstream = '已连接'; log(`[上游] 已连接 ${cfg.upstream}`); };
  ws.onmessage = (ev) => { if (typeof ev.data === 'string') accept(normalizeMessage(ev.data), '上游'); };
  let done = false; // 对方还没启动时只报 error、不报 close，两种都要接着重试
  ws.onclose = ws.onerror = () => { if (done) return; done = true; try { ws.close(); } catch { /* 已经断了 */ } stat.upstream = '断开，正在重连'; setTimeout(connectUpstream, delay); delay = Math.min(10000, delay * 1.5); };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  server.listen(cfg.port, cfg.host, () => {
    log(`弹幕网关已启动`); console.log(`  控制面板（可模拟评论和礼物）：http://127.0.0.1:${cfg.port}/`); console.log(`  直播画面（填进直播软件的浏览器源）：http://127.0.0.1:${cfg.port}/game/live.html?live=1&ws=ws://127.0.0.1:${cfg.port}${wsPath}&win=5`);
    console.log(`  官方推送 /push：${cfg.officialSecret ? '已配置密钥' : '未配置（见 README.md）'}`); if (cfg.upstream) connectUpstream();
  });
}
