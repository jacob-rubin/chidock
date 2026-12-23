#!/usr/bin/env bash
# Runs ChiDock in its own simulator, so checks never touch the app or data in yours.
set -euo pipefail

root=$(pwd -P)
run=${CHIDOCK_SIM_RUN:-}
state=${TMPDIR:-/tmp}/chidock-sim.$run
name="ChiDock UI check $run"
APP=com.jacobrubin.chidock
CLIENT='chidock://expo-development-client/?url=http%3A%2F%2Flocalhost%3A8081&__expo_disable_onboarding=1&__expo_disable_fab=1&__expo_disable_auto_launch=1'

usage() {
  cat >&2 <<'EOF'
Usage: sim.sh <command>
  start [device]     Create and start the simulator, print its handle for CHIDOCK_SIM_RUN.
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

need_sim() {
  [[ $run =~ ^[a-zA-Z0-9]{8}$ && -d $state && ! -L $state && -O $state ]] ||
    fail 'Set CHIDOCK_SIM_RUN to the handle printed by sim.sh start.'
  [[ $(cat "$state/root") == "$root" ]] || fail 'This run belongs to another checkout.'
  sim=$(cat "$state/device")
  [[ $sim =~ ^[0-9A-Fa-f-]{36}$ ]] || fail 'Invalid simulator identifier.'
  xcrun simctl list devices | grep -F " $name ($sim) (" >/dev/null ||
    fail 'Cannot verify simulator ownership.'
}

terminate() {
  local reason
  reason=$(xcrun simctl terminate "$sim" "$APP" 2>&1) ||
    [[ $reason == *'No such process'* || $reason == *'not running'* ]] ||
    fail 'Cannot stop ChiDock safely.'
}

launch() {
  xcrun simctl openurl "$sim" "$CLIENT" 2>/dev/null || fail 'Cannot open the development client.'
}

check_metro() {
  curl -sfi -m 5 http://localhost:8081/status | node -e '
    const response = require("node:fs").readFileSync(0, "utf8");
    const [headers, body] = response.split(/\r?\n\r?\n/);
    const project = headers.match(/^x-react-native-project-root: *(.+)$/im)?.[1];
    if (project !== encodeURI(process.cwd() + "/mobile") || body !== "packager-status:running")
      process.exit(1);
  ' || fail 'Expected Metro for this checkout on port 8081.'
}

start() {
  check_metro
  local dir workspace build=
  for dir in "$HOME"/Library/Developer/Xcode/DerivedData/ChiDock-*; do
    [[ -d $dir/Build/Products/Debug-iphonesimulator/ChiDock.app ]] || continue
    workspace=$(plutil -extract WorkspacePath raw -o - "$dir/info.plist" 2>/dev/null) || continue
    [[ $workspace == "$root/mobile/ios/ChiDock.xcworkspace" ]] || continue
    [[ -z $build ]] || fail 'Multiple builds match this workspace. Resolve the ambiguity first.'
    build=$dir/Build/Products/Debug-iphonesimulator/ChiDock.app
  done
  [[ -n $build ]] || fail 'No simulator build for this checkout. Run pnpm ios once.'

  state=$(mktemp -d "${TMPDIR:-/tmp}/chidock-sim.XXXXXXXX")
  run=${state##*.}
  name="ChiDock UI check $run"
  echo "$root" > "$state/root"
  sim=$(xcrun simctl create "$name" "$1")
  echo "$sim" > "$state/device"
  trap 'echo "Startup failed. Clean up with CHIDOCK_SIM_RUN=$run sim.sh stop" >&2' EXIT
  xcrun simctl bootstatus "$sim" -b >/dev/null
  xcrun simctl install "$sim" "$build"
  # Without this, iOS asks before it opens each link.
  xcrun simctl spawn "$sim" defaults write com.apple.launchservices.schemeapproval \
    'com.apple.CoreSimulator.CoreSimulatorBridge-->chidock' "$APP"
  launch
  trap - EXIT
  echo "$run"
}

seed() {
  local data
  data=$(node -e '
    const input = JSON.parse(require("node:fs").readFileSync(process.argv[1], "utf8"));
    if (!input || typeof input !== "object" || Array.isArray(input)) process.exit(1);
    const entries = Object.entries(input);
    const values = entries.map(([key, value]) => [key, JSON.stringify(value)]);
    // AsyncStorage keeps longer values in separate files.
    if (values.some(([, value]) => value.length > 1024)) process.exit(1);
    process.stdout.write(JSON.stringify(Object.fromEntries(values)));
  ' -- "$1" 2>/dev/null) || fail 'Expected a JSON object with values up to 1024 characters each.'
  local dir
  dir="$(xcrun simctl get_app_container "$sim" "$APP" data)/Library/Application Support/$APP/RCTAsyncLocalStorage_V1"
  terminate
  mkdir -p "$dir"
  printf '%s' "$data" >"$dir/manifest.json"
  launch
}

command=${1:-}
shift || true
case $command in
  start) start "${1:-iPhone 17e}" ;;
  open)
    [[ $# -eq 1 ]] || usage
    need_sim
    xcrun simctl openurl "$sim" "chidock://$1" 2>/dev/null || fail 'Cannot open screen.'
    ;;
  location)
    need_sim
    xcrun simctl privacy "$sim" grant location "$APP"
    xcrun simctl location "$sim" set 41.8781,-87.6298
    terminate
    launch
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
    need_sim
    xcrun simctl shutdown "$sim" 2>/dev/null || true
    xcrun simctl delete "$sim"
    rm "$state/root" "$state/device"
    rmdir "$state"
    ;;
  *) usage ;;
esac
