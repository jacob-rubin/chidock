# chidock

chidock is a small project for checking Divvy bike-share dock availability in Chicago. It uses Divvy's public [GBFS 2.3](https://gbfs.lyft.com/gbfs/2.3/chi/gbfs.json) feeds (station information and station status) to show where bikes and open docks are.

> This repo is in its early stages, so expect things to change.

## iOS app

After the one-time Xcode and CocoaPods setup, run `pnpm install` and `pnpm ios` from the repository root to build and launch the app in the iOS simulator. See [the mobile app guide](apps/mobile/README.md) for setup, daily Xcode simulator development, Fast Refresh verification, and troubleshooting.
