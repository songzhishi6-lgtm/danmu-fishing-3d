#!/usr/bin/env bash
set -e
DIR="$(cd "$(dirname "$0")" && pwd)"
PORT="${1:-8765}"
cd "$DIR"
echo "正在启动《弹幕野钓大作战 3D 实景版》本地服务：http://localhost:${PORT}"
echo "按 Ctrl+C 停止服务"
(sleep 1 && open "http://localhost:${PORT}" 2>/dev/null || true) &
exec python3 -m http.server "$PORT" --bind 127.0.0.1
