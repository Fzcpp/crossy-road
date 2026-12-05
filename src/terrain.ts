export type RowType = 'grass' | 'road' | 'water' | 'rail';

/**
 * Pure terrain planner, separated from Three.js so it can be unit tested.
 * The planner guarantees a grass buffer after each hazard run and forces a
 * river within four hazard runs, which keeps the endless route readable.
 */
export class TerrainPlanner {
  private random: () => number;
  private currentHazard: RowType = 'road';
  private hazardLeft = 0;
  private grassLeft = 0;
  private hazardsSinceWater = 0;

  constructor(random: () => number = Math.random) {
    this.random = random;
  }

  reset(): void {
    this.currentHazard = 'road';
    this.hazardLeft = 0;
    this.grassLeft = 0;
    this.hazardsSinceWater = 0;
  }

  choose(index: number, difficulty: number): RowType {
    if (index < 3) return 'grass';
    if (index === 3) {
      this.currentHazard = 'road';
      this.hazardLeft = 1;
      this.grassLeft = 0;
      this.hazardsSinceWater = 1;
      return 'road';
    }
    if (this.hazardLeft > 0) {
      const type = this.currentHazard;
      this.hazardLeft--;
      if (this.hazardLeft === 0) this.grassLeft = 2 + (this.random() < 0.35 ? 1 : 0);
      return type;
    }
    if (this.grassLeft > 0) {
      this.grassLeft--;
      return 'grass';
    }

    let hazard: RowType | null = null;
    if (this.hazardsSinceWater >= 3) {
      hazard = 'water';
    } else {
      const roll = this.random();
      if (roll < 0.40) hazard = 'road';
      else if (roll < 0.40 + 0.24) hazard = 'water';
      else if (roll < 0.40 + 0.24 + 0.12 + difficulty * 0.04) hazard = 'rail';
    }

    if (!hazard) {
      this.grassLeft = 1;
      return 'grass';
    }

    if (hazard === 'water') this.hazardsSinceWater = 0;
    else this.hazardsSinceWater++;

    this.currentHazard = hazard;
    this.hazardLeft = this.segmentLength(hazard, difficulty) - 1;
    if (this.hazardLeft === 0) this.grassLeft = 2 + (this.random() < 0.35 ? 1 : 0);
    return hazard;
  }

  private segmentLength(type: RowType, difficulty: number): number {
    if (type === 'road') {
      let length = 1;
      if (this.random() < 0.55) length++;
      if (difficulty > 0.45 && this.random() < 0.34) length++;
      return length;
    }
    if (type === 'water') {
      let length = 1;
      if (this.random() < 0.45 + difficulty * 0.2) length++;
      if (difficulty > 0.4 && this.random() < 0.22) length++;
      return length;
    }
    return this.random() < 0.2 + difficulty * 0.12 ? 2 : 1;
  }
}
