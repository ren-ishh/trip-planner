# Stitch UI Reference Files (Read-Only)

Visual and layout references exported from Google Stitch for Milestone 1 screens, paired with `../DESIGN.md`.

Rules for agents:
- Use `docs/DESIGN.md` as the source of truth for colors, typography, spacing, and radii (`apps/mobile/src/theme/tokens.ts`).
- Use `01-my-trips.html` through `04-timeline.html` for layout hierarchy, component grouping, and copy only.
- NEVER copy HTML tags, CSS, or Tailwind classes into `apps/mobile`. Implement everything in Expo React Native (`View`, `Text`, `Pressable`, `StyleSheet`).
