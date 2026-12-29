export interface EmblemDot { x: number; y: number; r: number; isGoal: boolean; opacity: number }

export const EMBLEM_COLS = 30;
export const EMBLEM_ROWS = 28;

/** Sadhya's twin-ridge peak and round goal, as the grid of foil dots pressed into the Passport cover. */
export function emblemDots(): EmblemDot[] {
  const dots: EmblemDot[] = [];
  for (let row = 0; row < EMBLEM_ROWS; row += 1) {
    for (let col = 0; col < EMBLEM_COLS; col += 1) {
      if (Math.hypot(col - 21.8, row - 5.4) <= 3.1) {
        dots.push({ x: col, y: row, r: 0.41, isGoal: true, opacity: 0.96 });
        continue;
      }
      // Near ridge (apex col=10.8, row=7.2 -> base row=24.5), with a notch cut into its base
      const inNearRidge = row >= 7.2 + Math.abs(col - 10.8) * 1.62 && row <= 24.5 && col >= 0.5 && col <= 21;
      const hollow = row > 16.5 && Math.abs(col - 10.8) < (row - 16.5) * 0.44;
      // Far ridge on the right (apex col=21.2, row=12.4 -> base row=24.5)
      const inFarRidge = row >= 12.4 + Math.abs(col - 21.2) * 1.68 && row <= 24.5 && col >= 13.5 && col <= 28.8;

      if (inNearRidge && !hollow) dots.push({ x: col, y: row, r: 0.4, isGoal: false, opacity: 0.96 });
      else if (inFarRidge) dots.push({ x: col, y: row, r: 0.37, isGoal: false, opacity: 0.7 });
    }
  }
  return dots;
}
