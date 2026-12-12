# Cubit

A construction calculator for feet, inches, fractions and metric. Type lengths the way they're written on a drawing (`5'6 1/2" + 3'-2 3/4"`) and get an exact answer as a tape reading, in metric, or as an area or volume.

![Cubit on a desktop](screenshots/desktop-light.png)

<p>
  <img src="screenshots/phone-portrait-light.png" alt="Cubit on a phone" width="260">
  <img src="screenshots/phone-portrait-dark.png" alt="Cubit on a phone, dark theme" width="260">
</p>

- Exact arithmetic: every value is a fraction of two `bigint`s. No floating point in the engine.
- Shows how your input was read while you type, and marks every answer as exact (`=`) or rounded (`≈`).
- Purpose-built keypad on phones; fully keyboard-driven on desktop.
- A tape of calculations with notes, CSV export and undo; named values (`@wall`), `ans` and memory.
- Installable, works offline, and keeps all data in the browser.

See [DESIGN.md](DESIGN.md) for who it is for and why it works the way it does, and [BRIEF.md](BRIEF.md) for the original brief.

## Run it

```sh
npm install
npm run dev        # development server
npm test           # engine tests
npm run build      # type check + tests + production build into dist/
npm run preview    # serve the production build locally
```

Optional, with Playwright and Chromium available on the machine:

```sh
npm run build && npx vite preview --port 4173 &
npm run e2e          # end-to-end checks in a real browser
npm run screenshots  # regenerate screenshots/
```

## Deploy

`.github/workflows/deploy.yml` runs the type check, tests and build on every push, and publishes `dist/` to GitHub Pages from `main`. In the repository settings set **Pages → Source** to **GitHub Actions**. All paths are relative, so no configuration is needed for the repository name.

## Layout

```
src/engine/     the calculation engine: no UI code, no dependencies, no floats
  rational.ts   exact fractions on bigint
  units.ts      units from their legal definitions
  lexer.ts      text → tokens
  parser.ts     tokens → expression (and what counts as one length)
  evaluate.ts   expression → exact quantity, unit inference
  format.ts     rounding and display/copy formats
  read.ts       the "read as" line
src/selftest/   hand-checked cases, shared by the tests and the in-app check
src/ui/         Preact components
src/state.ts    settings, tape, saved values (localStorage)
src/actions.ts  everything the user can do
src/pwa.ts, src/sw.template.js   offline support and the update prompt
tests/          hand-checked, property (nanometre oracle) and no-float tests
scripts/        icon generation, browser checks, screenshots
```
