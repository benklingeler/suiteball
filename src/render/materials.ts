import {
  MeshDepthMaterial,
  MeshStandardMaterial,
  type MeshStandardMaterialParameters,
  Vector3,
  type WebGLProgramParametersWithUniforms,
} from 'three';
import type { Atlas } from './atlas';

/** Position of the ball in camera space and its radius, shared by all see-through materials. */
export interface Sightline {
  ball: { value: Vector3 };
  radius: { value: number };
}

export const createSightline = (): Sightline => ({
  ball: { value: new Vector3(0, 0, -1) },
  radius: { value: 0 },
});

interface Effects {
  /** Dithers away everything between the camera and the ball, so nothing hides the player. */
  sightline?: Sightline;
  /** Swings arms and legs with the `limb` and `gait` attributes. */
  walking?: boolean;
  /** Brightens the silhouette, which separates props from the floor. */
  rim?: boolean;
}

/**
 * limb: height of the joint, swing direction, 1 for arms.
 * gait: phase, width of the stride, how far the arms are raised.
 */
const LIMB_HEADER = `
attribute vec3 limb;
attribute vec3 gait;
mat2 limbTurn() {
  float swing = limb.y * gait.y * sin(gait.x);
  float raised = limb.z * gait.z * (2.5 + 0.4 * sin(gait.x * 1.6 + limb.y * 1.6));
  float angle = swing - raised;
  return mat2(cos(angle), sin(angle), -sin(angle), cos(angle));
}
`;

const LIMB_POSITION = `#include <begin_vertex>
transformed.y -= limb.x;
transformed.yz = limbTurn() * transformed.yz;
transformed.y += limb.x;`;

const LIMB_NORMAL = `#include <beginnormal_vertex>
objectNormal.yz = limbTurn() * objectNormal.yz;`;

const SEE_THROUGH = `#include <clipping_planes_fragment>
vec3 seen = -vViewPosition;
float along = dot(seen, sightBall) / dot(sightBall, sightBall);
float limit = 1.0 - sightRadius * 1.5 / length(sightBall);
float aside = length(seen - sightBall * along);
if (along < limit && aside < sightRadius * 1.5 * along + 0.12) {
  ivec2 pixel = ivec2(gl_FragCoord.xy) / 2;
  if ((pixel.x + pixel.y * 2) % 4 != 0) discard;
}`;

const RIM = `float rim = pow(1.0 - saturate(dot(normal, normalize(vViewPosition))), 3.0);
outgoingLight += (diffuseColor.rgb * 0.5 + 0.1) * rim * 0.55;
#include <opaque_fragment>`;

function applyLimbs(shader: WebGLProgramParametersWithUniforms) {
  shader.vertexShader = `${LIMB_HEADER}${shader.vertexShader}`
    .replace('#include <beginnormal_vertex>', LIMB_NORMAL)
    .replace('#include <begin_vertex>', LIMB_POSITION);
}

export function createMaterial(
  parameters: MeshStandardMaterialParameters,
  { sightline, walking = false, rim = false }: Effects = {},
) {
  const material = new MeshStandardMaterial(parameters);
  material.onBeforeCompile = (shader) => {
    if (walking) applyLimbs(shader);
    if (rim)
      shader.fragmentShader = shader.fragmentShader.replace('#include <opaque_fragment>', RIM);
    if (!sightline) return;
    shader.uniforms.sightBall = sightline.ball;
    shader.uniforms.sightRadius = sightline.radius;
    shader.fragmentShader =
      `uniform vec3 sightBall;\nuniform float sightRadius;\n${shader.fragmentShader}`.replace(
        '#include <clipping_planes_fragment>',
        SEE_THROUGH,
      );
  };
  material.customProgramCacheKey = () => `${walking}-${rim}-${sightline !== undefined}`;
  return material;
}

export const createPropMaterial = ({ map, finish, glow }: Atlas, effects: Effects) =>
  createMaterial(
    {
      vertexColors: true,
      map,
      roughnessMap: finish,
      metalnessMap: finish,
      roughness: 1,
      metalness: 1,
      emissive: '#ffffff',
      emissiveMap: glow,
      emissiveIntensity: 0.5,
    },
    { ...effects, rim: true },
  );

/** Shadows of walking people have to swing their legs as well. */
export function createWalkingDepthMaterial() {
  const material = new MeshDepthMaterial();
  material.onBeforeCompile = applyLimbs;
  return material;
}
