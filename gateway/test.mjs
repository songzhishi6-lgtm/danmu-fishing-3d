// 自动测试：node --test test.mjs（会临时占用 9311 ~ 9315 端口）
import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { readFileSync, readdirSync, writeFileSync, mkdtempSync, rmSync } from 'node:fs';
import os from 'node:os';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { normalizeMessage as N, parseJson, screenText, screenName, isSafeText } from './live-events.js';
import { pushSignature, isLocalRequest } from './gateway.mjs';

const DIR = path.dirname(fileURLToPath(import.meta.url)), SECRET = 'test-secret', sleep = (t) => new Promise((r) => setTimeout(r, t));

test('自己的简单格式', () => {
  assert.deepEqual(N('{"type":"comment","msgId":"a1","nickname":"老王","content":" 3 "}'), [{ type: 'comment', id: 'a1', uid: '', nickname: '老王', content: '3' }]);
  const g = N({ type: 'gift', nickname: '老王', giftName: '小心心', count: 5 })[0]; assert.equal(g.giftType, 'flower'); assert.equal(g.count, 5);
  assert.equal(N({ type: 'gift', giftName: '没登记过的礼物', diamondCount: 99 })[0].giftType, 'sunglasses');
  assert.equal(N({ type: 'gift', giftName: '没登记过的礼物', diamondCount: 10 })[0].giftType, 'lollipop');
  assert.equal(N([{ type: 'enter', nickname: 'a' }, { type: 'follow', nickname: 'b' }]).length, 2);
});
test('官方推送格式', () => {
  const c = N('[{"msg_id":"m1","sec_openid":"o1","content":"锦鲤","avatar_url":"x","nickname":"阿强","timestamp":1}]', 'live_comment')[0];
  assert.deepEqual([c.type, c.uid, c.nickname, c.content], ['comment', 'o1', '阿强', '锦鲤']);
  const g = N('[{"msg_id":"m2","sec_openid":"o1","sec_gift_id":"zz","gift_num":3,"gift_value":1500,"nickname":"阿强"}]', 'live_gift')[0];
  assert.deepEqual([g.type, g.count, g.diamonds, g.giftType], ['gift', 3, 50, 'sunglasses']);
  assert.equal(N('[{"msg_id":"m3","sec_openid":"o1","like_num":"7","nickname":"阿强"}]', 'live_like')[0].count, 7);
});
test('本机采集类格式，19 位编号不丢精度', () => {
  const pack = (Type, d) => JSON.stringify({ Type, ProcessName: 'x', Data: d });
  const a = N(pack(1, '{"MsgId":7312345678901234561,"User":{"Nickname":"阿强","SecUid":"s1"},"Content":"1"}'))[0], b = N(pack(1, '{"MsgId":7312345678901234562,"User":{"Nickname":"阿强","SecUid":"s1"},"Content":"1"}'))[0];
  assert.equal(a.id, '7312345678901234561'); assert.notEqual(a.id, b.id); assert.equal(a.uid, 's1');
  const gift = (inc, rep) => N(pack(5, `{"MsgId":7312345678901234563,"User":{"Nickname":"阿强"},"GiftId":1,"GiftName":"小心心","GroupId":88,"GiftCount":${inc},"RepeatCount":${rep},"DiamondCount":1,"Combo":true}`));
  assert.equal(gift(1, 1)[0].count, 1); assert.notEqual(gift(1, 1)[0].id, gift(1, 2)[0].id); assert.equal(gift(0, 2).length, 0);
  assert.equal(N(pack(2, '{"MsgId":1,"User":{"Nickname":"a"},"Count":12,"Total":99}'))[0].count, 12);
  assert.deepEqual(N(pack(3, '{"MsgId":2,"User":{"Nickname":"a"}}')).map((e) => e.type), ['enter']); assert.deepEqual(N(pack(4, '{"MsgId":2,"User":{"Nickname":"a"}}')).map((e) => e.type), ['follow']);
  assert.deepEqual(N(pack(6, '{"OnlineUserCount":120,"TotalUserCount":900}')), [{ type: 'stats', online: 120, total: 900 }]);
});
test('坏消息不会让程序出错', () => { for (const x of ['', 'null', '1', '{', '[]', '{}', '{"Type":1,"Data":"{"}', '{"type":"unknown"}', '{"Type":5}', '[[[1]]]', undefined, null, 5]) assert.deepEqual(N(x), []); assert.equal(parseJson('{"a":"12345678901234567890","b":1.5,"c":12345678901234567890}').c, '12345678901234567890'); });
test('联系方式和引流内容不上屏', () => {
  for (const t of ['加我微信', '加v聊', 'vx 123', 'www.abc.com', '电话13800138000', '1 3 8 0 0 1 3 8 0 0 0', '看我主页 https://x', 'QQ群', '私信我']) assert.equal(screenText(t), '', t);
  for (const t of ['这鱼好大', '1', '锦鲤', '哈哈哈', '3斤！', 'wow nice', '520', '我想要vip鱼竿']) assert.notEqual(screenText(t), t === '我想要vip鱼竿' ? 'x' : '', t);
  assert.equal(screenText('好看[赞][赞]'), '好看'); assert.equal(Array.from(screenText('一'.repeat(40))).length, 18); assert.equal(screenName('加微信abc'), '钓友'); assert.equal(screenName('一二三四五六七八九十'), '一二三四五六七八'); assert.equal(isSafeText('用户9527'), true);
});
test('签名算法：固定样例结果不变（样例凭记忆写成，正式接入前请对照官方文档）', () => assert.equal(pushSignature({ 'x-nonce-str': '123456', 'x-timestamp': '456789', 'x-roomid': '268', 'x-msg-type': 'live_gift' }, 'abc123你好', '123abc'), 'PDcKhdlsrKEJif6uMKD2dw=='));

test('控制面板只认本机：伪造 Host、经过转发、别的电脑都不行', () => {
  const h = { host: '127.0.0.1:9001' };
  for (const a of ['127.0.0.1', '::1', '::ffff:127.0.0.1']) assert.equal(isLocalRequest(a, h), true, a);
  for (const a of ['192.168.1.9', '::ffff:10.0.0.2', '203.0.113.5', '', undefined, '1127.0.0.1', '2001:db8::1']) assert.equal(isLocalRequest(a, h), false, String(a));
  for (const x of [{ host: 'evil.example' }, {}, { ...h, 'x-forwarded-for': '1.2.3.4' }, { ...h, 'x-real-ip': '1.2.3.4' }, { ...h, forwarded: 'for=1.2.3.4' }, { ...h, origin: 'https://evil.example' }]) assert.equal(isLocalRequest('127.0.0.1', x), false, JSON.stringify(x));
});

const boot = (port, args = [], env = {}) => new Promise((ok) => { const p = spawn(process.execPath, [path.join(DIR, 'gateway.mjs'), '--port', String(port), ...args], { env: { ...process.env, ...env } }); p.stdout.on('data', (d) => { if (String(d).includes('已启动')) ok(p); }); p.stderr.on('data', (d) => process.stderr.write(d)); });
const req = (port, method, url, { headers = {}, body } = {}) => new Promise((ok, no) => { const r = http.request({ host: '127.0.0.1', port, method, path: url, headers }, (res) => { const c = []; res.on('data', (d) => c.push(d)); res.on('end', () => ok({ status: res.statusCode, headers: res.headers, body: Buffer.concat(c) })); }); r.on('error', no); r.end(body); });
const sim = (port, m, headers = {}) => req(port, 'POST', '/sim', { headers: { 'content-type': 'application/json', ...headers }, body: JSON.stringify(m) });
const listen = (port, bag, opt, query = '') => new Promise((ok, no) => { const w = new WebSocket(`ws://127.0.0.1:${port}/douyin${query}`, opt); w.onopen = () => ok(w); w.onerror = no; w.onmessage = (e) => { const m = N(e.data)[0] ?? JSON.parse(e.data); if (m.type === 'hello') w.hello = m.n; else bag.push(JSON.parse(e.data)); }; });

test('整条链路：上游 → 网关 → 画面', async (t) => {
  const up = await boot(9312), gw = await boot(9311, ['--upstream', 'ws://127.0.0.1:9312/douyin'], { DOUYIN_PUSH_SECRET: SECRET }); t.after(() => { gw.kill(); up.kill(); });
  const got = [], page = await listen(9311, got); await sleep(300);
  await t.test('模拟评论、去重', async () => { await sim(9311, { type: 'comment', msgId: 'x1', nickname: '甲', content: '你好' }); await sim(9311, { type: 'comment', msgId: 'x1', nickname: '甲', content: '你好' }); await sleep(120); assert.equal(got.filter((e) => e.type === 'comment').length, 1); });
  await t.test('敏感内容打标记，不影响口令', async () => { got.length = 0; await sim(9311, { type: 'comment', nickname: '甲', content: '加我微信' }); await sleep(100); assert.equal(got[0].hide, true); assert.equal(N(got[0])[0].hide, true); // 画面那边解析一遍以后，标记还在
    got.length = 0; await sim(9311, { type: 'comment', nickname: '专业刷单', content: '招兼职了' }); await sleep(100); assert.deepEqual([got[0].hide, got[0].nickname, got[0].uid], [true, '', '专业刷单']); }); // 屏蔽词表里的词，内容和昵称都管
  await t.test('点赞合并', async () => { got.length = 0; for (let i = 0; i < 20; i++) await sim(9311, { type: 'like', nickname: '乙', count: 3 }); await sleep(1200); assert.equal(got.reduce((a, e) => a + e.count, 0), 60); assert.ok(got.length <= 3); });
  await t.test('上游消息能过来', async () => { got.length = 0; await sim(9312, { type: 'gift', msgId: 'u1', nickname: '丙', giftName: '棒棒糖', count: 2 }); await sleep(200); assert.deepEqual([got[0].nickname, got[0].giftType, got[0].count], ['丙', 'lollipop', 2]); });
  await t.test('官方推送：签名对才收', async () => {
    got.length = 0; const body = '[{"msg_id":"p1","sec_openid":"o9","content":"草鱼","nickname":"丁"}]', h = { 'x-nonce-str': 'n', 'x-timestamp': '1', 'x-roomid': '9', 'x-msg-type': 'live_comment' };
    assert.equal((await req(9311, 'POST', '/push', { headers: { ...h, 'x-signature': 'bad' }, body })).status, 401);
    assert.equal((await req(9311, 'POST', '/push', { headers: { ...h, 'x-signature': pushSignature(h, `${body} `, SECRET) }, body })).status, 401);
    assert.equal((await req(9312, 'POST', '/push', { headers: h, body })).status, 403);
    assert.equal((await req(9311, 'POST', '/push', { headers: { ...h, 'x-signature': pushSignature(h, body, SECRET) }, body })).status, 200);
    await sleep(100); assert.equal(got.length, 1); assert.equal(got[0].content, '草鱼');
  });
  await t.test('别的网站连不上、发不进来', async () => {
    await assert.rejects(() => listen(9311, [], { headers: { origin: 'https://evil.example' } })); await assert.rejects(() => listen(9311, [], { headers: { origin: 'null' } }));
    assert.equal((await sim(9311, { type: 'comment', content: 'x' }, { origin: 'https://evil.example' })).status, 403);
    assert.equal((await sim(9311, { type: 'comment', content: 'x' }, { host: 'evil.example:9311' })).status, 403);
    assert.equal((await req(9311, 'POST', '/sim', { headers: { 'content-type': 'text/plain' }, body: '{}' })).status, 415);
  });
  await t.test('画面通道：外面转发进来的要带钥匙', async () => {
    await assert.rejects(() => listen(9311, [], { headers: { 'x-forwarded-for': '1.2.3.4' } })); // 没设钥匙：只收本机
    const pub = await boot(9313, [], { GATEWAY_WS_KEY: 'k-测试&1' }); t.after(() => pub.kill());
    const at = (q, headers = {}) => new Promise((ok, no) => { const w = new WebSocket(`ws://127.0.0.1:9313/douyin${q}`, { headers }); w.onopen = () => ok(w); w.onerror = no; });
    for (const q of ['', '?key=', '?key=bad', '?k=k-测试&1']) await assert.rejects(() => at(q), q);
    const s = JSON.parse((await req(9313, 'GET', '/status')).body); assert.equal(s.ws, `/douyin?key=${encodeURIComponent('k-测试&1')}`);
    const w = await at(s.ws.slice('/douyin'.length), { 'x-forwarded-for': '1.2.3.4' }); w.close();
  });
  await t.test('游戏页面能打开，配置和目录外文件拿不到', async () => {
    const r = await req(9311, 'GET', '/game/live.html?live=1'); assert.equal(r.status, 200); assert.match(String(r.body), /three-canvas/);
    for (const u of ['/game/world/glsl.js?v=1', '/game/gateway/live-events.js', '/game/assets/world/lake.webp', '/']) assert.equal((await req(9311, 'GET', u)).status, 200, u);
    // 画面用到的每一种文件都要能下载到（漏过一次 .mp3，OBS 里就完全没声音）
    const kinds = new Map(), walk = (d) => { for (const x of readdirSync(path.join(DIR, '..', d), { withFileTypes: true })) { const f = `${d}/${x.name}`, e = path.extname(x.name).toLowerCase(); if (x.isDirectory()) { if (x.name !== 'making') walk(f); } else if (e && !x.name.startsWith('.') && !kinds.has(e)) kinds.set(e, f); } };
    ['assets', 'models', 'world', 'vendor'].forEach(walk); assert.ok(kinds.has('.mp3') && kinds.has('.glb') && kinds.has('.webp'));
    for (const f of kinds.values()) assert.equal((await req(9311, 'GET', '/game/' + f.split('/').map(encodeURIComponent).join('/'))).status, 200, f);
    for (const u of ['/game/gateway/config.json', '/game/gateway/config.example.json', '/game/Gateway/config.example.json', '/game/gateway./config.example.json', '/game/../gateway/config.example.json', '/game/%2e%2e/%2e%2e/x.js', '/game/..%2f..%2fx.html', '/game//etc/hosts', '/game/start.sh', '/game/assets', '/game/%', '/game/world/%00.js']) assert.ok([400, 404].includes((await req(9311, 'GET', u)).status), u);
    const v = await req(9311, 'GET', '/game/assets/base-beds.mp4', { headers: { range: 'bytes=10-19' } }); assert.equal(v.status, 206); assert.equal(v.body.length, 10); assert.match(v.headers['content-range'], /^bytes 10-19\//);
  });
  await t.test('画面断开重连，心跳应答', async () => { got.length = 0; page.send('{"type":"ping"}'); await sleep(80); assert.equal(got[0].type, 'pong'); page.close(); await sleep(150); assert.equal(JSON.parse((await req(9311, 'GET', '/status')).body).clients, 0); const w = await listen(9311, got); await sleep(80); assert.equal(JSON.parse((await req(9311, 'GET', '/status')).body).clients, 1); w.close(); });
  await t.test('断线期间的礼物，重连后补发，不多不少', async () => {
    const a = [], w = await listen(9311, a); const g = (msgId, nickname) => sim(9311, { type: 'gift', msgId, nickname, giftName: '墨镜', count: 1 });
    await g('r1', '在线时'); await sleep(100); assert.ok(w.hello > 0); assert.ok(a[0].n > w.hello); const last = N(a[0])[0].n; assert.equal(last, a[0].n); w.close(); await sleep(100);
    await g('r2', '断线一'); await sim(9311, { type: 'comment', nickname: '路人', content: '评论不用补' }); await g('r3', '断线二'); await g('r3', '断线二');
    const b = [], w2 = await listen(9311, b, undefined, `?since=${last}`); await sleep(120); assert.deepEqual(b.map((e) => [e.type, e.nickname]), [['gift', '断线一'], ['gift', '断线二']]); assert.equal(w2.hello, b[1].n); w2.close();
    const c = [], w3 = await listen(9311, c, undefined, `?since=${b[1].n}`), w4 = await listen(9311, c); await sleep(120); assert.equal(c.length, 0); w3.close(); w4.close(); // 都收过了、或第一次连上：不补
  });
  await t.test('先开网关、后开弹幕程序，也能接上', async () => {
    const early = await boot(9315, ['--upstream', 'ws://127.0.0.1:9314/douyin']); t.after(() => early.kill()); await sleep(400);
    assert.match(JSON.parse((await req(9315, 'GET', '/status')).body).upstream, /重连/);
    const late = await boot(9314); t.after(() => late.kill()); await sleep(2200); assert.equal(JSON.parse((await req(9315, 'GET', '/status')).body).upstream, '已连接');
    const bag = [], w = await listen(9315, bag); await sim(9314, { type: 'comment', nickname: '己', content: '来晚了' }); await sleep(200); assert.equal(bag[0]?.content, '来晚了'); w.close();
  });
  await t.test('上游重启后自动接回来', async () => { up.kill(); await sleep(300); const up2 = await boot(9312); t.after(() => up2.kill()); await sleep(2600); const w = await listen(9311, got); got.length = 0; await sim(9312, { type: 'comment', nickname: '戊', content: '回来了' }); await sleep(200); assert.equal(got[0]?.content, '回来了'); w.close(); });
});

// ---------- 鱼对钓鱼佬的规则（../match.js） ----------
const { Match, steerOf } = await import(`data:text/javascript;base64,${readFileSync(path.join(DIR, '..', 'match.js')).toString('base64')}`);
// 打一场：a、f = 两队各有几个人在喊，每人大约 2.2 秒喊一声。返回赢家和用时
function duelOnce(a, f, score = [0, 0]) {
  const m = new Match(); [m.a, m.f] = score; m.open(); m.start(); let t = 0; const dt = 1 / 30;
  while (!m.done && t < 40) { t += dt; for (let i = 0; i < a; i++) if (Math.random() < dt / 2.2) m.cheer({ key: `a${i}`, name: 'a' }, 'a', 1, t); for (let i = 0; i < f; i++) if (Math.random() < dt / 2.2) m.cheer({ key: `f${i}`, name: 'f' }, 'f', 1, t); m.tick(dt); }
  return { win: m.done, t };
}
const rate = (a, f, score, n = 600) => { let w = 0; for (let i = 0; i < n; i++) w += duelOnce(a, f, score).win === 'a'; return w / n; };

test('对决规则：听得懂两队的口令，聊天不会误伤', () => {
  const m = new Match(), side = (t) => { const r = m.parse('x', t); return r ? r.side + (r.team ? '队' : '') : ''; };
  for (const t of ['拉', '拉拉拉', '拉！', '拉住', '稳住', '收线', '钓手加油']) assert.equal(side(t), 'a', t);
  for (const t of ['冲', '冲冲冲', '快跑', '跑', '逃', '咬断它', '鱼队加油']) assert.equal(side(t), 'f', t);
  assert.equal(side('鱼'), 'f队'); assert.equal(side('我要当鱼'), 'f队'); assert.equal(side('钓手'), 'a队'); assert.equal(side('我是钓鱼佬'), 'a队');
  for (const t of ['拉面真好吃', '跑步去了', '草鱼', '锦鲤', '这鱼真大', '3', '主播晚上好', '蚯蚓怎么卖']) assert.equal(side(t), '', t);
  m.join('x', 'f'); assert.equal(side('加油'), 'f'); // 站了队的人喊加油，帮自己那队
});
test('指挥鱼：方向口令听得懂，聊天不会让鱼乱跑', () => {
  const way = (t) => steerOf(t)?.steps.map((s) => s.join(',')).join(' ') ?? '';
  for (const [t, w] of [['左', '-1,0,0'], ['右', '1,0,0'], ['上', '0,1,0'], ['下', '0,-1,0'], ['前', '0,0,1'], ['后', '0,0,-1'], ['左左', '-1,0,0 -1,0,0'], ['左上', '-1,1,0'], ['左右', '-1,0,0 1,0,0'], ['往左游', '-1,0,0'], ['向右', '1,0,0'], ['上浮', '0,1,0'], ['下潜', '0,-1,0'], ['前进', '0,0,1'], ['后退', '0,0,-1'], ['←', '-1,0,0'], ['➡️', '1,0,0'], ['w', '0,1,0'], ['右！', '1,0,0']]) assert.equal(way(t), w, t);
  assert.equal(steerOf('左上').word, '往左上'); assert.equal(steerOf('左'.repeat(9)).steps.length, 4);
  for (const t of ['', '上海的朋友', '左边那条好大', '后来呢', '前来报到', '上啊', '下次再来', '下班了', '右手', '前面那条', '上钩了', '下雨了', '后悔', '1', '拉', '冲', '喂', '上'.repeat(60)]) assert.equal(steerOf(t), null, t);
});
test('对决规则：没人玩也有来有回，一个人能左右胜负，人数相当时五五开', () => {
  const none = rate(0, 0), one = rate(1, 0), even = rate(20, 20);
  assert.ok(none > 0.4 && none < 0.6, `没人玩 ${none}`); assert.ok(one > 0.7 && one < 0.97, `一个人帮钓手 ${one}`); assert.ok(even > 0.4 && even < 0.6, `二十对二十 ${even}`);
});
test('对决规则：人多占便宜但不稳赢，落后的一队有人机帮忙', () => {
  const less = rate(10, 20), more = rate(20, 10), behind = rate(20, 20, [0, 4]), close = new Match(); assert.ok(less > 0.12 && less < 0.40, `十对二十 ${less}`); assert.ok(more > 0.60 && more < 0.88, `二十对十 ${more}`);
  assert.ok(behind > 0.60 && behind < 0.90, `零比四落后 ${behind}`); close.a = 1; close.open(); assert.equal(close.edge, 0); // 只差一分，谁也不帮
});
test('对决规则：一场 14 到 30 秒，观众来得及发弹幕', () => {
  for (const [a, f] of [[0, 0], [1, 0], [0, 30], [200, 0]]) for (let i = 0; i < 80; i++) { const { t, win } = duelOnce(a, f); assert.ok(win && t >= 13.9 && t < 30, `${a} 对 ${f} 用了 ${t.toFixed(1)} 秒`); }
});
test('对决规则：刷屏不顶用，礼物买不来胜利', () => {
  const m = new Match(); m.open(); m.start();
  let n = 0; for (let i = 0; i < 100; i++) n += m.cheer({ key: 'a', name: 'a' }, 'a', 1, i * 0.01) > 0; assert.equal(n, 2); // 一秒内喊一百声，只算两声
  let g = 0; for (let i = 0; i < 50; i++) g += m.help('a', 0.045); assert.ok(g <= 0.0901, `礼物一场最多加 9%，实际 ${g}`); assert.ok(m.pull < 0.95 && !m.done);
});
test('对决规则：先到分数赢下一局，存盘能接着打，坏存档不影响开播', () => {
  const m = new Match({ win: 2 }); assert.equal(m.score('a').over, false); assert.equal(m.score('f').over, false);
  const k = new Match({ win: 2 }); k.load(m.save()); assert.deepEqual([k.a, k.f, k.no], [1, 1, 1]); assert.equal(k.heat, m.heat); assert.equal(k.score('a').over, true); k.nextRound(); assert.deepEqual([k.a, k.f, k.no], [0, 0, 2]);
  for (const bad of [null, {}, { a: 'x', f: -5, no: 'y' }, { a: 99, f: 1e9, no: 0 }]) { const b = new Match({ win: 5 }); b.load(bad); assert.ok(b.a >= 0 && b.a < 5 && b.f >= 0 && b.f < 5 && b.no >= 1); }
});
test('对决规则：巨物不分队，全场一起拉，人多人少都有得打，不动比分', () => {
  const play = (m, k, gap) => { const P = Array.from({ length: k }, (_, i) => ({ key: `k${i}`, name: 'n', side: i % 2 ? 'a' : 'f', next: Math.random() * gap })); let t = 0; m.start(); while (!m.done && t < 60) { t += 0.05; m.tick(0.05); for (const p of P) if (t > p.next) { m.cheer(p, p.side, 1, t); p.next = t + gap * (0.5 + Math.random()); } } assert.ok(m.done && t < 40, `用了 ${t}`); };
  const boss = (k, now, gap = 6, N = 240) => { let win = 0; for (let g = 0; g < N; g++) { const m = new Match(); for (let i = 0; i < 3; i++) { m.open(); play(m, k, gap); m.score(m.done); } m.open({ boss: 9 }); play(m, now, gap); win += m.done === 'a'; } return win / N; };
  for (const k of [4, 30, 150]) { const none = boss(k, 0), same = boss(k, k), twice = boss(k, k * 2); assert.ok(none < 0.15, `平时 ${k} 人喊，这次都不喊 ${none}`); assert.ok(same > 0.45 && same < 0.88, `照平时喊 ${k} ${same}`); assert.ok(twice > 0.75, `喊的人多一倍 ${k} ${twice}`); }
  const m = new Match(); m.open({ boss: 10 }); m.start(); m.done = 'a'; const r = m.score('a'); assert.deepEqual([r.boss, r.over, m.a, m.f], [true, false, 0, 0]);
});

const { FishBook, FIGHT, titleOf } = await import('../fish-book.js'), V = (k) => ({ key: k, name: `名${k}` }), H = 3600e3;
const clock = (at = new Date(2026, 5, 10, 20).getTime()) => { const c = { t: at }; return [c, new FishBook({ now: () => c.t })]; };
const { Garden, isSoil, goalFor, SOIL_WAIT, BLOOM } = await import(`data:text/javascript;base64,${readFileSync(path.join(DIR, '..', 'garden.js')).toString('base64')}`);
test('养水草：听得懂施肥，问货和聊天不算', () => {
  for (const t of ['施肥', '施肥！', '施肥施肥', '我来施肥', '给水草施肥', '种草', '种水草', '撒一把粪', '撒蚯蚓粪', '蚯蚓粪', '养草']) assert.equal(isSoil(t), true, t);
  for (const t of ['', '施肥怎么弄', '蚯蚓粪多少钱', '蚯蚓粪能种菜吗', '种草莓', '那条鱼好肥', '化肥', '减肥', '养鱼', '喂']) assert.equal(isSoil(t), false, t);
});
test('养水草：每人隔一会儿撒一把，撒够就开花，再养下一茬', () => {
  const g = new Garden(); assert.equal(g.goal, 10); assert.equal(g.pour('a', '甲').ok, true); assert.equal(g.pour('a', '甲').wait, SOIL_WAIT); g.tick(SOIL_WAIT); assert.equal(g.pour('a', '甲').ok, true);
  for (let i = 0; i < 7; i++) assert.equal(g.pour('u' + i, '路人' + i).full, false); assert.equal(g.pour('z', '最后一个', 8).full, true); assert.equal(g.k, 1); assert.equal(g.goal, goalFor(8)); assert.equal(g.no, 2);
  assert.equal(g.pour('y', '早来的').n, 1); const d = g.bloom(); assert.equal(d.no, 1); assert.equal(d.who.size, 9); assert.equal(d.who.get('a').n, 2); assert.equal(g.bloom(), null); assert.equal(g.blooming, true); assert.equal(g.tick(BLOOM - 1), false); assert.equal(g.tick(2), true); assert.equal(g.n, 1); assert.ok(g.k < 0.1);
  assert.deepEqual([0, 5, 100, NaN].map(goalFor), [10, 23, 60, 10]);
});
test('养水草：存得回来，模拟观众不存，坏存档不影响开播', () => {
  const g = new Garden(); g.pour('a', '甲'); g.pour('hand-乙', '乙'); g.pour('sim-丙', '丙'); const s = JSON.parse(JSON.stringify(g.save())), h = new Garden(); h.load(s); assert.equal(h.n, 2); assert.deepEqual([...h.who.keys()], ['a', 'hand-乙']);
  for (const x of [null, 5, 'x', {}, { n: 'a', no: -3, goal: 1e9, who: [1, [2], ['k', 'n', 'z']] }, { n: 999, goal: 12 }]) { const q = new Garden(); q.load(x); assert.ok(q.n < q.goal && q.no >= 1 && q.goal <= 60, JSON.stringify(x)); q.pour('b', '乙'); }
});
test('养鱼：三口就能上场，之后越大越慢，刷屏没用', () => {
  const [c, b] = clock(); assert.equal(b.meet(V('a')).kind, 'new'); assert.equal(b.get('a').w, 0.5);
  assert.equal(b.feed('a').gain, 0.7); const again = b.feed('a'); assert.equal(again.ok, false); assert.ok(again.wait > 0 && again.wait <= 12);
  c.t += 12000; b.feed('a'); c.t += 12000; const third = b.feed('a'); assert.equal(third.unlocked, true); assert.ok(b.get('a').w >= FIGHT); assert.equal(titleOf('grass_carp', b.get('a').w), '草鱼');
  let last = 9; for (let i = 0; i < 24 * 60; i++) { c.t += 46000; b.meet(V('a')); const r = b.feed('a'); if (r.ok && i < 20) { assert.ok(r.gain <= last); last = r.gain; } } const w = b.get('a').w; assert.ok(w > 60 && w < 400, `不停喂 18 小时 ${w} 斤`);
});
test('养鱼：回来还认得，自己长了一点，连着几天数得对', () => {
  const [c, b] = clock(); b.meet(V('a')); b.get('a').w = 10; c.t += 10 * 60e3; b.meet(V('a')); c.t += 20 * H; const r = b.meet(V('a')); assert.equal(r.kind, 'back'); assert.equal(Math.round(r.hours), 20); assert.ok(r.grew > 0.3 && r.grew < 1.5); assert.equal(r.p.streak, 2);
  c.t += 72 * H; const far = b.meet(V('a')); assert.equal(far.p.streak, 1); assert.ok(far.grew <= 1.1); // 断了就从头数，离开再久也只算一天的
});
test('养鱼：每天的数算得对，走了的人也算，模拟观众不算', () => {
  const [c, b] = clock(); b.meet(V('a')); b.meet(V('b')); b.meet(V('sim-x')); b.feed('sim-x'); b.feed('a'); c.t += 6 * 60e3; b.meet(V('a')); c.t += 40 * 60e3; const d = b.save();
  assert.deepEqual(d.days.at(-1), { d: '2026-06-10', talk: 2, fresh: 2, back: 0, feeds: 1, mins: 6, visits: 2 }); assert.deepEqual(d.all.map((r) => r[0]), ['a', 'b']); assert.equal(b.save().days.at(-1).visits, 2); // 不会重复记
});
test('养鱼：目标总在眼前，排名对得上', () => {
  const [, b] = clock(); for (const [k, w] of [['a', 0.5], ['b', 4], ['c', 9], ['d', 27], ['e', 49.8], ['f', 260]]) { b.meet(V(k)); b.get(k).w = w; } b._touch(true);
  assert.deepEqual(b.top(3).map((p) => p.key), ['f', 'e', 'd']); assert.equal(b.rank('c'), 4); assert.equal(b.rank('a'), 0);
  for (const p of b.all.values()) { const g = b.goal(p, 'grass_carp'); assert.ok(g.text && g.k >= 0 && g.k <= 1, g.text); const n = /再长 ([\d.]+) 斤/.exec(g.text); if (n) assert.ok(+n[1] <= 5.1, g.text); }
});
test('养鱼：存得回来；坏存档跳过；人再多也有上限', () => {
  const [c, b] = clock(); b.meet(V('a')); b.feed('a'); const k = new FishBook({ now: () => c.t }); assert.equal(k.load(JSON.parse(JSON.stringify(b.save()))), 1); assert.deepEqual(k.get('a'), b.get('a'));
  for (const bad of [null, {}, { v: 2, all: [] }, { v: 1, all: 'x' }, { v: 1, all: [null, [], [5], ['', 1], ['q', null, 'x', 'y', 0, null, -3, 'z', 1e99]] }]) { const z = new FishBook({ now: () => c.t }); z.load(bad); for (const p of z.all.values()) assert.ok(p.w >= 0.5 && p.w <= 999 && p.seen <= c.t + 60e3); }
  const big = new FishBook({ max: 500, now: () => c.t }); big.meet(V('老朋友')); big.get('老朋友').total = 60; for (let i = 0; i < 3000; i++) { c.t += 1000; big.meet(V(`k${i}`)); } assert.ok(big.size <= 500); assert.ok(big.get('老朋友'), '喂得多的多留几天');
});
test('主播代发：按昵称认人，算人数、会存盘；本人接通后认回去，重名不认', () => {
  const h = (n) => ({ key: `hand-${n}`, name: n }), real = (id, n) => ({ key: id, name: n }), [c, b] = clock();
  b.meet(h('阿梅')); b.feed('hand-阿梅'); assert.equal(b.days.at(-1).talk, 1); assert.equal(b.save().all.length, 1); const w = b.get('hand-阿梅').w;
  assert.equal(b.meet(real('o9', '阿梅')).kind, 'new', '刚代发过的先不动'); assert.ok(b.get('hand-阿梅')); b.all.delete('o9'); c.t += 24 * H;
  const m = b.meet(real('o1', '阿梅')); assert.equal(m.kind, 'back'); assert.ok(m.p.w >= w); assert.equal(m.p.streak, 2); assert.equal(b.get('hand-阿梅'), null); assert.equal(b.get('o1').key, 'o1'); assert.equal(b.meet(real('o2', '阿梅')).kind, 'new', '只认一次');
  b.meet({ key: 'hand-长名字一二三四五甲', name: '长名字一二三四五' }); b.meet({ key: 'hand-长名字一二三四五乙', name: '长名字一二三四五' }); b.meet(h('钓友')); c.t += H;
  assert.equal(b.meet(real('o3', '长名字一二三四五')).kind, 'new'); assert.equal(b.meet(real('o4', '钓友')).kind, 'new'); b.meet(h('小周')); c.t += H; assert.equal(b.meet(real('sim-小周', '小周')).kind, 'new', '模拟观众不能认走真人的鱼'); assert.ok(b.get('hand-小周'));
});
test('主播代发的接口：昵称洗干净、编号固定、只收评论和礼物、只认本机', async (t) => {
  const dir = mkdtempSync(path.join(os.tmpdir(), 'hand-')), file = path.join(dir, 'b.json'), gw = await boot(9315, [], { FISH_BOOK: file }); t.after(() => { gw.kill(); rmSync(dir, { recursive: true, force: true }); });
  const json = { 'Content-Type': 'application/json' }, post = (o, headers = json) => req(9315, 'POST', '/relay', { headers, body: JSON.stringify(o) }), got = [], ws = new WebSocket('ws://127.0.0.1:9315/douyin'); ws.onmessage = (e) => got.push(JSON.parse(e.data)); await new Promise((r) => { ws.onopen = r; });
  assert.deepEqual(JSON.parse((await req(9315, 'GET', '/hands')).body), []);
  assert.deepEqual(JSON.parse((await post({ type: 'comment', nickname: ' @阿  梅：', uid: 'o1', content: '喂' })).body), { accepted: 1, clients: 1 }); await post({ type: 'gift', nickname: '阿 梅', giftName: '棒棒糖', count: 1 });
  for (const bad of [{ type: 'comment', nickname: ' @ ', content: '喂' }, { type: 'comment', nickname: '甲', content: ' ' }, { type: 'enter', nickname: '甲' }, { type: 'stats', online: 9 }, {}]) assert.equal((await post(bad)).status, 400);
  assert.equal((await post({ type: 'comment', nickname: '甲', content: '喂' }, { 'Content-Type': 'text/plain' })).status, 415); assert.equal((await post({ type: 'comment', nickname: '甲', content: '喂' }, { ...json, origin: 'https://evil.example' })).status, 403);
  await sleep(120); ws.close(); const E = got.filter((e) => e.type !== 'hello'); assert.deepEqual(E.map((e) => [e.type, e.uid, e.nickname]), [['comment', 'hand-阿 梅', '阿 梅'], ['gift', 'hand-阿 梅', '阿 梅']]);
  const row = (k, seen) => [k, k, 2.1, '', '', '2026-06-10', 2, 1, seen, 1, 1, 1, 2, 1]; await req(9315, 'PUT', '/book', { headers: json, body: JSON.stringify({ v: 1, at: 1, days: [], all: [row('hand-甲', 5), row('o1', 9), row('hand-乙', 8)] }) });
  assert.deepEqual(JSON.parse((await req(9315, 'GET', '/hands')).body).map((x) => [x.name, x.w, x.streak]), [['乙', 2.1, 2], ['甲', 2.1, 2]]);
});
test('养鱼簿存盘：读写、备份、坏文件、只认自己人', async (t) => {
  const dir = mkdtempSync(path.join(os.tmpdir(), 'book-')), file = path.join(dir, 'b.json'), gw = await boot(9314, [], { FISH_BOOK: file }); t.after(() => { gw.kill(); rmSync(dir, { recursive: true, force: true }); });
  const json = { 'Content-Type': 'application/json' }, put = (body, headers = json) => req(9314, 'PUT', '/book', { headers, body }), get = async (u = '/book') => JSON.parse((await req(9314, 'GET', u)).body), one = (n) => JSON.stringify({ v: 1, at: n, days: [{ d: '2026-06-10', talk: n }], all: [['a', '甲', n]] });
  assert.equal(await get(), null); assert.deepEqual(await get('/days'), []); assert.equal((await put(one(1))).status, 200); assert.equal((await get()).at, 1); assert.equal((await get('/days'))[0].talk, 1);
  await put(one(2)); assert.equal((await put('{"v":1')).status, 400); assert.equal((await put('{"v":9,"all":[]}')).status, 400); assert.equal((await put(one(3), { 'Content-Type': 'text/plain' })).status, 415); assert.equal((await get()).at, 2);
  assert.equal((await put(one(4), { ...json, origin: 'https://evil.example' })).status, 403); writeFileSync(file, '{坏了'); assert.equal((await get()).v, 1); // 主文件坏了用备份
  await Promise.all(Array.from({ length: 12 }, (_, i) => put(one(10 + i)))); assert.ok((await get()).at >= 10);
});
