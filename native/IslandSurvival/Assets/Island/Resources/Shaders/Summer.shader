Shader "Island/Summer"
{
    SubShader
    {
        Tags { "Queue"="Background" "RenderType"="Background" "RenderPipeline"="UniversalPipeline" "PreviewType"="Skybox" }
        ZWrite Off Cull Off
        Pass
        {
            HLSLPROGRAM
            #pragma target 3.5
            #pragma vertex Vert
            #pragma fragment Frag
            #include "Packages/com.unity.render-pipelines.universal/ShaderLibrary/Core.hlsl"
            #include "Packages/com.unity.render-pipelines.universal/ShaderLibrary/Lighting.hlsl"

            struct Varyings { float4 p : SV_POSITION; float3 dir : TEXCOORD0; };
            float _IslandTime;
            TEXTURE2D(_CloudNoise); SAMPLER(sampler_CloudNoise);
            TEXTURE2D(_Cumulus); SAMPLER(sampler_Cumulus);
            half Noise(float2 p) { return SAMPLE_TEXTURE2D(_CloudNoise,sampler_CloudNoise,p).r; }

            Varyings Vert(float4 p : POSITION)
            {
                Varyings o;
                o.p = TransformObjectToHClip(p.xyz);
                o.dir = p.xyz;
                return o;
            }

            half4 Frag(Varyings i) : SV_Target
            {
                float3 dir = normalize(i.dir);
                float h = saturate(dir.y);
                float3 sun = GetMainLight().direction;
                float glare = saturate(dot(dir,sun));
                half warm = pow(glare, 6);
                half3 air = lerp(half3(.638,.818,.946), half3(.998,.811,.589), warm);
                half3 sky = lerp(air, half3(.051,.382,.845), smoothstep(-.061,.35,h));
                sky = lerp(sky,half3(.017,.108,.364),smoothstep(.22,1.03,h));

                // Long, fine streaks above slower clouds at the horizon.
                float2 p = .066*dir.xz / (max(dir.y,0)+.115) + float2(.00051,-.00027)*_IslandTime;
                half breeze = Noise(p);
                half vapour = Noise(p*float2(.83,2.65) + .09*breeze);
                half cirrus = smoothstep(.52,.74,.5*breeze+.5*vapour) * smoothstep(.02,.27,h);
                sky = lerp(sky, half3(.91,.956,1), cirrus*.46);
                float u = atan2(dir.x,dir.z) * .15915494 + .5;
                float v = (asin(h) + .051) * 1.27324;
                float2 uv = float2(u+.00017*_IslandTime,clamp(v,.002,.997));
                uv += (vapour-.5)*float2(.0017,.0051);
                // Ignore the azimuth wrap when choosing a mip level.
                float2 dx = ddx(uv), dy = ddy(uv);
                dx.x -= round(dx.x);
                dy.x -= round(dy.x);
                half3 billows = SAMPLE_TEXTURE2D_GRAD(_Cumulus,sampler_Cumulus,uv,dx,dy).rgb;
                half2 light = saturate(billows.gb/max(.003,billows.r));
                half3 cloud = lerp(half3(.446,.546,.738), half3(1.09,1.027,.944),smoothstep(.14,.95,light.x));
                cloud += half3(.384,.274,.151)*light.y*(warm+.26);
                half density = smoothstep(.26,.92,billows.r)*smoothstep(.0,.124,h)*(1-smoothstep(.8,.99,v));
                sky = lerp(sky,cloud,density*.965);
                sky += half3(.995,.691,.419) * (.25*warm+.5*pow(glare,103)+.96*smoothstep(.9995,.99993,glare));
                return half4(sky,1);
            }
            ENDHLSL
        }
    }
}
