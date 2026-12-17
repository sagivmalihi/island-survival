Shader "Island/ReefSand"
{
    SubShader
    {
        Tags { "RenderPipeline"="UniversalPipeline" "Queue"="Geometry" "RenderType"="Opaque" }
        Pass
        {
            Tags { "LightMode"="UniversalForwardOnly" }
            HLSLPROGRAM
            #pragma target 3.5
            #pragma vertex Vert
            #pragma fragment Frag
            #pragma multi_compile _ _MAIN_LIGHT_SHADOWS _MAIN_LIGHT_SHADOWS_CASCADE
            #pragma multi_compile_fragment _ _SHADOWS_SOFT _SHADOWS_SOFT_LOW _SHADOWS_SOFT_MEDIUM _SHADOWS_SOFT_HIGH
            #include "ReefLight.hlsl"
            TEXTURE2D(_Sand); SAMPLER(sampler_Sand);
            TEXTURE2D(_SandN); TEXTURE2D(_Pebble); TEXTURE2D(_PebbleN);
            #define Beach(tex,uv) SAMPLE_TEXTURE2D(tex,sampler_Sand,uv)

            struct Varyings
            {
                float4 positionCS : SV_POSITION;
                float3 world : TEXCOORD0;
                half3 normal : TEXCOORD1;
                half4 layers : TEXCOORD2;
            };

            Varyings Vert(float3 p : POSITION, float3 n : NORMAL, half4 tint : COLOR)
            {
                Varyings o;
                o.world = TransformObjectToWorld(p);
                o.positionCS = TransformWorldToHClip(o.world);
                o.normal = TransformObjectToWorldNormal(n);
                o.layers = tint;
                return o;
            }

            half4 Frag(Varyings i) : SV_Target
            {
                float2 p = i.world.xz;
                half4 wash = Beach(_Waves, p * .061);
                half4 basin = Beach(_Waves, p * .243);
                float2 dune = p * .242 + (wash.rg - .5) * .041;
                float2 grit = p * .54;
                half3 sand = Beach(_Sand, dune).rgb;
                half3 shells = Beach(_Pebble, grit).rgb;
                half2 slope = Beach(_SandN, dune).xy * 2 - 1;
                half2 gravel = Beach(_PebbleN, grit).xy * 2 - 1;

                half path = smoothstep(.19,.68, i.layers.r + (basin.g - .5) * .39);
                half rubble = smoothstep(.38,.76, i.layers.g * .52 + wash.a * .49 +
                    (shells.r - .19) * .82 + (basin.a - .5) * .34) * (1 - path * .88);
                half3 pale = half3(.122,.131,.141) + half3(1.14,1.19,1.14) * sand;
                half3 chips = half3(.041,.057,.066) + half3(.81,.92,1.02) * shells;
                half3 color = lerp(pale, chips, rubble);
                color *= lerp(half3(.59,.78,.93), half3(1.17,1.11,1.026), path);
                color *= .83 + .34 * wash.a;

                // Asymmetric sand ripples turn around the larger dunes.
                float phase = p.x * 8 + p.y * 15 + sin(p.x * 1.85 - p.y * .8) * 1.49 + wash.a * 6.1;
                half crest = sin(phase) + .36 * sin(2 * phase - .27);
                half ripples = (.54 + .43 * basin.a) * (1 - rubble);
                color *= 1 + .105 * crest * ripples;
                slope = lerp(slope, gravel, rubble) * .57 +
                    half2(.092,.177) * ripples * (cos(phase) + .64 * cos(2 * phase - .27));
                half3 n = normalize(i.normal + half3(slope.x, 0, slope.y));
                color *= i.layers.a * (1 - i.layers.b * .68);
                half3 lit = ReefLight(i.world, n, color, .018, 0);
                return half4(lerp(lit, ReefFogColor(normalize(i.world - _WorldSpaceCameraPos)),
                    smoothstep(2, 10.25, length(p) - _IslandRadius)), 1);
            }
            ENDHLSL
        }
    }
}
