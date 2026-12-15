Shader "Island/Lagoon"
{
    SubShader
    {
        Tags { "RenderType"="Opaque" "RenderPipeline"="UniversalPipeline" "Queue"="Geometry" }
        Pass
        {
            Tags { "LightMode"="UniversalForwardOnly" }
            Cull Off
            HLSLPROGRAM
            #pragma vertex Vert
            #pragma fragment Frag
            #pragma multi_compile _ _MAIN_LIGHT_SHADOWS _MAIN_LIGHT_SHADOWS_CASCADE
            #include "Packages/com.unity.render-pipelines.universal/ShaderLibrary/Core.hlsl"
            #include "Packages/com.unity.render-pipelines.universal/ShaderLibrary/Lighting.hlsl"
            float _IslandTime;
            struct Varyings {float4 pos:SV_POSITION; float3 world:TEXCOORD0;};
            Varyings Vert(float4 p : POSITION)
            {
                Varyings o;
                o.world = TransformObjectToWorld(p.xyz);
                o.pos = TransformWorldToHClip(o.world);
                return o;
            }
            half4 Frag(Varyings i) : SV_Target
            {
                float2 p = i.world.xz;
                float t = _IslandTime;
                float radius = length(p);
                float shore = abs(p.y + 8.0 - 2*sin(p.x*.24)*saturate(abs(p.x)/12));
                float d = radius < 31.6 ? 2.63 - shore : radius - 31.7;
                float wave = sin(p.y*7.0 + 1.4*t + 3*sin(.8*p.x+t) + sin(p.x*2.3));
                float noise = .55 * sin(p.x*3 + p.y*5 - t) + .3 * wave + .15 * sin(p.x*11.7 + p.y*8.7 + t*2);
                float curve = d + .1 * wave + noise*.1;
                half3 shallow = half3(.045,.845,.808);
                half3 deep = half3(.003,.333,.651);
                half3 col = lerp(shallow,deep,saturate(.14*curve + .2*noise));
                half foam = (1-smoothstep(.10,.25,curve)) + .5*(1-smoothstep(.035,.084,abs(curve-.45-.08*sin(t*2))));
                float sparkle = smoothstep(.68,.9,noise) + smoothstep(.985,.998,wave) * smoothstep(.06,.8,noise);
                col = lerp(col,half3(.88,1,.98),saturate(foam + .91*sparkle));
                col *= .71 + .29 * GetMainLight(TransformWorldToShadowCoord(i.world)).shadowAttenuation;
                float dist = distance(i.world,_WorldSpaceCameraPos);
                return half4(lerp(col,half3(.65,.88,1),smoothstep(22,95,dist)),1);
            }
            ENDHLSL
        }
    }
}
