Shader "Island/ReefVeil"
{
    SubShader
    {
        Tags { "RenderPipeline"="UniversalPipeline" "Queue"="Transparent-20" "RenderType"="Transparent" }
        Pass
        {
            Tags { "LightMode"="UniversalForwardOnly" }
            ZWrite Off Cull Back
            Blend One One
            HLSLPROGRAM
            #pragma target 3.5
            #pragma vertex Vert
            #pragma fragment Frag
            #include "Packages/com.unity.render-pipelines.universal/ShaderLibrary/Core.hlsl"
            #include "Packages/com.unity.render-pipelines.universal/ShaderLibrary/Lighting.hlsl"
            #include "IslandLight.hlsl"
            TEXTURE2D(_CloudNoise); SAMPLER(sampler_CloudNoise);
            struct Varyings
            {
                float4 positionCS : SV_POSITION;
                float3 world : TEXCOORD0;
                half3 n : TEXCOORD1;
                half power : TEXCOORD2;
            };
            Varyings Vert(float3 p : POSITION, float3 n : NORMAL, half4 tint : COLOR)
            {
                Varyings o;
                o.world = TransformObjectToWorld(p);
                o.positionCS = TransformWorldToHClip(o.world);
                o.n = n;
                o.power = tint.a;
                return o;
            }
            half4 Frag(Varyings i) : SV_Target
            {
                float3 ray = _WorldSpaceCameraPos - i.world;
                float d2 = dot(ray, ray);
                half rise = smoothstep(.12,4.18,i.world.y) * (1 - smoothstep(7.8,9,i.world.y));
                half distanceFade = smoothstep(3,23,d2) * exp2(-.00234 * d2);
                float2 q = i.world.xz + i.world.y * float2(-.314,.401);
                half grain = SAMPLE_TEXTURE2D(_CloudNoise,sampler_CloudNoise,
                    q * .141 + _IslandTime * float2(.012, -.013)).r;
                half flicker = SAMPLE_TEXTURE2D(_CloudNoise,sampler_CloudNoise,
                    q * .39 - _IslandTime * float2(.017, .011)).r;
                half radial = saturate(dot(normalize(i.n.xz), normalize(ray.xz + .001)));
                half edge = radial * radial;
                half brightness = (.25 + .79 * rise) * distanceFade * edge * i.power *
                    (.34 + smoothstep(.27,.74,.66 * grain + .34 * flicker));
                return half4(half3(.134,.274,.24) * brightness, 0);
            }
            ENDHLSL
        }
    }
}
