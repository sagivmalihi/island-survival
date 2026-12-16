Shader "Island/Canopy"
{
    Properties
    {
        _Tint("Visibility", Color) = (1,1,1,1)
        _Branches("Branches", 2D) = "white" {}
    }
    SubShader
    {
        Tags { "RenderType"="TransparentCutout" "RenderPipeline"="UniversalPipeline" "Queue"="AlphaTest" }
        HLSLINCLUDE
        #include "Packages/com.unity.render-pipelines.universal/ShaderLibrary/Core.hlsl"
        #include "Packages/com.unity.render-pipelines.universal/ShaderLibrary/Lighting.hlsl"
        #include "IslandLight.hlsl"
        CBUFFER_START(UnityPerMaterial)
            half4 _Tint;
        CBUFFER_END
        TEXTURE2D(_Branches); SAMPLER(sampler_Branches);

        struct Input
        {
            float3 pointOS : POSITION;
            half3 normalOS : NORMAL;
            half4 tangentOS : TANGENT;
            float3 uv : TEXCOORD0;
            half4 tint : COLOR;
        };
        struct Varyings
        {
            float4 pos : SV_POSITION;
            float3 world : TEXCOORD0;
            half3 n : TEXCOORD1;
            half3 across : TEXCOORD2;
            float4 uv : TEXCOORD3;
            half4 dye : COLOR;
        };

        // A pixel centre can sit outside a thin, nearly edge-on triangle under
        // MSAA. Fade to transparent before a sample reaches the next atlas tile.
        half TileMask(float4 uv)
        {
            float2 edge = abs(uv.xy - uv.zw);
            return saturate((.25 - max(edge.x, edge.y)) * 65);
        }

        Varyings Vert(Input a)
        {
            Varyings o;
            float3 p = TransformObjectToWorld(a.pointOS);
            half coverage = 1;
            if (a.uv.x >= 0)
            {
                // Gusts pass through the forest. Petioles stay attached at the base.
                float gust = sin(dot(p.xz,float2(.72,.48)) + _IslandTime * 1.81);
                float flutter = sin(dot(p.xz,float2(1.24,-1.32)) + _IslandTime * 2.7 + p.y);
                p.xz += float2(1, .42) * (gust + .46 * flutter) * (.092 * a.tint.a);
                p.y += flutter * a.tint.a * .033;
            }
            else if (a.uv.z > 0)
            {
                float phase = a.uv.y;
                float t = frac(_IslandTime * (.121 + .052 * phase) + phase);
                float angle = phase * 41.7 + t * 13.8;
                p.xz += float2(.45 * sin(angle) + 1.12 * t, .38 * cos(angle * .78));
                p.y += a.uv.z * (1 - t) + .13 * sin(angle) + .035 * cos(angle * 3 + p.x * 21);
                coverage = saturate(min(t, 1 - t) * 11);
            }
            o.pos = TransformWorldToHClip(p);
            o.world = p;
            o.n = TransformObjectToWorldNormal(a.normalOS);
            o.across = TransformObjectToWorldDir(a.tangentOS.xyz);
            float2 tileCenter = float2(frac(a.uv.z * .5), floor(a.uv.z * .5) * .5) + .25;
            o.uv = float4(a.uv.xy, a.uv.x < 0 ? float2(-1,-1) : tileCenter);
            o.dye = half4(SRGBToLinear(a.tint.rgb), coverage);
            return o;
        }
        ENDHLSL
        Pass
        {
            Name "Leaf"
            Tags { "LightMode"="UniversalForwardOnly" }
            Cull Off
            AlphaToMask On
            HLSLPROGRAM
            #pragma vertex Vert
            #pragma fragment Frag
            #pragma target 3.0
            #pragma multi_compile _ _MAIN_LIGHT_SHADOWS _MAIN_LIGHT_SHADOWS_CASCADE
            #pragma multi_compile_fragment _ _SHADOWS_SOFT _SHADOWS_SOFT_LOW _SHADOWS_SOFT_MEDIUM _SHADOWS_SOFT_HIGH
            half4 Frag(Varyings i) : SV_Target
            {
                half4 tex = SAMPLE_TEXTURE2D(_Branches, sampler_Branches, i.uv.xy);
                bool petal = i.uv.z < 0;
                bool bloom = i.uv.w > .5 && i.uv.z < .5;
                half alpha = petal ? i.dye.a : tex.a * TileMask(i.uv);
                clip(alpha - .304h);
                IslandCut(i.world, i.pos.xy, 1, _Tint.a);

                // Recover the unfiltered brightness and slopes at translucent edges.
                half3 blade = tex.rgb / max(.32h, tex.a);
                half3 dye = i.dye.rgb;
                half3 n = normalize(i.n);
                if (bloom && !petal)
                    dye *= blade;
                else if (!petal)
                {
                    half2 tilt = blade.gb - .5h;
                    n = normalize(n + (i.across * tilt.x + cross(n,i.across) * tilt.y) * 1.29h);
                    dye *= blade.r;
                }

                Light sun = GetMainLight(TransformWorldToShadowCoord(i.world));
                half3 eye = normalize(_WorldSpaceCameraPos - i.world);
                half sky = saturate(.54h + .46h * n.y);
                half facing = dot(n, sun.direction);
                half direct = saturate(.77h * facing + .26h);
                half through = pow(saturate(dot(-eye, sun.direction)), 3.7);
                half3 ambient = lerp(half3(.15, .151, .149), half3(.45, .535, .65), sky);
                half3 light = sun.shadowAttenuation * half3(2.16, 1.88, 1.34);
                half3 lit = dye * (ambient + light * (direct + .135h + .47h * through));
                half wax = pow(saturate(dot(n, normalize(eye + sun.direction))), 19);
                lit += light * (.039h * wax);
                if (bloom || petal)
                    lit += dye * half3(.35, .36, .39);
                // With MSAA the silhouette tapers over a subpixel fringe.
                return half4(IslandFog(lit, i.world), saturate((alpha - .304h) * 3.33h));
            }
            ENDHLSL
        }

        Pass
        {
            Name "ShadowCaster"
            Tags { "LightMode"="ShadowCaster" }
            ColorMask 0
            Cull Off
            HLSLPROGRAM
            #pragma vertex Shadow
            #pragma fragment Mask
            float3 _LightDirection;
            Varyings Shadow(Input a)
            {
                Varyings o = Vert(a);
                float3 pointWS = ApplyShadowBias(o.world, o.n, _LightDirection);
                o.pos = ApplyShadowClamping(TransformWorldToHClip(pointWS));
                return o;
            }
            half4 Mask(Varyings i) : SV_Target
            {
                clip(SAMPLE_TEXTURE2D(_Branches, sampler_Branches, i.uv.xy).a * TileMask(i.uv) - .431h);
                return 0;
            }
            ENDHLSL
        }
    }
}
