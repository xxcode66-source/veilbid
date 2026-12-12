#!/usr/bin/env bash
# Deploy DarkAuctionHouse to Sepolia and seed three lots.
# Usage (key stays in your shell, never commit it):
#   PRIVATE_KEY=0x... SEPOLIA_RPC=https://... ./script/deploy.sh
set -euo pipefail
: "${PRIVATE_KEY:?Set PRIVATE_KEY (Sepolia testnet wallet with faucet ETH)}"
RPC="${SEPOLIA_RPC:-https://ethereum-sepolia-rpc.publicnode.com}"
FORGE="${FORGE:-forge}"
CAST="${CAST:-cast}"

"$FORGE" build
ADDR=$("$FORGE" create contracts/DarkAuctionHouse.sol:DarkAuctionHouse \
  --rpc-url "$RPC" --private-key "$PRIVATE_KEY" --broadcast \
  | grep "Deployed to:" | awk '{print $3}')
echo "DarkAuctionHouse deployed: $ADDR"
echo "Etherscan: https://sepolia.etherscan.io/address/$ADDR"

# Seed lots: 1h, 15m, 24h — traits are sealed by encrypted randomness.
"$CAST" send "$ADDR" "createAuction(string,uint64,uint8)" "Cursed Crown" 3600 0 --rpc-url "$RPC" --private-key "$PRIVATE_KEY" >/dev/null
"$CAST" send "$ADDR" "createAuction(string,uint64,uint8)" "Whispering Key" 21600 1 --rpc-url "$RPC" --private-key "$PRIVATE_KEY" >/dev/null
"$CAST" send "$ADDR" "createAuction(string,uint64,uint8)" "Moonlit Relic" 86400 2 --rpc-url "$RPC" --private-key "$PRIVATE_KEY" >/dev/null
echo "Seeded 3 lots. Now set in .env / Vercel:"
echo "  VITE_CONTRACT_ADDRESS=$ADDR"
echo "  VITE_CHAIN_ID=11155111"
