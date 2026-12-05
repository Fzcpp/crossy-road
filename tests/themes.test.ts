import { describe, expect, it } from 'vitest';
import { THEMES, THEME_LENGTH, themeForRow, themeIndexForRow } from '../src/themes';

describe('theme rotation', () => {
  it('cycles through every biome', () => {
    expect(THEMES.map((theme) => theme.id)).toEqual(['meadow', 'autumn', 'city', 'snow', 'desert']);
    const seen = new Set<string>();
    for (let row = 0; row < THEME_LENGTH * THEMES.length; row += 5) {
      seen.add(themeForRow(row).id);
    }
    expect(seen.size).toBe(THEMES.length);
    expect(themeIndexForRow(THEME_LENGTH * THEMES.length)).toBe(0);
    expect(themeIndexForRow(-4)).toBe(0);
  });

  it('keeps terrain colors and decor values safe', () => {
    for (const theme of THEMES) {
      expect(theme.grass.length).toBeGreaterThanOrEqual(3);
      expect(theme.tree.length).toBeGreaterThanOrEqual(3);
      expect(theme.flower.length).toBeGreaterThanOrEqual(3);
      expect(theme.treeChance + theme.rockChance + theme.bushChance + theme.flowerChance).toBeLessThan(0.5);
    }
  });
});
