Shader "Island/ReefAir"
{
    SubShader
    {
        Tags { "RenderPipeline"="UniversalPipeline" "Queue"="Transparent" "RenderType"="Transparent" }
        Pass
        {
            Tags { "LightMode"="UniversalForwardOnly" }
            ZWrite Off Cull Off
            Blend SrcAlpha OneMinusSrcAlpha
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
                half2 uv : TEXCOORD0;
                half3 light : TEXCOORD1;
            };
            Varyings Vert(float3 p : POSITION, float3 corner : NORMAL, half4 timing : COLOR)
            {
                Varyings o;
                float3 world = TransformObjectToWorld(p);
                float t = _IslandTime;
                half bubble = timing.r;
                float phase = timing.g * 6.28;
                float speed = lerp(.016,.147,bubble) * (.57 + .68 * timing.b);
                float rise = frac(timing.a + t * speed);
                world.y = lerp(world.y,8.6,rise);
                float drift = lerp(1.46,.098 + .21 * rise,bubble);
                float a = lerp(.31,2.49,bubble) * t + phase + 2.67 * rise;
                world.xz += float2(sin(a),cos(a * .73)) * drift;
                float3 ray = world - _WorldSpaceCameraPos;
                float d2 = dot(ray,ray);
                half fade = smoothstep(0,.061,rise) * (1 - smoothstep(.846,1,rise));
                fade *= smoothstep(1.7,8.7,d2) * exp2(-.0038 * d2);
                float size = corner.z * (.87 + .34 * rise);
                float2 scale = corner.xy * float2(1,1 + .086 * bubble * cos(a));
                world += (UNITY_MATRIX_V[0].xyz * scale.x + UNITY_MATRIX_V[1].xyz * scale.y) * size;
                o.positionCS = TransformWorldToHClip(world);
                o.uv = corner.xy;
                o.light = half3(bubble, fade, timing.b);
                return o;
            }
            half4 Frag(Varyings i) : SV_Target
            {
                half r2 = dot(i.uv,i.uv);
                half fade = i.light.y;
                if (i.light.x < .5)
                    return half4(lerp(half3(.38,.94,.94),half3(1,.98,.72),i.light.z),
                        fade * .68 * saturate(1 - r2));
                half rim = smoothstep(.379,.87,r2);
                half2 offset = i.uv - half2(-.32, .47);
                half shine = 1 - smoothstep(.005,.051,dot(offset,offset));
                half crest = smoothstep(.32,.77,i.uv.y);
                half3 tint = lerp(half3(.09,.56,.73),half3(.93,1,1),saturate(.44 * rim + shine + crest));
                half coverage = 1 - smoothstep(.857,1,r2);
                return half4(tint, fade * coverage * saturate(.087 + rim * .74 + shine * .93));
            }
            ENDHLSL
        }
    }
}
