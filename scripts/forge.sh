#!/usr/bin/env bash
set -euo pipefail
export PATH="/opt/homebrew/bin:$PATH"
if [ -f "/Users/quan/code/env/atlassian.env" ]; then
  set -a
  # shellcheck disable=SC1091
  source "/Users/quan/code/env/atlassian.env"
  set +a
fi
exec npx forge "$@"
