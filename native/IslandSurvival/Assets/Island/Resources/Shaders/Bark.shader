Shader "Island/Bark"
{
    Properties
    {
        _Tint("Visibility", Color) = (1,1,1,1)
    }
    SubShader
    {
        Tags { "RenderType"="Opaque" "RenderPipeline"="UniversalPipeline" "Queue"="Geometry" }
        HLSLINCLUDE
        #include "Packages/com.unity.render-pipelines.universal/ShaderLibrary/Core.hlsl"
        #include "Packages/com.unity.render-pipelines.universal/ShaderLibrary/Lighting.hlsl"
        #include "IslandLight.hlsl"

        CBUFFER_START(UnityPerMaterial)
            half4 _Tint;
        CBUFFER_END
        struct Input
        {
            float3 pointOS : POSITION;
            half3 normalOS : NORMAL;
            half4 tangentOS : TANGENT;
            float3 uv : TEXCOORD0;
            half4 tint : COLOR;
        };
        ENDHLSL

        Pass
        {
            Name "Wood"
            Tags { "LightMode"="UniversalForwardOnly" }
            HLSLPROGRAM
            #pragma vertex Vert
            #pragma fragment Frag
            #pragma target 3.0
            #pragma multi_compile _ _MAIN_LIGHT_SHADOWS _MAIN_LIGHT_SHADOWS_CASCADE
            #pragma multi_compile_fragment _ _SHADOWS_SOFT _SHADOWS_SOFT_LOW _SHADOWS_SOFT_MEDIUM _SHADOWS_SOFT_HIGH

            TEXTURE2D(_Bark); SAMPLER(sampler_Bark);
            TEXTURE2D(_BarkN);
            TEXTURE2D(_Waves); SAMPLER(sampler_Waves);

            struct Varyings
            {
                float4 pos : SV_POSITION;
                float3 world : TEXCOORD0;
                half3 n : TEXCOORD1;
                half3 tangent : TEXCOORD2;
                float3 uv : TEXCOORD3;
                half3 dye : COLOR;
            };

            Varyings Vert(Input input)
            {
                Varyings o;
                o.world = TransformObjectToWorld(input.pointOS);
                o.pos = TransformWorldToHClip(o.world);
                o.n = TransformObjectToWorldNormal(input.normalOS);
                o.tangent = TransformObjectToWorldDir(input.tangentOS.xyz);
                o.uv = input.uv;
                o.dye = input.tint.rgb;
                return o;
            }

            half4 Frag(Varyings i) : SV_Target
            {
                IslandCut(i.world, i.pos.xy, 1, _Tint.a);
                half3 bark = SAMPLE_TEXTURE2D(_Bark, sampler_Bark, i.uv.xy).rgb;
                half3 rgb = bark * i.dye * 1.39h;
                half2 slope = SAMPLE_TEXTURE2D(_BarkN, sampler_Bark, i.uv.xy).rg * 2 - 1;
                half4 grain = SAMPLE_TEXTURE2D(_Waves, sampler_Waves,
                    i.world.xz * .17 + i.world.y * float2(.067, .19));
                half4 fleck = SAMPLE_TEXTURE2D(_Waves, sampler_Waves,
                    float2(i.world.x - .61 * i.world.z, i.world.y + .39 * i.world.z) * .73);
                half rootShade = 1 - smoothstep(-.23, 1.32, i.world.y);
                half3 n = normalize(i.n);
                half3 up = cross(n, i.tangent);
                bool shelf = i.uv.z < -.5;
                if (shelf)
                {
                    half band = sin(i.uv.y * 42 + fleck.a * 4 + i.uv.x);
                    rgb = SRGBToLinear(i.dye) * (.92h + band * .097h + .23h * fleck.r);
                    slope *= .18h;
                }
                else if (i.uv.z > .5)
                {
                    // Leaf scars run around the palms, following the bends of the trunk.
                    float y = i.uv.y * 10.7 + grain.a * .16 + slope.x * .047
                        + .14 * sin(i.uv.y * 16.83) + .12 * fleck.a;
                    half scar = frac(y);
                    half rings = 1 - smoothstep(.14, .49, fwidth(y));
                    half shadow = 1 - smoothstep(.014h, .136h, abs(scar - .29h));
                    half lip = 1 - smoothstep(.02h, .21h, abs(scar - .43h));
                    rgb = lerp(rgb, half3(.34, .207, .11), .36h);
                    rgb *= 1 + rings * (.31h * lip - .49h * shadow);
                    slope = slope * .56h + half2(0, rings * (lip - shadow) * .44h);
                }
                else
                {
                    // Moss likes shaded roots and the upward faces of gnarled branches.
                    half damp = grain.a * .39h + fleck.a * .36h + rootShade * .27h
                        + n.y * .15h + grain.b * .096h + slope.x * .086h;
                    half moss = smoothstep(.546h, .737h, damp);
                    half3 green = lerp(half3(.033, .083, .018), half3(.21, .32, .072), fleck.r);
                    rgb = lerp(rgb, green * (.57h + 1.61h * bark.r), moss * .85h);
                }

                n = normalize(n + (i.tangent * slope.x + up * slope.y) * .89h);
                half3 eye = normalize(_WorldSpaceCameraPos - i.world);
                Light sun = GetMainLight(TransformWorldToShadowCoord(i.world));
                half direct = saturate(dot(n, sun.direction) * .89h + .127h);
                half sky = saturate(.5h + .5h * n.y);
                half3 ambient = lerp(half3(.19, .142, .105), half3(.325, .434, .584), sky);
                half3 light = half3(2.19, 1.90, 1.41) * sun.shadowAttenuation;
                half gloss = pow(saturate(dot(n, normalize(eye + sun.direction))), 26);
                if (shelf) ambient += half3(.27, .23, .18);
                half3 lit = (rgb * (ambient + light * direct) + light * (.027h * gloss)) * (1 - .32h * rootShade);
                return half4(IslandFog(lit, i.world), 1);
            }
            ENDHLSL
        }

        Pass
        {
            Name "ShadowCaster"
            Tags { "LightMode"="ShadowCaster" }
            ColorMask 0
            HLSLPROGRAM
            #pragma vertex Shadow
            #pragma fragment Mask
            float3 _LightDirection;
            float4 Shadow(Input v) : SV_POSITION
            {
                float3 world = TransformObjectToWorld(v.pointOS);
                float3 n = TransformObjectToWorldNormal(v.normalOS);
                return ApplyShadowClamping(TransformWorldToHClip(ApplyShadowBias(world, n, _LightDirection)));
            }
            half4 Mask() : SV_Target { return 0; }
            ENDHLSL
        }
    }
}
