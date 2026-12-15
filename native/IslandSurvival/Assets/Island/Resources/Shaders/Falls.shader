Shader "Island/Falls"
{
    SubShader
    {
        Tags { "RenderType"="Opaque" "RenderPipeline"="UniversalPipeline" }
        Pass
        {
            Tags { "LightMode"="UniversalForwardOnly" }
            Cull Off
            HLSLPROGRAM
            #pragma vertex Vert
            #pragma fragment Frag
            #include "Packages/com.unity.render-pipelines.universal/ShaderLibrary/Core.hlsl"
            float _IslandTime;
            struct V { float4 pos:SV_POSITION; float3 p:TEXCOORD0; float2 flow:TEXCOORD1; };
            V Vert(float4 p:POSITION, float4 color:COLOR)
            {
                V o;
                o.p = TransformObjectToWorld(p.xyz);
                o.pos = TransformWorldToHClip(o.p);
                o.flow = color.rg;
                return o;
            }
            half4 Frag(V i):SV_Target
            {
                float u = i.flow.x;
                float t = i.flow.y + _IslandTime * .73;
                float ripple = sin(71*u + t*1.4) * .048 + sin(11.3*u + t) * .085;
                float stripe = sin(12*t + 18*ripple + 3*u) + sin(9*t+77*u-ripple*9);
                half3 col = lerp(half3(.015,.491,.843),half3(.24,.875,1),i.flow.y+ripple);
                float foam = smoothstep(.67,.98,i.flow.y) + smoothstep(.69,.98,1-i.flow.y) + smoothstep(.77,.97,abs(2*u-1));
                col = lerp(col,half3(.86,1,1),saturate(foam + smoothstep(1.25,2,stripe)*.77));
                float d = distance(i.p,_WorldSpaceCameraPos);
                return half4(lerp(col,half3(.55,.82,1),smoothstep(20,95,d)),1);
            }
            ENDHLSL
        }
    }
}
