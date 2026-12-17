---
name: "Wayfinder — Quiet Luxury Travel Planner"
description: "Warm, calm, photo-forward editorial travel utility design system with alabaster canvas, ink black actions, terracotta accents, and soft sage status pills."
---

## Overview

Wayfinder is a quiet luxury, guest-first All-in-One Trip Planner inspired by boutique hospitality apps, Airbnb's editorial restraint, and Flighty's crisp precision. Depth comes from `1px` Warm Stone hairline borders (`#EBE7DF`) and soft tonal layering on a Warm Alabaster canvas (`#FAF8F5`)—no heavy drop shadows, no loud gradients, and no login or sign-up banners.

## Colors

The palette pairs a Warm Alabaster canvas (`#FAF8F5`) with Pure White cards (`#FFFFFF`) framed by subtle `1px` Warm Stone borders (`#EBE7DF`). Deep Ink Black (`#161514`) anchors headings and primary pill buttons, while Muted Warm Stone (`#6E6A63`) carries secondary metadata. Muted Terracotta (`#D4623F`) is reserved sparingly for route pins and subtle active accents, and Soft Sage (`#2E6F5E`) on Mist Sage (`#EDF5F2`) communicates confirmed and offline-ready states.

```yaml
colors:
  canvas: "#FAF8F5"
  on-canvas: "#161514"
  surface: "#FFFFFF"
  on-surface: "#161514"
  on-surface-muted: "#6E6A63"
  border-subtle: "#EBE7DF"
  primary: "#161514"
  on-primary: "#FFFFFF"
  primary-hover: "#2C2A28"
  accent: "#D4623F"
  accent-text: "#A94425"
  success: "#2E6F5E"
  success-tint: "#EDF5F2"
  on-success-tint: "#2E6F5E"
  draft-tint: "#F3F0EA"
  on-draft-tint: "#6E6A63"
  sand: "#F3EFE8"
  stone-track: "#EFECE6"
  timeline-line: "#DDD7CC"
  alert-tint: "#FBF4EB"
  alert-border: "#EFE0CC"
  outline: "#6E6A63"
```

## Typography

**Plus Jakarta Sans** with tight letter-spacing drives editorial screen titles and card headings, paired with **Inter** for calm body copy and `tabular-nums` for dates, night counts, and travel durations.

```yaml
typography:
  headline-lg:
    fontFamily: "Plus Jakarta Sans"
    fontSize: 30px
    fontWeight: 700
    lineHeight: 36px
    letterSpacing: -0.6px
  headline-lg-mobile:
    fontFamily: "Plus Jakarta Sans"
    fontSize: 26px
    fontWeight: 700
    lineHeight: 32px
    letterSpacing: -0.5px
  headline-md:
    fontFamily: "Plus Jakarta Sans"
    fontSize: 20px
    fontWeight: 700
    lineHeight: 26px
    letterSpacing: -0.3px
  title-md:
    fontFamily: "Plus Jakarta Sans"
    fontSize: 18px
    fontWeight: 600
    lineHeight: 24px
    letterSpacing: -0.25px
  body-lg:
    fontFamily: "Inter"
    fontSize: 16px
    fontWeight: 400
    lineHeight: 24px
    letterSpacing: 0px
  body-md:
    fontFamily: "Inter"
    fontSize: 14px
    fontWeight: 400
    lineHeight: 20px
    letterSpacing: 0px
  body-sm:
    fontFamily: "Inter"
    fontSize: 13px
    fontWeight: 400
    lineHeight: 18px
    letterSpacing: 0px
  label-lg:
    fontFamily: "Plus Jakarta Sans"
    fontSize: 15px
    fontWeight: 600
    lineHeight: 20px
    letterSpacing: -0.1px
  label-md:
    fontFamily: "Inter"
    fontSize: 13px
    fontWeight: 500
    lineHeight: 18px
    letterSpacing: 0px
  label-sm:
    fontFamily: "Inter"
    fontSize: 12px
    fontWeight: 500
    lineHeight: 16px
    letterSpacing: 0.1px
```

## Layout & Spacing

Mobile-first single-column layout (`390px` base viewport) with `20px` outer horizontal margins (`page-margin`), generous whitespace, and a `4px`/`8px` spacing rhythm. Primary pill buttons use a `52px` (`h-13` / `min-h-[52px]` -> `min-h-13` or `py-4`) comfortable touch height, and all navigation targets meet at least `48px`.

```yaml
spacing:
  gutter-xs: 4px
  gutter-sm: 8px
  gutter-md: 12px
  gutter-lg: 16px
  gutter-xl: 24px
  section: 32px
  page-margin: 20px
```

## Elevation & Depth

Depth is achieved exclusively through `1px` Warm Stone hairline borders (`#EBE7DF`) and soft tonal contrast between Warm Alabaster (`#FAF8F5`) and Pure White (`#FFFFFF`)—no heavy drop shadows and no loud gradients. Floating status pills over photography may use subtle translucent white (`bg-surface/90`), while bottom navigation bars remain crisp opaque white with a `1px` top border.

## Shapes

Editorial cards use a soft `20px` corner radius (`rounded-lg`), inner thumbnails use `12px` (`rounded-md`), and primary CTAs and status badges use full pill geometry (`rounded-full`).

```yaml
rounded:
  sm: 8px
  DEFAULT: 12px
  md: 12px
  lg: 20px
  xl: 24px
  full: 9999px
```

## Motion & Micro-interaction

Transitions are quiet and immediate (`100ms` `ease-out` on color and opacity). Nothing bounces or pulses; the offline-ready sage dot remains calm and static.

```yaml
motion:
  state-change:
    duration: 100ms
    delay: 0ms
    timingFunction: ease-out
  surface-enter:
    duration: 200ms
    delay: 0ms
    timingFunction: cubic-bezier(0.2, 0, 0, 1)
```

## Voice & Content Strategy

- **Tone of voice:** Quiet, warm, effortless, and editorial. No marketing slogans or login prompts.
- **Numbers, dates, and units:** Tabular numerals (`tabular-nums`) for all dates, night counts, and time saved (`Dec 20 – 24 · 4 nights`, `12 places · 2h 15m saved`).
- **Guest-first rule:** Never display sign-in, sign-up, or account sync banners.

## Components

Component implementations live as individual HTML sticker sheet files in
`components/`. Each file contains the canonical, styled HTML components with
`<!-- COMPONENT: name -->` comment markers. Read each file before use.

- **Badge** → `@components/badge.html` — `badge-numeric`, `badge-dot`, `badge-status`, `badge-success`
- **Button** → `@components/button.html` — `button-primary`, `button-icon`, `button-with-icon`
- **Card** → `@components/card.html` — `card-elevated`, `card-action`, `card-interactive`, `card-interactive-2`
- **Tabs** → `@components/tabs.html` — `tabs-horizontal`, `tabs-with-icon`
- **Typography** → `@components/typography.html` — `typography-display`, `typography-body`, `typography-label`
