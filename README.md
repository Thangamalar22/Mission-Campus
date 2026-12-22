# Mission: Campus

> *"You know your destination, but you never know what your journey will bring!"*

A 2D pixel-art journey game for all ages built with **Phaser 3**, **TypeScript**, and **Vite**. Runs smoothly in desktop and phone browsers (landscape), with **no backend** — settings, preferences, and achievements are saved in `localStorage`.

## Levels
1. **Level 1: Pack and Leave Home** — Search the 3-room home (**Kitchen · Bedroom · Entrance**), handle surprises (`power cut`, `phone not charged`, `hidden keys`, `water supply interruption`), read weather clues from the window & radio, and pack your **4×4 grid backpack**.
2. **Level 2: Catch the Bus** — Avoid or jump over puddles, shelter under the canopy (or open your packed umbrella), handle `delayed bus`, `overcrowded bus`, `wrong route number`, or `sudden rain`, and board the right cream-and-teal bus.
3. **Level 3: Travel in the Bus** — Keep balance during braking, turns, and potholes, hold poles/straps (or sit when a seat opens), handle `fare change needed`, `bag snagged`, `blocked exit`, or `helping a passenger`, and ring the bell at the right stop.
4. **Level 4: The Unexpected** — Handle a seeded road situation (`waterlogging`, `road work`, `flat tyre`, `procession`, `traffic signal failure`, plus breakdowns/jams/diversions): wait for the bus, hail an auto-rickshaw, or dash on foot past obstacles.
5. **Level 5: Reach Campus** — Clear the gate (`closed main gate`, `queue at security`, ID search or visitor register), navigate `classroom changed` (affected by whether your phone stayed charged or you helped a passenger!), and reach the right room for one of **6 endings**: `Early`, `On Time`, `Just in Time`, `Late`, `Missed Attendance`, or `Gave Up`.

## Features
- **Main Menu** with `New Journey`, `Enter Journey Code`, `Achievements` (6 saved in `localStorage`), `Settings`, and a short skippable **How to Move** guide.
- **4 Playable Characters** of different ages & genders, each with a visible small ability:
  - **Maya** (Teen · Female): `+12% walk & jump agility`
  - **Arjun** (Adult · Male): `-30% rain wear on bag`
  - **Elena** (Mid-Aged · Female): `-25% backpack weight slow`
  - **Arthur** (Senior · Male): `-20% bus & auto fares`
- **4 Difficulties** loaded from `public/data/difficulties.json`: `Easy`, `Normal`, `Hard`, `Expert`.
- **Seeded Journey Codes** (e.g. `CQ-N-42B719-C`) recreate the exact same weather, hiding spots, bus schedule, events, obstacles, and target classroom door.
- **Accessibility & Mobile**: Pause (`P`/`Esc`), sound toggle, large text, reduced motion, and on-screen landscape joystick + action buttons.

## Controls
- **Move**: `WASD` / Arrow keys (or on-screen joystick on touch screens)
- **Jump / Ring Bus Bell**: `Space` (or `JUMP` / `BELL` button)
- **Use / Hold Pole / Board / Talk / Umbrella**: `E` (or `USE` / `HOLD` button)
- **Open Backpack**: `B` or top-right bag button (`R` rotates items while packing)
- **Pause**: `P` or `Esc`

## Project Data (JSON)
All balance and content tables live in `public/data/`:
- `public/data/scenarios.json` — weather, bus stop, on-bus motion, unexpected events, and arrival tuning
- `public/data/items.json` — 4×4 backpack item sizes, weights, and tags
- `public/data/difficulties.json` — Easy / Normal / Hard / Expert values
- `public/data/characters.json` — 4 playable commuters and abilities

## Run Locally
Requires **Node.js 18+**.

```bash
npm install
npm run dev
```

Open the URL printed in your terminal (by default `http://localhost:5173`).

## Typecheck & Production Build
```bash
npm run build
npm run preview
```

This creates a static site inside `dist/` (configured with `base: './'` so it works cleanly on subpaths too).

## Publish (Static Hosting)
Because Mission: Campus has **no backend**, you can publish `dist/` anywhere:

### Option 1: GitHub Pages
1. Run `npm run build`.
2. Push the repository to GitHub.
3. Add a GitHub Actions workflow using `actions/upload-pages-artifact` (path: `dist`) and `actions/deploy-pages`, or serve the `dist/` folder via the `gh-pages` branch.

### Option 2: Netlify
1. Connect your repo to Netlify (or drag-and-drop `dist/` into **Netlify Drop**).
2. Build command: `npm run build`
3. Publish directory: `dist`

### Option 3: Vercel
1. Import the repo in Vercel.
2. Framework Preset: **Vite**
3. Build command: `npm run build`, Output directory: `dist`

### Option 4: itch.io (HTML5 Game)
1. Run `npm run build`.
2. Zip the **contents** of `dist/` (so `index.html` sits at the root of the zip).
3. Upload to itch.io with **Kind of project: HTML**, check **"This file will be played in the browser"**, and set viewport to **1280×720** landscape (with mobile friendly enabled).

## Credits
See [CREDITS.md](./CREDITS.md) for the full list of original asset sources and open-source libraries.
