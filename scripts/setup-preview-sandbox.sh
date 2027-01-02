#!/usr/bin/env bash
# Run after Playwright installation, before executing any template code.
set -euo pipefail
if [[ "$(uname -s)" != Linux || "$EUID" == 0 ]]; then
  echo 'Run as a non-root Linux user after installing Playwright Chromium.' >&2
  exit 1
fi
# Ubuntu restricts user namespaces for downloaded Chromium builds. Allow only
# the installed executables; retain Chromium sandboxing and the host policy.
if [[ ! -f /proc/sys/kernel/apparmor_restrict_unprivileged_userns ]] ||
  [[ "$(cat /proc/sys/kernel/apparmor_restrict_unprivileged_userns)" != 1 ]]; then
  exit 0
fi
mapfile -t browsers < <(find "$HOME/.cache/ms-playwright" -type f   \( -name chrome -o -name chrome-headless-shell \))
if (( ${#browsers[@]} == 0 )); then
  echo 'Playwright Chromium executables not found.' >&2
  exit 1
fi
{
  printf 'abi <abi/4.0>,\ninclude <tunables/global>\n'
  for index in "${!browsers[@]}"; do
    printf 'profile novora-playwright-%s "%s" flags=(unconfined) {\n  userns,\n}\n'       "$index" "${browsers[$index]}"
  done
} | sudo tee /etc/apparmor.d/novora-playwright >/dev/null
sudo apparmor_parser -r /etc/apparmor.d/novora-playwright
