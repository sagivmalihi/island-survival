Shader "Island/Trail"
{
    Properties
    {
        _RootShade("Ground contact", 2D) = "black" {}
    }
    SubShader
    {
        Tags { "RenderPipeline"="UniversalPipeline" "RenderType"="Opaque" "Queue"="Geometry" }
        Pass
        {
            Tags { "LightMode"="UniversalForwardOnly" }
            HLSLPROGRAM
            #pragma target 3.5
            #pragma vertex Vert
            #pragma fragment Frag
            #pragma multi_compile _ _MAIN_LIGHT_SHADOWS _MAIN_LIGHT_SHADOWS_CASCADE
            #pragma multi_compile_fragment _ _SHADOWS_SOFT _SHADOWS_SOFT_LOW _SHADOWS_SOFT_MEDIUM _SHADOWS_SOFT_HIGH
            #include "Packages/com.unity.render-pipelines.universal/ShaderLibrary/Core.hlsl"
            #include "Packages/com.unity.render-pipelines.universal/ShaderLibrary/Lighting.hlsl"
            #include "IslandLight.hlsl"

            TEXTURE2D(_Soil); SAMPLER(sampler_Soil);
            TEXTURE2D(_SoilN); TEXTURE2D(_Sand); TEXTURE2D(_SandN);
            TEXTURE2D(_Pebble); TEXTURE2D(_PebbleN); TEXTURE2D(_Waves);
            TEXTURE2D(_Turf); SAMPLER(sampler_Turf);
            TEXTURE2D(_RootShade); SAMPLER(sampler_RootShade);
            #define GroundMap(tex, uv) SAMPLE_TEXTURE2D(tex, sampler_Soil, uv)

            struct Attributes
            {
                float3 positionOS : POSITION;
                half3 normal : NORMAL;
                half4 layers : COLOR;
            };
            struct Varyings
            {
                float4 positionCS : SV_POSITION;
                float3 world : TEXCOORD0;
                half3 normal : TEXCOORD1;
                half4 layers : TEXCOORD2;
            };

            Varyings Vert(Attributes v)
            {
                Varyings o;
                o.world = TransformObjectToWorld(v.positionOS);
                o.positionCS = TransformWorldToHClip(o.world);
                o.normal = TransformObjectToWorldNormal(v.normal);
                o.layers = v.layers;
                return o;
            }

            half4 Frag(Varyings i) : SV_Target
            {
                // Overlapping rock, earth and sand at independent scales break up
                // repetition. The fine noise also catches the grass along the trail.
                float2 q = i.world.xz;
                half4 wash = GroundMap(_Waves, q * .031);
                half4 fleck = GroundMap(_Waves, q * .381);
                float2 soilUV = q * .189 + .036 * (wash.rg - .5);
                float2 sandUV = float2(.8*q.x - .6*q.y, .6*q.x + .8*q.y) * .295;
                float2 gravelUV = q * .437;
                half4 turf = SAMPLE_TEXTURE2D(_Turf, sampler_Turf, q * .411 + .039 * wash.rg);
                half contact = SAMPLE_TEXTURE2D(_RootShade, sampler_RootShade, .5 + q / (2 * (_IslandRadius + 1))).r;
                half3 earth = GroundMap(_Soil, soilUV).rgb;
                half3 sand = GroundMap(_Sand, sandUV).rgb;
                half3 stones = GroundMap(_Pebble, gravelUV).rgb;
                half2 soilSlope = GroundMap(_SoilN, soilUV).xy * 2 - 1;
                half2 sandSlope = GroundMap(_SandN, sandUV).xy * 2 - 1;
                half2 gravelSlope = GroundMap(_PebbleN, gravelUV).xy * 2 - 1;
                sandSlope = half2(.8*sandSlope.x + .6*sandSlope.y, .8*sandSlope.y - .6*sandSlope.x);

                half breakup = (wash.a - .5) * .24 + (fleck.a - .5) * .266 + (earth.g - .23) * .37
                    - (turf.b - .53) * .41;
                half trail = smoothstep(.34, .53, i.layers.r + breakup);
                half beach = smoothstep(.14, .69, i.layers.g + breakup);
                half wear = smoothstep(.46, .94, i.layers.r);
                half damp = beach * (1 - smoothstep(-.293, -.149, i.world.y + (wash.r + fleck.r - 1) * .082));
                half chips = smoothstep(.57, .79, wash.a + .28 * (fleck.g - .5) + .4 * (stones.r - .2));
                half rubble = chips * lerp(.45 * (1 - wear * .7), .81, beach);

                // Retain the tiny grass islands in the path scan. The middle of the
                // path is worn smooth and warm, with exposed grit along the edges.
                half3 clay = earth * half3(1.31, 1.02, .89);
                half3 ochre = sand * half3(2.04, 1.59, 1.09);
                half3 path = lerp(clay, ochre, .14 + wear * .51);
                half3 coast = sand * half3(2.23, 2.17, 1.83);
                half3 silt = lerp(path, coast, beach);
                silt = lerp(silt, stones * half3(1.48, 1.39, 1.26), rubble);

                half lightness = saturate(i.layers.b * .68 + .39 * wash.g + .38 * turf.a + .2 * fleck.a - .36);
                half3 moss = lerp(half3(.032, .13, .061), half3(.197, .31, .043), lightness);
                moss *= (.64 + 1.03 * earth.g + .73 * sand.g) * (.25 + 1.46 * turf.b);
                half openSoil = max(trail, beach);
                half3 albedo = lerp(moss, silt, openSoil);
                albedo *= .80 + .31 * wash.a + .1 * fleck.g;
                half2 slope = lerp(soilSlope, sandSlope, max(wear * .6, beach));
                slope = lerp(slope, gravelSlope, rubble);
                slope = lerp(.95 * (turf.rg - .5) + .37 * soilSlope, slope, openSoil);

                half3 baseNormal = normalize(i.normal);
                half3 detail = half3(slope.x, 0, slope.y);
                half3 n = normalize(baseNormal + .81 * (detail - baseNormal * dot(baseNormal, detail)));
                Light key = GetMainLight(TransformWorldToShadowCoord(i.world));
                half3 eye = GetWorldSpaceNormalizeViewDir(i.world);
                half light = saturate(.1 + .9 * dot(n, key.direction));
                half3 fill = half3(.345, .441, .61) * (.76 + .24 * n.y);
                half3 sun = half3(2.19, 1.89, 1.45) * key.shadowAttenuation;
                half shine = pow(saturate(dot(n, SafeNormalize(eye + key.direction))), 48);
                albedo *= 1 - .39 * damp;
                half3 lit = albedo * (fill + light * sun) + sun * shine * (.002 + .011 * openSoil + .224 * damp);
                lit *= i.layers.a * (1 - contact);
                return half4(IslandFog(lit, i.world), 1);
            }
            ENDHLSL
        }
    }
}
