Shader "Island/Beacon"
{
    SubShader
    {
        Tags { "RenderPipeline"="UniversalPipeline" "Queue"="Transparent-10" "RenderType"="Transparent" }
        Pass
        {
            Tags { "LightMode"="UniversalForwardOnly" }
            ZWrite Off Cull Off
            Blend One One
            HLSLPROGRAM
            #pragma vertex Vert
            #pragma fragment Frag
            #include "Packages/com.unity.render-pipelines.universal/ShaderLibrary/Core.hlsl"
            #include "Packages/com.unity.render-pipelines.universal/ShaderLibrary/Lighting.hlsl"
            #include "IslandLight.hlsl"
            struct Varyings
            {
                float4 positionCS : SV_POSITION;
                float3 world : TEXCOORD0;
                half3 n : TEXCOORD1;
                half4 tint : COLOR;
            };
            Varyings Vert(float3 p : POSITION, float3 n : NORMAL, half4 tint : COLOR)
            {
                Varyings o;
                o.world = TransformObjectToWorld(p);
                o.positionCS = TransformWorldToHClip(o.world);
                o.n = TransformObjectToWorldNormal(n);
                o.tint = tint;
                return o;
            }
            // A column of light over a treasure you can reach. Alpha is the height along
            // the column: bright at the foot, gone at the top. The rim of the column fades
            // so it reads as light and not as a tube.
            half4 Frag(Varyings i) : SV_Target
            {
                half3 eye = normalize(_WorldSpaceCameraPos - i.world);
                half facing = abs(dot(normalize(i.n), eye));
                half fade = 1 - i.tint.a;
                half pulse = .8 + .2 * sin(_IslandTime * 2.6 - i.tint.a * 7 + i.world.x * .7 + i.world.z * .9);
                half3 glow = SRGBToLinear(i.tint.rgb) * (facing * facing * fade * fade * pulse * .62);
                return half4(glow, 0);
            }
            ENDHLSL
        }
    }
}
