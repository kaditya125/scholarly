#!/usr/bin/env bash
# Sends today's study reminders: asks the local API for one page of students after another.
# Safe to run twice on the same day, the server sends each reminder once.
#
#   LIMIT=50        students per page (the server allows up to 200)
#   MAX_PAGES=400   stop after this many pages; LIMIT=1 MAX_PAGES=1 is a trial with one student
set -euo pipefail

ENV_FILE="${ENV_FILE:-/var/www/sadhya/backend-firestore/.env}"
API="${API:-http://127.0.0.1:8080/api/companion/evaluate}"
LIMIT="${LIMIT:-50}"
MAX_PAGES="${MAX_PAGES:-400}"
RETRIES="${RETRIES:-5}"

# Only this one value is read; the file is never executed.
secret=$(sed -n 's/^CRON_SECRET=//p' "$ENV_FILE" | tail -n 1 | tr -d '\r')
secret="${secret%\"}"; secret="${secret#\"}"; secret="${secret%\'}"; secret="${secret#\'}"
[ -n "$secret" ] || { echo "CRON_SECRET is missing in $ENV_FILE" >&2; exit 1; }

number() { sed -n "s/.*\"$1\":\([0-9]\{1,\}\).*/\1/p" <<<"$2"; }

after=''; pages=0; evaluated=0; sent=0; failed=0
while :; do
  # The secret goes in through stdin, so it never shows in the process list or the log.
  # Retries cover a deploy that restarts the API at this moment.
  if ! body=$(printf 'x-cron-secret: %s\n' "$secret" | curl -sS --fail -X POST -H @- --max-time 180 \
      --retry "$RETRIES" --retry-delay 10 --retry-connrefused "$API?limit=$LIMIT${after:+&after=$after}"); then
    echo "Stopped on page $((pages + 1)): sent=$sent evaluated=$evaluated" >&2; exit 1
  fi
  n=$(number evaluated "$body")
  [ -n "$n" ] || { echo "Unexpected answer from the API" >&2; exit 1; }
  pages=$((pages + 1)); evaluated=$((evaluated + n))
  sent=$((sent + $(number sent "$body"))); failed=$((failed + $(number failed "$body")))

  grep -q '"next":null' <<<"$body" && break
  # The server ignores an id it does not accept and would start again from the first student.
  next=$(sed -n 's/.*"next":"\([A-Za-z0-9_-]\{1,128\}\)".*/\1/p' <<<"$body")
  if [ -z "$next" ] || [ "$next" = "$after" ]; then
    echo "Cannot continue after page $pages: sent=$sent evaluated=$evaluated" >&2; exit 1
  fi
  after="$next"
  if [ "$pages" -ge "$MAX_PAGES" ]; then echo "Stopped at MAX_PAGES=$MAX_PAGES, more students remain"; break; fi
done
echo "Reminders: sent=$sent evaluated=$evaluated failed=$failed pages=$pages"
