import {
  type DirectionalLight,
  PMREMGenerator,
  type Scene,
  Vector3,
  type WebGLRenderer,
} from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { ROOM } from '../game/layout';
import { WALL_HEIGHT } from './room';

/** From the left and a little from behind the starting camera, so the windows paint the floor. */
const SUN = new Vector3(-16, 21, 8);
const SUN_DISTANCE = 60;

const corner = new Vector3();

/** One shadow frustum for the whole office. It never moves, so shadow edges never flicker. */
export function placeSun(sun: DirectionalLight, mapSize: number) {
  sun.position.copy(SUN).setLength(SUN_DISTANCE);
  sun.updateMatrixWorld();
  sun.target.updateMatrixWorld();
  sun.castShadow = true;

  const { shadow } = sun;
  shadow.mapSize.set(mapSize, mapSize);
  shadow.radius = 2;
  shadow.bias = -0.0003;
  shadow.normalBias = 0.035;

  const { camera } = shadow;
  camera.position.copy(sun.position);
  camera.lookAt(sun.target.position);
  camera.updateMatrixWorld();
  camera.left = camera.bottom = camera.near = Number.POSITIVE_INFINITY;
  camera.right = camera.top = camera.far = Number.NEGATIVE_INFINITY;
  for (const x of [-ROOM.halfX, ROOM.halfX]) {
    for (const z of [-ROOM.halfZ, ROOM.halfZ]) {
      for (const y of [0, WALL_HEIGHT]) {
        corner.set(x, y, z).applyMatrix4(camera.matrixWorldInverse);
        camera.left = Math.min(camera.left, corner.x);
        camera.right = Math.max(camera.right, corner.x);
        camera.bottom = Math.min(camera.bottom, corner.y);
        camera.top = Math.max(camera.top, corner.y);
        camera.near = Math.min(camera.near, -corner.z);
        camera.far = Math.max(camera.far, -corner.z);
      }
    }
  }
  camera.near -= 2;
  camera.far += 2;
  camera.updateProjectionMatrix();
}

/** Soft light from all sides, which also gives glossy and metal props something to reflect. */
export function addReflections(renderer: WebGLRenderer, scene: Scene, intensity: number) {
  const studio = new RoomEnvironment();
  const generator = new PMREMGenerator(renderer);
  scene.environment = generator.fromScene(studio, 0.04).texture;
  scene.environmentIntensity = intensity;
  studio.dispose();
  generator.dispose();
}
