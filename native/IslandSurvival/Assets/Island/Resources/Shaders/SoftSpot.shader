Shader "Island/SoftSpot"
{
    Properties
    {
        _LeftFoot("Left sole", Vector) = (0, 0, 0, 0)
        _RightFoot("Right sole", Vector) = (0, 0, 0, 0)
        _LeftPaw("Left front paw", Vector) = (0, 0, 0, 0)
        _RightPaw("Right front paw", Vector) = (0, 0, 0, 0)
        _Grip("Contact size", Vector) = (3.55, 2.64, 0, 0)
    }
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
            CBUFFER_START(UnityPerMaterial)
                float4 _LeftFoot;
                float4 _RightFoot;
                float4 _LeftPaw;
                float4 _RightPaw;
                float4 _Grip;
            CBUFFER_END
            struct Varyings { float4 pos : SV_POSITION; float2 p : TEXCOORD0; half4 tint : COLOR; };
            Varyings Vert(float4 pos : POSITION, half4 tint : COLOR)
            {
                Varyings o;
                o.pos = TransformObjectToHClip(pos.xyz);
                o.p = pos.xz;
                o.tint = tint;
                return o;
            }
            half Sole(float2 p, float4 foot)
            {
                float2 q = (p - foot.xy) * _Grip.xy;
                return foot.z * (1 - smoothstep(.045, 1, dot(q, q)));
            }
            half4 Frag(Varyings i) : SV_Target
            {
                half fade = saturate(1 - dot(i.p, i.p));
                // Pickups retain their single, soft spot. A character uses
                // the same quad for a diffuse shadow and two tight contacts,
                // four on a four-legged body (front paws stay zero otherwise).
                if (_LeftFoot.w > 0)
                {
                    half body = .56 * fade * fade * _LeftFoot.w;
                    half feet = max(max(Sole(i.p, _LeftFoot), Sole(i.p, _RightFoot)),
                        max(Sole(i.p, _LeftPaw), Sole(i.p, _RightPaw)));
                    // A paw at full stretch fades out at the rim, never to a straight cut.
                    feet *= saturate(6 * (1 - max(abs(i.p.x), abs(i.p.y))));
                    half opacity = 1 - (1 - body) * (1 - .85 * feet);
                    return half4(.007, .006, .014, opacity);
                }
                return half4(SRGBToLinear(i.tint.rgb), i.tint.a * fade * fade);
            }
            ENDHLSL
        }
    }
}
