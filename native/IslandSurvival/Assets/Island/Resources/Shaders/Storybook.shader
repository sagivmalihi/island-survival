Shader "Island/Storybook"
{
    Properties
    {
        _Tint("Tint", Color) = (1,1,1,1)
        _LinearColors("Linear vertex colors", Float) = 0
        _Wind("Breeze", Float) = 0
        _Ground("Fine ground detail", Float) = 0
        _Cutaway("Cutaway", Float) = 0
        _Gloss("Sheen", Float) = 0
        _Glow("Light", Float) = 0
        _Flash("Flash", Float) = 0
    }
    SubShader
    {
        Tags { "RenderType"="Opaque" "RenderPipeline"="UniversalPipeline" "Queue"="Geometry" }
        HLSLINCLUDE
        #include "Packages/com.unity.render-pipelines.universal/ShaderLibrary/Core.hlsl"
        #include "Packages/com.unity.render-pipelines.universal/ShaderLibrary/Lighting.hlsl"
        CBUFFER_START(UnityPerMaterial)
            half4 _Tint;
            half _Wind, _Ground, _Cutaway, _LinearColors;
            half _Gloss, _Glow, _Flash;
        CBUFFER_END
        float3 _IslandEye;
        float3 _IslandTarget;
        float _IslandTime;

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
            float3 p = TransformObjectToWorld(v.positionOS.xyz);
            if (_Wind > 0.0)
            {
                float sway = sin(p.x * 0.72 + p.z * 0.48 + _IslandTime * 1.81)
                    + 0.46 * sin(p.x * 1.24 - p.z * 1.32 + _IslandTime * 2.7);
                p.xz += float2(1, 0.42) * sway * _Wind * v.color.a;
            }
            return p;
        }

        Varyings Vert(Attributes v)
        {
            Varyings o;
            o.world = WorldPoint(v);
            o.positionCS = TransformWorldToHClip(o.world);
            o.normal = TransformObjectToWorldNormal(v.normalOS);
            o.tint = lerp(SRGBToLinear(v.color.rgb), v.color.rgb, _LinearColors) * _Tint.rgb;
            return o;
        }

        half Hash(float2 p)
        {
            float3 h = frac(float3(p.xyx) * float3(.1031, .1030, .0973));
            h += dot(h, h.yzx + 33.33);
            return frac((h.x + h.y) * h.z);
        }
        half Noise(float2 p)
        {
            float2 d = floor(p);
            float2 f = frac(p);
            f = f*f*(3.0 - 2.0*f);
            return lerp(lerp(Hash(d), Hash(d + float2(1,0)), f.x),
                lerp(Hash(d + float2(0,1)), Hash(d+1.0), f.x), f.y);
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
                float threshold = frac(52.982 * frac(dot(i.positionCS.xy, float2(.06711, .00584))));
                if (_Tint.a < 1) clip(_Tint.a - threshold);
                // Only cut geometry between the camera and the player, never the distant canopy.
                if (_Cutaway > 0 && i.world.y > _IslandTarget.y - .62)
                {
                    float3 ray = _IslandTarget - _IslandEye;
                    float3 local = i.world - _IslandEye;
                    float t = dot(local, ray) / max(0.001, dot(ray,ray));
                    if (t < 1.03 && t > -0.1)
                    {
                        float radius = _Cutaway * lerp(1.75, 0.78, saturate(t));
                        float fade = smoothstep(radius - 0.14, radius + 0.22, length(local - t * ray));
                        clip(fade - threshold - .001);
                    }
                }

                half3 n = normalize(i.normal);
                float3 toEye = _WorldSpaceCameraPos - i.world;
                half3 v = normalize(toEye);
                Light sun = GetMainLight(TransformWorldToShadowCoord(i.world));
                half light = saturate(dot(n, sun.direction) * .78h + .31h);
                half shadow = sun.shadowAttenuation;
                half up = saturate(n.y * .5h + .5h);
                half3 sky = lerp(half3(.29,.221,.258), half3(.56,.67,.86), up);
                half3 tint = i.tint;
                if (_Ground > 0)
                {
                    float2 q = i.world.xz;
                    half grain = (Noise(q * 7) - .5h) * .12h + (Noise(q * 33) - .5h) * .13h;
                    grain += .08h * (Noise(q * 1.4) - .5h);
                    tint *= 1.0h + grain;
                }
                half3 lighting = sky + shadow * light * half3(.84,.694,.459);
                half rim = pow(1 - saturate(dot(v,n)), 3.0h);
                half gloss = pow(saturate(dot(n, normalize(v+sun.direction))), 28.0h);
                half3 color = tint * (lighting + _Glow);
                color += shadow * half3(1,.86,.55) * (gloss * _Gloss + rim * (.046h + _Gloss * .2h) * up);
                color = lerp(color, half3(1,.91,.71), _Flash);
                half fog = 1.0h - exp2(-.00031h * max(0, dot(toEye,toEye) - 55));
                return half4(lerp(color, half3(.58,.838,1.00), min(.86h,fog * (1.0h - .46h * saturate(_Glow*4)))),1);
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
