Shader "Island/Hero"
{
    Properties
    {
        _Flash("Impact", Range(0,1)) = 0
        _Protection("Protected outline", Range(0,1)) = 0
        _DyeCoat("Coat", Vector) = (0,0,0,0)
        _DyeBelly("Markings", Vector) = (0,0,0,0)
        _DyeTrim("Trim", Vector) = (0,0,0,0)
        _DyeEyes("Iris", Vector) = (0,0,0,0)
        _Mark("Pattern color", Vector) = (1,1,1,1)
        _Pattern("Pattern", Float) = 0
        _Offset("Origin", Float) = 0
    }
    SubShader
    {
        Tags { "RenderType"="Opaque" "RenderPipeline"="UniversalPipeline" "Queue"="Geometry" }
        HLSLINCLUDE
        #include "Packages/com.unity.render-pipelines.universal/ShaderLibrary/Core.hlsl"
        #include "Packages/com.unity.render-pipelines.universal/ShaderLibrary/Lighting.hlsl"
        #include "IslandLight.hlsl"
        #include "ReefCaustics.hlsl"
        CBUFFER_START(UnityPerMaterial)
            half4 _DyeCoat, _DyeBelly, _DyeTrim, _DyeEyes, _Mark;
            half _Flash, _Protection, _Pattern, _Offset;
        CBUFFER_END

        struct Attributes
        {
            float4 positionOS : POSITION;
            float3 normalOS : NORMAL;
            half3 color : COLOR;
            float2 uv : TEXCOORD0;
        };
        struct Varyings
        {
            float4 positionCS : SV_POSITION;
            float3 world : TEXCOORD0;
            half3 normal : TEXCOORD1;
            half3 dye : COLOR;
            float4 cloth : TEXCOORD2;
        };

        Varyings Vert(Attributes a)
        {
            Varyings o;
            o.world = TransformObjectToWorld(a.positionOS.xyz);
            o.positionCS = TransformWorldToHClip(o.world);
            o.normal = TransformObjectToWorldNormal(a.normalOS);
            // The GLBs supply linear color and contact shading. All vertices of
            // a triangle use the same U tile, including along each curved seam.
            float region = floor(a.uv.x / 8);
            float kind = floor(a.uv.x) - region * 8;
            half4 dye = region == 1 ? _DyeCoat : region == 2 ? _DyeBelly :
                        region == 3 ? _DyeTrim : region == 4 ? _DyeEyes : half4(0,0,0,0);
            // Retain the baked gradients, deep occlusion and light around the iris.
            half peak = max(a.color.r, max(a.color.g, a.color.b));
            half shade = saturate(pow(saturate(peak), region == 4 ? .84 : .55) * 1.23);
            o.dye = lerp(a.color, dye.rgb * shade, dye.a);
            o.cloth = float4((frac(a.uv.x) - .125) / .75, a.uv.y, kind, region);
            return o;
        }
        ENDHLSL

        Pass
        {
            Name "Costume"
            Tags { "LightMode"="UniversalForwardOnly" }
            HLSLPROGRAM
            #pragma target 3.0
            #pragma vertex Vert
            #pragma fragment Frag
            #pragma multi_compile _ _MAIN_LIGHT_SHADOWS _MAIN_LIGHT_SHADOWS_CASCADE
            #pragma multi_compile_fragment _ _SHADOWS_SOFT _SHADOWS_SOFT_LOW _SHADOWS_SOFT_MEDIUM _SHADOWS_SOFT_HIGH

            // The finish IDs come from docs/native/skin.js. Fade out detail
            // below pixel size as the character moves away from the camera.
            half Grain(float2 uv, float kind)
            {
                float2 pixel = fwidth(uv);
                if (kind == 1)
                {
                    float2 q = uv * float2(31, 16);
                    q.x += frac(floor(q.y) * .5);
                    float2 cell = frac(q) - .5;
                    float edge = cell.y + .16 - 1.31 * cell.x * cell.x;
                    float bevel = smoothstep(-.17, .07, edge) - smoothstep(.05, .29, edge);
                    float coverage = 1 - smoothstep(.07, .37, max(pixel.x * 31, pixel.y * 16));
                    return 1 + (bevel - .22) * .13 * coverage;
                }
                if (kind == 2)
                {
                    float a = TWO_PI * uv.x;
                    float f = a * 78 + 1.86 * sin(a * 19 + uv.y * 36);
                    float nap = sin(f) * sin(uv.y * 31 - a * 3) + .65 * sin(f * 2 + uv.y * 21);
                    return 1 + nap * .072 * (1 - smoothstep(.001, .007, pixel.x));
                }
                if (kind == 3)
                {
                    float thread = sin(uv.x * (83 * TWO_PI)) * sin(uv.y * (15 * TWO_PI));
                    return 1 + thread * .16 * (1 - smoothstep(.001, .007, max(pixel.x, pixel.y * .2)));
                }
                return 1;
            }

            // The local panel coordinates follow the rig. The pattern cannot
            // drift through the face as the character turns, blinks or swims.
            half3 PrintCloth(half3 dye, float2 uv)
            {
                float2 q = uv * float2(13, 6);
                float2 pixel = fwidth(q);
                float coverage = 1 - smoothstep(.35, 1.1, max(pixel.x, pixel.y));
                q.x += _Offset + frac(floor(q.y) * .5);
                float2 cell = frac(q) - .5;
                float2 id = floor(q);
                float seed = frac(52.982 * frac(dot(id, float2(.06711, .00584))));
                float d = length(cell);
                float edge = .038 + .28 * length(pixel);
                half3 ink = _Mark.rgb;
                float shape;
                if (_Pattern == 1)
                {
                    float w = uv.y * 6 + sin(uv.x * TWO_PI * 3 + _Offset) * .33;
                    shape = abs(frac(w) - .5) - .16;
                }
                else if (_Pattern == 2)
                    shape = d - (.18 + seed * .15);
                else if (_Pattern == 4)
                {
                    cell.x = abs(cell.x);
                    float heart = length(cell - float2(.147,.087)) - .176;
                    shape = min(heart, max((cell.x - cell.y) * .707 - .221, cell.y - .075));
                }
                else if (_Pattern == 6)
                    shape = d - .36 + .102 * cos(atan2(cell.y, cell.x + .0001) * 5);
                else if (_Pattern == 7)
                    shape = abs(cell.y - .37 + .76 * cell.x * cell.x) - .043;
                else
                {
                    float angle = atan2(cell.x, cell.y + .0001) * (5 / TWO_PI);
                    float sector = abs(frac(angle + .5) - .5) * (TWO_PI / 5);
                    shape = d * (cos(sector) + 2.06 * sin(sector)) - .36;
                }
                if (_Pattern == 5 || _Pattern == 6)
                {
                    float angle = uv.y * 5 + .43 * sin(TWO_PI * uv.x + _Offset);
                    half3 tone = .5 + .5 * cos(angle + float3(0, 4.18879, 2.0944));
                    if (_Pattern == 5)
                        return (.063 + tone * tone * .93) * (.43 + .66 * max(dye.b,max(dye.r,dye.g)));
                    dye = lerp(half3(.008,.013,.092), half3(.42,.073,.72), tone.b * tone.b);
                    shape += .25 * seed;
                }
                return lerp(dye, ink * (.56 + .44 * max(dye.b, max(dye.r,dye.g))),
                    .91 * coverage * (1 - smoothstep(-edge, edge, shape)));
            }

            half4 Frag(Varyings i) : SV_Target
            {
                float3 delta = _WorldSpaceCameraPos - i.world;
                half3 v = normalize(delta);
                half3 n = normalize(i.normal);
                Light sun = GetMainLight(TransformWorldToShadowCoord(i.world));
                half3 l = sun.direction;
                half shaft = sun.shadowAttenuation;
                float kind = round(i.cloth.z);
                half3 pigment = i.dye;
                if (_Pattern > .5 && round(i.cloth.w) == 1)
                    pigment = PrintCloth(pigment, i.cloth.xy);
                pigment *= Grain(i.cloth.xy, kind);
                half facing = saturate(dot(n, v));
                half sky = saturate(.5 + .5 * n.y);
                half glow = pow(1 - facing, 2.75);
                half light = saturate(.78 * dot(n, l) + .22);
                half3 warm = half3(1, .82, .56);
                half3 ambient = lerp(half3(.32,.208,.22), half3(.48,.65,.915), sky);
                half3 key = normalize(v + half3(-.69, 1.2, .16));
                half bounce = saturate(dot(n, key) * .82 + .18);
                half3 fill = ambient + half3(.59,.51,.385) * bounce * (1 - shaft * light * .67);
                half3 h = SafeNormalize(l + v);
                half shine = saturate(dot(n, h));
                half3 lit = pigment * (fill + warm * 1.38 * shaft * light);
                // The second soft edge follows the camera and keeps both
                // silhouettes legible underneath the darker tree canopy.
                half3 rim = lerp(half3(.22,.47,.73), warm, saturate(dot(n,l) * .85 + .46));
                half3 edge = rim * (.075 + .45 * sky) * glow;
                if (kind == 6)
                {
                    // Layered glass, with a cool sky reflection under the
                    // sculpted white catchlights and a sharper sun highlight.
                    lit = pigment * (1.02 + .33 * bounce + shaft * light * .36)
                        + half3(.049,.081,.14) * smoothstep(.07,.85,n.y) * facing
                        + .19 * edge + warm * pow(shine, 104) * .23 * shaft;
                }
                else if (kind == 5)
                    lit = pigment * 1.18;
                else
                {
                    if (kind == 4)
                    {
                        lit += warm * shaft * (.63 * pow(shine, 69) + .09 * pow(shine, 11));
                        lit += half3(.47,.32,.17) * pow(saturate(dot(n,key)), 61);
                    }
                    else if (kind == 7)
                        lit += half3(.33,.076,.175) * saturate(dot(-n,l)) * shaft;
                    else
                    {
                        half nap = kind == 2 ? .10 : .029;
                        lit += sqrt(pigment) * (nap * glow + .052 * pow(saturate(dot(n,key)),20));
                        lit += warm * .095 * pow(shine, 37) * shaft;
                    }
                    lit += edge;
                    // Roll off the brightest sunlit colors together so the
                    // horns, muzzle and fur keep their hue in a clearing.
                    half peak = max(lit.r, max(lit.g, lit.b));
                    half over = max(peak - .78h, 0);
                    lit *= (peak - over + over / (1 + 3.7h * over)) / max(peak, .001h);
                }
                // A pulse follows the silhouette during the safe time after
                // spawning. Preserve the colour of the face and the wing markings.
                half shimmer = saturate(.048 + glow * .92 + .126 * (1-facing));
                lit += _Protection * shimmer * half3(1,.816,.306);
                lit = lerp(lit, half3(1,.914,.69), _Flash);
                if (_IslandWorld == 1)
                {
                    half beams = ReefCaustic(i.world);
                    lit *= half3(.87,.98,1.08) + beams * shaft * light * half3(.32,.61,.67);
                }
                return half4(IslandFog(lit, i.world),1);
            }
            ENDHLSL
        }
        Pass
        {
            Name "ShadowCaster"
            Tags { "LightMode"="ShadowCaster" }
            ColorMask 0
            HLSLPROGRAM
            #pragma vertex Shadow
            #pragma fragment ShadowColor
            float3 _LightDirection;
            float4 Shadow(Attributes a) : SV_POSITION
            {
                float3 p = TransformObjectToWorld(a.positionOS.xyz);
                float3 n = TransformObjectToWorldNormal(a.normalOS);
                return ApplyShadowClamping(TransformWorldToHClip(ApplyShadowBias(p,n,_LightDirection)));
            }
            half4 ShadowColor() : SV_Target { return 0; }
            ENDHLSL
        }
    }
}
