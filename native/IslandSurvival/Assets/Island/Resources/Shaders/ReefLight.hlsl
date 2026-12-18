#ifndef ISLAND_REEF_LIGHT_INCLUDED
#define ISLAND_REEF_LIGHT_INCLUDED
#include "Packages/com.unity.render-pipelines.universal/ShaderLibrary/Core.hlsl"
#include "Packages/com.unity.render-pipelines.universal/ShaderLibrary/Lighting.hlsl"
#include "IslandLight.hlsl"
#include "ReefCaustics.hlsl"

// Cool light rises off the sand. Gold and blue-green shafts glitter on
// surfaces angled up to the surface, falling away quickly underneath.
half3 ReefLight(float3 world, half3 n, half3 color, half gloss, half living)
{
    Light sun = GetMainLight(TransformWorldToShadowCoord(world));
    half3 eye = GetWorldSpaceNormalizeViewDir(world);
    half sky = saturate(.5 + n.y * .5);
    half light = saturate(.82 * dot(n, sun.direction) + .18);
    half3 ambient = lerp(half3(.168,.263,.369), half3(.336,.49,.685), sky);
    ambient += half3(.112,.082,.047) * living;
    half3 key = half3(.97, 1.14, 1.19) * sun.shadowAttenuation;
    half caustic = ReefCaustic(world);
    half3 illumination = ambient + key * (light * (.71 + 1.09 * caustic));
    half edge = 1 - saturate(dot(eye, n));
    half wrap = pow(edge, 3) * living;
    half3 lit = color * illumination;
    lit += half3(.076,.172,.208) * wrap * (.31 + .69 * sky);
    lit += key * gloss * pow(saturate(dot(n, SafeNormalize(eye + sun.direction))), 41);
    lit += half3(.165,.24,.265) * light * caustic * caustic * sun.shadowAttenuation;
    // Preserve differences inside the bright bands instead of clipping
    // the sand to a solid white whenever two caustic lines cross.
    half peak = max(lit.x, max(lit.y,lit.z));
    half excess = max(0, peak - .63);
    lit *= (peak - excess + excess / (1 + 2.98 * excess)) / max(.001, peak);
    return IslandFog(lit, world);
}
#endif
