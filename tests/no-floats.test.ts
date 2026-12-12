// The engine must never touch binary floating point. This test reads the
// engine's source and fails if it finds Math.*, parseFloat, a float literal,
// or any other way a float could sneak in. It also checks the engine has no
// imports from outside its own folder (no UI code, no dependencies).

import { describe, expect, test } from 'vitest';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const ENGINE = join(__dirname, '..', 'src', 'engine');
const files = readdirSync(ENGINE).filter((f) => f.endsWith('.ts'));

/** Blank out comments, strings, template literals and regex literals. */
function codeOnly(src: string): string {
  let out = '';
  let i = 0;
  let lastSignificant = '';
  while (i < src.length) {
    const c = src[i];
    const two = src.slice(i, i + 2);
    if (two === '//') {
      while (i < src.length && src[i] !== '\n') i += 1;
      continue;
    }
    if (two === '/*') {
      i = src.indexOf('*/', i + 2) + 2;
      continue;
    }
    if (c === "'" || c === '"' || c === '`') {
      i += 1;
      while (i < src.length && src[i] !== c) i += src[i] === '\\' ? 2 : 1;
      i += 1;
      out += '""';
      lastSignificant = '"';
      continue;
    }
    if (c === '/' && (lastSignificant === '' || '(,=:[!&|?{};'.includes(lastSignificant))) {
      // a regex literal
      i += 1;
      let inClass = false;
      while (i < src.length && (src[i] !== '/' || inClass)) {
        if (src[i] === '\\') i += 1;
        else if (src[i] === '[') inClass = true;
        else if (src[i] === ']') inClass = false;
        i += 1;
      }
      i += 1;
      while (/[a-z]/.test(src[i] ?? '')) i += 1;
      out += 'REGEX';
      lastSignificant = 'X';
      continue;
    }
    out += c;
    if (!/\s/.test(c)) lastSignificant = c;
    i += 1;
  }
  return out;
}

describe('the engine never uses floating point', () => {
  test('there is an engine to check', () => {
    expect(files).toEqual(expect.arrayContaining(['rational.ts', 'units.ts', 'lexer.ts', 'parser.ts', 'evaluate.ts', 'format.ts', 'index.ts']));
  });

  test('the scanner itself works', () => {
    const sample = "const a = 'Math.PI 1.5'; // Math.floor(2.5)\nconst re = /\\d\\.\\d/y; const b = 3n / 2n;";
    const code = codeOnly(sample);
    expect(code).not.toMatch(/Math|1\.5|2\.5|\\d/);
    expect(code).toContain('3n / 2n');
    expect(codeOnly('const x = 1.5;')).toMatch(/\d\.\d/);
  });

  for (const file of files) {
    const code = codeOnly(readFileSync(join(ENGINE, file), 'utf8'));

    test(`${file}: no Math, parseFloat or float conversions`, () => {
      expect(code).not.toMatch(/\bMath\b/);
      expect(code).not.toMatch(/parseFloat|toFixed|toPrecision|toExponential/);
      expect(code).not.toMatch(/\bNumber\s*\(/);
      expect(code).not.toMatch(/\bNaN\b|\bInfinity\b/);
    });

    test(`${file}: no float literals`, () => {
      expect(code).not.toMatch(/\d\.\d/); // 1.5
      expect(code).not.toMatch(/(^|[^\w.])\.\d/); // .5
      expect(code).not.toMatch(/\b\d+[eE][+-]?\d/); // 1e3
    });

    test(`${file}: division only happens on bigints`, () => {
      // Outside rational.ts (where every operand is a bigint) there is no
      // "/" operator at all, so a number can never be divided into a float.
      if (file !== 'rational.ts') expect(code).not.toMatch(/\/(?!\/)/);
    });

    test(`${file}: imports nothing from outside the engine`, () => {
      const imports = [...readFileSync(join(ENGINE, file), 'utf8').matchAll(/^(?:import|export)\b[^;]*?\bfrom\s+'([^']+)'/gm)].map((m) => m[1]);
      for (const spec of imports) expect(spec).toMatch(/^\.\/[a-z]+$/);
    });
  }
});
