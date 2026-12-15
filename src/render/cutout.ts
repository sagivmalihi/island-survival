/**
 * See-through hole: trees, rocks and other characters between the camera and the followed
 * player are dissolved (dithered) in an oval around the player on screen, so the player is never hidden behind a
 * tree, and the camera never has to jump. Anything very close to the camera dissolves too,
 * so a crown sweeping past the lens does not fill the screen.
 *
 * Cheap and robust: a few instructions in the fragment shader of these materials, no
 * raycasts, no camera moves, works with instancing. Shadows are unaffected.
 *
 * Also here, the other small changes to built-in materials' shaders (ShaderMod), which a
 * material can combine with the cutout: seaweed swaying, sunlight rippling on the sea floor,
 * and an instance colour that tints only some parts of a model (a car's paint, not its tyres).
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

/** The shader of a built-in material, as onBeforeCompile hands it over. */
export type CompiledShader = Parameters<THREE.Material['onBeforeCompile']>[0];

/** A small change to a built-in material's shader, with a key naming it for the program cache. */
export type ShaderMod = { key: string; apply(shader: CompiledShader): void };

/** Applies `mods` to a built-in material's shader (in order). Replaces any earlier mods. */
export function installShaderMods(material: THREE.Material, mods: readonly ShaderMod[]): void {
  material.onBeforeCompile = (shader) => {
    for (const m of mods) m.apply(shader);
  };
  const key = mods.map((m) => m.key).join('+');
  material.customProgramCacheKey = () => key;
}

/** The see-through hole around the player (see the file comment). */
export function cutoutMod(uniforms: CutoutUniforms): ShaderMod {
  return {
    key: 'island-cutout',
    apply(shader) {
      Object.assign(shader.uniforms, uniforms);
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', `#include <common>\n${DECLARATIONS}`)
        .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>\n${BODY}`);
    },
  };
}

/** Makes a material dissolve around the player (see the file comment). */
export function applyCutout(
  material: THREE.MeshLambertMaterial | THREE.MeshPhongMaterial | THREE.MeshToonMaterial,
  uniforms: CutoutUniforms,
): void {
  installShaderMods(material, [cutoutMod(uniforms)]);
}

/** Time for animated shader mods, shared by every material of a world. */
export type TimeUniform = { value: number };

/**
 * Sways a model like seaweed in a current: every vertex moves sideways in proportion to its
 * height above the model's foot, each instance with its own phase. Vertex shader only.
 */
export function swayMod(time: TimeUniform, amount: number): ShaderMod {
  return {
    key: `island-sway-${String(amount)}`,
    apply(shader) {
      shader.uniforms.uSwayTime = time;
      shader.uniforms.uSwayAmount = { value: amount };
      shader.vertexShader = shader.vertexShader
        .replace(
          '#include <common>',
          '#include <common>\nuniform float uSwayTime;\nuniform float uSwayAmount;',
        )
        .replace(
          '#include <begin_vertex>',
          /* glsl */ `#include <begin_vertex>
{
#ifdef USE_INSTANCING
  float swayPhase = instanceMatrix[3].x * 0.37 + instanceMatrix[3].z * 0.29;
#else
  float swayPhase = 0.0;
#endif
  float swayH = max(0.0, transformed.y);
  transformed.x += sin(uSwayTime * 1.3 + swayPhase + transformed.y * 0.9) * uSwayAmount * swayH;
  transformed.z += cos(uSwayTime * 1.05 + swayPhase * 1.3 + transformed.y * 0.7) * uSwayAmount * 0.6 * swayH;
}`,
        );
    },
  };
}

/**
 * Sunlight rippling over the sea floor: a moving web of bright lines added to the surface
 * colour. `strength` is a uniform so quality levels can turn it off without a recompile.
 */
export function causticsMod(time: TimeUniform, strength: { value: number }): ShaderMod {
  return {
    key: 'island-caustics',
    apply(shader) {
      shader.uniforms.uCausticTime = time;
      shader.uniforms.uCausticStrength = strength;
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec2 vCausticXZ;')
        .replace(
          '#include <begin_vertex>',
          '#include <begin_vertex>\nvCausticXZ = (modelMatrix * vec4(transformed, 1.0)).xz;',
        );
      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          '#include <common>\nvarying vec2 vCausticXZ;\nuniform float uCausticTime;\nuniform float uCausticStrength;',
        )
        .replace(
          '#include <color_fragment>',
          /* glsl */ `#include <color_fragment>
if (uCausticStrength > 0.0) {
  vec2 cp = vCausticXZ * 0.42;
  float t = uCausticTime;
  float c1 = sin(cp.x * 1.7 + t * 0.9 + sin(cp.y * 1.3 + t * 0.6) * 1.4)
           + sin(cp.y * 1.9 - t * 0.8 + sin(cp.x * 1.1 - t * 0.5) * 1.6);
  float c2 = sin((cp.x + cp.y) * 1.3 + t * 0.7 + sin(cp.x * 0.8 - t * 0.4) * 1.2)
           + sin((cp.x - cp.y) * 1.5 - t * 0.6);
  float lines = pow(max(0.0, 1.0 - abs(c1) * 0.8), 5.0) + 0.7 * pow(max(0.0, 1.0 - abs(c2) * 0.8), 5.0);
  diffuseColor.rgb += lines * uCausticStrength * vec3(0.75, 1.0, 1.0);
}`,
        );
    },
  };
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

/**
 * Instance colour tints only the vertices marked with a `tint` attribute of 1 (see
 * `tinted` in geometry.ts): a car's paint changes colour, its tyres and windows do not.
 * Vertices with 0 keep their colour, scaled by the instance colour's brightness only.
 */
export function tintMaskMod(): ShaderMod {
  return {
    key: 'island-tint',
    apply(shader) {
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nattribute float tint;')
        .replace(
          '#include <color_vertex>',
          /* glsl */ `#include <color_vertex>
#ifdef USE_INSTANCING_COLOR
{
  vec3 tintColor = max(instanceColor.rgb, vec3(1e-4));
  float tintLight = max(tintColor.r, max(tintColor.g, tintColor.b));
  vColor.rgb = vColor.rgb / tintColor * mix(vec3(tintLight), tintColor, tint);
}
#endif`,
        );
    },
  };
}
