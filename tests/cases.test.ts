import { describe, expect, test } from 'vitest';
import { CASES } from '../src/selftest/cases';
import { runCase, runSelfTest } from '../src/selftest/run';

describe('hand-checked examples', () => {
  test.each(CASES.map((c, i) => [i + 1, c.input, c] as const))('%i: %s', (_i, _input, c) => {
    expect(runCase(c)).toBeNull();
  });

  test('there are plenty of them, and the in-app runner agrees', () => {
    expect(CASES.length).toBeGreaterThan(150);
    expect(runSelfTest().failures).toEqual([]);
  });
});
