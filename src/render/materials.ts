import { MeshLambertMaterial, type Texture, Vector3 } from 'three';

/** Position of the ball in camera space and its radius, shared by all see-through materials. */
export interface Sightline {
  ball: { value: Vector3 };
  radius: { value: number };
}

export const createSightline = (): Sightline => ({
  ball: { value: new Vector3(0, 0, -1) },
  radius: { value: 0 },
});

/** Dithers away everything between the camera and the ball, so furniture never hides the player. */
export function seeThrough(
  material: MeshLambertMaterial,
  sightline: Sightline,
): MeshLambertMaterial {
  material.onBeforeCompile = (shader) => {
    shader.uniforms.sightBall = sightline.ball;
    shader.uniforms.sightRadius = sightline.radius;
    shader.fragmentShader =
      `uniform vec3 sightBall;\nuniform float sightRadius;\n${shader.fragmentShader}`.replace(
        '#include <clipping_planes_fragment>',
        `#include <clipping_planes_fragment>
      vec3 seen = -vViewPosition;
      float along = dot(seen, sightBall) / dot(sightBall, sightBall);
      float limit = 1.0 - sightRadius * 1.5 / length(sightBall);
      float aside = length(seen - sightBall * along);
      if (along < limit && aside < sightRadius * 1.5 * along + 0.12) {
        ivec2 pixel = ivec2(gl_FragCoord.xy) / 2;
        if ((pixel.x + pixel.y * 2) % 4 != 0) discard;
      }`,
      );
  };
  return material;
}

export const createPropMaterial = (atlas: Texture) =>
  new MeshLambertMaterial({ vertexColors: true, map: atlas });
