#!/usr/bin/env bash
# Dependencies must already be installed. Only this invocation loses networking.
set -euo pipefail
if [[ "$(uname -s)" != Linux || "$EUID" == 0 || "$#" == 0 ]]; then
  echo 'Run as a non-root Linux user: bash scripts/run-preview-isolated.sh <command> [args...]' >&2
  exit 1
fi
command_path="$(command -v "$1")"
shift
# Keep setup-node's executable path and browser cache, but do not inherit CI secrets.
# The namespace has no external interface or route; after enabling lo, drop root.
exec sudo unshare --net -- /bin/bash -c '
  set -euo pipefail
  ip link set lo up
  uid="$1"; gid="$2"; runtime_path="$3"; home="$4"
  shift 4
  exec setpriv --reuid="$uid" --regid="$gid" --init-groups \
    env -i PATH="$runtime_path" HOME="$home" NOVORA_PREVIEW_NET_ISOLATED=1 CI=true "$@"
' -- "$(id -u)" "$(id -g)" "$PATH" "$HOME" "$command_path" "$@"
