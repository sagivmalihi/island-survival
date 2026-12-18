Shader "Island/Lagoon"
{
    Properties
    {
        _ChartSpan("Depth map width", Float) = 256
        _Reach0("West stream", Cube) = "grey" {}
        _Reach1("East stream", Cube) = "grey" {}
        _Reach2("Falls", Cube) = "grey" {}
        _MirrorImage("Water mirror", 2D) = "black" {}
        _MirrorAmount("Mirror strength", Range(0,1)) = 1
        _RingTime("Ripple clock", Float) = -1
    }
    SubShader
    {
        // Draw once after the dry land so the desktop variant can read through
        // the surface to submerged paws. Write depth for spray, mist and sparks.
        Tags { "RenderType"="Transparent" "RenderPipeline"="UniversalPipeline" "Queue"="Transparent-200" }
        Pass
        {
            Tags { "LightMode"="UniversalForwardOnly" }
            Cull Back ZWrite On
            HLSLPROGRAM
            #pragma target 3.5
            #pragma vertex Vert
            #pragma fragment Frag
            #pragma multi_compile_local _ RIVER_LIVE
            #pragma multi_compile_local _ RIVER_PANORAMAS
            #pragma multi_compile _ _MAIN_LIGHT_SHADOWS _MAIN_LIGHT_SHADOWS_CASCADE
            #pragma multi_compile_fragment _ _SHADOWS_SOFT _SHADOWS_SOFT_LOW _SHADOWS_SOFT_MEDIUM _SHADOWS_SOFT_HIGH
            #include "Packages/com.unity.render-pipelines.universal/ShaderLibrary/Core.hlsl"
            #include "Packages/com.unity.render-pipelines.universal/ShaderLibrary/Lighting.hlsl"
            #if defined(RIVER_LIVE)
                #include "Packages/com.unity.render-pipelines.universal/ShaderLibrary/DeclareDepthTexture.hlsl"
                #include "Packages/com.unity.render-pipelines.universal/ShaderLibrary/DeclareOpaqueTexture.hlsl"
                TEXTURE2D(_MirrorImage); SAMPLER(sampler_MirrorImage);
            #endif
            #if defined(RIVER_PANORAMAS)
                TEXTURECUBE(_Reach0); SAMPLER(sampler_Reach0);
                TEXTURECUBE(_Reach1); TEXTURECUBE(_Reach2);
            #endif
            TEXTURE2D(_Shallows); SAMPLER(sampler_Shallows);
            TEXTURE2D(_Waves); SAMPLER(sampler_Waves);
            TEXTURE2D(_Pebble); SAMPLER(sampler_Pebble);
            TEXTURE2D(_PebbleN); TEXTURE2D(_Sand);
            float _IslandTime, _IslandRadius;
            CBUFFER_START(UnityPerMaterial)
                float _ChartSpan, _MirrorAmount, _RingTime;
                float4 _Ripples[8];
            CBUFFER_END

            struct V
            {
                float4 p : SV_POSITION;
                float3 w : TEXCOORD0;
                float4 slope : TEXCOORD1;
                float2 current : TEXCOORD2;
            };

            V Vert(float4 positionOS : POSITION)
            {
                V o;
                o.w = TransformObjectToWorld(positionOS.xyz);
                float t = _IslandTime;
                float2 p = o.w.xz;
                float r = length(p);
                float coast = r - _IslandRadius;
                float sea = smoothstep(-.7, 4.9, coast);
                float2 radial = p / max(1, r);
                float2 dirs = float2(.87, .48);
                float3 phase = float3(dot(p, dirs) * 1.81 - 2.57*t,
                    dot(p, float2(-.51,1.21)) + 1.92*t, r * 4.56 + 3.13*t + .22*sin(.8*p.y));
                float3 amp = float3(.071 * sea, .103 * sea, .024 * smoothstep(-1.2,.68,coast) *
                    (1-smoothstep(1,8,coast)));
                float3 gradient = amp * cos(phase);
                float displacement = dot(sin(phase), amp);
                o.w.y += displacement;
                float2 swell = -gradient.x * 1.81 * dirs - gradient.y * float2(-.51, 1.21)
                    - gradient.z * 4.56 * radial;
                o.slope = float4(swell, displacement, sea);
                // Water follows the bend of Forest.StreamZ. Move texture space,
                // so the ripples never stretch at the turn or reverse in place.
                float bend = sin(p.x*.24) * saturate(abs(p.x)/12);
                o.current = float2(p.x, p.y - (1-sea) * 1.83*bend);
                o.p = TransformWorldToHClip(o.w);
                return o;
            }

            half4 Wave(float2 uv) { return SAMPLE_TEXTURE2D(_Waves, sampler_Waves, uv); }

            float Depth(float2 rg)
            {
                return dot(rg, float2(256,1)) * (4.0 / 257.0) - .25;
            }

            // A packet of diminishing concentric waves spreads from each footfall.
            // Both animated normals and small white crests travel out together.
            void Rings(float2 p, inout float2 slope, inout half foam)
            {
                if (_RingTime < 0) return;
                [unroll] for (int j = 0; j < 8; j++)
                {
                    float4 stamp = _Ripples[j];
                    float age = _RingTime - stamp.z;
                    float2 delta = p - stamp.xy;
                    float r2 = dot(delta, delta);
                    if (r2 < 9 && age < 1.47 && stamp.w > 0)
                    {
                        float r = sqrt(max(.0001, r2));
                        float x = r - (.11 + age * (2.12 - .42*age));
                        float e = saturate(1 - age * .69);
                        float energy = stamp.w * e * e;
                        float influence = exp2(-x*x * 28) * energy;
                        slope += delta/r * sin(32*x) * .266 * influence;
                        foam += influence * (smoothstep(.58,1,cos(32*x))*.77 + .12);
                    }
                }
            }

            // Project onto a local volume so reflections slide with the camera
            // around the bridge piers. Beyond its edges approach the sky.
            float3 ProjectReach(float3 p, float3 ray, float3 anchor, float3 a, float3 b)
            {
                float3 start = clamp(p, a+.05, b-.05);
                float3 safe = (step(0,ray)*2-1) * max(abs(ray), .0001);
                float3 stop = max((a-start)/safe, (b-start)/safe);
                float limit = min(min(stop.x, stop.y), stop.z);
                float3 projected = normalize(start + ray*limit - anchor);
                return lerp(projected, ray, smoothstep(0,3,length(p-start)));
            }

            half3 Reflection(float3 world, float2 screen, float3 ray, float2 slope, float dist)
            {
                ray.y = abs(ray.y);
                half3 sky = lerp(half3(.53,.752,.875),half3(.074,.295,.53),saturate(ray.y*1.8));
                half3 result = sky;
                #if defined(RIVER_PANORAMAS)
                    float3 west = ProjectReach(world, ray, float3(-7,-.24,-8.95),
                        float3(-28,-1,-12.55), float3(-1.2,5.73,-5.05));
                    float3 east = ProjectReach(world, ray, float3(7,-.24,-7.05),
                        float3(1.2,-1,-10.95), float3(28,5.73,-3.45));
                    float3 north = ProjectReach(world, ray, float3(3.75,-.24,_IslandRadius + 2.6),
                        float3(-30,-1,_IslandRadius - 1.25), float3(30,13,_IslandRadius + 11));
                    half3 left = SAMPLE_TEXTURECUBE_LOD(_Reach0,sampler_Reach0,west,1).rgb;
                    half3 right = SAMPLE_TEXTURECUBE_LOD(_Reach1,sampler_Reach0,east,1).rgb;
                    half3 falls = SAMPLE_TEXTURECUBE_LOD(_Reach2,sampler_Reach0,north,1).rgb;
                    half band = smoothstep(-10,-1,world.z - _IslandRadius) * (1-smoothstep(12,27,abs(world.x)));
                    result = lerp(left, right, smoothstep(-1.16,1.16,world.x));
                    result = lerp(result, sky, smoothstep(-3,4,length(world.xz) - _IslandRadius));
                    result = lerp(result, falls, band);
                #endif
                #if defined(RIVER_LIVE)
                    float2 coord = float2(screen.x, 1-screen.y);
                    float2 offset = mul((float3x3)UNITY_MATRIX_V, float3(slope.x,0,slope.y)).xz;
                    coord += float2(offset.x,-offset.y)*float2(.29,.51)*lerp(.85,.17,smoothstep(2,26,dist));
                    float2 edges = min(coord, 1-coord);
                    float weight = smoothstep(-.005,.033,min(edges.x,edges.y)) * _MirrorAmount;
                    half3 moving = SAMPLE_TEXTURE2D(_MirrorImage, sampler_MirrorImage, saturate(coord)).rgb;
                    result = lerp(result, moving, weight);
                #endif
                return result;
            }

            half4 Frag(V i) : SV_Target
            {
                float t = _IslandTime;
                float2 p = i.w.xz;
                float2 screen = GetNormalizedScreenSpaceUV(i.p);
                float3 eye = _WorldSpaceCameraPos - i.w;
                float dist = length(eye);
                float3 v = eye/max(.01,dist);
                float sea = i.slope.w;
                half4 chart = SAMPLE_TEXTURE2D(_Shallows, sampler_Shallows, p/_ChartSpan+.5);
                float d = max(.001, Depth(chart.rg) + i.slope.z);
                float2 u = i.current - float2(.163, -.024) * t;
                float2 q = float2(.819*u.x + .574*u.y, -.574*u.x + .819*u.y);
                half4 sw = Wave(u*float2(.144,.227));
                half4 rw = Wave(q*float2(.252,.342) + t*float2(.066,.023));
                half4 fine = Wave(u.yx*.721 + float2(.073,-.054)*t);
                float2 slope = (sw.rg-.5)*.224 + (rw.rg-.5)*.21 + (fine.rg-.5)*.118;
                slope *= lerp(.78,1.14,sea) * lerp(.36,1,smoothstep(.0,.12,d));
                slope += i.slope.xy * .76;
                slope *= lerp(1,.32,smoothstep(16,56,dist));
                half foam = 0;
                Rings(p, slope, foam);

                float3 n = normalize(float3(slope.x,1,slope.y));
                Light sun = GetMainLight(TransformWorldToShadowCoord(i.w));
                half shadow = sun.shadowAttenuation;
                float3 refl = reflect(-v,n);
                float3 refr = refract(-v,n,.751);
                float2 bed = p + (refr.xz/max(.4,-refr.y) + slope*2.51) * min(d,1.1);
                float2 uv = bed * .435;
                half3 pebbles = SAMPLE_TEXTURE2D(_Pebble,sampler_Pebble,uv).rgb;
                half2 bedSlope = SAMPLE_TEXTURE2D(_PebbleN,sampler_Pebble,uv).rg*2-1;
                half3 sand = SAMPLE_TEXTURE2D(_Sand,sampler_Pebble,bed*.216).rgb;
                half rock = lerp(.92,.10,smoothstep(-1.1,1.4,length(p) - _IslandRadius));
                half3 bottom = lerp(sand*half3(2.4,2.55,2.54),pebbles*half3(1.42,1.53,1.65),rock);
                bottom *= .84 + rock*dot(bedSlope,sun.direction.xz)*.68;
                float2 c = bed*.223 + sw.rg*.019;
                half network = Wave(c+t*.009).b * (.44 + .79*Wave(c*1.53-t*.016).b);
                half beam = smoothstep(.065,.56,network)*smoothstep(.04,.19,d);
                bottom *= .91 + beam*2.47*shadow;
                float thick = d / max(.26, v.y*.84+.16);
                #if defined(RIVER_LIVE)
                    // A depth comparison reveals submerged props and legs. Limit
                    // the warp at contacts to avoid sampling a dry foreground.
                    float2 warped = saturate(screen + slope * min(.025,d*.15));
                    float raw = SampleSceneDepth(warped);
                    float3 below = ComputeWorldSpacePosition(warped, raw, UNITY_MATRIX_I_VP);
                    half2 floorChart = SAMPLE_TEXTURE2D(_Shallows,sampler_Shallows,below.xz/_ChartSpan+.5).rg;
                    float gap = i.w.y - below.y;
                    half obj = smoothstep(.018,.052,below.y+.33+Depth(floorChart))
                        * step(.001,gap) * (1-smoothstep(.4,.6,gap)) * (1-smoothstep(.25,.53,d));
                    half3 submerged = SampleSceneColor(warped);
                    bottom = lerp(bottom, submerged, obj);
                    thick = lerp(thick,min(thick, max(.0,gap)*1.45),obj);
                #endif
                half3 loss = exp(-half3(3.78,.99,1.12) * lerp(1.34,1.12,sea) * thick);
                half3 body = lerp(half3(.004,.305,.294), half3(.001,.172,.318),smoothstep(.25,2.25,d));
                body += half3(.008,.123,.12)*sea*(1-smoothstep(.0,2.08,d));
                half3 through = lerp(body,bottom,loss) * lerp(half3(.265,.41,.57),1,shadow);
                half fresnel = lerp(.064h,1.0h,pow(1-saturate(dot(v,n)),3.64));
                half3 reflected = Reflection(i.w, screen, refl, slope, dist);
                half3 color = lerp(through, reflected, fresnel);
                float spec = saturate(dot(refl,sun.direction));
                float sunlight = pow(spec,670)*4.1 + pow(spec,109)*.309;
                color += sunlight*shadow*half3(1,.91,.68);

                // Two irregular wash lines, breaking foam and white pockets
                // building up against rocks, piers and waterfall splash pools.
                half beach = smoothstep(-2.3,.7,length(p) - _IslandRadius);
                float lip = abs(d-.027-.032*sin(t*2.3+sw.a*4));
                half front = (1-smoothstep(.006,.059,lip))*smoothstep(.38,.82,fine.a+rw.a*.32);
                half shore = 1-smoothstep(.003,.07+.133*beach,d);
                half lace = saturate(.21+.81*fine.b+.62*rw.b+.61*sw.b);
                half fizz = smoothstep(.43,.82, sw.a*.58 + fine.a*.52 + rw.b*.63)*lace;
                half spume = smoothstep(.45,.79,chart.b+.31*(fine.a-.5));
                float surf = d+.087*sw.r-.058*sin(3.6*t+1.61*rw.r);
                half wash = (1-smoothstep(.01,.17,abs(surf-.19))) * smoothstep(-1,1,length(p) - _IslandRadius);
                half pockets = smoothstep(.86,1.09,fine.b+rw.a*.43) * smoothstep(.57,.88,sw.a);
                half spray = smoothstep(.32,.78,.64*sw.a+.31*rw.a+.26*fine.b+.29*sw.b);
                half foamLine = smoothstep(.08,.87,chart.a+.38*(rw.a-sw.r));
                foam += (front*.37 + shore*fizz*.91) * lerp(.81,1.43,beach);
                foam += pockets*.25 + wash*(.16+.58*fizz);
                foam += spume*(.1+.62*fizz) + foamLine*(spray+.31);
                color *= 1-.116*chart.b;
                color *= 1-.23*(1-smoothstep(.015,.145,d));
                color = lerp(color,half3(.805,.936,.958)*(.46+.54*shadow),saturate(foam));
                color = lerp(color,half3(.59,.813,.923),smoothstep(30,96,dist));
                return half4(color,1);
            }
            ENDHLSL
        }
    }
}
