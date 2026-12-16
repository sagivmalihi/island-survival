#ifndef ISLAND_REEF_CAUSTICS_INCLUDED
#define ISLAND_REEF_CAUSTICS_INCLUDED
TEXTURE2D(_Waves); SAMPLER(sampler_Waves);

// Project along the key light, so the same warped line crosses sand, a
// swimming character and the edge of a nearby coral head continuously.
half ReefCaustic(float3 world)
{
    float2 water = world.xz + world.y * float2(-.314, .401);
    float t = _IslandTime;
    half4 wave = SAMPLE_TEXTURE2D(_Waves, sampler_Waves, water * .041 + float2(.008,-.006) * t);
    float2 bend = (wave.rg - .5) * .058;
    float2 fine = float2(.8 * water.x - .6 * water.y, .6 * water.x + .8 * water.y);
    half a = SAMPLE_TEXTURE2D(_Waves, sampler_Waves, water * .091 + bend + float2(-.004, .006) * t).b;
    half b = SAMPLE_TEXTURE2D(_Waves, sampler_Waves, fine * .129 - .66 * bend + float2(.008,.005) * t).b;
    return saturate((a * .81 + b * .53 + a * b * .72) * (.59 + .85 * wave.a));
}
#endif
