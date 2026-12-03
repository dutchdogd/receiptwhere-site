#!/usr/bin/env bash
# Assemble what a Cloudflare Pages deploy uploads, in a staging folder: dist/, plus the
# Pages Functions this build may carry. Used by tools/pages_deploy.sh, and as a dry run
# by tools/course_gates.sh. No network, no credentials.
#
#   pre-launch (site.stage):  no Functions at all (contract section 6, Chat 2026-11-29)
#   launch:                   functions/first-year-guide/ (Course 1 follows site.stage),
#                             and functions/<slug>/ of a switched course only when
#                             courses.enabled lists it (Chat, 2026-12-02)
#
# Writes <staging>/course-edge/enabled.generated.js from courses.enabled: a switched
# course's Function answers 404 unless that list names it. Exits 1 if the result breaks
# a rule. usage: tools/stage_functions.sh <staging dir>
set -euo pipefail

staging="$1"
stage="$(tr -d '[:space:]' < site.stage)"
enabled="$(sed -e 's/#.*//' -e 's/[[:space:]]//g' courses.enabled | grep -v '^$' || true)"
listed() { grep -qxF "$1" <<<"$enabled"; }

mkdir -p "$staging"
cp -R dist "$staging/dist"
if [ "$stage" = "launch" ] && [ -d functions ]; then
  mkdir -p "$staging/functions"
  cp -R course-edge "$staging/"
  for fn in functions/*/; do
    slug="$(basename "$fn")"
    if [ "$slug" = "first-year-guide" ] || listed "$slug"; then
      cp -R "$fn" "$staging/functions/$slug"
    fi
  done
  {
    printf '// Written by tools/stage_functions.sh from courses.enabled. Not committed.\n'
    printf 'export const ENABLED = [%s];\n' "$(grep -v '^$' <<<"$enabled" | sed 's/.*/"&"/' | paste -sd, - || true)"
  } > "$staging/course-edge/enabled.generated.js"
fi

fns="$(ls "$staging/functions" 2>/dev/null | paste -sd' ' - || true)"
echo "site.stage: $stage; courses.enabled: ${enabled:-(none)}"
echo "Functions in this deploy: ${fns:-none}"

if [ "$stage" != "launch" ] && [ -e "$staging/functions" ]; then
  echo "::error::pre-launch deploy contains functions/"
  exit 1
fi
for fn in "$staging"/functions/*/; do
  [ -d "$fn" ] || continue
  slug="$(basename "$fn")"
  if [ "$slug" != "first-year-guide" ] && ! listed "$slug"; then
    echo "::error::deploy contains functions/$slug but courses.enabled does not list it"
    exit 1
  fi
done
