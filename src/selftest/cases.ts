// Hand-checked examples. Each one was worked out by hand (or on paper with a
// tape) and written down as an exact fraction in a named unit. The same list
// runs in the test suite and from Settings → "Check the maths on this device".

import type { DisplayId, UnitId, RoundMode } from '../engine';

export interface Case {
  input: string;
  /** Exact expected value: [fraction, unit]. 'num' is a plain number. */
  value?: [string, UnitId | 'num'];
  /** Expected display: [format, step, mode, text as shown, exact?]. */
  show?: [DisplayId, string, RoundMode, string, boolean];
  /** Expected CAD / number-only copy text for `show`. */
  cad?: string;
  number?: string;
  /** Units that bare numbers were given, in order. */
  assumes?: UnitId[];
  /** Expected "to" unit / unit the user started in. */
  to?: DisplayId;
  typed?: DisplayId;
  /** The input must be refused. With a string: the message must contain it. */
  error?: true | string;
  /** Where the error must point: [start, end]. */
  at?: [number, number];
}

const v = (input: string, frac: string, unit: UnitId | 'num'): Case => ({ input, value: [frac, unit] });
const show = (
  input: string, as: DisplayId, step: string, mode: RoundMode, text: string, exact: boolean,
  extra: Partial<Case> = {},
): Case => ({ input, show: [as, step, mode, text, exact], ...extra });
const err = (input: string, message: true | string = true, at?: [number, number]): Case =>
  at ? { input, error: message, at } : { input, error: message };

/**
 * Saved values available to the cases:
 * ans = 10 ft, mem = 2 ft², @A = 3 ft, @wall = 8' 1 1/8"
 */
export const CASES: Case[] = [
  // ── Notation: the many ways people write a length ──────────────────────
  v(`5'6 1/2" + 3'-2 3/4"`, '421/4', 'in'),
  v(`5'-6 1/2"`, '133/2', 'in'),
  v(`5' 6 1/2"`, '133/2', 'in'),
  v(`5'6-1/2"`, '133/2', 'in'),
  v(`5'-6-1/2"`, '133/2', 'in'),
  v(`6-1/2"`, '13/2', 'in'),
  v(`5 ft 6.5 in`, '133/2', 'in'),
  v(`5 feet 6 inches`, '66', 'in'),
  v(`5ft6in`, '66', 'in'),
  v(`5 ft. 6 in.`, '66', 'in'),
  v(`5’6”`, '66', 'in'),
  v(`5′ 6″`, '66', 'in'),
  v(`5'6''`, '66', 'in'),
  v(`4'-2"`, '50', 'in'),
  v(`4' - 2"`, '46', 'in'),
  v(`4' − 2"`, '46', 'in'),
  v(`4'-2"-1"`, '49', 'in'),
  v(`4'-2'`, '24', 'in'),
  v(`2" 5/8`, '21/8', 'in'),
  v(`2 5/8"`, '21/8', 'in'),
  v(`5'6" 1/2`, '133/2', 'in'),
  v(`5'3 + 2'`, '87', 'in'),
  v(`5' 6`, '66', 'in'),
  v(`5' 1/2`, '121/2', 'in'),
  v(`5'-2`, '62', 'in'),
  v(`1/2"`, '1/2', 'in'),
  v(`3/4 in`, '3/4', 'in'),
  v(`6½"`, '13/2', 'in'),
  v(`6 ½"`, '13/2', 'in'),
  v(`¾"`, '3/4', 'in'),
  v(`5.5'`, '66', 'in'),
  v(`.5"`, '1/2', 'in'),
  v(`1 1/2 ft`, '18', 'in'),
  v(`3 1/2' 6"`, '48', 'in'),
  v(`3 yd`, '108', 'in'),
  v(`2 yd + 1 ft`, '84', 'in'),
  v(`1,200 mm`, '6/5', 'm'),
  v(`1.2m + 300mm`, '3/2', 'm'),
  v(`150 cm`, '3/2', 'm'),
  v(`2 metres + 50 centimetres`, '5/2', 'm'),
  v(`-5'6"`, '-66', 'in'),
  v(`-(5' + 6")`, '-66', 'in'),
  v(`12' - 14'`, '-24', 'in'),
  v(`6 1/2`, '13/2', 'num'),
  v(`6-1/2`, '11/2', 'num'),

  // ── Legal definitions ──────────────────────────────────────────────────
  v(`1 in`, '127/5', 'mm'),
  v(`25.4mm`, '1', 'in'),
  v(`2.54 cm`, '1', 'in'),
  v(`1 ft`, '381/1250', 'm'),
  v(`1 yd`, '1143/1250', 'm'),
  v(`1 m`, '5000/127', 'in'),
  v(`1 sq ft`, '144', 'in2'),
  v(`1 sq yd`, '9', 'ft2'),
  v(`1 cu ft`, '1728', 'in3'),
  v(`1 cu yd`, '27', 'ft3'),
  v(`1 m3`, '1000', 'L'),
  v(`1 L`, '1000', 'cm3'),
  v(`1 m2`, '10000', 'cm2'),

  // ── Areas and volumes ──────────────────────────────────────────────────
  v(`12' x 14'`, '168', 'ft2'),
  v(`12'x14'`, '168', 'ft2'),
  v(`12' × 14'`, '168', 'ft2'),
  v(`12' * 14'`, '168', 'ft2'),
  v(`12ftx14ft`, '168', 'ft2'),
  v(`12' x 14' x 4"`, '56', 'ft3'),
  v(`12' x 14' x 4" to yd3`, '56/27', 'yd3'),
  v(`100 mm x 100 mm`, '1/100', 'm2'),
  v(`10 sq ft`, '10', 'ft2'),
  v(`10 sf`, '10', 'ft2'),
  v(`10 ft²`, '10', 'ft2'),
  v(`10 ft^2`, '10', 'ft2'),
  v(`10 ft2`, '10', 'ft2'),
  v(`10 square feet`, '10', 'ft2'),
  v(`3 cu yd`, '3', 'yd3'),
  v(`3 cy`, '3', 'yd3'),
  v(`3 yd3`, '3', 'yd3'),
  v(`3 cubic yards`, '3', 'yd3'),
  v(`2 m2 + 3 m²`, '5', 'm2'),
  v(`10 ft2 / 2'`, '60', 'in'),
  v(`9'^2`, '81', 'ft2'),
  v(`3'²`, '9', 'ft2'),
  v(`(2')^3`, '8', 'ft3'),

  // ── Arithmetic ─────────────────────────────────────────────────────────
  v(`16 yd3 + 10%`, '88/5', 'yd3'),
  v(`200 - 15%`, '170', 'num'),
  v(`100 + 10% + 10%`, '121', 'num'),
  v(`50% x 8'`, '48', 'in'),
  v(`8' / 16"`, '6', 'num'),
  v(`8' / 3`, '32', 'in'),
  v(`8' ÷ 3`, '32', 'in'),
  v(`10' / 4`, '30', 'in'),
  v(`3 x 1/3'`, '12', 'in'),
  v(`sqrt(9'^2 + 12'^2)`, '180', 'in'),
  v(`sqrt(3^2 + 4^2)`, '5', 'num'),
  v(`√16`, '4', 'num'),
  v(`sqrt(144 sq in)`, '12', 'in'),
  v(`4^(1/2)`, '2', 'num'),
  v(`2^10`, '1024', 'num'),
  v(`2^-2`, '1/4', 'num'),
  v(`-3^2`, '-9', 'num'),
  v(`2 x (3' + 4')`, '168', 'in'),
  v(`2(3 + 4)`, '14', 'num'),
  v(`1/3 + 1/6`, '1/2', 'num'),
  v(`0.1 + 0.2`, '3/10', 'num'),
  v(`2 + 3 x 4`, '14', 'num'),
  v(`(2 + 3) x 4`, '20', 'num'),
  v(`10 - 4 - 3`, '3', 'num'),
  v(`5' + 3" =`, '63', 'in'),
  v(`12'6" - 3'9 1/2"`, '209/2', 'in'),
  v(`3 x 4' 6"`, '162', 'in'),
  v(`5'6"x3'`, '33/2', 'ft2'),
  v(`(12' + 14') x 2 x 8'`, '416', 'ft2'),
  v(`8'-0 1/2"`, '193/2', 'in'),
  v(`5 FT 6 IN`, '66', 'in'),
  v(`10 MM`, '10', 'mm'),
  v(`2 x 4 x 8'`, '768', 'in'),
  v(`10 m - 30%`, '7', 'm'),
  v(`3 m x 2 m x 100 mm to m3`, '3/5', 'm3'),
  v(`8' / 16" + 1`, '7', 'num'),

  // ── A number without a unit takes the unit of the rest of the sum ──────
  { input: `1m + 1`, value: ['2', 'm'], assumes: ['m'] },
  { input: `5' + 3`, value: ['96', 'in'], assumes: ['ft'] },
  { input: `3 + 5"`, value: ['8', 'in'], assumes: ['in'] },
  { input: `300mm + 50 + 25`, value: ['375', 'mm'], assumes: ['mm', 'mm'] },
  { input: `12' x 14' + 10`, value: ['178', 'ft2'], assumes: ['ft2'] },
  { input: `2 x 4'`, value: ['96', 'in'], assumes: [] },
  err(`1m + 1ft + 1`, 'both m and ft', [11, 12]),
  err(`1 + 1m + 1ft`, 'both m and ft', [0, 1]),
  err(`5'6" + 3`, 'both ft and in', [7, 8]),
  err(`1m + 300mm + 5`, 'both m and mm', [13, 14]),

  // ── Saved values ───────────────────────────────────────────────────────
  v(`@A + 6"`, '42', 'in'),
  v(`@A x 2`, '72', 'in'),
  v(`2@A`, '72', 'in'),
  v(`ans / 2`, '60', 'in'),
  v(`mem + 3 ft2`, '5', 'ft2'),
  v(`@wall - 1 1/8"`, '96', 'in'),
  v(`@A x @A`, '9', 'ft2'),

  // ── Things that must be refused, and where ─────────────────────────────
  err(`5' + 3 ft2`, 'Can’t add an area to a length', [5, 10]),
  err(`5 to mm`, 'Can’t convert', [2, 7]),
  err(`5' to ft2`, 'Can’t convert'),
  err(`5' 6'`, 'missing', [3, 4]),
  err(`5 ft 6 mm`, 'missing', [5, 6]),
  err(`5 / 0`, 'divide by zero', [4, 5]),
  err(`1/0"`, 'zero'),
  err(`sqrt(-4)`, 'negative'),
  err(`sqrt(5')`, 'square root of a length'),
  err(`(5' + 3`, 'Close the bracket', [0, 1]),
  err(`5' + 3)`, 'never opened', [6, 7]),
  err(`5' +`, 'missing after', [3, 4]),
  err(`5' + foo`, 'foo', [5, 8]),
  err(`5' $ 3`, '$', [3, 4]),
  err(`2^(1/3)`, 'whole number'),
  err(`@nope + 1`, '@nope', [0, 5]),
  err(`"`, 'number is missing'),
  err(`5'6" - 3`, 'both ft and in'),
  err(`2,5 m`, ','),
  err(`ans + 1 +`, 'missing after'),
  err(`to mm`, 'needs a value'),
  err(`5' to`, 'Convert to which unit'),
  err(`()`),
  err(`5' x`, 'missing after', [3, 4]),

  // ── What you see: tape fractions, rounding, exact or not ───────────────
  show(`5'6 1/2" + 3'-2 3/4"`, 'ftin', '1/16', 'nearest', `8' 9 1/4"`, true, { cad: `8'9-1/4"`, number: '105.25' }),
  show(`5'6 1/2"`, 'infrac', '1/16', 'nearest', `66 1/2"`, true, { cad: `66-1/2"`, number: '66.5' }),
  show(`1' / 3`, 'ftin', '1/16', 'nearest', `4"`, true),
  show(`10' / 3`, 'ftin', '1/16', 'nearest', `3' 4"`, true),
  show(`5'`, 'ftin', '1/16', 'nearest', `5' 0"`, true, { cad: `5'0"`, number: '60' }),
  show(`5' 0 1/2"`, 'ftin', '1/16', 'nearest', `5' 0 1/2"`, true, { cad: `5'0-1/2"` }),
  show(`1/2"`, 'ftin', '1/16', 'nearest', `1/2"`, true, { cad: `1/2"`, number: '0.5' }),
  show(`0'`, 'ftin', '1/16', 'nearest', `0"`, true),
  show(`11 15/16" + 1/16"`, 'ftin', '1/16', 'nearest', `1' 0"`, true),
  show(`-5'6 1/2"`, 'ftin', '1/16', 'nearest', `-5' 6 1/2"`, true),
  show(`1 m`, 'ftin', '1/16', 'nearest', `3' 3 3/8"`, false),
  show(`1 m`, 'ftin', '1/16', 'up', `3' 3 3/8"`, false),
  show(`1 m`, 'ftin', '1/16', 'down', `3' 3 5/16"`, false),
  show(`1 m`, 'infrac', '1/8', 'nearest', `39 3/8"`, false),
  show(`1 m`, 'in', '0.001', 'nearest', `39.37 in`, false),
  show(`1 m`, 'ft', '0.001', 'nearest', `3.281 ft`, false),
  show(`11 31/32"`, 'ftin', '1/16', 'nearest', `1' 0"`, false),
  show(`11 31/32"`, 'ftin', '1/16', 'down', `11 15/16"`, false),
  show(`11 31/32"`, 'ftin', '1/32', 'nearest', `11 31/32"`, true),
  show(`1/32"`, 'ftin', '1/16', 'nearest', `1/16"`, false),
  show(`1/32"`, 'ftin', '1/16', 'down', `0"`, false),
  show(`1/32"`, 'ftin', '1/16', 'up', `1/16"`, false),
  show(`-1/32"`, 'ftin', '1/16', 'nearest', `-1/16"`, false),
  show(`5'6 1/2"`, 'mm', '1', 'nearest', `1689 mm`, false, { number: '1689', cad: '1689' }),
  show(`5'6 1/2"`, 'mm', '0.1', 'nearest', `1689.1 mm`, true),
  show(`5'6 1/2"`, 'mm', '5', 'nearest', `1690 mm`, false),
  show(`5'6 1/2"`, 'mm', '5', 'down', `1685 mm`, false),
  show(`5'6 1/2"`, 'mm', '5', 'up', `1690 mm`, false),
  show(`5'6 1/2"`, 'm', '0.001', 'nearest', `1.689 m`, false),
  show(`5'6 1/2"`, 'cm', '0.1', 'nearest', `168.9 cm`, false),
  show(`5'6 1/2"`, 'ft', '0.001', 'nearest', `5.542 ft`, false),
  show(`5'6 1/2"`, 'in', '0.001', 'nearest', `66.5 in`, true),
  show(`5'6 1/2"`, 'yd', '0.001', 'nearest', `1.847 yd`, false),
  show(`12345.678 mm`, 'mm', '1', 'nearest', `12346 mm`, false),
  show(`12' x 14'`, 'ft2', '0.01', 'nearest', `168 ft²`, true, { number: '168' }),
  show(`12' x 14'`, 'm2', '0.001', 'nearest', `15.608 m²`, false),
  show(`12' x 14'`, 'yd2', '0.01', 'nearest', `18.67 yd²`, false),
  show(`16 yd3 + 10%`, 'yd3', '0.01', 'nearest', `17.6 yd³`, true),
  show(`16 yd3 + 10%`, 'yd3', '0.5', 'up', `18 yd³`, false),
  show(`16 yd3 + 10%`, 'yd3', '0.25', 'nearest', `17.5 yd³`, false),
  show(`16 yd3 + 10%`, 'm3', '0.001', 'nearest', `13.456 m³`, false),
  show(`1/3`, 'num', '0.0001', 'nearest', `0.3333`, false),
  show(`1/4`, 'num', '0.0001', 'nearest', `0.25`, true),
  show(`2/3`, 'num', '0.0001', 'up', `0.6667`, false),
  show(`2/3`, 'num', '0.0001', 'down', `0.6666`, false),
  // Irrational results are worked to 40 places and always marked as rounded.
  show(`2 x pi x 3'`, 'ftin', '1/16', 'nearest', `18' 10 3/16"`, false),
  show(`sqrt(2 ft2)`, 'ftin', '1/16', 'nearest', `1' 5"`, false),
  show(`sqrt(2) x sqrt(2)`, 'num', '0.0001', 'nearest', `2`, false),

  // ── Which unit the answer is given in ──────────────────────────────────
  { input: `5' to mm`, to: 'mm', typed: 'ftin' },
  { input: `5' to ft in`, to: 'ftin' },
  { input: `1500mm to ft-in`, to: 'ftin', typed: 'mm' },
  { input: `1500mm to '`, to: 'ftin' },
  { input: `1500 mm to "`, to: 'infrac' },
  { input: `5 m in ft`, to: 'ft', typed: 'm' },
  { input: `1 m to in`, to: 'in' },
  { input: `12' x 14' as m2`, to: 'm2', typed: 'ft2' },
  { input: `1.2m + 300mm`, typed: 'm' },
  { input: `5'6" + 300mm`, typed: 'ftin' },
  { input: `66" + 1'`, typed: 'infrac' },
  { input: `5.5' + 6"`, typed: 'ft' },
  { input: `6.5" x 2`, typed: 'in' },
  { input: `300mm + 5'`, typed: 'mm' },
];
