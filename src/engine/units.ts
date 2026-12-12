// Units, defined exactly from their legal definitions.
// The base of every quantity is the metre (to the power of its dimension).

import { Rat, rat, mul, powInt } from './rational';

/** A linear "family": the length unit a derived unit is built from. */
export type Family = 'in' | 'ft' | 'yd' | 'mm' | 'cm' | 'm' | 'L';

export type UnitId =
  | 'in' | 'ft' | 'yd' | 'mm' | 'cm' | 'm'
  | 'in2' | 'ft2' | 'yd2' | 'mm2' | 'cm2' | 'm2'
  | 'in3' | 'ft3' | 'yd3' | 'mm3' | 'cm3' | 'm3' | 'L';

export interface Unit {
  id: UnitId;
  family: Family;
  /** 1 = length, 2 = area, 3 = volume. */
  dim: number;
  /** Size of one unit in metres^dim, exact. */
  factor: Rat;
  /** Symbol for display, e.g. "ft²". */
  symbol: string;
  /** Singular name for messages, e.g. "square feet". */
  name: string;
}

// 1 inch = 25.4 mm exactly (international yard and pound agreement, 1959).
const INCH = rat(254n, 10000n);
const LINEAR: Record<Exclude<Family, 'L'>, { factor: Rat; symbol: string; name: string }> = {
  in: { factor: INCH, symbol: 'in', name: 'inches' },
  ft: { factor: mul(INCH, rat(12n)), symbol: 'ft', name: 'feet' },
  yd: { factor: mul(INCH, rat(36n)), symbol: 'yd', name: 'yards' },
  mm: { factor: rat(1n, 1000n), symbol: 'mm', name: 'millimetres' },
  cm: { factor: rat(1n, 100n), symbol: 'cm', name: 'centimetres' },
  m: { factor: rat(1n), symbol: 'm', name: 'metres' },
};

const table = new Map<UnitId, Unit>();
for (const family of Object.keys(LINEAR) as Exclude<Family, 'L'>[]) {
  const base = LINEAR[family];
  table.set(family, { id: family, family, dim: 1, factor: base.factor, symbol: base.symbol, name: base.name });
  table.set((family + '2') as UnitId, {
    id: (family + '2') as UnitId, family, dim: 2,
    factor: powInt(base.factor, 2n), symbol: base.symbol + '²', name: 'square ' + base.name,
  });
  table.set((family + '3') as UnitId, {
    id: (family + '3') as UnitId, family, dim: 3,
    factor: powInt(base.factor, 3n), symbol: base.symbol + '³', name: 'cubic ' + base.name,
  });
}
// 1 litre = 1 cubic decimetre exactly.
table.set('L', { id: 'L', family: 'L', dim: 3, factor: rat(1n, 1000n), symbol: 'L', name: 'litres' });

export function unit(id: UnitId): Unit {
  const u = table.get(id);
  if (!u) throw new RangeError('unknown unit ' + id);
  return u;
}

export function isUnitId(id: string): id is UnitId {
  return table.has(id as UnitId);
}

/** The unit of a family at a given dimension, e.g. ('ft', 2) -> ft². */
export function unitOf(family: Family, dim: number): Unit | null {
  for (const u of table.values()) if (u.family === family && u.dim === dim) return u;
  return null;
}

export const ALL_UNITS: Unit[] = [...table.values()];

/** Words that name a linear unit (lower case). */
export const UNIT_WORDS: Record<string, Family> = {
  in: 'in', ins: 'in', inch: 'in', inches: 'in',
  ft: 'ft', foot: 'ft', feet: 'ft',
  yd: 'yd', yds: 'yd', yard: 'yd', yards: 'yd',
  mm: 'mm', millimetre: 'mm', millimetres: 'mm', millimeter: 'mm', millimeters: 'mm',
  cm: 'cm', centimetre: 'cm', centimetres: 'cm', centimeter: 'cm', centimeters: 'cm',
  m: 'm', metre: 'm', metres: 'm', meter: 'm', meters: 'm',
};

/** Words that already name an area or volume. */
export const COMPOUND_WORDS: Record<string, UnitId> = {
  sf: 'ft2', sqft: 'ft2', sqin: 'in2', sqyd: 'yd2', sy: 'yd2', sqm: 'm2', sqmm: 'mm2', sqcm: 'cm2',
  cf: 'ft3', cuft: 'ft3', cuin: 'in3', cuyd: 'yd3', cy: 'yd3', cum: 'm3',
  l: 'L', litre: 'L', litres: 'L', liter: 'L', liters: 'L',
};

export function dimName(dim: number): string {
  if (dim === 0) return 'a plain number';
  if (dim === 1) return 'a length';
  if (dim === 2) return 'an area';
  if (dim === 3) return 'a volume';
  return 'length to the power ' + dim;
}
