Shader "Island/Fieldstone"
{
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

            TEXTURE2D(_Cliff); SAMPLER(sampler_Cliff);
            TEXTURE2D(_CliffN); TEXTURE2D(_Waves);
            #define StoneMap(tex, uv) SAMPLE_TEXTURE2D(tex, sampler_Cliff, uv)

            struct Attributes
            {
                float3 positionOS : POSITION;
                half3 normal : NORMAL;
                half4 tint : COLOR;
            };

            struct Varyings
            {
                float4 positionCS : SV_POSITION;
                float3 world : TEXCOORD0;
                half3 normal : TEXCOORD1;
                half4 tint : TEXCOORD2;
            };

            Varyings Vert(Attributes a)
            {
                Varyings o;
                o.world = TransformObjectToWorld(a.positionOS);
                o.positionCS = TransformWorldToHClip(o.world);
                o.normal = TransformObjectToWorldNormal(a.normal);
                o.tint = a.tint;
                return o;
            }

            half4 Frag(Varyings i) : SV_Target
            {
                IslandCut(i.world, i.positionCS.xy, .79, 1);
                float3 p = i.world * .411;
                half3 n = normalize(i.normal);
                half3 blend = n * n;
                blend *= blend;
                blend /= max(.001, blend.x + blend.y + blend.z);
                half3 sampleColor = blend.x * StoneMap(_Cliff, p.zy).rgb +
                    blend.y * StoneMap(_Cliff, p.xz).rgb + blend.z * StoneMap(_Cliff, p.xy).rgb;
                half2 x = StoneMap(_CliffN, p.zy).rg * 2 - 1;
                half2 y = StoneMap(_CliffN, p.xz).rg * 2 - 1;
                half2 z = StoneMap(_CliffN, p.xy).rg * 2 - 1;
                half3 detail = blend.x * half3(0, x.y, x.x) + blend.y * half3(y.x, 0, y.y) + blend.z * half3(z, 0);
                n = normalize(n + (detail - n * dot(detail, n)) * .84);

                // Green lichen follows cracks. Thick moss has a ragged outline
                // and grows across the cooler, upward-facing stone.
                half4 flecks = StoneMap(_Waves, p.xz + p.y * float2(.48, -.71));
                half crevice = saturate(18 * (sampleColor.g - .59 * sampleColor.r));
                half damp = saturate(.22 + .57 * (1 - i.tint.a) + .21 * flecks.g);
                half growth = .7 * n.y + i.tint.g * .62 + flecks.a * .49 + crevice * .53;
                half moss = smoothstep(.988, 1.185, growth);
                half3 green = lerp(half3(.045, .118, .038), half3(.246, .366, .058), flecks.g);
                half3 stone = lerp(half3(.146, .149, .155), half3(.205, .157, .117), i.tint.r);
                stone *= .33 + 5.7 * sampleColor.r + 1.3 * sampleColor.g;
                half3 base = lerp(stone, green * (.54 + .82 * flecks.a), moss);
                base *= (.74 + .29 * i.tint.b) * (1 - .24 * damp);
                Light key = GetMainLight(TransformWorldToShadowCoord(i.world));
                half3 v = GetWorldSpaceNormalizeViewDir(i.world);
                half up = saturate(.55 + .45 * n.y);
                half3 ambient = lerp(half3(.184, .149, .16), half3(.36, .48, .64), up);
                half3 sun = half3(2.04, 1.82, 1.47) * key.shadowAttenuation;
                half light = saturate(dot(n, key.direction) * .92 + .08);
                half shine = pow(saturate(dot(n, SafeNormalize(v + key.direction))), 47);
                half3 lit = base * (ambient + light * sun) + sun * shine * (.037 + .06 * damp);
                lit *= .55 + .45 * smoothstep(0, .6, i.tint.a);
                return half4(IslandFog(lit, i.world), 1);
            }
            ENDHLSL
        }
        UsePass "Island/Storybook/ShadowCaster"
    }
}
