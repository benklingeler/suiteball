/**
 * Fixed drawing order of the transparent layers on the floor. Sorted by distance they would swap
 * places, and change colour, while the camera moves.
 */
export const FLOOR_ORDER = { lettering: 1, shadows: 2, waves: 3 } as const;
