#!/usr/bin/env bash
# Checks the live site's health and that its built files contain a given string.
# Usage: bash verify-live.sh '<text the change added, or the new version number>'
set -euo pipefail

site=https://wishlist.terrorskull.com
want=${1:?give the text to look for}

health=$(curl -fsS "$site/api/health")
echo "health: $health"
[[ $health == *'"ok":true'* ]] || { echo 'FAIL: health check'; exit 1; }

page=$(curl -fsS "$site/")
for asset in $(grep -oE '/assets/index-[^"]+\.(js|css)' <<<"$page"); do
    if curl -fsS "$site$asset" | grep -F -- "$want" >/dev/null; then
        echo "found in $asset: $want"
        exit 0
    fi
done
echo "FAIL: not in the live files: $want"
exit 1
