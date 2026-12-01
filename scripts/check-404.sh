#!/usr/bin/env bash
set -euo pipefail

BASE_URL="${1:-http://localhost:8788}"
BASE_URL="${BASE_URL%/}"

FAILURES=0

pass() {
  echo "PASS: $1"
}

fail() {
  echo "FAIL: $1"
  FAILURES=$((FAILURES + 1))
}

check_status() {
  local path="$1"
  local expected="$2"
  local code
  code="$(curl -s -o /dev/null -w "%{http_code}" "${BASE_URL}${path}")"
  if [ "$code" = "$expected" ]; then
    pass "GET ${path} -> HTTP ${code} (expected ${expected})"
  else
    fail "GET ${path} -> HTTP ${code} (expected ${expected})"
  fi
}

echo "Checking Oops Lane 404 gates against ${BASE_URL}..."

# 1. Required 200 and 404 routes
check_status "/" "200"
check_status "/about/" "200"
check_status "/ghost" "404"
check_status "/deep/lost/page" "404"
check_status "/a/b/c/d/e" "404"
check_status "/weird%20path" "404"
check_status "/ghost/" "404"

# 2. Fetch bodies for content & asset checks
HOME_HTML="$(curl -s "${BASE_URL}/")"
NOT_FOUND_HTML="$(curl -s "${BASE_URL}/deep/lost/page")"

# 3. 404 body contains Home link and "404"
if echo "$NOT_FOUND_HTML" | grep -q 'href="/"'; then
  pass '404 body contains Home link (href="/")'
else
  fail '404 body missing Home link (href="/")'
fi

if echo "$NOT_FOUND_HTML" | grep -q '404'; then
  pass '404 body contains "404"'
else
  fail '404 body missing "404"'
fi

# 4. Every CSS/JS referenced by 404.html must be root-absolute and return 200
ASSETS="$(echo "$NOT_FOUND_HTML" | grep -oE '(href|src)="[^"]+\.(css|js)"' | sed -E 's/^(href|src)="([^"]+)"$/\2/' || true)"
if [ -z "$ASSETS" ]; then
  fail "404.html references no CSS or JS files"
else
  while IFS= read -r asset; do
    [ -z "$asset" ] && continue
    case "$asset" in
      /*)
        check_status "$asset" "200"
        ;;
      *)
        fail "Asset reference in 404.html is not root-absolute: ${asset}"
        ;;
    esac
  done <<< "$ASSETS"
fi

# 5. No <img> or external asset in index.html or 404.html
for page_name in "index.html" "404.html"; do
  if [ "$page_name" = "index.html" ]; then
    CONTENT="$HOME_HTML"
  else
    CONTENT="$NOT_FOUND_HTML"
  fi

  if echo "$CONTENT" | grep -qi '<img'; then
    fail "${page_name} contains an <img> tag (external/broken images prohibited)"
  else
    pass "${page_name} has no <img> tags"
  fi

  # Check any external src/href other than outbound haX.baby link
  EXT_REFS="$(echo "$CONTENT" | grep -oiE '(src|href)="https?://[^"]+"' | grep -vi 'href="https://hax\.baby' || true)"
  if [ -n "$EXT_REFS" ]; then
    fail "${page_name} contains unexpected external asset/link: ${EXT_REFS}"
  else
    pass "${page_name} has no external asset requests"
  fi
done

# 6. haX.baby in footer of both pages and NOT in any <title>
for page_name in "index.html" "404.html"; do
  if [ "$page_name" = "index.html" ]; then
    CONTENT="$HOME_HTML"
  else
    CONTENT="$NOT_FOUND_HTML"
  fi

  FOOTER="$(echo "$CONTENT" | tr '\n' ' ' | grep -oi '<footer.*</footer>' || true)"
  TITLE="$(echo "$CONTENT" | tr '\n' ' ' | grep -oi '<title>.*</title>' || true)"

  if echo "$FOOTER" | grep -q 'haX\.baby'; then
    pass "${page_name} footer includes haX.baby"
  else
    fail "${page_name} footer missing haX.baby"
  fi

  if echo "$TITLE" | grep -qi 'hax\.baby'; then
    fail "${page_name} <title> must NOT contain haX.baby"
  else
    pass "${page_name} <title> does not contain haX.baby"
  fi
done

echo "---"
if [ "$FAILURES" -eq 0 ]; then
  echo "ALL CHECKS PASSED"
  exit 0
else
  echo "${FAILURES} CHECK(S) FAILED"
  exit 1
fi
