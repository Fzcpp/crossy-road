import { describe, expect, it } from 'vitest';
import { directionForDrag, directionMeta } from '../src/input';

describe('directionForDrag', () => {
  it('treats a tap as forward', () => {
    expect(directionForDrag(0, 0)).toEqual({ dx: 0, dz: 1 });
    expect(directionForDrag(8, -8)).toEqual({ dx: 0, dz: 1 });
  });

  it('reads horizontal drags only when they dominate', () => {
    expect(directionForDrag(-60, 10)).toEqual({ dx: -1, dz: 0 });
    expect(directionForDrag(60, 10)).toEqual({ dx: 1, dz: 0 });
    expect(directionForDrag(20, 80)).toEqual({ dx: 0, dz: -1 });
  });

  it('keeps upward and diagonal-up drags forward', () => {
    expect(directionForDrag(0, -80)).toEqual({ dx: 0, dz: 1 });
    expect(directionForDrag(-30, -60)).toEqual({ dx: 0, dz: 1 });
  });

  it('maps labels and arrows in all four directions', () => {
    expect(directionMeta({ dx: 0, dz: 1 })).toEqual({ arrow: '↑', label: '松手向前跳' });
    expect(directionMeta({ dx: 0, dz: -1 })).toEqual({ arrow: '↓', label: '松手向后跳' });
    expect(directionMeta({ dx: -1, dz: 0 })).toEqual({ arrow: '←', label: '松手向左跳' });
    expect(directionMeta({ dx: 1, dz: 0 })).toEqual({ arrow: '→', label: '松手向右跳' });
  });
});
