# Cubit: design notes

Cubit is a calculator for people who build things. You type lengths the way they are written on a drawing or read off a tape, and get back an exact answer as a tape reading, in metric, or as an area or volume.

This document records who it was designed for, the decisions that shaped it, and why. Screenshots are in [`screenshots/`](screenshots/).

## Who it is for

Two situations, often the same person on the same day.

**On site, on a phone.** A framer or site supervisor, one hand free, maybe gloved, in sunlight. They need to add two tape readings and mark a board. They cannot afford a typing mistake they don't notice, and they will not hunt through menus.

**At a desk, next to Excel or CAD.** An estimator working through a takeoff: areas of drywall, cubic yards of concrete plus waste. They type fast on a real keyboard, want a record of what they did, and paste numbers into cells and command lines all day.

Both need the same thing above all: to trust the number. A wrong cut or a short concrete order costs real money. So the design has one rule that outranks the others: **never be silently wrong, and always show how the input was read.**

## What it looks like, and why

**One accent: tape-measure yellow.** Yellow with black marks is the most familiar object in the trade, and it is also the highest-contrast pairing available, which matters in sunlight. Yellow is used only where it means something: the `=` key, the unit keys, the tape graphic, the line under each length, and fixes offered for an error. Everything else is near-black on neutral grey and white (or the reverse in the dark theme). The only other colours are blue for operators, amber for "rounded" and "assumed", and red for errors.

**Big, heavy numerals.** The answer is the largest thing on screen at every size. The system font is used throughout: it is the most legible face each device has, loads instantly and works offline.

**Fractions drawn as fractions.** `8′ 9¼″` is shown with a stacked fraction in the answer, as on a drawing, and a slanted one in small text. Nobody on site reads `9.25`.

**Three layouts, one app.**

- *Phone, upright:* the last tape lines, input, answer, keypad, from top to bottom. The keypad is anchored at the bottom where the thumb is. The last lines of the tape sit directly above the input like paper coming out of an adding machine, so pressing `=` visibly records the line.
- *Phone, on its side:* display on the left, keypad on the right with the sixteen fraction keys as a block. Nothing is lost.
- *Desktop:* tape on the left, calculator in the middle, saved values and memory on the right. No keypad unless the device is touch (or you ask for it): the space goes to the record of your work. A narrow window parked beside a spreadsheet becomes a single column: input on top, answer, then the full tape underneath.

What each layout drops when height runs short is decided deliberately (tape graphic first, then the tape preview), so the input, the answer and the keypad always fit.

## Showing how the input was read

This is the centre of the design, and it happens inside the input itself, live while typing:

1. **A line under each length.** Every length gets a dimension line with a tick at each end, as on a drawing. `4'-2"` has one line (it is one length). `4' - 2"` has two (it is a subtraction). A dash or slash that belongs to a length stays black under its line.
2. **Operators stand apart.** `+ − × ÷ ^`, `sqrt` and `to` are blue and sit between the lines. You can see the grouping without reading anything.
3. **A live answer.** The result updates as you type; `=` only commits it to the tape.

The first version also wrote the calculation out a second time under the input ("Read as …"). Review showed that this repeated the line above it, so it was removed: the interpretation is shown once, in the input. The line under the input now appears only for an error or an assumed unit.

The input is a real text field with a coloured copy of the same text laid exactly over it. That keeps everything people expect from a text field (cursor, selection, paste, undo, screen readers) while still showing the reading. On phones the field has `inputmode="none"`: you get a cursor you can place with a tap, and the device keyboard never opens unless you turn it on in Settings.

**Errors are shown where they are.** The offending characters get a red wavy underline in place, and one short phrase says why: "Bracket not opened", "Can't add an area to a length". An unfinished calculation (`5' +`) is not treated as an error while you type: nothing is shown and the previous answer stays on screen, dimmed. Only if `=` is pressed on it does the reason appear ("Nothing after +").

## Notation decisions

People write lengths in many ways. Cubit accepts them all, and resolves each genuine ambiguity with a stated rule rather than a guess.

| You type | Cubit reads | Why |
| --- | --- | --- |
| `5'6 1/2"`, `5'-6 1/2"`, `5' 6-1/2"`, `5 ft 6.5 in`, `5’6½”` | 5 ft 6½ in | Drawing, CAD and word forms, straight or curly marks |
| `4'-2"` | one length, 4′ 2″ | A dash tight between feet and inches is part of the length |
| `4' - 2"` | 4′ minus 2″ | Spaces around the dash make it a subtraction. The keypad's − key always inserts a true minus sign with spaces |
| `5'3 + 2'` | 5′ 3″ + 2′ | After feet, a bare number is inches |
| `2" 5/8` | 2⅝″ | A fraction after whole inches still belongs to them |
| `6-1/2"` | 6½″ | Hyphenated mixed number, when a unit follows |
| `6-1/2` | 5.5 | With no unit it is plain arithmetic |
| `10 ft^2`, `10 ft2`, `10 sq ft`, `10 sf` | 10 square feet | After a unit *word*, 2 or 3 makes an area or volume unit |
| `9'^2` | (9 ft)², 81 ft² | After a tick mark, `^` is a power. The underline shows the difference: it covers `10 ft^2` whole, but only the `9'` of `9'^2` |
| `16 yd3 + 10%` | 16 yd³ × 1.10 | `+ n%` and `− n%` work as on a desk calculator |
| `5 m in ft`, `… to mm`, `… as m2` | conversion | `in` means inches after a number and "convert to" elsewhere |

Two of these deserve a note.

**The spaced dash.** Revit writes dimensions as `12' - 6"`, with spaces. A framer typing `12' - 6"` means "take six inches off". These cannot both be right, and a calculator's first duty is to subtract when asked. So spaces mean subtraction by default, and a setting ("`12' - 6"` with spaces means: Subtract / One length") serves people who paste from Revit. Either way the underline shows which reading was used.

**A number with no unit.** `1m + 1` is read as 2 m, because the rest of the sum is in metres. Cubit never does this silently: the number gets a dashed amber underline, "Unit assumed: m" appears under the input, and the tape entry is marked. When the rest of the sum uses more than one unit (`5'6" + 3`: feet or inches?), Cubit refuses to guess. It marks the number, asks "Unit needed: ft or in?", and offers one-tap fixes (`3′` or `3″`).

## Answers

**Every unit you care about, at once.** The leading answer is large; the others are listed beneath it. Settings holds the full list (feet and inches, fractional inches, decimal feet and inches, yards, m, cm, mm, the areas and the volumes); you choose which are shown and in what order.

**Which unit leads.** In order: the unit you asked for with `to`, then the unit you started typing in (optional, on by default), then the first unit in your list. `ans` and saved values remember the unit they were shown in, so `ans + 10%` after a cubic-yard answer stays in cubic yards.

**Exact or rounded is always visible.** An exact answer is marked `=` and nothing more: exact is the normal state and gets no badge. A rounded one is marked `≈` in amber, and a line beneath says what it was rounded to and by how much ("Rounded to 1⁄16″ · 0.0072″ under"). Results that pass through π or an irrational square root are worked to 40 digits and are always marked `≈`.

**Rounding is per unit and yours to set.** Each unit has its own step: 1/16″ for the tape formats, 1 mm, 0.01 ft², and so on, with any custom step allowed ("Other…": 5 mm, 0.25 yd³). One global switch chooses nearest, up or down. "Up" rounds away from zero, so an order never comes up short. Rounding only ever affects what is shown and copied; the value on the tape stays exact.

**The tape graphic.** For lengths, a short piece of tape measure shows where the answer falls between the marks, with a red line at the exact value (and a dashed line at the rounded one when they differ). It answers the question the user actually has, "where do I put the pencil?", and makes rounding something you can see.

## Copying into Excel and CAD

Every value on screen is a button that copies itself, and a notice shows exactly what went onto the clipboard. One setting chooses the format, with live examples:

- **As shown:** `5' 6 1/2"`, `1689 mm`. Plain ASCII marks, so it pastes cleanly anywhere.
- **Number only:** `66.5`, `1689`. For a spreadsheet cell. Shift-click copies this whatever the setting.
- **CAD:** `5'6-1/2"`. Architectural input for a command line.

The whole tape copies as tab-separated rows (it drops straight into cells) or exports as CSV. CSV cells that begin with `=`, `+`, `-` or `@` are prefixed with a space so a spreadsheet cannot run them as formulas.

## The keypad

- **One row of eighths.** Eighths are what people use most, so they get one row of large keys and nothing else competes with them. The `x/16` key at the end of the row swaps it to the odd sixteenths for one entry, then it returns to eighths. Tapping a fraction after a number makes a mixed number; tapping a second fraction corrects the first. A fraction bar key (`x/y`, under ƒ) covers 32nds and anything else. Settings can show eighths and sixteenths together for people who work in sixteenths all day, or hide fraction keys for metric users. (The first version showed both rows permanently; fifteen fraction keys was too many.)
- **Units have their own row:** `′`, `″`, `mm`, `m`, coloured so the eye finds them. Less common units, powers, roots, `ans`, memory and cursor keys are one tap away under **ƒ more**, which returns to the numbers by itself after use.
- **Forgiving by design.** An operator pressed first carries on from the last answer (`ans × `). A second operator replaces the first. Backspace removes a whole operator, unit word or name in one press and repeats when held. `( )` is one key that opens or closes as needed.
- **Sized for gloves.** Number keys are at least 40 px high on the smallest phones and grow with the screen; there are visible gaps and borders between keys in both themes.

## Desktop and keyboard

Typing anywhere goes into the calculation. `Enter` adds to the tape, `↑`/`↓` recall earlier lines, `Esc` clears or closes. `Ctrl+C` with nothing selected copies the answer; `Alt+1…9` copies the nth unit. `Ctrl+S` saves the answer as a value, `Ctrl+Z` (with an empty input) undoes the last tape change, `Ctrl+E` exports CSV, `F1` opens help. Two pieces of syntax exist mainly for keyboard users: `@name = …` saves a value as you enter it, and `# text` after a calculation becomes its note. Dialogs trap focus and hand it back to where it was when they close.

## Keeping track

- **Tape.** Each line shows the calculation in tidy notation (`5′ 6½″ + 3′ 2¾″`) and keeps what was typed, the exact value, a note, and the saved values it used *with their value at the time*, so the record stays true after a value changes. Lines can be annotated, copied, edited back into the input, saved as a value, or deleted. Clearing and deleting are undoable.
- **Saved values.** `@A`, `@B`… by default, or any name. `ans` is the last answer; `mem` with `M+`, `M−`, `MC` is the memory.
- **Back closes whatever is open,** one layer at a time, on phones and in installed copies, because every sheet is a history entry.
- **Data stays in the browser** (localStorage). Settings can back everything up to a file and restore it. Restored data is validated field by field.

## Design rules

These came from review of the first version and now govern every screen. The full checklist is in [docs/UI_SMELLS.md](docs/UI_SMELLS.md); any new screen, string or control is audited against it, including its quick checklist (section 4) and summary rule (section 5).

1. **Every element is motivated.** It must orient the user, show real state or remove friction. If it only exists to show it could be made, it is deleted.
2. **No sentences in the interface.** Labels are a noun or a verb ("Round", "Back up", "Typed unit first"). No hint lines under controls, no narration of what the app is doing, no empty-state prose. An error is one short phrase. Explanations live in Help.
3. **No context leakage.** The main interface never talks about how Cubit is built or what the brief asked for: nothing about exact arithmetic, offline use, local storage or the build. Those facts are in Help ("Your data", "Exact or rounded") and this document.
4. **No badges for normal states.** Exact answers carry no "Exact" label and the tape button carries no counter. Marks appear only for states that are not the default: `≈` rounded, "unit assumed", an error, "Update ready".
5. **No eyebrow labels.** No small uppercase or monospace tags above sections. Headings are plain words in the normal typeface; monospace appears only for keyboard keys in Help.
6. **Flat and neutral.** Neutral greys, one accent (tape yellow), flat fills. No indigo or violet, no gradients, glows or cream-and-serif styling.
7. **No boxes inside boxes.** Lists are separated by divider rules and spacing, not by cards nested in cards.
8. **Icons, not emoji.** One single-weight icon set, used only where an icon carries meaning.
9. **Plain words.** No marketing verbs or filler. A button says what it does; a disabled button is never used to carry an instruction.

What this changed in practice: the first-run example cards, the "Exact" status, hint paragraphs in Settings, the shortcut tip, the tape counter badge, uppercase section labels and the unit labels beside each answer row were all removed; error messages and notices were cut to a phrase; the palette lost its warm paper tone, violet and green.

## Exact arithmetic

The engine (`src/engine/`) has no UI code and no dependencies.

- Every value is a fraction of two `bigint`s, in metres to the power of its dimension (0 number, 1 length, 2 area, 3 volume). Units use their legal definitions: 1 in = 254/10000 m exactly.
- There is no binary floating point anywhere in it. Decimals are parsed from text into fractions; rounding and decimal output are integer arithmetic. So `0.1 + 0.2` is exactly `0.3`, and a third of ten feet is exactly 3′ 4″.
- Rounding happens only in `format.ts`, when a value is shown or copied, and every formatted result carries an `exact` flag and the difference from the true value.
- Square roots are exact when the value is a perfect square (`sqrt(9'^2 + 12'^2)` is exactly 15′). Otherwise, and for π, the result is a 40-digit rational approximation flagged as approximate, and that flag follows it through any further arithmetic.

**How it is tested** (`npm test`, 265 tests):

1. **Hand-checked examples** (`src/selftest/cases.ts`): over 200 cases, each with its expected value written as an exact fraction in a named unit, covering notation, legal definitions, arithmetic, unit inference, refusals (with the position the error must point at) and display rounding.
2. **Property tests against an independent oracle** (`tests/oracle.property.test.ts`): random lengths in mixed notations are checked against plain integer arithmetic in nanometres, for sums, areas, volumes, scaling, percentages, Pythagorean triples, rounding in all three modes, decimal output and round-tripping what is displayed back through the parser.
3. **A source scan** (`tests/no-floats.test.ts`) that fails if the engine contains `Math.`, `parseFloat`, a float literal, `Number(`, a `/` on anything but bigints, or an import from outside its folder.

The same hand-checked cases run **on the user's own device** from Settings → Self-test.

## Installable and offline

Cubit is a static site: no server, no accounts, no analytics. A small hand-written service worker (`src/sw.template.js`, filled in at build time with a hash of the built files) precaches the whole app, so it works with no signal after the first visit. A new deployment installs in the background and waits; the app then shows "Update ready · Update" rather than changing under someone mid-calculation. All paths are relative, so the build works under any GitHub Pages repository name.

## Things deliberately left out

- **Board feet, weights, angles, stairs and rafters.** Cubit is a calculator for lengths, areas and volumes, not a book of construction formulas. `sqrt`, powers and π cover diagonals and round columns.
- **US survey feet and gallons.** One definition per unit; no ambiguity about which gallon.
- **Guessing.** Where two readings are plausible, Cubit follows a stated rule and shows the reading, or refuses and asks.

## Limits to know about

- The browser environment used to build this could only run Chromium. The code avoids anything Safari lacks in recent versions (`bigint` needs iOS 14+), but iPhone Safari and Android Chrome behaviour has not been checked on real devices.
- Data lives in one browser on one device. Moving it means backing up to a file and restoring.
- The tape keeps the most recent 500 lines.
