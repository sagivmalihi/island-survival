Shader "Island/Falls"
{
    SubShader
    {
        Tags { "RenderType"="Transparent" "RenderPipeline"="UniversalPipeline" "Queue"="Transparent-10" }
        Pass
        {
            Tags { "LightMode"="UniversalForwardOnly" }
            Cull Off Blend SrcAlpha OneMinusSrcAlpha ZWrite Off
            HLSLPROGRAM
            #pragma vertex Vert
            #pragma fragment Frag
            #include "Packages/com.unity.render-pipelines.universal/ShaderLibrary/Core.hlsl"
            float _IslandTime;
            TEXTURE2D(_CloudNoise); SAMPLER(sampler_CloudNoise);
            TEXTURE2D(_Waves); SAMPLER(sampler_Waves);
            struct V {float4 p:SV_POSITION;float3 w:TEXCOORD0;float4 uv:TEXCOORD1;};
            V Vert(float4 p:POSITION,half4 col:COLOR)
            {
                V o;
                o.w=TransformObjectToWorld(p.xyz);
                o.uv=col;
                o.p=TransformWorldToHClip(o.w);return o;
            }
            half N(float2 uv){return SAMPLE_TEXTURE2D(_CloudNoise,sampler_CloudNoise,uv).r;}
            half4 Frag(V i):SV_Target
            {
                float x=i.uv.x, y=i.uv.y, u=abs(2*x-1);
                float t= _IslandTime + i.uv.z*7.23;
                // y is proportional to time of flight (the mesh accelerates
                // vertically). Advect fine and coarse breakup down the sheet.
                float2 adv=float2(x,y+.85*t);
                float2 gust=float2(N(adv*float2(.71,.52)),N(adv*float2(1.31,.75)+.41))-.5;
                float warp=gust.x*.051+gust.y*.044;
                float2 v=adv+float2(warp,warp*.48);
                half streak=N(float2((x+warp)*1.6,y*.043));
                half mass=N(v*float2(1.25,.41));
                half grain=N(v*float2(5.8,.98)+.34);
                half beads=N(v*float2(6.1,3.65));
                half fleck=SAMPLE_TEXTURE2D(_Waves,sampler_Waves,v*float2(1.73,1.1)).a;
                half mist=saturate((.43-y)*3.01);
                half froth=.37*streak+.24*mass+.21*grain+.18*beads+.14*(fleck-.5);
                half light=smoothstep(.318,.663,froth+.086*mist);
                half3 col=lerp(half3(.085,.37,.45),half3(.92,.99,1),light);
                col*=.78+.27*mass+.18*grain;
                half opacity=smoothstep(.24,.6,froth+.04*mist);
                opacity*=1-smoothstep(.55,1.04,u+.44*(.51-grain)+.49*(.51-mass)+.11*(.51-fleck));
                opacity*=smoothstep(-.51,.14,i.w.y);
                opacity*=1-smoothstep(.86,.995,y);
                col = lerp(col,half3(.64,.815,.899),
                    smoothstep(18,58,length(_WorldSpaceCameraPos-i.w))*.89);
                return half4(col,opacity*i.uv.a);
            }
            ENDHLSL
        }
    }
}
