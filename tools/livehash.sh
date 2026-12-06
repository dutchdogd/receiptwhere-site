#!/usr/bin/env bash
# Hash what a site serves for the pre-launch file set (first 16 hex of SHA-256, with a
# cache-busting query). Used to prove pages-frozen serves unchanged bytes, e.g. after a
# step-3 rollback (docs/ops/s1b-cutover-checklist.md). usage: tools/livehash.sh [base]
B="${1:-https://receiptwhere.com}"; Q="nocache=$(date +%s%N)"
for p in / /terms/ /privacy/ /delete-account/ /signin/ /.well-known/assetlinks.json \
         /styles.css /favicon.svg /favicon.ico /apple-touch-icon.png /robots.txt; do
  h=$(curl -s -H 'Cache-Control: no-cache' "$B$p?$Q" | sha256sum | cut -c1-16)
  printf '%-32s %s\n' "$p" "$h"
done
printf '%-32s %s\n' "assetlinks content-type" "$(curl -s -D - -o /dev/null "$B/.well-known/assetlinks.json?$Q" | tr -d '\r' | grep -i '^content-type' | cut -d' ' -f2-)"
