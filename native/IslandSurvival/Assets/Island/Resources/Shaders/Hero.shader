Shader "Island/Hero"
{
    Properties
    {
        _Flash("Impact", Range(0,1)) = 0
        _Protection("Protected outline", Range(0,1)) = 0
    }
    SubShader
    {
        Tags { "RenderType"="Opaque" "RenderPipeline"="UniversalPipeline" "Queue"="Geometry" }
        HLSLINCLUDE
        #include "Packages/com.unity.render-pipelines.universal/ShaderLibrary/Core.hlsl"
        #include "Packages/com.unity.render-pipelines.universal/ShaderLibrary/Lighting.hlsl"
        #include "IslandLight.hlsl"
        CBUFFER_START(UnityPerMaterial)
            half _Flash, _Protection;
        CBUFFER_END

        struct Attributes
        {
            float4 positionOS : POSITION;
            float3 normalOS : NORMAL;
            half3 color : COLOR;
            float2 uv : TEXCOORD0;
        };
        struct Varyings
        {
            float4 positionCS : SV_POSITION;
            float3 world : TEXCOORD0;
            half3 normal : TEXCOORD1;
            half3 dye : COLOR;
            float3 cloth : TEXCOORD2;
        };

        Varyings Vert(Attributes a)
        {
            Varyings o;
            o.world = TransformObjectToWorld(a.positionOS.xyz);
            o.positionCS = TransformWorldToHClip(o.world);
            o.normal = TransformObjectToWorldNormal(a.normalOS);
            // The GLBs supply linear color and contact shading. All vertices of
            // a triangle use the same U tile, including along each curved seam.
            o.dye = a.color;
            o.cloth = float3((frac(a.uv.x) - .125) / .75, a.uv.y, floor(a.uv.x));
            return o;
        }
        ENDHLSL

        Pass
        {
            Name "Costume"
            Tags { "LightMode"="UniversalForwardOnly" }
            HLSLPROGRAM
            #pragma target 3.0
            #pragma vertex Vert
            #pragma fragment Frag
            #pragma multi_compile _ _MAIN_LIGHT_SHADOWS _MAIN_LIGHT_SHADOWS_CASCADE
            #pragma multi_compile_fragment _ _SHADOWS_SOFT _SHADOWS_SOFT_LOW _SHADOWS_SOFT_MEDIUM _SHADOWS_SOFT_HIGH

            // The finish IDs come from docs/native/skin.js. Fade out detail
            // below pixel size as the character moves away from the camera.
            half Grain(float2 uv, float kind)
            {
                float2 pixel = fwidth(uv);
                if (kind == 1)
                {
                    float2 q = uv * float2(31, 16);
                    q.x += frac(floor(q.y) * .5);
                    float2 cell = frac(q) - .5;
                    float edge = cell.y + .16 - 1.31 * cell.x * cell.x;
                    float bevel = smoothstep(-.17, .07, edge) - smoothstep(.05, .29, edge);
                    float coverage = 1 - smoothstep(.07, .37, max(pixel.x * 31, pixel.y * 16));
                    return 1 + (bevel - .22) * .13 * coverage;
                }
                if (kind == 2)
                {
                    float a = TWO_PI * uv.x;
                    float f = a * 78 + 1.86 * sin(a * 19 + uv.y * 36);
                    float nap = sin(f) * sin(uv.y * 31 - a * 3) + .65 * sin(f * 2 + uv.y * 21);
                    return 1 + nap * .072 * (1 - smoothstep(.001, .007, pixel.x));
                }
                if (kind == 3)
                {
                    float thread = sin(uv.x * (83 * TWO_PI)) * sin(uv.y * (15 * TWO_PI));
                    return 1 + thread * .16 * (1 - smoothstep(.001, .007, max(pixel.x, pixel.y * .2)));
                }
                return 1;
            }

            half4 Frag(Varyings i) : SV_Target
            {
                float3 delta = _WorldSpaceCameraPos - i.world;
                half3 v = normalize(delta);
                half3 n = normalize(i.normal);
                Light sun = GetMainLight(TransformWorldToShadowCoord(i.world));
                half3 l = sun.direction;
                half shaft = sun.shadowAttenuation;
                float kind = round(i.cloth.z);
                half3 pigment = i.dye * Grain(i.cloth.xy, kind);
                half facing = saturate(dot(n, v));
                half sky = saturate(.5 + .5 * n.y);
                half glow = pow(1 - facing, 2.75);
                half light = saturate(.78 * dot(n, l) + .22);
                half3 warm = half3(1, .82, .56);
                half3 ambient = lerp(half3(.32,.208,.22), half3(.48,.65,.915), sky);
                half3 key = normalize(v + half3(-.69, 1.2, .16));
                half bounce = saturate(dot(n, key) * .82 + .18);
                half3 fill = ambient + half3(.59,.51,.385) * bounce * (1 - shaft * light * .67);
                half3 h = SafeNormalize(l + v);
                half shine = saturate(dot(n, h));
                half3 lit = pigment * (fill + warm * 1.38 * shaft * light);
                // The second soft edge follows the camera and keeps both
                // silhouettes legible underneath the darker tree canopy.
                half3 rim = lerp(half3(.22,.47,.73), warm, saturate(dot(n,l) * .85 + .46));
                half3 edge = rim * (.075 + .45 * sky) * glow;
                if (kind == 6)
                {
                    // Layered glass, with a cool sky reflection under the
                    // sculpted white catchlights and a sharper sun highlight.
                    lit = pigment * (1.02 + .33 * bounce + shaft * light * .36)
                        + half3(.049,.081,.14) * smoothstep(.07,.85,n.y) * facing
                        + .19 * edge + warm * pow(shine, 104) * .23 * shaft;
                }
                else if (kind == 5)
                    lit = pigment * 1.18;
                else
                {
                    if (kind == 4)
                    {
                        lit += warm * shaft * (.63 * pow(shine, 69) + .09 * pow(shine, 11));
                        lit += half3(.47,.32,.17) * pow(saturate(dot(n,key)), 61);
                    }
                    else if (kind == 7)
                        lit += half3(.33,.076,.175) * saturate(dot(-n,l)) * shaft;
                    else
                    {
                        half nap = kind == 2 ? .10 : .029;
                        lit += sqrt(pigment) * (nap * glow + .052 * pow(saturate(dot(n,key)),20));
                        lit += warm * .095 * pow(shine, 37) * shaft;
                    }
                    lit += edge;
                    // Roll off the brightest sunlit colors together so the
                    // horns, muzzle and fur keep their hue in a clearing.
                    half peak = max(lit.r, max(lit.g, lit.b));
                    half over = max(peak - .78h, 0);
                    lit *= (peak - over + over / (1 + 3.7h * over)) / max(peak, .001h);
                }
                // A pulse follows the silhouette during the safe time after
                // spawning. Preserve the colour of the face and the wing markings.
                half shimmer = saturate(.048 + glow * .92 + .126 * (1-facing));
                lit += _Protection * shimmer * half3(1,.816,.306);
                lit = lerp(lit, half3(1,.914,.69), _Flash);
                return half4(IslandFog(lit, i.world),1);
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
            #pragma fragment ShadowColor
            float3 _LightDirection;
            float4 Shadow(Attributes a) : SV_POSITION
            {
                float3 p = TransformObjectToWorld(a.positionOS.xyz);
                float3 n = TransformObjectToWorldNormal(a.normalOS);
                return ApplyShadowClamping(TransformWorldToHClip(ApplyShadowBias(p,n,_LightDirection)));
            }
            half4 ShadowColor() : SV_Target { return 0; }
            ENDHLSL
        }
    }
}
