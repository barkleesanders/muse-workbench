#!/usr/bin/env bash
set -euo pipefail
script_dir="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
if ! command -v node >/dev/null 2>&1; then
  printf '%s\n' 'Muse Workbench requires Node.js 22 or newer. Install Node from https://nodejs.org/en/download, then rerun this command.' >&2
  exit 1
fi
exec node "$script_dir/scripts/install.mjs" "$@"
