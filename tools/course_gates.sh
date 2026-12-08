#!/usr/bin/env bash
# The course switch, both ways (Chat, 2026-12-02): build the site at launch stage with
# Course 2 OFF and ON, and for each run the stage check (pages, files, links, sitemap)
# and a dry run of the deploy staging (which Functions would ship). Also runs the
# pre-launch case. Restores site.stage and courses.enabled afterwards. No deploy.
# usage: tools/course_gates.sh
set -uo pipefail

PY="${PYTHON:-python}"
saved_stage="$(cat site.stage)"
saved_enabled="$(cat courses.enabled)"
log="$(mktemp)"
restore() { printf '%s\n' "$saved_stage" > site.stage; printf '%s\n' "$saved_enabled" > courses.enabled; rm -f "$log"; }
trap restore EXIT
status=0

case_run() { # <label> <stage> <enabled-line or empty>
  echo
  echo "=================== $1 ==================="
  printf '%s\n' "$2" > site.stage
  { printf '%s\n' "$saved_enabled" | grep '^#'; [ -n "$3" ] && printf '%s\n' "$3"; } > courses.enabled
  npm run -s build > "$log" 2>&1 || { echo "build failed"; tail -20 "$log"; status=1; return; }
  sed 's/\x1b\[[0-9;]*m//g' "$log" | grep -E '\[(course-switch|site-stage)\]' | sed -E 's/^[0-9:]+ +//'
  "$PY" tools/check_stage.py || status=1
  local staging; staging="$(mktemp -d)"
  bash tools/stage_functions.sh "$staging" || status=1
  rm -rf "$staging"
}

case_run "launch, Course 2 OFF" launch ""
case_run "launch, Course 2 ON" launch "beyond-the-receipt"
case_run "prelaunch, Course 2 listed (still nothing ships)" prelaunch "beyond-the-receipt"
echo
[ "$status" = 0 ] && echo "course gates: ok" || echo "course gates: FAIL"
exit "$status"
