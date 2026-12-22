import { ShaderParameters } from '../types';

const VERTEX_SHADER_SRC = `#version 300 es
precision highp float;
in vec2 a_position;
in vec2 a_texCoord;
out vec2 v_texCoord;

void main() {
    gl_Position = vec4(a_position, 0.0, 1.0);
    v_texCoord = a_texCoord;
}
`;

const FRAGMENT_SHADER_SRC = `#version 300 es
precision highp float;

in vec2 v_texCoord;
out vec4 fragColor;

uniform sampler2D u_image;
uniform vec2 u_resolution;

// Master enable & split comparison
uniform int   u_enabled;
uniform int   u_splitEnabled;
uniform float u_splitPosition;
uniform int   u_splitMode; // 0 = vertical wipe, 1 = side-by-side, 2 = loupe
uniform vec2  u_loupeCenter;

// Master & Neural-style (shader-based local enhancement)
uniform float u_intensity;
uniform float u_localTone;
uniform float u_hdrTone;
uniform float u_skinStructure;
uniform float u_skinSmoothness;
uniform float u_skinWarmth;

// Color Grading & Tone Parameters
uniform float u_exposure;
uniform float u_brightness;
uniform float u_contrast;
uniform float u_gamma;
uniform float u_saturation;
uniform float u_vibrance;
uniform float u_hue;
uniform float u_temperature;
uniform float u_tint;
uniform float u_highlights;
uniform float u_shadows;
uniform float u_blacks;
uniform float u_whites;

// Sharpening (CAS Adaptive)
uniform int   u_sharpenEnabled;
uniform float u_sharpenStrength;
uniform float u_sharpenRadius;
uniform float u_sharpenThreshold;
uniform float u_sharpenEdgeSensitivity;

// Clarity
uniform int   u_clarityEnabled;
uniform float u_clarityStrength;
uniform float u_clarityRadius;
uniform float u_clarityThreshold;

// Texture & Detail (section 6)
uniform float u_textureAmount;
uniform float u_dehaze;
uniform float u_midtonePunch;

// 3D LUT
uniform int   u_lutEnabled;
uniform float u_lutStrength;
uniform int   u_lutPreset; // 0=none, 1=teal-orange, 2=golden, 3=bleach, 4=anime, 5=matrix

// HDR Bloom
uniform int   u_bloomEnabled;
uniform float u_bloomIntensity;
uniform float u_bloomThreshold;

// Atmosphere
uniform int   u_vignetteEnabled;
uniform float u_vignetteIntensity;
uniform int   u_debandEnabled;
uniform int   u_grainEnabled;
uniform float u_grainIntensity;

// Depth Stop Visual Enhancement Overlay (Photometric f-stop luminance & HDR zone contours)
uniform int   u_depthStopEnabled;
uniform int   u_depthStopMode; // 0 = false_color stops, 1 = contour_bands, 2 = hdr_headroom
uniform float u_depthStopOpacity;

// Forward function declarations for GLSL ES 3.00
float getLuma(vec3 c);
vec3 rgb2hsv(vec3 c);
vec3 hsv2rgb(vec3 c);
float triDither(vec2 uv);
float skinMask(vec3 c);
vec3 filmicTone(vec3 c);
vec3 sampleSource(vec2 uv);
vec3 applyColorGrading(vec3 c, vec2 uv);
vec3 applyClarity(vec2 uv, vec3 center);
vec3 applyTexture(vec2 uv, vec3 color);
vec3 applySharpening(vec2 uv, vec3 centerColor);
vec3 applyBloom(vec2 uv, vec3 color);
vec3 applyDepthStopOverlay(vec3 color);

const vec3 LumaWeights = vec3(0.2126, 0.7152, 0.0722);

float getLuma(vec3 c) {
    return dot(c, LumaWeights);
}

vec3 rgb2hsv(vec3 c) {
    vec4 K = vec4(0.0, -1.0 / 3.0, 2.0 / 3.0, -1.0);
    vec4 p = mix(vec4(c.bg, K.wz), vec4(c.gb, K.xy), step(c.b, c.g));
    vec4 q = mix(vec4(p.xyw, c.r), vec4(c.r, p.yzx), step(p.x, c.r));
    float d = q.x - min(q.w, q.y);
    float e = 1.0e-10;
    return vec3(abs(q.z + (q.w - q.y) / (6.0 * d + e)), d / (q.x + e), q.x);
}

vec3 hsv2rgb(vec3 c) {
    vec4 K = vec4(1.0, 2.0 / 3.0, 1.0 / 3.0, 3.0);
    vec3 p = abs(fract(c.xxx + K.xyz) * 6.0 - K.www);
    return c.z * mix(K.xxx, clamp(p - K.xxx, 0.0, 1.0), c.y);
}

float triDither(vec2 uv) {
    float d = fract(sin(dot(uv, vec2(12.9898, 78.233))) * 43758.5453);
    float d2 = fract(sin(dot(uv + 0.1, vec2(12.9898, 78.233))) * 43758.5453);
    return (d + d2 - 1.0) / 255.0;
}

// Soft skin-tone mask — mirrors SkinMask in the native HLSL pipeline.
float skinMask(vec3 c) {
    float mx = max(c.r, max(c.g, c.b));
    float mn = min(c.r, min(c.g, c.b));
    float m1 = smoothstep(0.30, 0.45, c.r);
    float m2 = smoothstep(0.02, 0.10, c.r - c.g);
    float m3 = smoothstep(0.00, 0.06, c.g - c.b);
    float m4 = 1.0 - smoothstep(0.35, 0.60, mx - mn);
    float m5 = smoothstep(0.08, 0.20, mx);
    return clamp(m1 * m2 * m3 * m4 * m5, 0.0, 1.0);
}

// Filmic HDR-style tone curve — mirrors FilmicTone in the native HLSL.
vec3 filmicTone(vec3 c) {
    vec3 x = clamp(c, 0.0, 1.0);
    return x * (1.0 + 0.25 * x) / (1.0 + 0.45 * x);
}

vec3 applyColorGrading(vec3 c, vec2 uv) {
    vec3 color = c;

    // 1. Exposure (2^EV)
    if (abs(u_exposure) > 0.001) {
        color *= exp2(u_exposure);
    }

    // 2. Brightness & Contrast (pivot 0.5)
    if (abs(u_brightness) > 0.001) {
        color += u_brightness;
    }
    if (abs(u_contrast) > 0.001) {
        float factor = (u_contrast > 0.0) ? (1.0 + u_contrast * 1.5) : (1.0 + u_contrast * 0.7);
        color = (color - 0.5) * factor + 0.5;
    }

    // 3. Temperature & Tint
    if (abs(u_temperature) > 0.001 || abs(u_tint) > 0.001) {
        vec3 balance = vec3(
            1.0 + u_temperature * 0.18 + u_tint * 0.08,
            1.0 - u_tint * 0.16,
            1.0 - u_temperature * 0.18 + u_tint * 0.08
        );
        color *= balance;
    }

    // 4. Tone Curves: Highlights, Shadows, Blacks, Whites
    float luma = getLuma(color);
    if (abs(u_highlights) > 0.001 || abs(u_shadows) > 0.001 || abs(u_blacks) > 0.001 || abs(u_whites) > 0.001) {
        float hlMask = smoothstep(0.4, 1.0, luma);
        color += color * (u_highlights * 0.4 * hlMask);

        float shMask = 1.0 - smoothstep(0.0, 0.6, luma);
        color += (1.0 - color) * (u_shadows * 0.35 * shMask);

        float whMask = smoothstep(0.7, 1.0, luma);
        color += u_whites * 0.25 * whMask;

        float blMask = 1.0 - smoothstep(0.0, 0.3, luma);
        color += u_blacks * 0.2 * blMask;
    }

    color = max(color, vec3(0.0));

    // 5. Gamma Correction
    if (abs(u_gamma - 1.0) > 0.01) {
        color = pow(max(color, 1e-5), vec3(1.0 / u_gamma));
    }

    // 6. Hue Shift
    if (abs(u_hue) > 0.01) {
        vec3 hsv = rgb2hsv(color);
        hsv.x = fract(hsv.x + (u_hue / 360.0));
        color = hsv2rgb(hsv);
    }

    // 7. Saturation & Vibrance (Skin-tone protection)
    if (abs(u_saturation) > 0.001 || abs(u_vibrance) > 0.001) {
        float curLuma = getLuma(color);
        float satFactor = 1.0 + u_saturation;
        color = mix(vec3(curLuma), color, satFactor);

        if (abs(u_vibrance) > 0.001) {
            float maxChan = max(color.r, max(color.g, color.b));
            float minChan = min(color.r, min(color.g, color.b));
            float sat = (maxChan - minChan) / (maxChan + 1e-5);
            float vibFactor = 1.0 + u_vibrance * (1.0 - sat * 0.7);
            color = mix(vec3(curLuma), color, vibFactor);
        }
    }

    // 7b. Dehaze (section 6)
    if (u_dehaze > 0.001) {
        float dhDark = min(color.r, min(color.g, color.b));
        float dhVeil = clamp(dhDark * u_dehaze * 0.4, 0.0, 1.0);
        color = (color - dhVeil) / max(1.0 - dhVeil, 0.05);
        float dhLuma = getLuma(color);
        color = mix(vec3(dhLuma), color, 1.0 + u_dehaze * 0.15);
    }

    // 7c. Midtone Punch (section 6)
    if (u_midtonePunch > 0.001) {
        vec3 mpBase = clamp(color, 0.0, 1.0);
        vec3 mpCurve = mpBase * mpBase * (3.0 - 2.0 * mpBase);
        color = mix(color, mpCurve, u_midtonePunch * 0.8);
    }

    // 7d. HDR Tone: filmic curve with a soft highlight shoulder.
    if (u_hdrTone > 0.001) {
        color = mix(color, filmicTone(color), u_hdrTone);
    }

    // 7e. Skin Warmth: warm (or cool) only skin-looking pixels.
    if (abs(u_skinWarmth) > 0.001) {
        float skin = skinMask(clamp(color, 0.0, 1.0));
        vec3 warm = color * vec3(1.0 + u_skinWarmth * 0.12, 1.0, 1.0 - u_skinWarmth * 0.10);
        color = mix(color, warm, skin);
    }

    // 8. 3D LUT Simulation (Parametric LUT models)
    if (u_lutEnabled == 1 && u_lutPreset > 0 && u_lutStrength > 0.01) {
        vec3 lutColor = color;
        if (u_lutPreset == 1) { // Cinematic Teal-Orange
            float l = getLuma(color);
            lutColor.r = mix(color.r * 0.9, color.r * 1.15 + 0.04, smoothstep(0.2, 0.8, l));
            lutColor.g = mix(color.g * 1.05, color.g * 0.95, smoothstep(0.2, 0.8, l));
            lutColor.b = mix(color.b * 1.25 + 0.05, color.b * 0.75, smoothstep(0.2, 0.8, l));
        } else if (u_lutPreset == 2) { // Golden Hour
            lutColor *= vec3(1.15, 1.04, 0.85);
            lutColor += vec3(0.04, 0.02, -0.02);
        } else if (u_lutPreset == 3) { // Bleach Bypass
            float l = getLuma(color);
            vec3 highContrast = mix(
                2.0 * color * vec3(l),
                1.0 - 2.0 * (1.0 - color) * (1.0 - l),
                step(vec3(0.5), color)
            );
            lutColor = mix(color, highContrast, 0.65);
        } else if (u_lutPreset == 4) { // Anime Pop
            lutColor = pow(color, vec3(0.92));
            lutColor *= vec3(1.05, 1.08, 1.02);
        } else if (u_lutPreset == 5) { // Matrix Cyan-Green
            lutColor *= vec3(0.85, 1.18, 0.92);
        }
        color = mix(color, lutColor, u_lutStrength);
    }

    // 9. Vignette
    if (u_vignetteEnabled == 1 && u_vignetteIntensity > 0.01) {
        vec2 dist = (uv - 0.5) * vec2(u_resolution.x / u_resolution.y, 1.0);
        float d = length(dist);
        float vig = 1.0 - smoothstep(0.25, 0.8, d * u_vignetteIntensity);
        color *= mix(1.0, vig, u_vignetteIntensity);
    }

    // 10. Deband (Dither)
    if (u_debandEnabled == 1) {
        color += triDither(uv * u_resolution);
    }

    // 11. Grain
    if (u_grainEnabled == 1 && u_grainIntensity > 0.01) {
        float noise = fract(sin(dot(uv * u_resolution, vec2(12.9898, 78.233))) * 43758.5453);
        color += (noise - 0.5) * (u_grainIntensity * 0.08);
    }

    return clamp(color, 0.0, 1.0);
}

// Native Direct Pixel Sampler (Zero-Artifact, 1:1 Precision)
vec3 sampleSource(vec2 uv) {
    return texture(u_image, uv).rgb;
}

// CAS (Contrast Adaptive Sharpening - High Fidelity)
vec3 applySharpening(vec2 uv, vec3 centerColor) {
    if (u_sharpenEnabled == 0 || u_sharpenStrength < 0.01) {
        return centerColor;
    }

    vec2 pixelStep = (1.0 / u_resolution) * u_sharpenRadius;

    vec3 a = sampleSource(uv + vec2(0.0, -pixelStep.y));
    vec3 b = sampleSource(uv + vec2(-pixelStep.x, 0.0));
    vec3 rawCenter = sampleSource(uv);
    vec3 c = sampleSource(uv + vec2(pixelStep.x, 0.0));
    vec3 d = sampleSource(uv + vec2(0.0, pixelStep.y));

    vec3 minColor = min(min(a, b), min(c, min(d, rawCenter)));
    vec3 maxColor = max(max(a, b), max(c, max(d, rawCenter)));
    vec3 contrast = maxColor - minColor;

    float lumaContrast = getLuma(contrast);
    if (lumaContrast < (u_sharpenThreshold * 0.0006)) {
        return centerColor;
    }

    // Adaptive CAS weight with high precision
    vec3 amp = clamp(min(minColor, 2.0 - maxColor) / max(maxColor, vec3(1e-4)), 0.0, 1.0);
    vec3 w = -sqrt(amp) * (u_sharpenStrength * 0.42);
    // The denominator 4*w + 1 reaches exactly zero at ordinary mid-contrast
    // values (w = -0.25), producing infinite/NaN pixels. Floor it away from
    // zero so the result stays finite (the final clamp then bounds it).
    vec3 denom = max(4.0 * w + 1.0, vec3(0.05));
    vec3 sharpDelta = ((a + b + c + d) * w + rawCenter) / denom - rawCenter;

    // Apply sharpening delta directly to color-graded center
    vec3 enhanced = centerColor + sharpDelta * (1.3 + u_sharpenEdgeSensitivity * 0.7);
    return clamp(enhanced, 0.0, 1.0);
}

// Local Micro-Contrast & Clarity (Bilateral High-Pass), plus the
// neural-style local tone and skin controls, which share its local mean.
vec3 applyClarity(vec2 uv, vec3 center) {
    bool clarityOn = u_clarityEnabled == 1 && u_clarityStrength >= 0.01;
    bool neuralOn = u_localTone > 0.01 || u_skinStructure > 0.01 || u_skinSmoothness > 0.01;
    if (!clarityOn && !neuralOn) {
        return center;
    }

    vec2 r = (1.0 / u_resolution) * (u_clarityRadius * 2.4);
    vec3 c_top = sampleSource(uv + vec2(0.0, -r.y));
    vec3 c_bot = sampleSource(uv + vec2(0.0, r.y));
    vec3 c_lft = sampleSource(uv + vec2(-r.x, 0.0));
    vec3 c_rgt = sampleSource(uv + vec2(r.x, 0.0));

    vec3 localMean = (c_top + c_bot + c_lft + c_rgt) * 0.25;
    vec3 rawCenter = sampleSource(uv);
    vec3 highPass = rawCenter - localMean;

    float diffLuma = abs(getLuma(highPass));
    float weight = exp(-diffLuma * 14.0 / (u_clarityThreshold * 0.01 + 0.08));

    vec3 out = center;

    // Local Tone: pull each neighbourhood toward mid-grey (same formula
    // as the native Clarity pass).
    if (u_localTone > 0.01) {
        float localLuma = getLuma(localMean);
        float toneRatio = pow(0.32 / max(localLuma, 0.03), 0.45);
        float toneScale = mix(1.0, clamp(toneRatio, 0.55, 2.2), u_localTone * 0.85);
        out *= toneScale;
    }

    if (clarityOn) {
        out += highPass * (weight * u_clarityStrength * 2.4);
    }

    // Skin & Faces: structure adds the detail term on skin only;
    // smoothness subtracts it (detail suppression in graded space).
    if (u_skinStructure > 0.01 || u_skinSmoothness > 0.01) {
        float skin = skinMask(rawCenter);
        if (u_skinStructure > 0.01) {
            out += highPass * (u_skinStructure * 2.2) * skin;
        }
        if (u_skinSmoothness > 0.01) {
            out -= highPass * (u_skinSmoothness * 0.9) * skin;
        }
    }

    return clamp(out, 0.0, 1.0);
}

// Texture: fine-scale detail boost (or smoothing when negative)
vec3 applyTexture(vec2 uv, vec3 color) {
    if (abs(u_textureAmount) < 0.01) {
        return color;
    }
    vec2 px = 1.0 / u_resolution;
    vec3 fineMean = (sampleSource(uv + vec2(px.x, 0.0)) + sampleSource(uv - vec2(px.x, 0.0))
                   + sampleSource(uv + vec2(0.0, px.y)) + sampleSource(uv - vec2(0.0, px.y))) * 0.25;
    vec3 fine = sampleSource(uv) - fineMean;
    if (u_textureAmount > 0.0) {
        float edgeMask = 1.0 - clamp(getLuma(abs(fine)) * 6.0, 0.0, 1.0);
        return clamp(color + fine * (u_textureAmount * 2.5 * edgeMask), 0.0, 1.0);
    }
    return clamp(color - fine * clamp(-u_textureAmount, 0.0, 1.0), 0.0, 1.0);
}

// HDR Specular Bloom & Radiance Diffusion
vec3 applyBloom(vec2 uv, vec3 color) {
    if (u_bloomEnabled == 0 || u_bloomIntensity < 0.01) {
        return color;
    }

    vec2 bStep = (1.0 / u_resolution) * 3.5;
    vec3 b0 = sampleSource(uv + vec2(-bStep.x, -bStep.y));
    vec3 b1 = sampleSource(uv + vec2( bStep.x, -bStep.y));
    vec3 b2 = sampleSource(uv + vec2(-bStep.x,  bStep.y));
    vec3 b3 = sampleSource(uv + vec2( bStep.x,  bStep.y));

    vec3 blurSample = (b0 + b1 + b2 + b3) * 0.25;
    float luma = getLuma(blurSample);
    float factor = smoothstep(u_bloomThreshold, 1.0, luma);
    vec3 bloom = blurSample * factor * (u_bloomIntensity * 1.8);

    return color + bloom;
}

// Depth Stop Visual Enhancement Overlay (Photometric EV f-stop luminance zones)
vec3 applyDepthStopOverlay(vec3 color) {
    if (u_depthStopEnabled == 0) return color;

    float luma = clamp(dot(color, LumaWeights), 1e-4, 2.5);
    // Convert to photometric EV stops relative to standard 18% key middle gray
    float stop = log2(luma / 0.18);

    vec3 overlayColor = color;

    if (u_depthStopMode == 0) {
        // Industry-standard Photometric False-Color Depth Stops (ARRI / RED standard)
        if (stop < -4.0) {
            overlayColor = vec3(0.42, 0.05, 0.65); // Deep Black Crush (< -4 EV: Purple)
        } else if (stop < -3.0) {
            overlayColor = vec3(0.05, 0.20, 0.85); // Deep Shadow (-3 to -4 EV: Royal Blue)
        } else if (stop < -1.8) {
            overlayColor = vec3(0.05, 0.70, 0.90); // Shadow Detail (-1.8 to -3 EV: Cyan)
        } else if (stop < -0.6) {
            overlayColor = vec3(0.20, 0.58, 0.35); // Dark Midtone (-0.6 to -1.8 EV: Olive/Teal)
        } else if (stop < 0.8) {
            overlayColor = vec3(0.00, 1.00, 0.40); // 18% Key Middle Gray / Skin (-0.6 to +0.8 EV: Green)
        } else if (stop < 1.8) {
            overlayColor = vec3(0.95, 0.88, 0.10); // Light Midtone (+0.8 to +1.8 EV: Yellow)
        } else if (stop < 2.8) {
            overlayColor = vec3(1.00, 0.52, 0.05); // Highlight Headroom (+1.8 to +2.8 EV: Orange)
        } else if (stop < 3.8) {
            overlayColor = vec3(1.00, 0.15, 0.15); // Extreme Bright / Knee (+2.8 to +3.8 EV: Red)
        } else {
            overlayColor = vec3(1.00, 1.00, 1.00); // Specular Highlight Clipping (> +3.8 EV: Pure White)
        }
    } else if (u_depthStopMode == 1) {
        // Dynamic Iso-Stop Contour Bands (Photometric zebra lines along stop boundaries)
        float stopFrac = fract(stop);
        float band = smoothstep(0.0, 0.09, stopFrac) - smoothstep(0.91, 1.0, stopFrac);
        overlayColor = mix(color * 0.35, vec3(0.0, 1.0, 0.4), 1.0 - band);
    } else {
        // HDR Dynamic Headroom & Expansion Heatmap
        float headroom = max(0.0, luma - 0.72) / 0.75;
        vec3 heat = mix(vec3(0.0, 0.4, 0.9), vec3(1.0, 0.2, 0.0), clamp(headroom, 0.0, 1.0));
        overlayColor = mix(color, heat, clamp(headroom * 1.5, 0.0, 1.0));
    }

    return mix(color, overlayColor, u_depthStopOpacity);
}

void main() {
    vec2 uv = v_texCoord;
    vec3 originalColor = texture(u_image, uv).rgb;

    if (u_enabled == 0) {
        fragColor = vec4(originalColor, 1.0);
        return;
    }

    // Handle Split Comparison Modes
    bool showOriginalSide = false;
    bool isDividerLine = false;

    if (u_splitEnabled == 1) {
        if (u_splitMode == 0) {
            // Vertical Wipe: clean split boundary at u_splitPosition without burning duplicate line into framebuffer
            if (uv.x < u_splitPosition) {
                showOriginalSide = true;
            }
        } else if (u_splitMode == 1) {
            // Side-by-side: the full frame is squeezed into each half — original
            // on the left of the boundary, enhanced on the right.
            float boundary = clamp(u_splitPosition, 0.02, 0.98);
            if (abs(v_texCoord.x - boundary) < (1.5 / u_resolution.x)) {
                isDividerLine = true;
            } else if (v_texCoord.x < boundary) {
                uv = vec2(uv.x / boundary, uv.y);
                originalColor = texture(u_image, uv).rgb;
                showOriginalSide = true;
            } else {
                uv = vec2((uv.x - boundary) / (1.0 - boundary), uv.y);
                originalColor = texture(u_image, uv).rgb;
            }
        } else if (u_splitMode == 2) {
            // Magnifying Loupe
            float dist = distance(uv, u_loupeCenter);
            float loupeRadius = 0.18;
            if (abs(dist - loupeRadius) < (2.0 / u_resolution.x)) {
                isDividerLine = true;
            } else if (dist < loupeRadius) {
                // Zoom 2x inside loupe
                uv = u_loupeCenter + (uv - u_loupeCenter) * 0.5;
                originalColor = texture(u_image, uv).rgb;
            } else {
                showOriginalSide = true;
            }
        }
    }

    if (isDividerLine) {
        fragColor = vec4(0.95, 0.95, 0.98, 1.0);
        return;
    }

    if (showOriginalSide) {
        // Raw unmodified input baseline
        fragColor = vec4(originalColor, 1.0);
        return;
    }

    // Pass 1: Native High-Fidelity Input
    vec3 sourceColor = sampleSource(uv);

    // Pass 2: Fused Color & Dynamic Tone Transformation
    vec3 graded = applyColorGrading(sourceColor, uv);

    // Pass 3: Clarity & Micro-contrast
    vec3 clarified = applyTexture(uv, applyClarity(uv, graded));

    // Pass 4: CAS Adaptive Sharpening (High Fidelity Edge Contrast)
    vec3 enhanced = applySharpening(uv, clarified);

    // Pass 5: HDR Specular Bloom
    vec3 bloomed = applyBloom(uv, enhanced);

    // Master Intensity: blend everything back toward the untouched source.
    vec3 blended = mix(originalColor, bloomed, u_intensity);

    // Pass 6: Depth Stop Visual Enhancement Overlay
    vec3 finalOutput = applyDepthStopOverlay(blended);

    fragColor = vec4(finalOutput, 1.0);
}
`;

export class WebGLShaderPipeline {
  private gl: WebGL2RenderingContext | null = null;
  private program: WebGLProgram | null = null;
  private texture: WebGLTexture | null = null;
  private vao: WebGLVertexArrayObject | null = null;
  private vbo: WebGLBuffer | null = null;
  private vertexShader: WebGLShader | null = null;
  private fragmentShader: WebGLShader | null = null;
  private uniforms: Record<string, WebGLUniformLocation | null> = {};
  private lastTexWidth = 0;
  private lastTexHeight = 0;

  public initialize(canvas: HTMLCanvasElement): boolean {
    const gl = canvas.getContext('webgl2', {
      alpha: false,
      depth: false,
      stencil: false,
      antialias: false,
      powerPreference: 'high-performance',
      desynchronized: true // Direct front-buffer rendering: bypasses OS compositor delay for 0-latency video games!
    });

    if (!gl) return false;
    this.gl = gl;

    const vs = this.compileShader(gl.VERTEX_SHADER, VERTEX_SHADER_SRC);
    const fs = this.compileShader(gl.FRAGMENT_SHADER, FRAGMENT_SHADER_SRC);
    if (!vs || !fs) {
      if (vs) gl.deleteShader(vs);
      if (fs) gl.deleteShader(fs);
      return false;
    }
    this.vertexShader = vs;
    this.fragmentShader = fs;

    const program = gl.createProgram();
    if (!program) {
      gl.deleteShader(vs);
      gl.deleteShader(fs);
      this.vertexShader = null;
      this.fragmentShader = null;
      return false;
    }
    gl.attachShader(program, vs);
    gl.attachShader(program, fs);
    gl.linkProgram(program);

    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      console.error(gl.getProgramInfoLog(program));
      gl.deleteProgram(program);
      gl.deleteShader(vs);
      gl.deleteShader(fs);
      this.vertexShader = null;
      this.fragmentShader = null;
      return false;
    }
    this.program = program;

    // Full screen quad geometry
    const positions = new Float32Array([
      -1, -1,  0, 1,
       1, -1,  1, 1,
      -1,  1,  0, 0,
      -1,  1,  0, 0,
       1, -1,  1, 1,
       1,  1,  1, 0,
    ]);

    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    const vbo = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
    gl.bufferData(gl.ARRAY_BUFFER, positions, gl.STATIC_DRAW);
    this.vbo = vbo;

    const posLoc = gl.getAttribLocation(program, 'a_position');
    const texLoc = gl.getAttribLocation(program, 'a_texCoord');

    gl.enableVertexAttribArray(posLoc);
    gl.vertexAttribPointer(posLoc, 2, gl.FLOAT, false, 16, 0);

    gl.enableVertexAttribArray(texLoc);
    gl.vertexAttribPointer(texLoc, 2, gl.FLOAT, false, 16, 8);

    this.vao = vao;

    // Source texture
    this.texture = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, this.texture);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);

    // Cache uniforms
    const uniformNames = [
      'u_image', 'u_resolution',
      'u_intensity', 'u_localTone', 'u_hdrTone',
      'u_skinStructure', 'u_skinSmoothness', 'u_skinWarmth',
      'u_enabled', 'u_splitEnabled', 'u_splitPosition',
      'u_splitMode', 'u_loupeCenter', 'u_exposure', 'u_brightness', 'u_contrast',
      'u_gamma', 'u_saturation', 'u_vibrance', 'u_hue', 'u_temperature', 'u_tint',
      'u_highlights', 'u_shadows', 'u_blacks', 'u_whites', 'u_sharpenEnabled',
      'u_sharpenStrength', 'u_sharpenRadius', 'u_sharpenThreshold',
      'u_sharpenEdgeSensitivity', 'u_clarityEnabled', 'u_clarityStrength',
      'u_clarityRadius', 'u_clarityThreshold', 'u_textureAmount', 'u_dehaze', 'u_midtonePunch', 'u_lutEnabled', 'u_lutStrength',
      'u_lutPreset', 'u_bloomEnabled', 'u_bloomIntensity', 'u_bloomThreshold',
      'u_vignetteEnabled', 'u_vignetteIntensity', 'u_debandEnabled',
      'u_grainEnabled', 'u_grainIntensity',
      'u_depthStopEnabled', 'u_depthStopMode', 'u_depthStopOpacity'
    ];

    gl.useProgram(program);
    for (const name of uniformNames) {
      this.uniforms[name] = gl.getUniformLocation(program, name);
    }

    return true;
  }

  private compileShader(type: number, source: string): WebGLShader | null {
    if (!this.gl) return null;
    const shader = this.gl.createShader(type);
    if (!shader) return null;
    this.gl.shaderSource(shader, source);
    this.gl.compileShader(shader);
    if (!this.gl.getShaderParameter(shader, this.gl.COMPILE_STATUS)) {
      console.error(this.gl.getShaderInfoLog(shader));
      this.gl.deleteShader(shader);
      return null;
    }
    return shader;
  }

  public uploadImage(source: HTMLImageElement | HTMLVideoElement | HTMLCanvasElement): void {
    if (!this.gl || !this.texture) return;
    const gl = this.gl;

    const w =
      source instanceof HTMLVideoElement
        ? source.videoWidth
        : source instanceof HTMLImageElement
          ? source.naturalWidth
          : source.width;
    const h =
      source instanceof HTMLVideoElement
        ? source.videoHeight
        : source instanceof HTMLImageElement
          ? source.naturalHeight
          : source.height;

    // Zero-size sources have no pixels to upload; skip the GL call entirely.
    if (w <= 0 || h <= 0) return;

    gl.bindTexture(gl.TEXTURE_2D, this.texture);

    // Zero-lag texture streaming: subImage update avoids costly GPU memory reallocation
    if (w === this.lastTexWidth && h === this.lastTexHeight) {
      gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE, source);
    } else {
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
      this.lastTexWidth = w;
      this.lastTexHeight = h;
    }
  }

  public render(
    params: ShaderParameters,
    enabled: boolean,
    splitEnabled: boolean,
    splitPosition: number,
    splitMode: number,
    loupeCenter: [number, number],
    width: number,
    height: number
  ): void {
    if (!this.gl || !this.program || !this.vao) return;
    const gl = this.gl;

    gl.viewport(0, 0, width, height);
    gl.useProgram(this.program);

    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.texture);
    gl.uniform1i(this.uniforms['u_image'], 0);

    gl.uniform2f(this.uniforms['u_resolution'], width, height);

    gl.uniform1i(this.uniforms['u_enabled'], enabled ? 1 : 0);
    gl.uniform1i(this.uniforms['u_splitEnabled'], splitEnabled ? 1 : 0);
    gl.uniform1f(this.uniforms['u_splitPosition'], splitPosition);
    gl.uniform1i(this.uniforms['u_splitMode'], splitMode);
    gl.uniform2f(this.uniforms['u_loupeCenter'], loupeCenter[0], loupeCenter[1]);

    // Master & neural-style controls
    gl.uniform1f(this.uniforms['u_intensity'], params.intensity / 100.0);
    gl.uniform1f(this.uniforms['u_localTone'], params.localTone / 100.0);
    gl.uniform1f(this.uniforms['u_hdrTone'], params.hdrTone / 100.0);
    gl.uniform1f(this.uniforms['u_skinStructure'], params.skinStructure / 100.0);
    gl.uniform1f(this.uniforms['u_skinSmoothness'], params.skinSmoothness / 100.0);
    gl.uniform1f(this.uniforms['u_skinWarmth'], params.skinWarmth / 100.0);

    // Color controls
    gl.uniform1f(this.uniforms['u_exposure'], params.exposure);
    gl.uniform1f(this.uniforms['u_brightness'], params.brightness / 100.0);
    gl.uniform1f(this.uniforms['u_contrast'], params.contrast / 100.0);
    gl.uniform1f(this.uniforms['u_gamma'], params.gamma);
    gl.uniform1f(this.uniforms['u_saturation'], params.saturation / 100.0);
    gl.uniform1f(this.uniforms['u_vibrance'], params.vibrance / 100.0);
    gl.uniform1f(this.uniforms['u_hue'], params.hue);
    gl.uniform1f(this.uniforms['u_temperature'], params.temperature / 100.0);
    gl.uniform1f(this.uniforms['u_tint'], params.tint / 100.0);
    gl.uniform1f(this.uniforms['u_highlights'], params.highlights / 100.0);
    gl.uniform1f(this.uniforms['u_shadows'], params.shadows / 100.0);
    gl.uniform1f(this.uniforms['u_blacks'], params.blacks / 100.0);
    gl.uniform1f(this.uniforms['u_whites'], params.whites / 100.0);

    // Sharpening (strength clamped on upload: past ~0.6 the CAS denominator
    // 4*w + 1 can cross zero, so the shader floors it — see applySharpening)
    gl.uniform1i(this.uniforms['u_sharpenEnabled'], params.sharpenEnabled ? 1 : 0);
    gl.uniform1f(this.uniforms['u_sharpenStrength'], Math.max(0, Math.min(0.85, params.sharpenStrength / 100.0)));
    gl.uniform1f(this.uniforms['u_sharpenRadius'], params.sharpenRadius);
    gl.uniform1f(this.uniforms['u_sharpenThreshold'], params.sharpenThreshold);
    gl.uniform1f(this.uniforms['u_sharpenEdgeSensitivity'], params.sharpenEdgeSensitivity / 100.0);

    // Clarity
    gl.uniform1i(this.uniforms['u_clarityEnabled'], params.clarityEnabled ? 1 : 0);
    gl.uniform1f(this.uniforms['u_clarityStrength'], params.clarityStrength / 100.0);
    gl.uniform1f(this.uniforms['u_clarityRadius'], params.clarityRadius);
    gl.uniform1f(this.uniforms['u_clarityThreshold'], params.clarityThreshold);
    gl.uniform1f(this.uniforms['u_textureAmount'], (params.textureStrength ?? 0) / 100.0);
    gl.uniform1f(this.uniforms['u_dehaze'], (params.dehaze ?? 0) / 100.0);
    gl.uniform1f(this.uniforms['u_midtonePunch'], (params.midtonePunch ?? 0) / 100.0);

    // 3D LUT
    let lutPresetCode = 0;
    if (params.activeLutId === 'cinematic_teal') lutPresetCode = 1;
    else if (params.activeLutId === 'golden_hour') lutPresetCode = 2;
    else if (params.activeLutId === 'bleach_bypass') lutPresetCode = 3;
    else if (params.activeLutId === 'anime_pop') lutPresetCode = 4;
    else if (params.activeLutId === 'matrix_green') lutPresetCode = 5;

    gl.uniform1i(this.uniforms['u_lutEnabled'], params.lutEnabled ? 1 : 0);
    gl.uniform1f(this.uniforms['u_lutStrength'], params.lutStrength / 100.0);
    gl.uniform1i(this.uniforms['u_lutPreset'], lutPresetCode);

    // HDR Specular Bloom
    gl.uniform1i(this.uniforms['u_bloomEnabled'], params.bloomEnabled ? 1 : 0);
    gl.uniform1f(this.uniforms['u_bloomIntensity'], params.bloomIntensity / 100.0);
    gl.uniform1f(this.uniforms['u_bloomThreshold'], (params.bloomThreshold ?? 65) / 100.0);

    // Atmosphere
    gl.uniform1i(this.uniforms['u_vignetteEnabled'], params.vignetteEnabled ? 1 : 0);
    gl.uniform1f(this.uniforms['u_vignetteIntensity'], params.vignetteIntensity / 100.0);
    gl.uniform1i(this.uniforms['u_debandEnabled'], params.debandEnabled ? 1 : 0);
    gl.uniform1i(this.uniforms['u_grainEnabled'], params.grainEnabled ? 1 : 0);
    gl.uniform1f(this.uniforms['u_grainIntensity'], params.grainIntensity / 100.0);

    // Depth Stop Visual Enhancement Overlay
    gl.uniform1i(this.uniforms['u_depthStopEnabled'], params.depthStopOverlayEnabled ? 1 : 0);
    let depthModeCode = 0;
    if (params.depthStopMode === 'contour_bands') depthModeCode = 1;
    else if (params.depthStopMode === 'hdr_headroom') depthModeCode = 2;
    gl.uniform1i(this.uniforms['u_depthStopMode'], depthModeCode);
    gl.uniform1f(this.uniforms['u_depthStopOpacity'], (params.depthStopOpacity ?? 75) / 100.0);

    gl.bindVertexArray(this.vao);
    gl.drawArrays(gl.TRIANGLES, 0, 6);
  }

  public destroy(): void {
    const gl = this.gl;
    if (!gl) return;
    if (this.texture) gl.deleteTexture(this.texture);
    if (this.vao) gl.deleteVertexArray(this.vao);
    if (this.vbo) gl.deleteBuffer(this.vbo);
    if (this.vertexShader) gl.deleteShader(this.vertexShader);
    if (this.fragmentShader) gl.deleteShader(this.fragmentShader);
    if (this.program) gl.deleteProgram(this.program);
    this.texture = null;
    this.vao = null;
    this.vbo = null;
    this.vertexShader = null;
    this.fragmentShader = null;
    this.program = null;
    this.uniforms = {};
    this.gl = null;
  }
}
