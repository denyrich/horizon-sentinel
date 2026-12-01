#!/bin/bash
# Checks whether the throwaway dev key has received its faucet drip.
# Usage: bash scripts/check-faucet.sh
set -e
cd "$(dirname "$0")/.."
ADDR=$(grep '^AGENT_ADDRESS=' .env | cut -d= -f2)
echo "Throwaway address: $ADDR"
BAL=$(curl -s -m 10 -X POST https://testnet.hsk.xyz -H 'Content-Type: application/json' \
  -d "{\"jsonrpc\":\"2.0\",\"id\":1,\"method\":\"eth_getBalance\",\"params\":[\"$ADDR\",\"latest\"]}" \
  | python3 -c "import sys,json; print(int(json.load(sys.stdin)['result'],16)/1e18)")
echo "Balance: $BAL test HSK"
python3 -c "exit(0 if $BAL >= 0.05 else 1)" && echo "READY to deploy (npm run deploy:testnet)" || echo "NOT FUNDED YET — claim 1 HSK at https://faucet.hsk.xyz (paste the address above, complete the captcha, click 'Send Me 1 HSK')"
