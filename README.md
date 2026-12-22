# 弹幕野钓 3D（审查版）

竖屏 9:16 的弹幕互动钓鱼直播画面。观众发 1~4 抢钓位，送礼触发虚拟鱼饵或画面特效。纯前端，无构建步骤。

## 在线页面

| 页面 | 地址 | 说明 |
|---|---|---|
| 正式推流页 | https://songzhishi6-lgtm.github.io/danmu-fishing-3d/live.html?live=1 | 不含模拟数据；没接弹幕网关时没有观众，属正常 |
| 演示页 | https://songzhishi6-lgtm.github.io/danmu-fishing-3d/live.html | 观众和弹幕都是模拟的 |
| 导演控制台 | https://songzhishi6-lgtm.github.io/danmu-fishing-3d/index.html | 旧版后台，数据是模拟的 |

正式推流页的网址参数：`live=1` 正式模式，`ws=` 弹幕网关地址，`goal=` 每轮目标条数（默认 20）。

## 主要文件

| 文件 | 作用 |
|---|---|
| `live.html` / `live.js` / `live.css` | 推流页：界面、抢位与排队、礼物、榜单、存盘 |
| `fish-stage.js` | Three.js 场景：鱼群、咬钩与出水、镜头、水面 |
| `douyin-bridge.js` | 弹幕网关接入：重连、去重、礼物独立队列 |
| `sound-fx.js` | 音效 |
| `index.html` / `app.js` / `styles.css` | 导演控制台 |

## 弹幕网关消息格式

字段是按常见网关假定的，还没有用真实网关验证过：

```json
{ "type": "comment", "msgId": "1", "nickname": "昵称", "content": "1" }
{ "type": "like", "msgId": "2", "count": 5 }
{ "type": "gift", "msgId": "3", "nickname": "昵称", "giftName": "墨镜", "diamondCount": 99, "count": 1 }
```

## 审查重点

1. 24 小时挂机稳定性：内存、显存、定时器、断线重连
2. 礼物是否会丢失、重复或记错人
3. 抢位、90 秒保护和排队逻辑
4. 画面文案和付费互动是否符合抖音直播规则

请按 P0 / P1 / P2 列出问题，附文件名和行号，并写明怎样复现。

## 还没有验证的部分

- 真实弹幕网关
- OBS 真机长时间推流（目前只做过加速模拟 60 分钟）
- 零点清空榜单
- 显卡重置后自动恢复

## 本地运行

```bash
./start.sh
```

## 第三方组件

- [three.js](vendor/three/LICENSE)：MIT
- [Fish Kit](vendor/fish-kit/LICENSE.txt)：CC0 1.0
