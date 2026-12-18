Shader "Island/ReefStone"
{
    SubShader
    {
        Tags { "RenderPipeline"="UniversalPipeline" "Queue"="Geometry" "RenderType"="Opaque" }
        Pass
        {
            Tags { "LightMode"="UniversalForwardOnly" }
            HLSLPROGRAM
            #pragma target 3.5
            #pragma vertex Vert
            #pragma fragment Frag
            #pragma multi_compile _ _MAIN_LIGHT_SHADOWS _MAIN_LIGHT_SHADOWS_CASCADE
            #pragma multi_compile_fragment _ _SHADOWS_SOFT _SHADOWS_SOFT_LOW _SHADOWS_SOFT_MEDIUM _SHADOWS_SOFT_HIGH
            #include "ReefLight.hlsl"
            TEXTURE2D(_Cliff); SAMPLER(sampler_Cliff);
            TEXTURE2D(_CliffN);
            #define Rock(tex,q) SAMPLE_TEXTURE2D(tex,sampler_Cliff,q)

            struct Varyings
            {
                float4 positionCS : SV_POSITION;
                float3 world : TEXCOORD0;
                half3 normal : TEXCOORD1;
                half3 dye : TEXCOORD2;
            };

            Varyings Vert(float3 p : POSITION, float3 n : NORMAL, half4 tint : COLOR)
            {
                Varyings o;
                o.world = TransformObjectToWorld(p);
                o.positionCS = TransformWorldToHClip(o.world);
                o.normal = TransformObjectToWorldNormal(n);
                o.dye = SRGBToLinear(tint.rgb);
                return o;
            }

            half4 Frag(Varyings i) : SV_Target
            {
                IslandCut(i.world, i.positionCS.xy, 1.19, 1);
                float3 p = i.world * float3(.46,.64,.46);
                half3 n = normalize(i.normal);
                half3 axes = n * n;
                axes *= axes;
                axes /= max(.01, dot(axes, half3(1,1,1)));
                half3 skin = axes.x * Rock(_Cliff,p.zy).rgb + axes.y * Rock(_Cliff,p.xz).rgb
                    + axes.z * Rock(_Cliff,p.xy).rgb;
                half2 a = Rock(_CliffN,p.zy).rg * 2 - 1;
                half2 b = Rock(_CliffN,p.xz).rg * 2 - 1;
                half2 c = Rock(_CliffN,p.xy).rg * 2 - 1;
                half3 slope = axes.x * half3(0, a.yx) + axes.y * half3(b.x,0,b.y) + axes.z * half3(c,0);
                n = normalize(n + .83 * (slope - n * dot(slope,n)));
                half4 grain = Rock(_Waves,p.xz * .34 + p.y * float2(.19, -.22));
                half3 rock = i.dye * (.37 + 5.34 * skin.r + 2.63 * skin.g);
                half kelp = smoothstep(.39,.8,grain.a * .61 + n.y * .32 + skin.r * .81);
                half3 crust = lerp(half3(.057,.188,.11),half3(.204,.352,.108),grain.r) * (.61 + skin.g * 4);
                half3 color = lerp(rock,crust,.73 * kelp);
                return half4(ReefLight(i.world,n,color,.069,0),1);
            }
            ENDHLSL
        }
        UsePass "Island/Storybook/ShadowCaster"
    }
}
