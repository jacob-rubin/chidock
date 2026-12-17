#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")/.."

pnpm exec expo prebuild --platform ios --clean
xcodebuild \
  -workspace ios/ChiDock.xcworkspace \
  -scheme ChiDock \
  -configuration Debug \
  -sdk iphonesimulator \
  -destination 'generic/platform=iOS Simulator' \
  CODE_SIGNING_ALLOWED=NO \
  -quiet \
  build

echo 'PASS ios build'
