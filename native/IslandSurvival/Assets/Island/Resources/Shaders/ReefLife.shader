Shader "Island/ReefLife"
{
    Properties
    {
        _Motion("Motion", Float) = 0
    }
    SubShader
    {
        Tags { "RenderPipeline"="UniversalPipeline" "Queue"="Geometry" "RenderType"="Opaque" }
        HLSLINCLUDE
        #include "ReefLight.hlsl"
        CBUFFER_START(UnityPerMaterial)
            half _Motion;
        CBUFFER_END
        struct Attributes
        {
            float3 p : POSITION;
            half3 n : NORMAL;
            half4 color : COLOR;
        };

        float3 Current(Attributes a)
        {
            float t = _IslandTime;
            float3 p = a.p;
            float w = a.color.a;
            if (_Motion == 1)
            {
                // Holdfasts stay put. Tips trace a slow figure of eight.
                float wave = sin(t * 1.57 + p.y * 2.2 + p.x * .81 + p.z * .51);
                p.x += w * (.19 * wave + .068 * sin(2.2 * t - .42 * p.x));
                p.z += w * (.133 * cos(1.39 * t + p.y + p.z * 1.04));
                p.y -= .041 * w * wave * wave;
            }
            else if (_Motion == 2)
            {
                float school = t * 1.94 + p.z * 1.58 + p.x * .67;
                p.y += .073 * sin(school);
                p.z += .12 * cos(.85 * school) + .148 * w * sin(t * 8.16 + p.x * 3.3 + p.z * 1.18);
            }
            else if (_Motion == 3)
            {
                p.y += w * .71 * sin(t * 2.1 - abs(p.x) * 1.11 + p.z * .7);
                p.z += w * .092 * cos(t * 2.1 + p.z);
            }
            else if (_Motion == 4)
            {
                p.y += w * .364 * sin(t * 2.6 - abs(p.x) + p.z * .93);
                p.z += w * .19 * cos(t * 2.6 + p.z);
            }
            return TransformObjectToWorld(p);
        }
        ENDHLSL

        Pass
        {
            Tags { "LightMode"="UniversalForwardOnly" }
            Cull Off
            HLSLPROGRAM
            #pragma target 3.5
            #pragma vertex Vert
            #pragma fragment Frag
            #pragma multi_compile _ _MAIN_LIGHT_SHADOWS _MAIN_LIGHT_SHADOWS_CASCADE
            #pragma multi_compile_fragment _ _SHADOWS_SOFT _SHADOWS_SOFT_LOW _SHADOWS_SOFT_MEDIUM _SHADOWS_SOFT_HIGH

            struct Varyings
            {
                float4 positionCS : SV_POSITION;
                float3 world : TEXCOORD0;
                half3 normal : TEXCOORD1;
                half3 pigment : TEXCOORD2;
                float2 uv : TEXCOORD3;
            };

            Varyings Vert(Attributes a)
            {
                Varyings o;
                o.world = Current(a);
                o.positionCS = TransformWorldToHClip(o.world);
                o.normal = TransformObjectToWorldNormal(a.n);
                o.pigment = SRGBToLinear(a.color.rgb);
                o.uv = a.p.xz * .73 + a.p.y * float2(.54,.68);
                return o;
            }

            half4 Frag(Varyings i) : SV_Target
            {
                if (_Motion < 2 || _Motion == 5)
                    IslandCut(i.world, i.positionCS.xy, 1, 1);
                if (_Motion == 5)
                {
                    half3 normal = normalize(i.normal);
                    half3 eye = GetWorldSpaceNormalizeViewDir(i.world);
                    half gloss = pow(saturate(dot(normal,SafeNormalize(eye + GetMainLight().direction))),54);
                    half edge = 1 - saturate(dot(eye,normal));
                    half3 pearl = lerp(half3(.427,.81,.869),half3(.93,.587,.783),
                        smoothstep(.061,.617,edge));
                    pearl = lerp(pearl,half3(.98,.98,1),smoothstep(.66,1,edge));
                    pearl *= .79 + .21 * normal.y;
                    pearl += half3(.75,.78,.75) * gloss + half3(.16,.12,.24) * edge;
                    return half4(IslandFog(pearl,i.world), 1);
                }
                half4 grain = SAMPLE_TEXTURE2D(_Waves,sampler_Waves,i.uv);
                half detail = _Motion == 0 ? 1 : .23;
                half3 n = normalize(i.normal + detail * .42 * (grain.rag - .5));
                half3 dye = i.pigment * (1 + .49 * detail * (grain.a - .5));
                if (_Motion == 0)
                {
                    // The living skeleton has a much finer, porous skin.
                    // This mipmapped field settles to an even tone at range.
                    half4 pores = SAMPLE_TEXTURE2D(_Waves,sampler_Waves,i.uv * 3.67 + grain.rg * .042);
                    half pits = smoothstep(.623,.819,pores.a);
                    dye *= 1.021 + .143 * pores.b - .32 * pits;
                    n = normalize(n + .56 * (pores.rag - .5));
                }
                return half4(ReefLight(i.world,n,dye,_Motion >= 2 ? .144 : .082,1),1);
            }
            ENDHLSL
        }
        Pass
        {
            Name "ShadowCaster"
            Tags { "LightMode"="ShadowCaster" }
            ZWrite On Cull Off ColorMask 0
            HLSLPROGRAM
            #pragma target 3.5
            #pragma vertex Shadow
            #pragma fragment Black
            float3 _LightDirection;
            float4 Shadow(Attributes a) : SV_POSITION
            {
                float3 p = ApplyShadowBias(Current(a),TransformObjectToWorldNormal(a.n),_LightDirection);
                return ApplyShadowClamping(TransformWorldToHClip(p));
            }
            half4 Black() : SV_Target { return 0; }
            ENDHLSL
        }
    }
}
