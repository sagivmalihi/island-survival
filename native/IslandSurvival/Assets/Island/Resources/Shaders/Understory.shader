Shader "Island/Understory"
{
    Properties
    {
        _Fine("Fine grass", Float) = 0
    }
    SubShader
    {
        Tags { "RenderPipeline"="UniversalPipeline" "Queue"="Geometry" "RenderType"="Opaque" }
        HLSLINCLUDE
        #include "Packages/com.unity.render-pipelines.universal/ShaderLibrary/Core.hlsl"
        #include "Packages/com.unity.render-pipelines.universal/ShaderLibrary/Lighting.hlsl"
        #include "IslandLight.hlsl"
        CBUFFER_START(UnityPerMaterial)
            half _Fine;
        CBUFFER_END
        TEXTURE2D(_Waves); SAMPLER(sampler_Waves);

        struct Attributes
        {
            float3 positionOS : POSITION;
            half3 normal : NORMAL;
            half4 dye : COLOR;
        };

        float3 Sway(Attributes a)
        {
            float3 world = TransformObjectToWorld(a.positionOS);
            half bend = a.dye.a;
            float t = _IslandTime;
            float gust = sin(dot(world.xz, float2(.72, .48)) + 1.81*t) +
                .44 * sin(dot(world.xz, float2(1.24, -1.32)) + 2.7*t);
            world.xz += float2(.056, .024) * (bend * gust);

            // The spring in a blade increases toward the tip. Leaves part around
            // the player, then stand back up when the player moves away or jumps.
            float2 away = world.xz - _IslandTarget.xz;
            float r2 = dot(away, away);
            float push = (1 - smoothstep(.08, .76, r2)) * bend
                * saturate(2.42 - 1.6 * (_IslandTarget.y - world.y));
            world.xz += away * (.67 * push);
            world.y -= .17 * push;

            // Sink tiny blades into their matching turf before they shimmer in
            // the distance. Larger leaves keep their silhouette at the far bank.
            if (_Fine > .5)
            {
                float2 fromEye = world.xz - _WorldSpaceCameraPos.xz;
                world.y -= .96 * bend * smoothstep(305, 825, dot(fromEye, fromEye));
            }
            return world;
        }
        ENDHLSL

        Pass
        {
            Tags { "LightMode"="UniversalForwardOnly" }
            Cull Off
            HLSLPROGRAM
            #pragma vertex Vert
            #pragma fragment Frag
            #pragma multi_compile _ _MAIN_LIGHT_SHADOWS _MAIN_LIGHT_SHADOWS_CASCADE
            #pragma multi_compile_fragment _ _SHADOWS_SOFT _SHADOWS_SOFT_LOW _SHADOWS_SOFT_MEDIUM _SHADOWS_SOFT_HIGH

            struct Varyings
            {
                float4 positionCS : SV_POSITION;
                float3 world : TEXCOORD0;
                half3 normal : TEXCOORD1;
                half3 color : TEXCOORD2;
                float2 tintUV : TEXCOORD3;
            };

            Varyings Vert(Attributes a)
            {
                Varyings o;
                o.world = Sway(a);
                o.positionCS = TransformWorldToHClip(o.world);
                o.normal = TransformObjectToWorldNormal(a.normal);
                o.color = SRGBToLinear(a.dye.rgb);
                o.tintUV = a.positionOS.xz * .52 + a.positionOS.y * float2(.23, -.47);
                return o;
            }

            half4 Frag(Varyings i) : SV_Target
            {
                if (_Fine < .5)
                    IslandCut(i.world, i.positionCS.xy, .5, 1);
                half4 grain = SAMPLE_TEXTURE2D(_Waves, sampler_Waves, i.tintUV) - .5;
                half3 n = normalize(i.normal + grain.rag * .19);
                half3 eye = GetWorldSpaceNormalizeViewDir(i.world);
                Light key = GetMainLight(TransformWorldToShadowCoord(i.world));
                half angle = dot(n, key.direction);
                half up = saturate(.55 + .45 * n.y);
                half3 ambient = lerp(half3(.24, .204, .191), half3(.39, .50, .65), up);
                half direct = saturate(.74 * angle + .26);
                half back = pow(saturate(-dot(eye, key.direction)), 4);
                half3 tint = i.color * (1 + grain.a * .31);
                // Transmitted golden light on leaves facing the sun. The fine
                // grass uses the same fill as its roots to blend into the slope.
                half3 sun = half3(1.76, 1.56, 1.18) * key.shadowAttenuation;
                half translucence = (.23 + .68 * back) * saturate(.41 - angle);
                half shine = pow(saturate(dot(n, SafeNormalize(eye + key.direction))), 33);
                half3 lit = tint * (ambient + sun * (direct + translucence * half3(1.22, 1.05, .47)));
                lit += sun * (.033 * shine + .029 * back);
                return half4(IslandFog(lit, i.world), 1);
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

            float4 Shadow(Attributes a) : SV_POSITION
            {
                float3 pos = ApplyShadowBias(Sway(a), TransformObjectToWorldNormal(a.normal), _LightDirection);
                return ApplyShadowClamping(TransformWorldToHClip(pos));
            }
            half4 ShadowColor() : SV_Target { return 0; }
            ENDHLSL
        }
    }
}
