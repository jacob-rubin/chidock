#!/usr/bin/env bash
# Builds the app with stubbed API responses and runs the Maestro flows in a new simulator.
#
# Usage from the repo root:
#   pnpm e2e:ios                           Build the app and run every flow
#   pnpm e2e:ios full-ride                 Build the app and run one flow
#   pnpm e2e:ios --skip-build full-ride    Run one flow with the last build
#   pnpm e2e:ios --headless                Run without showing the simulator, as Codemagic does
set -euo pipefail
cd "$(dirname "$0")/.."

# A production value in the shell must not reach a build with stubs.
export APP_ENV=development

temporary_folder=${TMPDIR:-/tmp}
# Kept for --skip-build. The hash of its path gives each checkout its own build.
build_folder=$temporary_folder/chidock-e2e-build-$(pwd | shasum | cut -c1-8)
app=$build_folder/Build/Products/Release-iphonesimulator/ChiDock.app
# Lets a new build reuse code that Xcode has already compiled.
compiled_code=$HOME/.cache/chidock/compiled-code

# Five minutes, in milliseconds. Codemagic's Macs can be slow to start Maestro's helper app.
driver_timeout=300000

# Set by main and removed by clean_up.
logs_folder=
simulator=

clean_up() {
  if [[ -n $simulator ]]; then
    xcrun simctl delete "$simulator" || true
  fi
  if [[ -n $logs_folder ]]; then
    # Maestro's Xcode helper can outlive it and keep writing logs here.
    pkill -9 -f "$logs_folder" || true
    rm -rf "$logs_folder"
  fi
}

check_flow_exists() {
  if [[ -f .maestro/$1.yaml ]]; then
    return
  fi
  echo 'Unknown flow. Choose one of these:' >&2
  for flow in .maestro/*.yaml; do
    echo "  $(basename "$flow" .yaml)" >&2
  done
  exit 2
}

build_app() {
  echo 'Building the app'
  local started=$SECONDS
  if [[ ! -d ios/ChiDock.xcworkspace ]]; then
    pnpm exec expo prebuild --platform ios
  fi

  # The Metro config adds the stubs. The API address is unreachable, so a missing stub
  # cannot call a real API. Skipping .env files keeps a developer's debug token out.
  export EXPO_OVERRIDE_METRO_CONFIG=$PWD/e2e/metro.config.js
  export API_BASE_URL=http://e2e.invalid
  export EXPO_NO_DOTENV=1

  if ! xcodebuild build -quiet \
    -workspace ios/ChiDock.xcworkspace \
    -scheme ChiDock \
    -configuration Release \
    -destination 'generic/platform=iOS Simulator' \
    -derivedDataPath "$build_folder" \
    CODE_SIGNING_ALLOWED=NO \
    ARCHS="$(uname -m)" \
    COMPILATION_CACHE_ENABLE_CACHING=YES \
    COMPILATION_CACHE_CAS_PATH="$compiled_code" >"$logs_folder/build" 2>&1; then
    cat "$logs_folder/build" >&2
    exit 1
  fi
  echo "Built the app in $((SECONDS - started)) seconds"
}

# Returns before the simulator has booted, so it can boot while the app builds.
start_simulator() {
  simulator=$(xcrun simctl create 'ChiDock e2e' "${E2E_DEVICE:-iPhone 17e}")
  xcrun simctl boot "$simulator"
}

install_app() {
  echo 'Waiting for the simulator'
  local started=$SECONDS
  xcrun simctl bootstatus "$simulator" >/dev/null
  xcrun simctl install "$simulator" "$app"
  echo "Waited $((SECONDS - started)) seconds"
}

# Xcode 27 shows simulators in Device Hub, which opens one from its identifier.
show_simulator() {
  open "devices://device/open?id=$simulator" ||
    echo 'Could not open Device Hub. The flows will run without it.' >&2
}

# All flows share one Maestro session, because each start takes several seconds.
# Prints only flow names and times, because the rest of Maestro's output contains
# locations, searches and destinations.
run_flows() {
  # Maestro also writes logs to the home and temporary folders, so both point here.
  # The report format makes Maestro print one result line per flow.
  JAVA_TOOL_OPTIONS="-Duser.home=$logs_folder -Djava.io.tmpdir=$logs_folder" \
    MAESTRO_CLI_NO_ANALYTICS=1 \
    MAESTRO_DRIVER_STARTUP_TIMEOUT="$driver_timeout" \
    "$maestro" --device "$simulator" test --no-ansi \
    --format junit --output "$logs_folder/report.xml" "$@" 2>&1 |
    grep --line-buffered -oE '^\[(Passed|Failed)\] [a-z-]+ \([^)]*\)'
}

main() {
  local skip_build=false
  local headless=false
  local flows=()
  for argument in "$@"; do
    if [[ $argument == --skip-build ]]; then
      skip_build=true
    elif [[ $argument == --headless ]]; then
      headless=true
    else
      check_flow_exists "$argument"
      flows+=(".maestro/$argument.yaml")
    fi
  done
  if [[ ${#flows[@]} -eq 0 ]]; then
    flows=(.maestro/*.yaml)
  fi

  maestro=$(bash e2e/install-maestro.sh)
  trap clean_up EXIT
  logs_folder=$(mktemp -d "$temporary_folder/chidock-maestro-XXXXXX")

  start_simulator
  if [[ $skip_build == false ]]; then
    build_app
  fi
  install_app
  if [[ $headless == false ]]; then
    show_simulator
  fi

  echo 'Running the flows'
  local started=$SECONDS
  if ! run_flows "${flows[@]}"; then
    echo 'Some flows failed or did not run' >&2
    exit 1
  fi
  echo "Ran the flows in $((SECONDS - started)) seconds"
}

main "$@"
