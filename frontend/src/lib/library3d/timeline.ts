/** Keyframes with smooth, overshoot-free motion between them (monotone cubic). */
export type Key = readonly number[]; // [time, ...values]

export function sample(keys: readonly Key[], t: number, out: number[] = []): number[] {
  const n = keys[0].length - 1;
  const last = keys.length - 1;
  if (t <= keys[0][0] || last === 0) return keys[0].slice(1);
  if (t >= keys[last][0]) return keys[last].slice(1);
  let i = 0;
  while (keys[i + 1][0] <= t) i++;
  const [a, b] = [keys[i], keys[i + 1]];
  const h = b[0] - a[0];
  const u = (t - a[0]) / h;
  for (let c = 1; c <= n; c++) {
    const slope = (j: number) => (keys[j + 1][c] - keys[j][c]) / (keys[j + 1][0] - keys[j][0]);
    // Every pose is arrived at gently: a tangent only where the motion keeps its direction
    const tangent = (j: number) => {
      if (j === 0 || j === last) return 0;
      const [l, r] = [slope(j - 1), slope(j)];
      return l * r <= 0 ? 0 : (2 * l * r) / (l + r);
    };
    const [m0, m1] = [tangent(i) * h, tangent(i + 1) * h];
    const u2 = u * u;
    const u3 = u2 * u;
    out[c - 1] = (2 * u3 - 3 * u2 + 1) * a[c] + (u3 - 2 * u2 + u) * m0 + (-2 * u3 + 3 * u2) * b[c] + (u3 - u2) * m1;
  }
  return out.slice(0, n);
}
export const sample1 = (keys: readonly Key[], t: number) => sample(keys, t)[0];

export const smooth = (t: number, a: number, b: number) => {
  const u = Math.min(1, Math.max(0, (t - a) / (b - a)));
  return u * u * u * (u * (u * 6 - 15) + 10);
};
/** Rises over `rise` seconds, holds, and falls again before `end`. */
export const swell = (t: number, start: number, end: number, rise: number, fall = rise) => smooth(t, start, start + rise) * (1 - smooth(t, end - fall, end));

/** One step: the foot leaves the ground at `from` and stands still again at `to`. */
export interface Step { from: number; to: number; x: number; y: number; z: number; yaw: number; high?: number }
export interface Plant { x: number; y: number; z: number; yaw: number }

/** Where a foot is. Between steps it does not move at all, so it can never slide. */
export function footAt(start: Plant, steps: readonly Step[], t: number) {
  let at = start;
  for (const s of steps) {
    if (t >= s.to) { at = s; continue; }
    if (t <= s.from) break;
    const u = (t - s.from) / (s.to - s.from);
    const go = smooth(u, 0.06, 0.96);
    const rise = s.y - at.y;
    // Up first and then across when stepping onto something, so the toes clear its edge
    const lift = rise > 0.05 ? smooth(u, 0, 0.5) : rise < -0.05 ? smooth(u, 0.45, 1) : go;
    return {
      x: at.x + (s.x - at.x) * go,
      y: at.y + rise * lift + Math.sin(Math.PI * smooth(u, 0, 1)) * (s.high ?? 0.05),
      z: at.z + (s.z - at.z) * go,
      yaw: at.yaw + (s.yaw - at.yaw) * go,
      pitch: 0.75 * Math.sin(Math.PI * smooth(u, 0, 0.62)) * (1 - u) - 0.16 * Math.sin(Math.PI * smooth(u, 0.6, 1)),
    };
  }
  return { ...at, pitch: 0 };
}
