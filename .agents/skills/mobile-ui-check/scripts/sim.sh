#!/usr/bin/env bash
# Runs ChiDock in its own simulator, so checks never touch the app or data in yours.
set -euo pipefail

NAME='ChiDock UI check'
APP=com.jacobrubin.chidock
CLIENT='chidock://expo-development-client/?url=http%3A%2F%2Flocalhost%3A8081&__expo_disable_onboarding=1&__expo_disable_fab=1&__expo_disable_auto_launch=1'

usage() {
  cat >&2 <<'EOF'
Usage: sim.sh <command>
  start [device]     Create and start the simulator, install the latest build and open it.
                     The default device is "iPhone 17e". Metro must be running.
  open <route>       Open a screen, such as search or plan?purpose=commute
  location           Allow location and place the simulator in the Loop
  seed <file.json>   Replace the app's saved data. Maps each AsyncStorage key to its value.
  text <size>        Set the text size: default or largest
  shot <file.png>    Save a screenshot
  stop               Delete the simulator and everything in it
EOF
  exit 2
}

fail() {
  echo "$1" >&2
  exit 1
}

find_sim() {
  xcrun simctl list devices | sed -nE "s/^ *$NAME \(([0-9A-F-]{36})\).*/\1/p" | head -n 1
}

need_sim() {
  sim=$(find_sim)
  [[ -n $sim ]] || fail 'The simulator is not running. Run sim.sh start first.'
}

reload() {
  xcrun simctl terminate "$sim" "$APP" 2>/dev/null || true
  xcrun simctl openurl "$sim" "$CLIENT"
}

start() {
  curl -sf -m 5 http://localhost:8081/status >/dev/null ||
    fail 'Metro is not running. Start it with: pnpm --filter @chidock/mobile exec expo start --dev-client'
  local build
  # shellcheck disable=SC2012 # These paths have no unusual characters, and ls sorts by date.
  build=$(ls -td "$HOME"/Library/Developer/Xcode/DerivedData/ChiDock-*/Build/Products/Debug-iphonesimulator/ChiDock.app 2>/dev/null | head -n 1) || true
  [[ -n $build ]] || fail 'No simulator build found. Run pnpm ios once.'
  echo "Using the build from $(date -r "$build" '+%Y-%m-%d %H:%M'). Run pnpm ios if native packages changed since."

  sim=$(find_sim)
  [[ -n $sim ]] || sim=$(xcrun simctl create "$NAME" "$1")
  xcrun simctl bootstatus "$sim" -b >/dev/null
  xcrun simctl install "$sim" "$build"
  # Without this, iOS asks before it opens each link.
  xcrun simctl spawn "$sim" defaults write com.apple.launchservices.schemeapproval \
    'com.apple.CoreSimulator.CoreSimulatorBridge-->chidock' "$APP"
  reload
  echo "Started \"$NAME\". Its window is in Device Hub, or Simulator in older Xcode."
}

seed() {
  local data
  data=$(node -e '
    const entries = Object.entries(JSON.parse(require("node:fs").readFileSync(process.argv[1], "utf8")));
    const values = entries.map(([key, value]) => [key, JSON.stringify(value)]);
    // AsyncStorage keeps longer values in separate files.
    const long = values.find(([, value]) => value.length > 1024);
    if (long) throw new Error(long[0] + " is over 1024 characters. Use less data.");
    process.stdout.write(JSON.stringify(Object.fromEntries(values)));
  ' "$1")
  local dir
  dir="$(xcrun simctl get_app_container "$sim" "$APP" data)/Library/Application Support/$APP/RCTAsyncLocalStorage_V1"
  xcrun simctl terminate "$sim" "$APP" 2>/dev/null || true
  rm -rf "$dir"
  mkdir -p "$dir"
  printf '%s' "$data" >"$dir/manifest.json"
  reload
}

command=${1:-}
shift || true
case $command in
  start) start "${1:-iPhone 17e}" ;;
  open)
    [[ $# -eq 1 ]] || usage
    need_sim
    xcrun simctl openurl "$sim" "chidock://$1"
    ;;
  location)
    need_sim
    xcrun simctl privacy "$sim" grant location "$APP"
    xcrun simctl location "$sim" set 41.8781,-87.6298
    reload
    ;;
  seed)
    [[ $# -eq 1 ]] || usage
    need_sim
    seed "$1"
    ;;
  text)
    need_sim
    case ${1:-} in
      default) xcrun simctl ui "$sim" content_size large ;;
      largest) xcrun simctl ui "$sim" content_size accessibility-extra-extra-extra-large ;;
      *) usage ;;
    esac
    ;;
  shot)
    [[ $# -eq 1 ]] || usage
    need_sim
    xcrun simctl io "$sim" screenshot "$1" 2>/dev/null
    ;;
  stop)
    sim=$(find_sim)
    [[ -n $sim ]] || exit 0
    xcrun simctl shutdown "$sim" 2>/dev/null || true
    xcrun simctl delete "$sim"
    ;;
  *) usage ;;
esac
