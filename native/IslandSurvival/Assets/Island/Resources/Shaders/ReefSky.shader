Shader "Island/ReefSky"
{
    SubShader
    {
        Tags { "Queue"="Background" "RenderType"="Background" "RenderPipeline"="UniversalPipeline" "PreviewType"="Skybox" }
        ZWrite Off Cull Off
        Pass
        {
            HLSLPROGRAM
            #pragma target 3.5
            #pragma vertex Vert
            #pragma fragment Frag
            #include "Packages/com.unity.render-pipelines.universal/ShaderLibrary/Core.hlsl"
            #include "Packages/com.unity.render-pipelines.universal/ShaderLibrary/Lighting.hlsl"
            #include "IslandLight.hlsl"
            #include "ReefCaustics.hlsl"

            struct Varyings { float4 p : SV_POSITION; float3 dir : TEXCOORD0; };
            Varyings Vert(float3 p : POSITION)
            {
                Varyings o;
                o.p = TransformObjectToHClip(p);
                o.dir = p;
                return o;
            }

            half4 Frag(Varyings i) : SV_Target
            {
                float3 ray = normalize(i.dir);
                float t = _IslandTime;
                float2 q = _WorldSpaceCameraPos.xz + ray.xz *
                    (max(1.1, 8.8 - _WorldSpaceCameraPos.y) / max(.046, ray.y));
                half4 swell = SAMPLE_TEXTURE2D(_Waves,sampler_Waves,q * .025 + float2(.006,.003) * t);
                half4 chop = SAMPLE_TEXTURE2D(_Waves,sampler_Waves,q * .083 + float2(-.008,.009) * t + .067 * swell.rg);
                half4 light = SAMPLE_TEXTURE2D(_Waves,sampler_Waves,q * .109 - .051 * chop.rg + float2(.009,.003) * t);
                half2 slope = (swell.rg - .5) * .34 + (chop.rg - .5) * .45 + (light.rg - .5) * .18;
                half3 n = normalize(half3(slope.x, 1, slope.y));
                half facing = saturate(dot(n, ray));

                // Snell's window opens into a bright patch of sky overhead.
                // Grazing facets catch bright broken slivers of the surface.
                half through = smoothstep(.58,.695,facing);
                half rim = smoothstep(.29,.56, facing + .13 * chop.a);
                half glare = saturate(dot(GetMainLight().direction, normalize(ray + 1.83 * (n - half3(0,1,0)))));
                half3 reflected = lerp(half3(.011,.18,.302),half3(.045,.517,.564),swell.a);
                reflected *= (.58 + .77 * chop.a);
                reflected += half3(.072,.35,.297) * (rim + light.b * .37);
                half3 overhead = lerp(half3(.204,.768,.789),half3(.79,1.04,.983), .51 * swell.a + .49 * chop.a);
                half3 color = lerp(reflected, overhead, through);
                color += half3(.83,.87,.741) * (.94 * pow(glare,128) + .34 * pow(glare,12));
                half blend = smoothstep(.021,.187,ray.y);
                return half4(lerp(ReefFogColor(ray),color,blend),1);
            }
            ENDHLSL
        }
    }
}
