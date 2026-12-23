#!/bin/bash
# 双击启动弹幕网关和游戏画面（苹果电脑）
cd "$(dirname "$0")" || exit 1
command -v node >/dev/null || { echo "没有找到 Node.js，请先到 https://nodejs.org 安装"; read -r; exit 1; }
(sleep 1 && open "http://127.0.0.1:9001/") &
# 意外退出就自动重启；端口被占用、配置写错（退出码 2）和手动关闭（Ctrl+C）不重启
while true; do
  node gateway.mjs "$@"
  case $? in 0|2|130|143) break ;; esac
  echo "网关意外退出，2 秒后自动重启……"; sleep 2
done
