// Half extents in world units. Water depth stays 7.6. The footprint is
// 20 × 8.4, twice the former 14 × 6. Fish lengths remain in world units.
export const X = 10,
  Z = 4.2;
export const sx = X / 7,
  sz = Z / 3;
export const feedEdge = X - 1.3;
// The clear opening represents five metres from sill to lintel.
export const sill = 0.18,
  lintel = 7.48,
  metresPerUnit = 5 / (lintel - sill),
  floorY = -0.46;
