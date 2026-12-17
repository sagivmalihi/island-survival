Shader "Island/Firefly"
{
    SubShader
    {
        Tags { "RenderPipeline"="UniversalPipeline" "Queue"="Transparent+15" "RenderType"="Transparent" }
        Pass
        {
            Tags { "LightMode"="UniversalForwardOnly" }
            Cull Off ZWrite Off Blend One One
            ColorMask RGB
            HLSLPROGRAM
            #pragma target 3.5
            #pragma vertex Vert
            #pragma fragment Frag
            #include "Packages/com.unity.render-pipelines.universal/ShaderLibrary/Core.hlsl"

            struct Varyings
            {
                float4 positionCS : SV_POSITION;
                float2 uv : TEXCOORD0;
            };

            // A glint facing the active camera, with ordinary depth testing.
            // The normal channel carries quad coordinates and a radius in metres.
            Varyings Vert(float3 center : POSITION, float3 corner : NORMAL)
            {
                Varyings o;
                float3 p = TransformWorldToView(TransformObjectToWorld(center));
                p.xy += corner.xy * corner.z;
                p.z += .77 * corner.z;
                o.positionCS = mul(UNITY_MATRIX_P, float4(p, 1));
                o.uv = corner.xy;
                return o;
            }

            half4 Frag(Varyings i) : SV_Target
            {
                half2 q = abs(i.uv);
                half d = dot(q,q);
                half star = exp2(-13 * min(q.x,q.y)) * pow(saturate(1 - d), 3);
                half core = exp2(-11 * d) * saturate(1 - d);
                return half4(half3(1,.463,.061) * (core * 1.29 + .79 * star)
                    + half3(.52,.63,.48) * star * core, 0);
            }
            ENDHLSL
        }
    }
}
