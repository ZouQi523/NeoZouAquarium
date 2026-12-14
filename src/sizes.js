// Nominal reference dimensions, in metres. Both exhibits use the same
// individuals' size range; the wall converts metres to its authored units.
export const lengths = Object.freeze({
  trevally: [0.95, 1.32],
  fusilier: [0.22, 0.32],
  scad: [0.21, 0.29],
  // Straight carapace length and flat disc width respectively.
  turtle: [0.86, 1.06],
  eagleRay: [1.55, 1.92],
  shark: [1.8, 1.8],
  clown: [0.09, 0.11],
  blue: [0.24, 0.31],
  yellow: [0.16, 0.2],
  banner: [0.19, 0.25],
  chromis: [0.11, 0.15],
  seabass: [0.76, 0.88],
  crucian: [0.29, 0.36],
  catfish: [0.25, 0.32],
});
export function lengthM(type, variation = 0.5) {
  const [lo, hi] = lengths[type];
  return lo + (hi - lo) * Math.max(0, Math.min(1, variation));
}
