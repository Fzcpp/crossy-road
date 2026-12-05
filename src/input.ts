export interface MoveDirection {
  dx: number;
  dz: number;
}

export const DIRECTION_THRESHOLD = 16;

/**
 * Resolve a press-and-drag release into a grid direction.
 * Left/right/back are explicit only when the drag is clearly dominant;
 * a tap or an upward drag always hops forward.
 */
export function directionForDrag(dx: number, dy: number, threshold = DIRECTION_THRESHOLD): MoveDirection {
  if (Math.abs(dx) > Math.abs(dy) && Math.abs(dx) > threshold) {
    return { dx: dx < 0 ? -1 : 1, dz: 0 };
  }
  if (dy > threshold) return { dx: 0, dz: -1 };
  return { dx: 0, dz: 1 };
}

export function directionMeta(dir: MoveDirection): { arrow: string; label: string } {
  if (dir.dz < 0) return { arrow: '↓', label: '松手向后跳' };
  if (dir.dx > 0) return { arrow: '→', label: '松手向右跳' };
  if (dir.dx < 0) return { arrow: '←', label: '松手向左跳' };
  return { arrow: '↑', label: '松手向前跳' };
}
