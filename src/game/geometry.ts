export interface Footprint {
  x: number;
  z: number;
  /** Zero for boxes. */
  radius: number;
  /** Zero for round footprints. */
  halfX: number;
  halfZ: number;
}

export interface Contact {
  /** Unit vector in the floor plane, pointing from the obstacle to the mover. */
  nx: number;
  nz: number;
  /** Distance to move along the normal until both only touch. */
  depth: number;
}

/** How far a circle at (x, z) overlaps a footprint, or null when they are apart. */
export function overlap(x: number, z: number, radius: number, other: Footprint): Contact | null {
  const reach = radius + other.radius;
  const dx = x - other.x;
  const dz = z - other.z;
  const outsideX = Math.max(Math.abs(dx) - other.halfX, 0) * Math.sign(dx);
  const outsideZ = Math.max(Math.abs(dz) - other.halfZ, 0) * Math.sign(dz);
  const distance = Math.hypot(outsideX, outsideZ);
  if (distance >= reach) return null;
  if (distance > 1e-6) {
    return { nx: outsideX / distance, nz: outsideZ / distance, depth: reach - distance };
  }
  const exitX = other.halfX - Math.abs(dx);
  const exitZ = other.halfZ - Math.abs(dz);
  return exitX < exitZ
    ? { nx: dx < 0 ? -1 : 1, nz: 0, depth: exitX + reach }
    : { nx: 0, nz: dz < 0 ? -1 : 1, depth: exitZ + reach };
}

/**
 * Radius of the horizontal slice of a ball resting on the floor that meets an object spanning
 * the heights bottom to top. Zero when the ball passes completely above or below it.
 */
export function sliceRadius(ballRadius: number, bottom: number, top: number): number {
  const nearest = Math.min(Math.max(ballRadius, bottom), top);
  const offset = nearest - ballRadius;
  return Math.sqrt(Math.max(ballRadius * ballRadius - offset * offset, 0));
}
