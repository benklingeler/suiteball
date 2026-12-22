import {
  Color,
  DynamicDrawUsage,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  Mesh,
  PlaneGeometry,
  ShaderMaterial,
} from 'three';
import type { Item } from '../game/layout';
import { FLOOR_ORDER } from './layers';

const HEIGHT = 0.018;
/** Metres above the floor at which the shadow is gone. */
const FADE_HEIGHT = 2.2;

const VERTEX = `
attribute vec4 place;
attribute vec4 look;
varying vec2 vPoint;
varying vec4 vPlace;
varying vec4 vLook;
void main() {
  vec2 reach = place.zw + look.x + look.y;
  vPoint = position.xy * 2.0 * reach;
  vPlace = place;
  vLook = look;
  gl_Position = projectionMatrix * viewMatrix
    * vec4(place.x + vPoint.x, ${HEIGHT}, place.y + vPoint.y, 1.0);
}`;

const FRAGMENT = `
uniform vec3 color;
varying vec2 vPoint;
varying vec4 vPlace;
varying vec4 vLook;
void main() {
  vec2 outside = abs(vPoint) - vPlace.zw;
  float gap = length(max(outside, 0.0)) + min(max(outside.x, outside.y), 0.0) - vLook.x;
  float darkness = 1.0 - smoothstep(-vLook.y, vLook.y, gap);
  gl_FragColor = vec4(color, darkness * vLook.z);
  #include <colorspace_fragment>
}`;

/** A soft dark spot below everything on the floor. Works at any distance and costs one draw call. */
export class ContactShadows {
  readonly mesh: Mesh;
  private readonly geometry = new InstancedBufferGeometry();
  /** Centre and half size of the footprint. */
  private readonly place: InstancedBufferAttribute;
  /** Corner radius, softness and darkness. */
  private readonly look: InstancedBufferAttribute;
  private readonly capacity: number;
  private count = 0;

  constructor(capacity: number) {
    this.capacity = capacity;
    const plane = new PlaneGeometry(1, 1).rotateX(Math.PI);
    this.geometry.index = plane.index;
    this.geometry.setAttribute('position', plane.getAttribute('position'));
    this.place = new InstancedBufferAttribute(new Float32Array(capacity * 4), 4);
    this.look = new InstancedBufferAttribute(new Float32Array(capacity * 4), 4);
    this.geometry.setAttribute('place', this.place.setUsage(DynamicDrawUsage));
    this.geometry.setAttribute('look', this.look.setUsage(DynamicDrawUsage));
    this.mesh = new Mesh(
      this.geometry,
      new ShaderMaterial({
        vertexShader: VERTEX,
        fragmentShader: FRAGMENT,
        uniforms: { color: { value: new Color('#06231c') } },
        transparent: true,
        depthWrite: false,
      }),
    );
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = FLOOR_ORDER.shadows;
  }

  begin() {
    this.count = 0;
  }

  addBall(x: number, z: number, radius: number) {
    this.add(x, z, 0, 0, radius * 0.5, radius * 0.45, 0.6);
  }

  addItem(item: Item, height: number) {
    if (item.support !== null) return;
    const strength = 0.5 * Math.max(1 - (item.y + height) / FADE_HEIGHT, 0);
    const size = Math.max(item.radius, item.halfX, item.halfZ);
    const softness = Math.min(0.03 + size * 0.16, 0.24);
    this.add(item.x, item.z, item.halfX, item.halfZ, item.radius * 0.85, softness, strength);
  }

  finish() {
    this.geometry.instanceCount = this.count;
    this.place.needsUpdate = true;
    this.look.needsUpdate = true;
  }

  dispose() {
    this.geometry.dispose();
    (this.mesh.material as ShaderMaterial).dispose();
    this.mesh.removeFromParent();
  }

  private add(
    x: number,
    z: number,
    halfX: number,
    halfZ: number,
    corner: number,
    softness: number,
    strength: number,
  ) {
    if (this.count === this.capacity || strength <= 0) return;
    this.place.setXYZW(this.count, x, z, halfX, halfZ);
    this.look.setXYZW(this.count, corner, softness, strength, 0);
    this.count++;
  }
}
