/**
 * See-through hole: trees, rocks and other characters between the camera and the followed
 * player are dissolved (dithered) in an oval around the player on screen, so the player is never hidden behind a
 * tree, and the camera never has to jump. Anything very close to the camera dissolves too,
 * so a crown sweeping past the lens does not fill the screen.
 *
 * Cheap and robust: a few instructions in the fragment shader of these materials, no
 * raycasts, no camera moves, works with instancing. Shadows are unaffected.
 */
import * as THREE from 'three';

export type CutoutUniforms = {
  /** Centre of the hole, in drawing-buffer pixels. */
  uCutCenter: { value: THREE.Vector2 };
  /** Half-size of the hole (x, y), in drawing-buffer pixels. */
  uCutRadius: { value: THREE.Vector2 };
  /** Only fragments nearer than this view depth (metres) are cut. */
  uCutDepth: { value: number };
  /** 1 = cut, 0 = off (no player to show). */
  uCutOn: { value: number };
};

export function createCutoutUniforms(): CutoutUniforms {
  return {
    uCutCenter: { value: new THREE.Vector2() },
    uCutRadius: { value: new THREE.Vector2(1, 1) },
    uCutDepth: { value: 0 },
    uCutOn: { value: 0 },
  };
}

const DECLARATIONS = /* glsl */ `
uniform vec2 uCutCenter;
uniform vec2 uCutRadius;
uniform float uCutDepth;
uniform float uCutOn;
`;

// Interleaved gradient noise gives an even, stable dither without a texture.
const BODY = /* glsl */ `
{
  float islandViewDepth = vViewPosition.z;
  float islandKeep = smoothstep(0.9, 2.6, islandViewDepth);
  if (uCutOn > 0.5 && islandViewDepth < uCutDepth) {
    float islandR = length((gl_FragCoord.xy - uCutCenter) / uCutRadius);
    islandKeep = min(islandKeep, smoothstep(0.6, 1.0, islandR));
  }
  float islandNoise = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
  if (islandKeep < islandNoise) discard;
}
`;

/** Makes a material dissolve around the player (see the file comment). */
export function applyCutout(
  material: THREE.MeshLambertMaterial | THREE.MeshPhongMaterial | THREE.MeshToonMaterial,
  uniforms: CutoutUniforms,
): void {
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${DECLARATIONS}`)
      .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>\n${BODY}`);
  };
  material.customProgramCacheKey = () => 'island-cutout';
}

const tmp = new THREE.Vector3();

/**
 * Points the hole at `focus` (the player's chest) as seen by `camera`, for a drawing buffer
 * of `width` x `height` pixels.
 */
export function aimCutout(
  uniforms: CutoutUniforms,
  camera: THREE.PerspectiveCamera,
  focus: THREE.Vector3 | null,
  width: number,
  height: number,
): void {
  if (focus === null) {
    uniforms.uCutOn.value = 0;
    return;
  }
  tmp.copy(focus).applyMatrix4(camera.matrixWorldInverse);
  const depth = -tmp.z;
  tmp.copy(focus).project(camera);
  if (depth <= 0 || Math.abs(tmp.x) > 1.5 || Math.abs(tmp.y) > 1.5) {
    uniforms.uCutOn.value = 0;
    return;
  }
  uniforms.uCutOn.value = 1;
  uniforms.uCutCenter.value.set((tmp.x * 0.5 + 0.5) * width, (tmp.y * 0.5 + 0.5) * height);
  // About the size of the character on screen, whatever the distance and resolution.
  const pxPerMetre = height / (2 * depth * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2));
  uniforms.uCutRadius.value.set(Math.max(24, pxPerMetre * 0.95), Math.max(36, pxPerMetre * 1.45));
  uniforms.uCutDepth.value = depth - 0.9;
}
