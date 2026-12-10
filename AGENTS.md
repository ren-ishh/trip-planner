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
