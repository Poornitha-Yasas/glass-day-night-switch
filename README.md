# Glass Day & Night Switch

A tactile, glassy day and night toggle built with plain React, a single HTML5 Canvas 2D pixel morph, and pure CSS. Clicking, dragging, or using the keyboard glides the knob on a damped harmonic spring while a pixel moon bursts into loose particles and reassembles into a pixel sun, a coupled neon edge light swings from electric blue to warm amber, and the entire page fades smoothly between night and day.

**Live Demo:** https://poornitha-yasas.github.io/glass-day-night-switch/

## Features

- **Coupled Double-Rim Optical Edge Light** — A single orbiting light angle drives the outer track filament, tight halo, contour bloom, recessed gutter illumination, secondary knob bevel rim, angled diagonal refraction beam, and corner bounce wash across both dark and light modes.
- **Single-Canvas Pixel Moon ↔ Sun Morph** — Renders a crisp 17×17 logical pixel moon (white crescent, 50% checkerboard dithered dark side, and 3 twinkling stars) that bursts into deterministic loose particles mid-flight with velocity drag lag and mid-drag hover shimmer before snapping sharply into a pixel sun (rounded 7×7 core with 4 cardinal and 4 diagonal rays).
- **Damped Spring Physics & Velocity Stretch** — A `requestAnimationFrame` harmonic spring solver stored in refs (zero per-frame React re-renders) powers crisp launches, subtle elastic overshoot, horizontal squash-and-stretch proportional to speed, and idle sleep in Day mode.
- **Click, Drag, Flick & Keyboard Support** — Supports tap/click toggling, pointer-captured dragging with soft rubber-band resistance and flick velocity handoff, plus native accessible keyboard controls (`Space`, `Enter`, `ArrowLeft`, `ArrowRight`, `Home`, `End`).
- **Zero-FOUC Persistence & Cross-Tab Sync** — An inline `<head>` script reads `localStorage` (`glass-day-night-theme`) before first paint to set `data-theme` and `<meta name="color-scheme">` without flashing, and stays synchronized across open tabs via the `storage` event.
- **Accessibility & Reduced Motion** — Implements `<button role="switch" aria-checked="...">`, high-contrast `:focus-visible` outlines, a `@media (forced-colors: active)` fallback, and full `prefers-reduced-motion` support (instant spring settle and crossfade without scatter).

## Tech Stack

- **Framework & Build:** React 19, TypeScript 5.8, Vite 6
- **Rendering & Physics:** HTML5 Canvas 2D, custom 2nd-order damped spring solver (`requestAnimationFrame`)
- **Styling:** Plain CSS3 (concentric squircle geometry, `backdrop-filter`, GPU-rotated conic rims, `mask-composite: exclude`, dual-layer crossfading backdrops)
- **Zero Extra UI/Animation Libraries** — No Tailwind, Framer Motion, or GSAP

## Quick Start

### Prerequisites

- **Node.js** 20+ and **npm**

### Run Locally

```bash
git clone https://github.com/Poornitha-Yasas/glass-day-night-switch.git
cd glass-day-night-switch
npm install
npm run dev
```

Open the local URL printed by Vite (by default `http://localhost:5173`).

## Controls & Interactions

| Input / Control | Action |
| :--- | :--- |
| Click / tap switch | Toggles between Night and Day with a spring launch and pixel burst |
| Drag knob horizontally | Scrubs continuously across the morph, neon swing, and page fade with rubber-band overshoot and flick momentum |
| `Space` / `Enter` | Toggles Night / Day when the switch is focused |
| `ArrowRight` / `End` | Switches to Day mode |
| `ArrowLeft` / `Home` | Switches to Night mode |

## Available Scripts

| Command | Description |
| :--- | :--- |
| `npm run dev` | Start the Vite development server |
| `npm run build` | Typecheck via `tsc -b` and emit the production bundle to `dist/` |
| `npm run typecheck` | Run TypeScript type checking (`tsc --noEmit`) without emitting files |
| `npm run preview` | Preview the built `dist/` app locally |

## Project Structure

```text
.
├── .github/
│   └── workflows/
│       └── deploy.yml         # Automated GitHub Pages build & deploy workflow
├── public/
│   └── favicon.svg            # Custom rounded glass switch SVG favicon
├── src/
│   ├── styles/
│   │   └── switch.css         # Concentric geometry, optical lighting & responsive styles
│   ├── App.tsx                # Root stage, theme persistence & cross-tab sync
│   ├── DayNightSwitch.tsx     # Spring physics, pointer drag, keyboard & neon light engine
│   ├── main.tsx               # React entry point
│   ├── pixelArt.ts            # Single-canvas 17×17 pixel moon/sun & burst particle engine
│   └── vite-env.d.ts          # Vite client type declarations
├── .gitignore                 # Node, Vite build & editor ignore rules
├── index.html                 # Zero-FOUC theme bootstrap & document metadata
├── package.json               # Dependencies and npm scripts
├── tsconfig.json              # TypeScript project references
└── vite.config.ts             # Vite config (relative base: "./")
```

## Local Storage & Accessibility

| Key | Values | Purpose |
| :--- | :--- | :--- |
| `glass-day-night-theme` | `"night"` \| `"day"` | Persists the selected theme and syncs across browser tabs |

No backend, database, or environment variables are required. High-contrast `:focus-visible` outlines, Windows High Contrast (`forced-colors: active`), and `prefers-reduced-motion: reduce` are supported out of the box.
