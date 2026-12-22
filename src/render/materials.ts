import {
  CustomBlending,
  MeshDepthMaterial,
  MeshStandardMaterial,
  type MeshStandardMaterialParameters,
  OneFactor,
  type WebGLProgramParametersWithUniforms,
  ZeroFactor,
} from 'three';
import type { Atlas } from './atlas';

interface Effects {
  /** Lets single things become see-through with the `ghost` attribute, 0 to 1. */
  ghosting?: boolean;
  /** Swings arms and legs with the `limb` and `gait` attributes. */
  walking?: boolean;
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

/** Brightens the silhouette, which separates props from the floor. */
const RIM = `float rim = pow(1.0 - saturate(dot(normal, normalize(vViewPosition))), 3.0);
outgoingLight += (diffuseColor.rgb * 0.5 + 0.1) * rim * 0.55;
#include <opaque_fragment>`;

/** A quarter of the samples of each pixel is left, so what is behind shines through evenly. */
const GHOST_OPACITY = 0.3;

const GHOST_VERTEX = `#include <begin_vertex>
vGhost = ghost;`;

const GHOST_FRAGMENT = `#include <opaque_fragment>
gl_FragColor.a = mix(1.0, ${GHOST_OPACITY}, vGhost);`;

function applyLimbs(shader: WebGLProgramParametersWithUniforms) {
  shader.vertexShader = `${LIMB_HEADER}${shader.vertexShader}`
    .replace('#include <beginnormal_vertex>', LIMB_NORMAL)
    .replace('#include <begin_vertex>', LIMB_POSITION);
}

function applyGhosting(shader: WebGLProgramParametersWithUniforms) {
  shader.vertexShader =
    `attribute float ghost;\nvarying float vGhost;\n${shader.vertexShader}`.replace(
      '#include <begin_vertex>',
      GHOST_VERTEX,
    );
  shader.fragmentShader = `varying float vGhost;\n${shader.fragmentShader}`.replace(
    '#include <opaque_fragment>',
    GHOST_FRAGMENT,
  );
}

/**
 * Alpha only decides how many samples of a pixel are drawn. The picture itself has to stay opaque,
 * otherwise the page behind the canvas would show.
 */
const COVERAGE: MeshStandardMaterialParameters = {
  alphaToCoverage: true,
  blending: CustomBlending,
  blendSrc: OneFactor,
  blendDst: ZeroFactor,
  blendSrcAlpha: ZeroFactor,
  blendDstAlpha: OneFactor,
};

export function createPropMaterial(
  { map, finish, glow }: Atlas,
  { ghosting = false, walking = false }: Effects,
) {
  const material = new MeshStandardMaterial({
    vertexColors: true,
    map,
    roughnessMap: finish,
    metalnessMap: finish,
    roughness: 1,
    metalness: 1,
    emissive: '#ffffff',
    emissiveMap: glow,
    emissiveIntensity: 0.5,
    ...(ghosting ? COVERAGE : {}),
  });
  material.onBeforeCompile = (shader) => {
    // Limbs go last, because they replace the line that both effects build on.
    if (ghosting) applyGhosting(shader);
    if (walking) applyLimbs(shader);
    shader.fragmentShader = shader.fragmentShader.replace('#include <opaque_fragment>', RIM);
  };
  material.customProgramCacheKey = () => `${walking}-${ghosting}`;
  return material;
}

/** Shadows of walking people have to swing their legs as well. */
export function createWalkingDepthMaterial() {
  const material = new MeshDepthMaterial();
  material.onBeforeCompile = applyLimbs;
  return material;
}
