#!/bin/bash
# Launch without a stale DNS snapshot. Does not wipe the AVD or change macOS DNS.
set -eu
sdk="${ANDROID_HOME:-${ANDROID_SDK_ROOT:-$HOME/Library/Android/sdk}}"
emulator="$sdk/emulator/emulator"
avd="${1:-Medium_Phone_API_37.0}"
if ! "$emulator" -list-avds | grep -Fxq "$avd"; then
  echo "Choose an installed virtual device and pass its name as the first argument."
  "$emulator" -list-avds
  exit 1
fi
exec "$emulator" "@$avd" -dns-server "${EMULATOR_DNS:-1.1.1.1,8.8.8.8}" -no-snapshot-load
