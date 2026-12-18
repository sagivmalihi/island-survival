Shader "Island/Dust"
{
    SubShader
    {
        Tags { "RenderType"="Transparent" "RenderPipeline"="UniversalPipeline" "Queue"="Transparent+15" }
        Pass
        {
            Tags { "LightMode"="UniversalForwardOnly" }
            Cull Off
            Blend SrcAlpha OneMinusSrcAlpha
            ZWrite Off
            HLSLPROGRAM
            #pragma vertex Vert
            #pragma fragment Frag
            #pragma multi_compile _ _MAIN_LIGHT_SHADOWS _MAIN_LIGHT_SHADOWS_CASCADE
            #include "Packages/com.unity.render-pipelines.universal/ShaderLibrary/Core.hlsl"
            #include "Packages/com.unity.render-pipelines.universal/ShaderLibrary/Lighting.hlsl"
            TEXTURE2D(_CloudNoise); SAMPLER(sampler_CloudNoise);
            float _IslandTime;

            struct Varyings
            {
                float4 pos : SV_POSITION;
                float4 uv : TEXCOORD0;
                half4 tint : TEXCOORD1;
                float3 world : TEXCOORD2;
            };

            Varyings Vert(float4 p : POSITION, half4 color : COLOR)
            {
                Varyings o;
                o.world = TransformObjectToWorld(p.xyz);
                o.pos = TransformWorldToHClip(o.world);
                o.tint = half4(SRGBToLinear(color.rgb), color.a);
                float3 origin = TransformObjectToWorld(0);
                o.uv = float4(p.xy, .16*origin.xz);
                return o;
            }

            half4 Frag(Varyings i) : SV_Target
            {
                half2 q = i.uv.xy;
                half grain = SAMPLE_TEXTURE2D(_CloudNoise, sampler_CloudNoise,
                    q*.134 + i.uv.zw + float2(.019,-.22)*_IslandTime).r;
                half r = length(q) + .37*(grain-.5);
                half poof = step(.75,i.tint.a);
                half opacity = (1-smoothstep(.035+.52*poof,1,r))*i.tint.a;
                half shade = .59+.46*GetMainLight(TransformWorldToShadowCoord(i.world)).shadowAttenuation;
                half3 lit = i.tint.rgb * shade * (.79+.47*grain+.32*poof*q.y);
                return half4(lit,opacity);
            }
            ENDHLSL
        }
    }
}
