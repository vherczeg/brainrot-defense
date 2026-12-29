import { MAX_EXPANSION_CELLS, type Difficulty } from './types';

const FIRST_EXPANSION_CELL_COST = 5_000;
const EXPANSION_CELL_COST_STEP = 1_500;
const PRICE_PERCENT: Readonly<Record<Difficulty, number>> = {
  easy: 90,
  normal: 100,
  hard: 110,
  extreme: 120,
};

function expansionCellCost(purchasedCells: number, difficulty: Difficulty): number {
  const normalCost = FIRST_EXPANSION_CELL_COST + purchasedCells * EXPANSION_CELL_COST_STEP;
  return Math.round((normalCost * PRICE_PERCENT[difficulty]) / 100);
}

export function nextExpansionCost(
  expansionCells: number,
  difficulty: Difficulty = 'normal',
): number | null {
  const count = Math.min(MAX_EXPANSION_CELLS, Math.max(0, Math.floor(expansionCells)));
  if (count >= MAX_EXPANSION_CELLS) return null;
  return expansionCellCost(count, difficulty);
}

export function totalExpansionCost(
  expansionCells: number,
  difficulty: Difficulty = 'normal',
): number {
  const count = Math.min(MAX_EXPANSION_CELLS, Math.max(0, Math.floor(expansionCells)));
  let total = 0;
  for (let index = 0; index < count; index += 1) {
    total += expansionCellCost(index, difficulty);
  }
  return total;
}
