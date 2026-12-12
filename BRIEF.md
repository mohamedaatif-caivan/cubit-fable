# Cubit: the brief

## What it is for

Cubit is a calculator for people who build things: framers, carpenters, estimators, site supervisors and anyone else who works in feet, inches and fractions of an inch, often mixed with metric.

Their problem: ordinary calculators can't do `5'6 1/2" + 3'-2 3/4"`. People convert to decimal inches in their heads, make mistakes, then convert back to the nearest 1/16" to mark a board. Estimators do the same with areas and volumes (square feet of drywall, cubic yards of concrete plus waste) and then paste the numbers into Excel or CAD.

Cubit lets them type lengths the way they're written on a drawing or read off a tape, and gets back an exact answer in whatever unit they need: as a tape-measure reading, in metric, or as an area or volume. They use it on a phone on site, often one-handed, in sunlight or with gloves on, and at a desk with a keyboard next to a spreadsheet.

The answers have to be right. A wrong cut or a short concrete order costs real money, so users need to trust the number and see how their input was read.

## Your job

Design and build Cubit from scratch: a web app that does everything below, with your own design. There is no existing design to follow. Decide what it should look and feel like for these people, and make it excellent on both phone and desktop.

## How it has to work

**Typing lengths**
- Accept construction notation as people really write it: `5'6 1/2"`, `5'-6 1/2"`, `6-1/2"`, `5 ft 6.5 in`, `1.2m + 300mm`, and curly quotes such as `5’6”`.
- The dash in `4'-2"` is part of one length, not a subtraction. The user must be able to see, while typing, how their input is being read: which parts are lengths and which are operators.
- Errors are shown where they are, with a plain reason.
- Fractions should look like they do on a tape measure. Entering a fraction after the inches should be quick and forgiving: typing `2" 5/8` means 2 5/8". After feet, a bare number is inches (`5'3 +` means 5'3" +).
- A number with no unit takes the unit of the rest of the sum (`1m + 1` = 2 m), and the app shows that it made that assumption. It never guesses between mixed units.

**Answers**
- Show the answer in any unit: feet-inches with fractions, inches, decimal feet, decimal inches, yards, m, cm, mm, plus areas (ft², m²…) and volumes (ft³, yd³, m³…). Users choose which units they care about and in what order.
- Optionally answer in the unit the user started typing in.
- Support areas and volumes (`12' x 14'`), waste (`16 yd3 + 10%`), conversions (`… to mm`), powers and square roots (`sqrt(9'^2 + 12'^2)`), and brackets.
- Copying must paste cleanly into Excel and CAD. Users choose the format and the rounding (nearest, up or down, to any step such as 1/16" or 5 mm).

**Keeping track**
- A history of calculations (a "tape") that users can annotate, copy, export as CSV, clear and undo.
- Saving results as named values to reuse in later calculations (for example `@A`, or a name the user gives), plus `ans` for the last answer and a memory (`M+`, `mem`). When a history entry used a saved value, record what that value was at the time.

**Phones**
- A purpose-built keypad, so the device keyboard never pops up unless the user turns it on. Feet, inches, metric units and common fractions (eighths and sixteenths) must be fast to enter.
- Good in portrait and landscape. The system Back button closes whatever is open.

**Desktop**
- Fully usable from the keyboard, with shortcuts for the common actions.

**Everywhere**
- Light and dark themes, following the system by default.
- Help that teaches the notation by example.
- Settings, including backing up data to a file and restoring it.

## Hard requirements

- **Exact arithmetic.** No binary floating point in the calculation engine: every value is an exact fraction (for example `bigint` numerator and denominator). Units use their legal definitions (1 in = 25.4 mm exactly). Round only when showing or copying a value, and make a rounded display visibly different from an exact one.
- **Tested engine.** The engine has no UI code and no dependencies. Test it with hand-checked examples, property tests against an independent integer oracle (for example nanometres), and a test that the engine never uses `Math.`, `parseFloat` or float literals. Include an in-app option that runs the hand-checked cases on the user's own device.
- **Installable and offline.** A PWA that works offline once loaded, on iPhone Safari, Android Chrome and desktop Chrome/Edge. Installed copies update in the background and tell the user when an update is ready.
- **No server.** Data stays in the browser.
- **GitHub Pages.** A GitHub Actions workflow runs the tests and deploys from `main`, using relative paths so it works under any repository name.

## Deliverables

1. The app in this repository, with `npm install`, `npm run dev`, `npm test` and `npm run build`.
2. The GitHub Actions workflow for tests and deployment.
3. `DESIGN.md`: who you designed for, the key design decisions, and why.
4. Screenshots of the finished app in `screenshots/`: desktop light and dark, phone portrait and landscape. Chromium and Playwright are already installed.
