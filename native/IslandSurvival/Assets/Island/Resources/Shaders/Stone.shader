Shader "Island/Stone"
{
    Properties
    {
        [Toggle(_TIMBER)]_Timber("Cedar", Float) = 0
    }
    SubShader
    {
        Tags { "RenderType"="Opaque" "RenderPipeline"="UniversalPipeline" "Queue"="Geometry" }
        Pass
        {
            Tags { "LightMode"="UniversalForwardOnly" }
            HLSLPROGRAM
            #pragma target 3.5
            #pragma vertex Vert
            #pragma fragment Frag
            #pragma multi_compile_local _ _TIMBER
            #pragma multi_compile _ _MAIN_LIGHT_SHADOWS _MAIN_LIGHT_SHADOWS_CASCADE
            #pragma multi_compile_fragment _ _SHADOWS_SOFT _SHADOWS_SOFT_LOW _SHADOWS_SOFT_MEDIUM _SHADOWS_SOFT_HIGH
            #include "Packages/com.unity.render-pipelines.universal/ShaderLibrary/Core.hlsl"
            #include "Packages/com.unity.render-pipelines.universal/ShaderLibrary/Lighting.hlsl"
            #include "IslandLight.hlsl"

            #if defined(_TIMBER)
            TEXTURE2D(_Plank); SAMPLER(sampler_Plank);
            TEXTURE2D(_PlankN);
            #define DyeMap(Q) SAMPLE_TEXTURE2D(_Plank, sampler_Plank, Q).rgb
            #define Slope(Q) (SAMPLE_TEXTURE2D(_PlankN, sampler_Plank, Q).rg * 2 - 1)
            #else
            TEXTURE2D(_Cliff); SAMPLER(sampler_Cliff);
            TEXTURE2D(_CliffN);
            #define DyeMap(Q) SAMPLE_TEXTURE2D(_Cliff, sampler_Cliff, Q).rgb
            #define Slope(Q) (SAMPLE_TEXTURE2D(_CliffN, sampler_Cliff, Q).rg * 2 - 1)
            #endif
            TEXTURE2D(_CloudNoise); SAMPLER(sampler_CloudNoise);

            struct Varyings
            {
                float4 p : SV_POSITION;
                float3 w : TEXCOORD0;
                half3 n : TEXCOORD1;
                half3 dye : TEXCOORD2;
            };

            Varyings Vert(float4 p:POSITION, float3 n:NORMAL, half4 color:COLOR)
            {
                Varyings o;
                o.w = TransformObjectToWorld(p.xyz);
                o.p = TransformWorldToHClip(o.w);
                o.n = TransformObjectToWorldNormal(n);
                o.dye = SRGBToLinear(color.rgb);
                return o;
            }

            half4 Frag(Varyings i) : SV_Target
            {
                half3 n = normalize(i.n);
                half3 axes = n*n;
                axes = axes * axes;
                axes /= dot(axes, half3(1,1,1));
                #if defined(_TIMBER)
                    IslandCut(i.w, i.p.xy, .58, 1);
                    // The grain runs vertically in the scan. Align it to the
                    // planks on deck and leave it upright on the turned posts.
                    float planks = abs(i.w.x) < 2.06 || i.w.y < .47;
                    float shift = .73*i.dye.r;
                    float2 a = i.w.zy * float2(.64,.52) + shift;
                    float2 b = i.w.zx * float2(.48,.34) + shift;
                    float2 c = lerp(i.w.xy, i.w.yx, planks) * float2(.71,.41) + shift;
                #else
                    float distant = smoothstep(0, 14, length(i.w.xz) - _IslandRadius);
                    float scale = lerp(.83, .176, distant);
                    float2 a = i.w.zy * scale;
                    float2 b = i.w.xz * scale;
                    float2 c = i.w.xy * scale;
                #endif
                half3 map = axes.x * DyeMap(a) + axes.y * DyeMap(b) + axes.z * DyeMap(c);
                half2 sy = Slope(b), sz = Slope(c);
                #if defined(_TIMBER)
                    sy = sy.yx;
                    sz = lerp(sz,sz.yx,planks);
                #endif
                half3 slope = axes.x * half3(0, Slope(a).yx) + axes.y * half3(sy.x,0,sy.y)
                    + axes.z * half3(sz, 0);
                half grain = SAMPLE_TEXTURE2D(_CloudNoise, sampler_CloudNoise, i.w.xz * .092 + i.w.y * .031).r;
                half wet = 1 - smoothstep(-.32, -.13, i.w.y + (grain - .5)*.28);
                #if defined(_TIMBER)
                    half3 tint = half3(2.74,1.57,.87) * (.30 + sqrt(i.dye.r) * 1.12);
                    half3 rgb = tint * map;
                    half2 post = float2(abs(i.w.x)-2.15, i.w.z+8);
                    post.y -= 1.82*round(post.y/1.82);
                    rgb *= lerp(1,.54,(1-smoothstep(.14,.52,length(post))) * saturate(n.y));
                    slope *= .59;
                #else
                    half3 tint = lerp(half3(.093,.106,.139),half3(.46,.372,.29),i.dye.r);
                    half3 rgb = lerp(tint, map * half3(1.1,1.17,1.26),.63) * (.67 + .89*i.dye.g);
                    half moss = smoothstep(.402, .687, grain + n.y*.19 + .45*map.g - .13)
                        * smoothstep(.16, 1.18, i.w.y);
                    rgb = lerp(rgb, (.68 + map.g*2.9) * half3(.112,.24,.049), moss);
                    rgb *= .78 + grain*.45;
                    slope *= .84;
                #endif
                n = normalize(n + slope - dot(slope,n)*n);
                half3 eye = GetWorldSpaceNormalizeViewDir(i.w);
                Light key = GetMainLight(TransformWorldToShadowCoord(i.w));
                half3 sun = half3(1.92,1.64,1.25) * key.shadowAttenuation;
                half3 ambient = lerp(half3(.147,.139,.16), half3(.39,.49,.61), saturate(.54+.46*n.y));
                half shine = pow(saturate(dot(n, SafeNormalize(key.direction+eye))), 38 + 56*wet);
                half3 lit = rgb * (ambient + sun * saturate(.85*dot(n,key.direction)+.15)) * (1-.4*wet);
                lit += sun * shine * (.044 + .38*wet);
                return half4(IslandFog(lit,i.w),1);
            }
            ENDHLSL
        }
        UsePass "Island/Storybook/ShadowCaster"
    }
}
