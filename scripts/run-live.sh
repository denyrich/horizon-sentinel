#!/bin/bash
# (Re)start the HSK testnet agent + dashboard, detached and logged.
# Usage: bash scripts/run-live.sh
cd "$(dirname "$0")/.."
pkill -f "node agent/agent.js" 2>/dev/null
pkill -f "node agent/server.js" 2>/dev/null
sleep 1
setsid nohup node agent/server.js > logs/server-live.log 2>&1 < /dev/null &
setsid nohup node agent/agent.js > logs/agent-live.log 2>&1 < /dev/null &
sleep 3
ps aux | grep -E "node agent/(agent|server)" | grep -v grep | awk '{print $2, $11, $12}'
curl -s -m 5 http://localhost:3000/ -o /dev/null -w "dashboard: %{http_code}\n"
