Shader "Island/Mist"
{
    SubShader
    {
        Tags { "RenderType"="Transparent" "RenderPipeline"="UniversalPipeline" "Queue"="Transparent+5" }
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
            struct V {float4 p:SV_POSITION;float3 uv:TEXCOORD0;};
            V Vert(float4 p:POSITION,half4 c:COLOR)
            {
                V o;
                o.uv=c.rgb;
                o.p=TransformObjectToHClip(p.xyz);
                return o;
            }
            half N(float2 uv){return SAMPLE_TEXTURE2D(_CloudNoise,sampler_CloudNoise,uv).r;}
            half4 Frag(V i):SV_Target
            {
                float x=i.uv.x-.5, y=i.uv.y;
                float2 flow=float2(x+.9*i.uv.z,y-.62*_IslandTime);
                float drift=N(flow*.56)-.5;
                x+=y*(.12*drift+.041);
                float f=N(flow*float2(1.15,.48)+.041*drift);
                float p=N(flow*float2(2.31,1.17));
                float dust=N(flow*float2(6.63,3.81)+drift*.021);
                float r=length(float2(x*2.25,y*1.07));
                float cloud=(1-smoothstep(.14,.94,r+.69*(.52-f)+.5*(.53-p)+.25*(.5-dust)));
                float fade=1-smoothstep(.32,.50,abs(i.uv.x-.5));
                half alpha=saturate(cloud*(.34+.5*dust+.23*p))*fade*(1-.57*i.uv.z);
                return half4(half3(.77,.881,.96)*(.89+.24*p),alpha);
            }
            ENDHLSL
        }
    }
}
