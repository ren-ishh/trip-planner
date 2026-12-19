# Rules for all coding agents
Read first: docs/HANDOFF.md, docs/API_CONTRACT.md, packages/shared/src/index.ts.
- Touch ONLY your owned folders (given in your task). Never edit packages/shared. Need a schema change? Stop, write it in PR description under "Contract request".
- Zero client secrets: no API keys in apps/mobile. All Google/third-party calls go through apps/api.
- No fake data silently. Fixtures only behind explicit env flag, and responses must carry source:"fixture".
- Validate all API responses with shared Zod schemas.
- Run `npx expo ...` only inside apps/mobile. Never run `npm audit fix --force`.
- Do not add dependencies without listing them in the PR.
- Before commit: typecheck + tests for your area pass. Small commits. Branch + PR, never push to main.
- Offline-first: mobile reads local SQLite, never blocks UI on network.

## Default development workflow

- Work locally on the Android emulator with Metro and a local debug build. Do not run EAS cloud builds, submit apps, publish OTA updates, or deploy services unless the user explicitly requests that release action.
- Keep iterating on UI and JavaScript in the running local development app using Fast Refresh. Rebuild locally only when native code, native dependencies or native configuration changes require it. Preserve existing app data and signing identities.
- Keep changes on a feature branch. Use a separate Git worktree and branch for each concurrent workspace. Inspect status before editing, and never overwrite another workspace's changes.
- Run the relevant tests, typecheck and lint before committing. Review the diff and report verification and any remaining issues.
- Treat the signed phone preview as a release step. Batch changes and build only when the user requests a release. Keep the existing Expo project, package ID and signing credentials for upgrades.

## Request format

Users may describe changes with bullet points, also called dots. Treat each bullet as a task, track its completion, and verify the combined result. Ask only when a missing detail blocks useful progress.

Example

- Home — make trip cards smaller.
- Explore — add a restaurant filter.
- Checklist — fix changes not persisting.
- Verify — test in the local emulator. Do not build or publish on Expo.
