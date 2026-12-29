# Sourced by run.sh before Expo generates the iOS project.
native_key() {
  local fingerprint xcode
  fingerprint=$(node -e '
    const { createProjectHashAsync } = require("expo/fingerprint");
    createProjectHashAsync(process.cwd(), { platforms: ["ios"], silent: true })
      .then(hash => process.stdout.write(hash));
  ') || return 1
  [[ $fingerprint =~ ^[a-f0-9]+$ ]] || return 1
  xcode=$(xcodebuild -version) || return 1
  printf '%s\n' "$fingerprint" "$xcode" "$(uname -m)" | shasum -a 256 | cut -d ' ' -f 1
}

save_native_app() {
  local cache=$CHIDOCK_E2E_CACHE
  mkdir -p "$cache" || return 1
  # A restored app cannot run until Metro supplies a fresh bundle.
  tar -cf "$cache/app.tar.tmp" --exclude=ChiDock.app/main.jsbundle \
    -C "$(dirname "$app")" ChiDock.app || return 1
  rm -f "$cache/key" || return 1
  mv "$cache/app.tar.tmp" "$cache/app.tar" || return 1
  echo "$1" > "$cache/key"
}

repack_app() {
  local source=$logs_folder/native
  local output=$logs_folder/ChiDock.app
  mkdir "$source" || return 1
  tar -xf "$CHIDOCK_E2E_CACHE/app.tar" -C "$source" || return 1
  npx --yes @expo/repack-app@0.11.0 --platform ios --js-bundle-only --embed-bundle-assets \
    --source-app "$source/ChiDock.app" --output "$output" || return 1
  [[ -x $output/ChiDock && -s $output/main.jsbundle ]] || return 1
  app=$output
}

prepare_app() {
  local cache=${CHIDOCK_E2E_CACHE:-}
  local key
  if [[ -z $cache || -d ios ]]; then
    build_app
    return
  fi
  if ! key=$(native_key 2>/dev/null) || [[ -z $key ]]; then
    echo 'Could not fingerprint the app. Building from source.'
    build_app
    return
  fi
  if [[ -f $cache/key && $(cat "$cache/key") == "$key" ]]; then
    echo 'Repacking the cached simulator app with current JavaScript and assets'
    if repack_app >/dev/null 2>&1; then
      return
    fi
    echo 'Repack failed. Building from source.'
  fi
  build_app
  save_native_app "$key" || echo 'Could not cache the simulator app' >&2
}
