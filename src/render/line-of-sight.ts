import { kindOf } from '../game/catalog';
import { overlap } from '../game/geometry';
import type { Item } from '../game/layout';

interface Point {
  x: number;
  y: number;
  z: number;
}

const SAMPLES = 9;
/** Share of the ball around its centre that has to stay visible. */
const CORE = 0.6;
/** Metres around the camera in which things would fill the picture. */
const LENS = 0.7;
/** Lower things, compared to the ball, never hide it. */
const LOWEST = 0.4;

/** Whether something stands between the camera and the ball. */
export function hidesBall(item: Item, camera: Point, ball: Point, radius: number): boolean {
  const { height } = kindOf(item.kind);
  const top = item.y + height;
  if (top < radius * LOWEST) return false;
  const dx = ball.x - camera.x;
  const dy = ball.y - camera.y;
  const dz = ball.z - camera.z;
  const distance = Math.hypot(dx, dy, dz);
  // Ends in front of the ball, so nothing next to it or behind it turns into a ghost.
  const end = 1 - (radius * 1.05) / distance;
  for (let sample = 0; sample < SAMPLES; sample++) {
    const share = (sample / (SAMPLES - 1)) * end;
    const reach = LENS * (1 - share) + radius * CORE * share;
    const y = camera.y + dy * share;
    if (y - reach > top || y + reach < item.y) continue;
    if (overlap(camera.x + dx * share, camera.z + dz * share, reach, item)) return true;
  }
  return false;
}
