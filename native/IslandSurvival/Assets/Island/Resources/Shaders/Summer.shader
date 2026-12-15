Shader "Island/Summer"
{
    SubShader
    {
        Tags { "Queue"="Background" "RenderType"="Background" "PreviewType"="Skybox" "RenderPipeline"="UniversalPipeline" }
        ZWrite Off Cull Off
        Pass
        {
            HLSLPROGRAM
            #pragma vertex Vert
            #pragma fragment Frag
            #include "Packages/com.unity.render-pipelines.universal/ShaderLibrary/Core.hlsl"
            struct Varyings { float4 position : SV_POSITION; float3 dir : TEXCOORD0; };
            Varyings Vert(float4 p : POSITION)
            {
                Varyings o;
                o.position = TransformObjectToHClip(p.xyz);
                o.dir = p.xyz;
                return o;
            }
            half4 Frag(Varyings i) : SV_Target
            {
                float3 dir = normalize(i.dir);
                float h = saturate(dir.y);
                half3 sky = lerp(half3(.79,.934,1), half3(.085,.545,.99), smoothstep(-.045,.295,h));
                sky = lerp(sky, half3(.039,.215,.726), smoothstep(.24,.82,h));
                float glow = saturate(dot(dir,normalize(float3(.62,.52,.79))));
                sky += half3(1,.78,.36) * (.14 * pow(glow,10) + .7 * pow(glow,360) + smoothstep(.9983,.9986,glow));
                return half4(sky,1);
            }
            ENDHLSL
        }
    }
}
