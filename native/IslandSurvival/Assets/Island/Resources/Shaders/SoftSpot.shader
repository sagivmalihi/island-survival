Shader "Island/SoftSpot"
{
    SubShader
    {
        Tags { "Queue"="Transparent-20" "RenderType"="Transparent" "RenderPipeline"="UniversalPipeline" }
        ZWrite Off Cull Off
        Blend SrcAlpha OneMinusSrcAlpha
        Pass
        {
            HLSLPROGRAM
            #pragma vertex Vert
            #pragma fragment Frag
            #include "Packages/com.unity.render-pipelines.universal/ShaderLibrary/Core.hlsl"
            #include "Packages/com.unity.render-pipelines.core/ShaderLibrary/Color.hlsl"
            struct Varyings { float4 pos : SV_POSITION; float2 p : TEXCOORD0; half4 tint : COLOR; };
            Varyings Vert(float4 pos : POSITION, half4 tint : COLOR)
            {
                Varyings o;
                o.pos = TransformObjectToHClip(pos.xyz);
                o.p = pos.xz;
                o.tint = tint;
                return o;
            }
            half4 Frag(Varyings i) : SV_Target
            {
                half fade = saturate(1 - dot(i.p, i.p));
                return half4(SRGBToLinear(i.tint.rgb), i.tint.a * fade * fade);
            }
            ENDHLSL
        }
    }
}
