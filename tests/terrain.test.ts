import { describe, expect, it } from 'vitest';
import { TerrainPlanner, type RowType } from '../src/terrain';

function seeded(seed: number): () => number {
  let value = seed >>> 0;
  return () => {
    value = (value * 1664525 + 1013904223) >>> 0;
    return value / 0x100000000;
  };
}

function plan(seed: number, rows = 900): RowType[] {
  const planner = new TerrainPlanner(seeded(seed));
  planner.reset();
  const sequence: RowType[] = [];
  for (let i = 0; i < rows; i++) {
    const difficulty = Math.min(1, Math.max(0, (i - 8) / 240));
    sequence.push(planner.choose(i, difficulty));
  }
  return sequence;
}

describe('TerrainPlanner', () => {
  it('always starts with three grass rows and the opening road', () => {
    for (const seed of [1, 7, 42, 999]) {
      const sequence = plan(seed, 40);
      expect(sequence.slice(0, 4)).toEqual(['grass', 'grass', 'grass', 'road']);
    }
  });

  it('puts grass between different hazard runs', () => {
    for (const seed of [3, 11, 77, 2026]) {
      const sequence = plan(seed);
      for (let i = 4; i < sequence.length - 1; i++) {
        const current = sequence[i];
        const next = sequence[i + 1];
        const hazards = new Set<RowType>(['road', 'water', 'rail']);
        if (hazards.has(current) && hazards.has(next)) {
          expect(next).toBe(current);
        }
      }
    }
  });

  it('forces a river within four hazard runs', () => {
    for (const seed of [5, 13, 88, 314]) {
      const sequence = plan(seed);
      let hazardsSinceWater = 0;
      let previous: RowType | null = null;
      for (const type of sequence) {
        const startsHazardRun = (type === 'road' || type === 'water' || type === 'rail') && type !== previous;
        if (startsHazardRun) {
          if (type === 'water') hazardsSinceWater = 0;
          else {
            hazardsSinceWater++;
            expect(hazardsSinceWater).toBeLessThanOrEqual(3);
          }
        }
        previous = type;
      }
    }
  });

  it('respects run length limits for generated hazards', () => {
    for (const seed of [2, 19, 55, 1000]) {
      const sequence = plan(seed);
      let run = 0;
      let previous: RowType | null = null;
      for (const type of sequence) {
        if (type === previous) run++;
        else {
          if (previous === 'water') expect(run).toBeLessThanOrEqual(3);
          if (previous === 'road') expect(run).toBeLessThanOrEqual(3);
          if (previous === 'rail') expect(run).toBeLessThanOrEqual(2);
          run = 1;
          previous = type;
        }
      }
    }
  });
});
