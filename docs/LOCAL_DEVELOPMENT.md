# Wayfinder local development

Keep daily work on the Android emulator. Expo cloud builds and OTA publishing are reserved for an explicit release request.

## Start

Use Node.js and the Android SDK configured on the Mac. From the repository root, install workspace dependencies with `npm ci` if needed.

Start the existing emulator with `apps/mobile/scripts/start-emulator.command` if it is not already running. The script accepts an AVD name as its first argument.

In `apps/mobile`, run `npx expo run:android` to compile and install a local debug app and start Metro. This is a local native build and does not consume EAS build quota. If Android reports a signing conflict, stop and use a separate development emulator or configure a separate development application ID. Keep the signed app and its data intact.

For later sessions, run `npx expo start` in `apps/mobile` and open the installed debug app. Keep Metro running while editing. Fast Refresh applies most TypeScript and styling changes. If the debug app cannot reach Metro over USB or the emulator, check the connection and use `adb reverse tcp:8081 tcp:8081` where appropriate.

Recompile locally after native dependencies, native code or native configuration change. Wayfinder includes a native PDF module, so use the local debug build for full testing.

## Work across workspaces

Create a separate branch and Git worktree for each concurrent task. Begin from the agreed base branch and inspect `git status`. Keep ownership of files clear. Integrate changes through pull requests and test the combined result on the emulator.

Send changes as bullets

- Screen or feature — desired behavior.
- Bug — steps to reproduce and expected result.
- Design — screenshot or visual direction.
- Verification — local emulator, tests, and no cloud publishing.

## Verify and release

Run `npm test` from the repository root. In `apps/mobile`, run `npx tsc --noEmit` and `npx expo lint`. Check the affected flows on the emulator and preserve saved trips.

Commit and review the tested branch. Only when the user explicitly requests release, prepare a signed preview or compatible OTA update from the integrated revision. Native changes require a new compatible binary and runtime version. Keep the existing signing credentials and app identity for upgrades. Verify the release on a phone before calling it complete.
