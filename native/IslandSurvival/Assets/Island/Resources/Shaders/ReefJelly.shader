Shader "Island/ReefJelly"
{
    SubShader
    {
        Tags { "RenderPipeline"="UniversalPipeline" "Queue"="Transparent-5" "RenderType"="Transparent" }
        Pass
        {
            Tags { "LightMode"="UniversalForwardOnly" }
            Blend One OneMinusSrcAlpha
            ZWrite Off Cull Off
            HLSLPROGRAM
            #pragma target 3.5
            #pragma vertex Vert
            #pragma fragment Frag
            #include "Packages/com.unity.render-pipelines.universal/ShaderLibrary/Core.hlsl"
            #include "Packages/com.unity.render-pipelines.universal/ShaderLibrary/Lighting.hlsl"
            #include "IslandLight.hlsl"

            struct Varyings
            {
                float4 positionCS : SV_POSITION;
                half3 dye : TEXCOORD0;
                half3 shape : TEXCOORD1;
                float3 world : TEXCOORD2;
            };
            Varyings Vert(float3 p : POSITION, float3 shape : NORMAL, half4 color : COLOR)
            {
                Varyings o;
                float phase = color.a * TWO_PI;
                float t = _IslandTime;
                float pulse = sin(t * (1.69 + .61 * color.a) + phase);
                float arm = max(-shape.y, 0);
                p.xz += .29 * float2(sin(t * .53 + phase), cos(t * .41 + phase));
                p.y += .194 * sin(t * .78 + phase) + .067 * pulse;
                p.xz += shape.xz * .071 * pulse;
                p.y -= .096 * max(shape.y,0) * pulse;
                p.xz += arm * float2(.104 * sin(t * 1.84 + phase + arm * 3.6),
                    .084 * cos(t * 2.39 + phase + arm * 2.4));
                o.world = TransformObjectToWorld(p);
                o.positionCS = TransformWorldToHClip(o.world);
                o.dye = SRGBToLinear(color.rgb);
                o.shape = shape;
                return o;
            }

            half4 Frag(Varyings i) : SV_Target
            {
                float3 ray = _WorldSpaceCameraPos - i.world;
                float d2 = max(.001,dot(ray,ray));
                half veil = smoothstep(.62,4.1,d2) * exp2(-.0034 * d2);
                half3 n = normalize(i.shape);
                half edge = pow(saturate(1 - abs(dot(n,ray * rsqrt(d2)))), 2);
                half lip = 1 - smoothstep(.16,.32,i.shape.y);
                half coverage = (.21 + .52 * edge + .35 * lip) * saturate(1 + .358 * i.shape.y);
                half alpha = saturate(coverage) * veil;
                half3 liquid = i.dye * (1.1 + .45 * edge) + half3(.026,.185,.214);
                return half4(liquid * alpha,alpha);
            }
            ENDHLSL
        }
    }
}
