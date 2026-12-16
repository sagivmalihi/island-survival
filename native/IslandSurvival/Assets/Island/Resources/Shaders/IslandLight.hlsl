#ifndef ISLAND_LIGHT_INCLUDED
#define ISLAND_LIGHT_INCLUDED

float3 _IslandEye;
float3 _IslandTarget;
float _IslandTime;

// A soft, height-dependent veil separates foreground leaves from the far islands.
// Scattering warms toward the sun while the shadow side stays cool.
half3 IslandFog(half3 lit, float3 world)
{
    float3 eye = _WorldSpaceCameraPos - world;
    float d2 = dot(eye, eye);
    half haze = pow(saturate(dot(-eye * rsqrt(max(.001, d2)), GetMainLight().direction)), 4);
    half low = saturate(.99 - world.y * .069);
    half fog = 1 - exp2(-max(0, d2 - 28) * (.000181 + .000118 * low));
    half3 air = lerp(half3(.415, .69, .888), half3(1, .826, .59), haze);
    lit = lerp(lit, air, min(.894h, fog));
    return lit + half3(.11, .081, .048) * haze * smoothstep(16, 980, d2);
}

// Cut only the foreground of the gameplay camera. The same objects remain
// whole in shadows, water reflections and the offline environment captures.
void IslandCut(float3 world, float2 pixel, float radiusFactor, float opacity)
{
    if (dot(_WorldSpaceCameraPos - _IslandEye, _WorldSpaceCameraPos - _IslandEye) > .0025)
        return;
    float threshold = frac(52.982 * frac(dot(pixel, float2(.06711, .00584))));
    if (opacity < 1) clip(opacity - threshold - .001);
    if (radiusFactor > 0 && world.y > _IslandTarget.y - .62)
    {
        float3 ray = _IslandTarget - _IslandEye;
        float3 local = world - _IslandEye;
        float t = dot(local, ray) / max(.001, dot(ray, ray));
        if (t > -.1 && t < 1.03)
        {
            float radius = radiusFactor * lerp(1.75, .78, saturate(t));
            float fade = smoothstep(radius - .14, radius + .22, length(local - t * ray));
            clip(fade - threshold - .001);
        }
    }
}
#endif
