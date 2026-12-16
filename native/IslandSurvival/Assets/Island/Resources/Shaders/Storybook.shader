Shader "Island/Storybook"
{
    Properties
    {
        _Cutaway("Cutaway", Float) = 0
        _Gloss("Sheen", Float) = 0
        _Glow("Light", Float) = 0
    }
    SubShader
    {
        Tags { "RenderType"="Opaque" "RenderPipeline"="UniversalPipeline" "Queue"="Geometry" }
        HLSLINCLUDE
        #include "Packages/com.unity.render-pipelines.universal/ShaderLibrary/Core.hlsl"
        #include "Packages/com.unity.render-pipelines.universal/ShaderLibrary/Lighting.hlsl"
        #include "IslandLight.hlsl"
        CBUFFER_START(UnityPerMaterial)
            half _Cutaway, _Gloss, _Glow;
        CBUFFER_END

        struct Attributes
        {
            float4 positionOS : POSITION;
            float3 normalOS : NORMAL;
            half4 color : COLOR;
        };
        struct Varyings
        {
            float4 positionCS : SV_POSITION;
            float3 world : TEXCOORD0;
            half3 normal : TEXCOORD1;
            half3 tint : COLOR;
        };

        float3 WorldPoint(Attributes v)
        {
            return TransformObjectToWorld(v.positionOS.xyz);
        }

        Varyings Vert(Attributes v)
        {
            Varyings o;
            o.world = WorldPoint(v);
            o.positionCS = TransformWorldToHClip(o.world);
            o.normal = TransformObjectToWorldNormal(v.normalOS);
            o.tint = SRGBToLinear(v.color.rgb);
            return o;
        }

        ENDHLSL

        Pass
        {
            Name "Paint"
            Tags { "LightMode"="UniversalForwardOnly" }
            Cull Off
            HLSLPROGRAM
            #pragma vertex Vert
            #pragma fragment Frag
            #pragma multi_compile _ _MAIN_LIGHT_SHADOWS _MAIN_LIGHT_SHADOWS_CASCADE
            #pragma multi_compile_fragment _ _SHADOWS_SOFT _SHADOWS_SOFT_LOW _SHADOWS_SOFT_MEDIUM _SHADOWS_SOFT_HIGH

            half4 Frag(Varyings i) : SV_Target
            {
                IslandCut(i.world, i.positionCS.xy, _Cutaway, 1);
                half3 n = normalize(i.normal);
                float3 toEye = _WorldSpaceCameraPos - i.world;
                half3 v = normalize(toEye);
                Light sun = GetMainLight(TransformWorldToShadowCoord(i.world));
                half light = saturate(dot(n, sun.direction) * .78h + .31h);
                half shadow = sun.shadowAttenuation;
                half up = saturate(n.y * .5h + .5h);
                half3 sky = lerp(half3(.21,.178,.192), half3(.496,.592,.73), up);
                half3 lighting = sky + shadow * light * half3(1.26,1.02,.67);
                half rim = pow(1 - saturate(dot(v,n)), 3);
                half gloss = pow(saturate(dot(n, SafeNormalize(v+sun.direction))), 48);
                half3 color = i.tint * (lighting + _Glow);
                // Warm gold catches a broad reflection of the bright horizon.
                // Keep the medallion readable when it turns into shadow.
                half medal = saturate(_Gloss*2-1) * (1-smoothstep(.23,.71,_Glow));
                half3 reflection = reflect(-v,n);
                half seam = smoothstep(-.36,-.13,reflection.y) * (1-smoothstep(.02,.24,reflection.y));
                color += medal * (seam*.49 + rim*.55) * half3(1,.72,.215);
                color += shadow * half3(1,.86,.55) * (gloss*_Gloss*1.3 + rim * (.046 + _Gloss*.23) * up);
                return half4(lerp(IslandFog(color,i.world), color, saturate(_Glow*2)), 1);
            }
            ENDHLSL
        }
        Pass
        {
            Name "ShadowCaster"
            Tags { "LightMode"="ShadowCaster" }
            ZWrite On
            ZTest LEqual
            Cull Off
            ColorMask 0
            HLSLPROGRAM
            #pragma vertex Shadow
            #pragma fragment ShadowColor
            float3 _LightDirection;
            float4 Shadow(Attributes v) : SV_POSITION
            {
                float3 shadowPoint = ApplyShadowBias(WorldPoint(v), TransformObjectToWorldNormal(v.normalOS), _LightDirection);
                return ApplyShadowClamping(TransformWorldToHClip(shadowPoint));
            }
            half4 ShadowColor() : SV_Target { return 0; }
            ENDHLSL
        }
    }
}
