Shader "Hidden/Island/PortraitSky"
{
    SubShader
    {
        Tags { "RenderPipeline"="UniversalPipeline" }
        Pass
        {
            Cull Off
            HLSLPROGRAM
            #pragma vertex Vert
            #pragma fragment Frag
            #include "Packages/com.unity.render-pipelines.universal/ShaderLibrary/Core.hlsl"

            float4 Vert(float4 vertex : POSITION) : SV_POSITION { return TransformObjectToHClip(vertex.xyz); }

            half Spark(float2 uv, float2 centre, half size)
            {
                float2 d = sqrt(abs(uv - centre) / size);
                return 1 - smoothstep(.97,1.03,d.x+d.y);
            }

            half4 Frag(float4 position : SV_POSITION) : SV_Target
            {
                float2 uv=position.xy/_ScaledScreenParams.xy;
                #if UNITY_UV_STARTS_AT_TOP
                    uv.y=1-uv.y;
                #endif
                half3 sky=lerp(half3(.017,.20,.45),half3(.035,.84,.90),uv.y);
                half s=Spark(uv,float2(.86,.72),.067)+Spark(uv,float2(.913,.8),.03)
                    +Spark(uv,float2(.13,.24),.061)+Spark(uv,float2(.082,.32),.027);
                return half4(lerp(sky,half3(1,.91,.5),saturate(s)),1);
            }
            ENDHLSL
        }
    }
}
