Shader "Island/CityFacade"
{
    Properties { _Tint("Visibility", Color) = (1,1,1,1) }
    SubShader
    {
        Tags { "RenderType"="Opaque" "RenderPipeline"="UniversalPipeline" "Queue"="Geometry" }
        Pass
        {
            Tags { "LightMode"="UniversalForwardOnly" }
            HLSLPROGRAM
            #pragma target 3.5
            #pragma vertex Vert
            #pragma fragment Frag
            #pragma multi_compile _ _MAIN_LIGHT_SHADOWS _MAIN_LIGHT_SHADOWS_CASCADE
            #pragma multi_compile_fragment _ _SHADOWS_SOFT _SHADOWS_SOFT_LOW _SHADOWS_SOFT_MEDIUM _SHADOWS_SOFT_HIGH
            #include "Packages/com.unity.render-pipelines.universal/ShaderLibrary/Core.hlsl"
            #include "Packages/com.unity.render-pipelines.universal/ShaderLibrary/Lighting.hlsl"
            #include "IslandLight.hlsl"
            CBUFFER_START(UnityPerMaterial)
                half4 _Tint;
            CBUFFER_END
            TEXTURE2D(_Cliff); SAMPLER(sampler_Cliff);
            TEXTURE2D(_CliffN);
            TEXTURE2D(_Waves); SAMPLER(sampler_Waves);
            TEXTURE2D(_CloudNoise); SAMPLER(sampler_CloudNoise);

            struct Varyings
            {
                float4 pos : SV_POSITION;
                float3 world : TEXCOORD0;
                half3 n : TEXCOORD1;
                half4 dye : COLOR;
            };

            Varyings Vert(float4 p : POSITION, half3 normal : NORMAL, half4 dye : COLOR)
            {
                Varyings o;
                o.world = TransformObjectToWorld(p.xyz);
                o.pos = TransformWorldToHClip(o.world);
                o.n = TransformObjectToWorldNormal(normal);
                o.dye = half4(SRGBToLinear(dye.rgb), dye.a);
                return o;
            }

            half4 Frag(Varyings i) : SV_Target
            {
                IslandCut(i.world, i.pos.xy, 1.28, _Tint.a);
                half surface = i.dye.a;
                half3 n = normalize(i.n);
                half3 eye = GetWorldSpaceNormalizeViewDir(i.world);
                float3 w = i.world;
                half top = step(.71,abs(n.y));
                half side = step(abs(n.z),abs(n.x));
                float2 plane = lerp(float2(lerp(w.x,w.z,side),w.y),w.xz,top);
                float2 uv = plane * .64;
                half grit = SAMPLE_TEXTURE2D(_Cliff,sampler_Cliff,uv).r;
                half2 relief = SAMPLE_TEXTURE2D(_CliffN,sampler_Cliff,uv).rg * 2 - 1;
                half4 grain = SAMPLE_TEXTURE2D(_Waves,sampler_Waves,plane * .174);
                half stain = SAMPLE_TEXTURE2D(_CloudNoise,sampler_CloudNoise,
                    plane * float2(.18,.074) + relief * .012).r;
                half3 rgb = i.dye.rgb;
                half3 emission = 0;
                half spec = .048;
                half bump = .25;
                half rim = 1 - saturate(dot(eye,n));
                half damp = 1 - smoothstep(-.26, 1.31, w.y);
                half age = saturate(.64*stain + .3*grain.a + .73*grit);

                if (surface > .82)
                {
                    // Old chipped limewash reveals courses of warm brick. Joint
                    // detail fades smoothly on the far buildings and oblique walls.
                    half plaster = 1 - step(.94,surface);
                    float2 q = plane * lerp(float2(.95,2.1),float2(2.58,5.34),plaster);
                    float2 aa = fwidth(q);
                    q.x += .5 * floor(q.y);
                    half2 edge = abs(frac(q + .042*relief) - .5);
                    half2 mortar = smoothstep(.465 - aa*.47, .494 + aa*.47, edge);
                    half seam = max(mortar.x,mortar.y) * (1 - smoothstep(.22,.84,max(aa.x,aa.y)));
                    half expose = smoothstep(.50,.61,age + .19*damp);
                    half3 brick = lerp(half3(.28,.082,.045),half3(.55,.242,.094),grain.g);
                    brick *= .79 + .38*frac(dot(floor(q),float2(.3842,.6183)));
                    brick = lerp(brick,half3(.39,.30,.218),seam);
                    rgb *= (.76 + 1.75*grit) * (1 - .31*seam*(1-plaster));
                    rgb = lerp(rgb,brick,plaster*expose);
                    half moss = smoothstep(.581,.75, .42*grain.a + .51*stain + .35*damp + .15*n.y + .28*grit);
                    rgb = lerp(rgb,lerp(half3(.041,.09,.027),half3(.24,.32,.063),grain.r),moss);
                    rgb *= 1 - .42*damp;
                    bump = .55;
                }
                else if (surface > .68)
                {
                    half rust = smoothstep(.54,.676,age + .109*damp);
                    half3 oxides = lerp(half3(.092,.031,.021),half3(.39,.142,.038),grain.g);
                    rgb = lerp(rgb * (.84 + .36*grain.r), oxides * (.74+grit), .82*rust);
                    spec = (.21 + .57*rim*rim) * (1 - .88*rust);
                    bump = .085 + rust * .33;
                }
                else if (surface > .57)
                {
                    float3 reflected = reflect(-eye,n);
                    half glaze = saturate(.36 + reflected.y*.93 + .41*(stain-.5) + .22*(grain.a-.5));
                    emission = lerp(half3(.025,.043,.047), half3(.32,.55,.67),glaze)
                        * (.21 + .46*rim + .19*grain.g);
                    rgb *= .47 + .38*grit;
                    bump = .024;
                    spec = .73;
                }
                else if (surface > .50)
                {
                    // The unlit room seen through a broken pane.
                    spec = 0;
                    bump = 0;
                    rgb *= .47+.46*grain.r;
                }
                else if (surface > .35)
                {
                    emission = rgb * (1.21 + .12 * sin(.87*_IslandTime + w.z));
                    rgb *= .36;
                    bump = .055;
                }
                else
                {
                    half stripe = sin(uv.y * 121 + 6 * relief.y + 24 * grain.a);
                    rgb *= .77 + .33*grain.r + .075*stripe + .43*grit;
                    bump = .36;
                }

                half3 slope = lerp(half3(relief.x * (1 - side),relief.y,relief.x * side),
                    half3(relief.x,0,relief.y),top);
                n = normalize(n + bump * (slope - n*dot(n,slope)));
                Light light = GetMainLight(TransformWorldToShadowCoord(i.world));
                half3 sun = light.shadowAttenuation * half3(1.97,1.63,1.17);
                half diffuse = saturate(.88*dot(n,light.direction)+.12);
                half3 ambient = lerp(half3(.215,.176,.157), half3(.41,.51,.68),saturate(.48+.52*n.y));
                half shine = pow(saturate(dot(n,SafeNormalize(eye+light.direction))), 54);
                half3 lit = rgb * (ambient + sun*diffuse) + sun * (spec*shine) + emission;
                return half4(IslandFog(lit,i.world),1);
            }
            ENDHLSL
        }
        UsePass "Island/Storybook/ShadowCaster"
    }
}
