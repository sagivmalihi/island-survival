Shader "Island/CityRoad"
{
    SubShader
    {
        Tags { "RenderType"="Opaque" "RenderPipeline"="UniversalPipeline" "Queue"="Geometry+1" }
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
            TEXTURE2D(_Cliff); SAMPLER(sampler_Cliff);
            TEXTURE2D(_CliffN);
            TEXTURE2D(_CloudNoise); SAMPLER(sampler_CloudNoise);
            TEXTURE2D(_Waves); SAMPLER(sampler_Waves);
            TEXTURE2D(_Turf); SAMPLER(sampler_Turf);

            struct Varyings { float4 pos : SV_POSITION; float3 world : TEXCOORD0; half4 layers : COLOR; };
            Varyings Vert(float4 p : POSITION, half4 color : COLOR)
            {
                Varyings o;
                o.world = TransformObjectToWorld(p.xyz);
                o.pos = TransformWorldToHClip(o.world);
                o.layers = color;
                return o;
            }

            half4 Frag(Varyings i) : SV_Target
            {
                float2 p = i.world.xz;
                half4 wave = SAMPLE_TEXTURE2D(_Waves,sampler_Waves,p*.18);
                half rough = SAMPLE_TEXTURE2D(_Cliff,sampler_Cliff,p*.49).r;
                half2 tilt = SAMPLE_TEXTURE2D(_CliffN,sampler_Cliff,p*.49).rg * 2 - 1;
                half stain = SAMPLE_TEXTURE2D(_CloudNoise,sampler_CloudNoise,p*.17 + tilt*.007).r;
                half turf = SAMPLE_TEXTURE2D(_Turf,sampler_Turf,p*.33).r;
                half sidewalk = step(.54,i.layers.r);
                float2 q = p * lerp(float2(2.41,3.91),float2(1.38,1.38),sidewalk);
                float2 footprint = fwidth(q);
                q.x += (1-sidewalk) * .5 * floor(q.y);
                q += (.072 * (wave.rg-.5) + .042*tilt);
                float2 f = frac(q) - .5;
                half width = max(footprint.x,footprint.y);
                half fine = 1 - smoothstep(.18,.72,width);
                half bevel = max(abs(f.x),abs(f.y));
                half joint = smoothstep(.434-.31*width,.498+.31*width,bevel)*fine;
                half rim = smoothstep(.38,.49,bevel)*fine;
                float3 h = frac(floor(q).xyx * float3(.1031,.103,.0973));
                h += dot(h,h.yzx+33.33);
                half seed = frac((h.x+h.y)*h.z);
                half3 stone = lerp(half3(.171,.175,.191),half3(.331,.276,.221),seed);
                stone = lerp(stone,half3(.503,.42,.302),sidewalk*.77);
                stone *= (.85 + 1.59*rough + .16*wave.r) * (1 - .54*joint);

                // Fragments of a sunburst mosaic survive in the old station forecourt.
                float2 local = p - float2(0,1.2);
                float radius = length(local);
                half design = (1 - smoothstep(2.65,2.72,radius)) * (1 - _IslandMaze);
                if (design > 0)
                {
                    float a = atan2(local.y,local.x) * 1.9098593;
                    half spoke = step(radius, .69 + 1.37*abs(frac(a)-.5)*2);
                    half border = step(2.18,radius) * (1 - step(2.41,radius));
                    half chips = step(.39,stain + rough + .082);
                    half3 blue = half3(.043,.19,.205);
                    half3 gold = half3(.774,.486,.124);
                    stone = lerp(stone,lerp(blue,gold,max(spoke,border))*(1-.44*joint), design*chips*.72);
                }

                // Frost cracks thread across neighbouring pavers. A handful of
                // missing slabs expose earth and a fringe of young leaves.
                half split = abs(stain-.458+.118*(wave.r-.5)+.018*tilt.x);
                half crack = (1-smoothstep(.002,.007 + .076*width,split))
                    * smoothstep(.46,.71,wave.g) * fine;
                half broken = smoothstep(.95,1.09, seed+.15*stain) * fine;
                stone = lerp(stone,half3(.137,.085,.046)*(.67+3.3*rough),broken);
                stone *= 1-.72*crack;
                half life = .34*i.layers.g + .62*i.layers.b + .52*stain + .39*turf + .28*joint
                    + .22*broken + .12*crack;
                half moss = smoothstep(.71,.99,life);
                half3 green = lerp(half3(.046,.080,.021),half3(.243,.354,.069),wave.r);
                stone = lerp(stone,green*(.69+1.17*turf),moss);
                half wet = smoothstep(.591,.709,.68*wave.a + .54*stain - .23*i.layers.g - .21*moss
                    + .05*broken + .03*tilt.x);
                float2 slope = f * (.53*rim + .083) + tilt*.24;
                slope = lerp(slope,(wave.rg-.5)*.093,wet*.89);
                half3 n = normalize(float3(slope.x,1,slope.y));
                half3 eye = GetWorldSpaceNormalizeViewDir(i.world);
                Light light = GetMainLight(TransformWorldToShadowCoord(i.world));
                half3 sun = light.shadowAttenuation * half3(1.94,1.64,1.19);
                half3 illumination = half3(.316,.377,.479) + sun * saturate(dot(n,light.direction));
                half3 pavement = stone * illumination * (1-.38*wet);
                half glint = pow(saturate(dot(n,SafeNormalize(eye+light.direction))), 74);
                half fresnel = pow(1-saturate(dot(n,eye)),3);
                half3 sheen = lerp(half3(.113,.177,.198),half3(.61,.836,.93),stain);
                pavement += sheen * wet * (.12+.64*fresnel) + sun * glint * (.034+.61*wet);
                return half4(IslandFog(pavement*i.layers.a,i.world),1);
            }
            ENDHLSL
        }
    }
}
