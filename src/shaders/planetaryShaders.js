// Polished Procedural Planetary, Ring, Moon, & Asteroid PBR Shaders (Ported & Refined from Big Bang)

const PLANET_NOISE_GLSL = /* glsl */ `
  vec3 mod289(vec3 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
  vec4 mod289(vec4 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
  vec4 permute(vec4 x) { return mod289(((x * 34.0) + 1.0) * x); }
  vec4 taylorInvSqrt(vec4 r) { return 1.79284291400159 - 0.85373472095314 * r; }

  float snoise(vec3 v) {
    const vec2 C = vec2(1.0 / 6.0, 1.0 / 3.0);
    const vec4 D = vec4(0.0, 0.5, 1.0, 2.0);
    vec3 i  = floor(v + dot(v, C.yyy));
    vec3 x0 = v - i + dot(i, C.xxx);
    vec3 g = step(x0.yzx, x0.xyz);
    vec3 l = 1.0 - g;
    vec3 i1 = min(g.xyz, l.zxy);
    vec3 i2 = max(g.xyz, l.zxy);
    vec3 x1 = x0 - i1 + C.xxx;
    vec3 x2 = x0 - i2 + C.yyy;
    vec3 x3 = x0 - D.yyy;
    i = mod289(i);
    vec4 p = permute(permute(permute(
              i.z + vec4(0.0, i1.z, i2.z, 1.0))
            + i.y + vec4(0.0, i1.y, i2.y, 1.0))
            + i.x + vec4(0.0, i1.x, i2.x, 1.0));
    float n_ = 0.142857142857;
    vec3 ns = n_ * D.wyz - D.xzx;
    vec4 j = p - 49.0 * floor(p * ns.z * ns.z);
    vec4 x_ = floor(j * ns.z);
    vec4 y_ = floor(j - 7.0 * x_);
    vec4 x = x_ * ns.x + ns.yyyy;
    vec4 y = y_ * ns.x + ns.yyyy;
    vec4 h = 1.0 - abs(x) - abs(y);
    vec4 b0 = vec4(x.xy, y.xy);
    vec4 b1 = vec4(x.zw, y.zw);
    vec4 s0 = floor(b0) * 2.0 + 1.0;
    vec4 s1 = floor(b1) * 2.0 + 1.0;
    vec4 sh = -step(h, vec4(0.0));
    vec4 a0 = b0.xzyw + s0.xzyw * sh.xxyy;
    vec4 a1 = b1.xzyw + s1.xzyw * sh.zzww;
    vec3 p0 = vec3(a0.xy, h.x);
    vec3 p1 = vec3(a0.zw, h.y);
    vec3 p2 = vec3(a1.xy, h.z);
    vec3 p3 = vec3(a1.zw, h.w);
    vec4 norm = taylorInvSqrt(vec4(dot(p0,p0), dot(p1,p1), dot(p2,p2), dot(p3,p3)));
    p0 *= norm.x; p1 *= norm.y; p2 *= norm.z; p3 *= norm.w;
    vec4 m = max(0.6 - vec4(dot(x0,x0), dot(x1,x1), dot(x2,x2), dot(x3,x3)), 0.0);
    m = m * m;
    return 42.0 * dot(m * m, vec4(dot(p0,x0), dot(p1,x1), dot(p2,x2), dot(p3,x3)));
  }

  float fbm5(vec3 p) {
    float val = 0.0;
    float amp = 0.5;
    float freq = 1.0;
    for (int i = 0; i < 5; i++) {
      val += amp * snoise(p * freq);
      freq *= 2.07;
      amp *= 0.5;
    }
    return val;
  }

  vec3 hash33(vec3 p) {
    p = fract(p * vec3(443.8975, 397.2973, 491.1871));
    p += dot(p.zxy, p.yxz + 19.27);
    return fract(vec3(p.x * p.y, p.y * p.z, p.z * p.x));
  }

  float orenNayarDiffuse(vec3 L, vec3 V, vec3 N, float roughness) {
    float ndl = max(dot(N, L), 0.0);
    float ndv = max(dot(N, V), 0.0);
    float s2 = roughness * roughness;
    float A = 1.0 - 0.5 * (s2 / (s2 + 0.33));
    float B = 0.45 * (s2 / (s2 + 0.09));
    float cosThetaI = clamp(ndl, 0.0, 1.0);
    float cosThetaR = clamp(ndv, 0.0, 1.0);
    float sinThetaI = sqrt(max(0.0, 1.0 - cosThetaI * cosThetaI));
    float sinThetaR = sqrt(max(0.0, 1.0 - cosThetaR * cosThetaR));
    vec3 lProj = L - N * cosThetaI;
    vec3 vProj = V - N * cosThetaR;
    float cosPhiDiff = max(0.0, dot(normalize(lProj + vec3(1e-5)), normalize(vProj + vec3(1e-5))));
    float sinAlpha = max(sinThetaI, sinThetaR);
    float tanBeta = min(sinThetaI, sinThetaR) / max(max(cosThetaI, cosThetaR), 0.08);
    return ndl * (A + B * cosPhiDiff * sinAlpha * tanBeta);
  }

  float cratersLayer(vec3 p, float scale) {
    vec3 sp = p * scale;
    vec3 ip = floor(sp);
    vec3 fp = fract(sp);
    float best = 0.0;
    for (int z = -1; z <= 1; z++) {
      for (int y = -1; y <= 1; y++) {
        for (int x = -1; x <= 1; x++) {
          vec3 cell = ip + vec3(float(x), float(y), float(z));
          vec3 rnd = hash33(cell);
          if (rnd.x > 0.42) {
            vec3 center = vec3(float(x), float(y), float(z)) + 0.18 + 0.64 * rnd;
            float dist = length(fp - center);
            float rad = 0.20 + 0.24 * rnd.y;
            if (dist < rad * 1.45) {
              float t = dist / rad;
              float bowl = (t < 1.0) ? -(1.0 - t * t) * 0.68 : 0.0;
              float rim = exp(-pow((t - 1.0) * 5.2, 2.0)) * 0.42;
              float peak = exp(-pow(t * 7.5, 2.0)) * 0.16 * step(0.65, rnd.z);
              float val = bowl + rim + peak;
              best = (abs(val) > abs(best)) ? val : best;
            }
          }
        }
      }
    }
    return best;
  }

  float rockyHeight(vec3 p, float craterStrength) {
    float maria = fbm5(p * 2.4);
    float rough = fbm5(p * 13.0) * 0.16;
    float c1 = cratersLayer(p, 3.6);
    float c2 = cratersLayer(p + vec3(3.1, -1.7, 2.4), 8.2) * 0.62;
    float c3 = cratersLayer(p - vec3(1.9, 2.6, -1.3), 17.5) * 0.34;
    return maria * 0.24 + rough + (c1 + c2 + c3) * craterStrength;
  }

  float saturnRingOpticalDepth(float r, float R) {
    float rMin = 1.235 * R;
    float rMax = 2.30 * R;
    if (r < rMin || r > rMax) return 0.0;
    float ratio = r / R;
    float ringlets = 0.78 + 0.14 * sin(ratio * 190.0) + 0.08 * cos(ratio * 84.0);
    if (ratio < 1.525) {
      return (0.24 + 0.07 * sin(ratio * 140.0)) * smoothstep(1.235, 1.275, ratio);
    } else if (ratio < 1.950) {
      return 0.90 * ringlets * smoothstep(1.515, 1.545, ratio);
    } else if (ratio < 2.025) {
      return 0.03;
    } else if (ratio < 2.275) {
      float encke = 1.0 - exp(-pow((ratio - 2.21) * 140.0, 2.0)) * 0.88;
      float keeler = 1.0 - exp(-pow((ratio - 2.265) * 260.0, 2.0)) * 0.92;
      return 0.68 * ringlets * encke * keeler * (1.0 - smoothstep(2.268, 2.278, ratio));
    } else if (ratio > 2.285 && ratio < 2.299) {
      return 0.44;
    }
    return 0.0;
  }
`;

export const planetBaseVertexShader = /* glsl */ `
  varying vec3 vUnitPos;
  varying vec3 vLocalPos;
  varying vec3 vWorldNormal;
  varying vec3 vWorldPos;
  varying vec3 vViewDir;
  varying vec3 vLocalSunDir;
  uniform vec3 uSunPos;
  void main() {
    vUnitPos = normalize(position);
    vLocalPos = position;
    vWorldNormal = normalize((modelMatrix * vec4(normal, 0.0)).xyz);
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldPos = wp.xyz;
    vViewDir = normalize(cameraPosition - wp.xyz);
    vec3 L = normalize(uSunPos - wp.xyz);
    vLocalSunDir = normalize(vec3(
      dot(normalize(modelMatrix[0].xyz), L),
      dot(normalize(modelMatrix[1].xyz), L),
      dot(normalize(modelMatrix[2].xyz), L)
    ));
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

export const rockyCraterFragmentShader = /* glsl */ `
  varying vec3 vUnitPos;
  varying vec3 vWorldNormal;
  varying vec3 vWorldPos;
  varying vec3 vViewDir;
  uniform float uTime;
  uniform float uSolarOpacity;
  uniform float uExposure;
  uniform vec3 uSunPos;
  uniform vec3 uBaseColor;
  uniform vec3 uMariaColor;
  uniform vec3 uHighlightColor;
  uniform float uCraterStrength;
  uniform float uMoonType;
  ${PLANET_NOISE_GLSL}

  void main() {
    vec3 L = normalize(uSunPos - vWorldPos);
    vec3 V = normalize(vViewDir);

    if (uMoonType > 3.5) {
      float lat = vUnitPos.y;
      float lon = atan(vUnitPos.z, vUnitPos.x);
      float haze = fbm5(vec3(cos(lon + uTime * 0.03) * 2.5, lat * 7.5, sin(lon + uTime * 0.03) * 2.5));
      vec3 col = mix(vec3(0.72, 0.42, 0.13), vec3(0.92, 0.68, 0.27), smoothstep(-0.35, 0.45, haze + lat * 0.15));
      vec3 N = normalize(vWorldNormal);
      float ndotl = dot(N, L);
      float lit = smoothstep(-0.08, 0.14, ndotl);
      float fresnel = pow(1.0 - max(dot(N, V), 0.0), 2.8);
      vec3 finalCol = col * (max(ndotl, 0.0) * lit * 0.92 + 0.02) + vec3(0.95, 0.62, 0.22) * fresnel * lit * 0.45;
      gl_FragColor = vec4(finalCol * uExposure, uSolarOpacity);
      return;
    }

    vec3 upAxis = abs(vUnitPos.y) < 0.9 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0);
    vec3 t1 = normalize(cross(upAxis, vUnitPos));
    vec3 t2 = normalize(cross(vUnitPos, t1));
    float eps = 0.011;
    float h0 = rockyHeight(vUnitPos, uCraterStrength);
    float hx = rockyHeight(normalize(vUnitPos + t1 * eps), uCraterStrength);
    float hz = rockyHeight(normalize(vUnitPos + t2 * eps), uCraterStrength);
    float gx = (hx - h0) / eps;
    float gz = (hz - h0) / eps;

    vec3 worldT1 = normalize(cross(upAxis, vWorldNormal));
    vec3 worldT2 = normalize(cross(vWorldNormal, worldT1));
    vec3 N = normalize(vWorldNormal - (worldT1 * gx + worldT2 * gz) * 0.082);

    float ndotl = dot(N, L);
    float penumbra = smoothstep(-0.06, 0.10, ndotl);
    float diffuse = orenNayarDiffuse(L, V, N, 0.85) * penumbra;

    vec3 col = mix(uMariaColor, uBaseColor, smoothstep(-0.18, 0.26, fbm5(vUnitPos * 2.4)));
    float fine = fbm5(vUnitPos * 20.0);
    float rimHighlight = smoothstep(0.08, 0.44, h0);
    float ejectaRays = smoothstep(0.62, 0.92, snoise(vUnitPos * 16.0)) * smoothstep(0.14, 0.38, cratersLayer(vUnitPos, 3.6));
    col = mix(col, uHighlightColor, clamp(rimHighlight * uCraterStrength * 0.82 + ejectaRays * 0.58, 0.0, 1.0));
    col *= (0.85 + 0.16 * fine);

    vec3 emissive = vec3(0.0);
    if (uMoonType > 0.5 && uMoonType < 1.5) {
      float sulfur = fbm5(vUnitPos * 3.8 + vec3(1.7));
      float caldera = smoothstep(0.58, 0.78, snoise(vUnitPos * 8.5));
      col = mix(vec3(0.92, 0.80, 0.24), vec3(0.82, 0.40, 0.10), smoothstep(-0.2, 0.45, sulfur));
      col = mix(col, vec3(0.10, 0.06, 0.04), caldera * 0.90);
      float lavaGlow = smoothstep(0.73, 0.86, snoise(vUnitPos * 8.5)) * (0.65 + 0.35 * sin(uTime * 1.8 + vUnitPos.x * 8.0));
      emissive = vec3(1.0, 0.36, 0.05) * lavaGlow * 0.95;
    } else if (uMoonType > 1.5 && uMoonType < 2.5) {
      float lineae1 = 1.0 - smoothstep(0.0, 0.042, abs(snoise(vUnitPos * 6.5 + vec3(fbm5(vUnitPos * 3.0) * 0.45))));
      float lineae2 = 1.0 - smoothstep(0.0, 0.030, abs(snoise(vUnitPos * 12.0 + vec3(2.1, -1.3, 0.8))));
      float cracks = clamp(lineae1 * 0.85 + lineae2 * 0.65, 0.0, 1.0);
      col = mix(vec3(0.88, 0.91, 0.94), vec3(0.60, 0.31, 0.18), cracks * 0.80);
    } else if (uMoonType > 2.5 && uMoonType < 3.5) {
      float southMask = smoothstep(-0.48, -0.82, vUnitPos.y);
      float stripes = 1.0 - smoothstep(0.0, 0.08, abs(sin((vUnitPos.x + vUnitPos.z * 0.6) * 28.0 + fine * 1.4)));
      col = mix(vec3(0.90, 0.94, 0.98), vec3(0.42, 0.82, 0.95), southMask * stripes * 0.72);
    }

    vec3 finalCol = (col * (diffuse * 0.96 + 0.012) + emissive) * uExposure;
    gl_FragColor = vec4(finalCol, uSolarOpacity);
  }
`;

export const venusFragmentShader = /* glsl */ `
  varying vec3 vUnitPos;
  varying vec3 vWorldNormal;
  varying vec3 vWorldPos;
  varying vec3 vViewDir;
  uniform float uTime;
  uniform float uSolarOpacity;
  uniform float uExposure;
  uniform vec3 uSunPos;
  ${PLANET_NOISE_GLSL}

  void main() {
    float lat = vUnitPos.y;
    float lon = atan(vUnitPos.z, vUnitPos.x);
    float superSpin = uTime * 0.22;
    float chevron = abs(lat) * 3.2;
    vec3 flowPos = vec3(cos(lon - superSpin + chevron) * 2.5, lat * 5.8, sin(lon - superSpin + chevron) * 2.5);
    float clouds = fbm5(flowPos);
    float uvChevron = fbm5(flowPos * 2.2 + vec3(clouds * 1.35, 0.4, -clouds * 0.95));

    vec3 colCream = vec3(0.922, 0.847, 0.682);
    vec3 colButter = vec3(0.812, 0.655, 0.400);
    vec3 colOchre = vec3(0.639, 0.482, 0.259);

    vec3 col = mix(colOchre, colButter, smoothstep(-0.35, 0.35, clouds));
    col = mix(col, colCream, smoothstep(0.12, 0.68, clouds - uvChevron * 0.35));

    vec3 N = normalize(vWorldNormal);
    vec3 L = normalize(uSunPos - vWorldPos);
    vec3 V = normalize(vViewDir);
    float rawNdl = dot(N, L);
    float lit = smoothstep(-0.14, 0.14, rawNdl);
    float ndl = max(rawNdl, 0.0);
    float fresnel = pow(1.0 - max(dot(N, V), 0.0), 2.8);

    vec3 finalCol = (col * ((ndl * 0.88 + 0.12 * lit) * lit + 0.015) + vec3(0.95, 0.82, 0.56) * fresnel * lit * 0.34) * uExposure;
    gl_FragColor = vec4(finalCol, uSolarOpacity);
  }
`;

export const earthFragmentShader = /* glsl */ `
  varying vec3 vUnitPos;
  varying vec3 vWorldNormal;
  varying vec3 vWorldPos;
  varying vec3 vViewDir;
  varying vec3 vLocalSunDir;
  uniform float uTime;
  uniform float uOrbitAngle;
  uniform float uSolarOpacity;
  uniform float uExposure;
  uniform vec3 uSunPos;
  ${PLANET_NOISE_GLSL}

  float earthElevation(vec3 p) {
    vec3 warp = vec3(
      fbm5(p * 1.45 + vec3(1.2, 0.4, -0.8)),
      fbm5(p * 1.45 + vec3(-2.1, 1.7, 0.6)),
      fbm5(p * 1.45 + vec3(0.5, -1.9, 2.3))
    );
    float cont = fbm5(p * 2.15 + warp * 0.42 + vec3(1.2, 0.4, -0.8));
    float detail = fbm5(p * 9.5 + vec3(4.1, -2.3, 1.5));
    float cordillera = pow(1.0 - abs(snoise(p * 6.2 + warp * 0.6)), 3.0) * smoothstep(0.02, 0.35, cont);
    return cont + detail * 0.22 + cordillera * 0.28;
  }

  float sampleClouds(vec3 p, float t) {
    float lat = p.y;
    float lon = atan(p.z, p.x);
    float coriolis = sign(lat) * 0.68;
    vec3 swirlPos = p * 3.8 + vec3(t * 0.045, 0.0, t * 0.02);
    float warp = fbm5(swirlPos);
    vec3 stormPos = vec3(
      cos(lon - t * 0.06 + warp * coriolis) * 3.3,
      lat * 5.6 + warp * 0.52,
      sin(lon - t * 0.06 + warp * coriolis) * 3.3
    );
    float fronts = fbm5(stormPos * 1.5);
    float detail = fbm5(stormPos * 3.4 - vec3(t * 0.04, 0.0, 0.0));
    float itcz = exp(-pow(lat * 4.5, 2.0)) * 0.22;
    return smoothstep(0.05, 0.48, fronts * 0.68 + detail * 0.36 + itcz) * 0.94;
  }

  float ggxSpecular(vec3 N, vec3 V, vec3 L, float roughness) {
    vec3 H = normalize(L + V);
    float ndh = max(dot(N, H), 0.0);
    float ndl = max(dot(N, L), 0.0);
    float ndv = max(dot(N, V), 0.0);
    float a = roughness * roughness;
    float a2 = a * a;
    float denom = ndh * ndh * (a2 - 1.0) + 1.0;
    float D = a2 / max(3.14159 * denom * denom, 0.0001);
    float k = (roughness + 1.0) * (roughness + 1.0) / 8.0;
    float G = (ndv / (ndv * (1.0 - k) + k)) * (ndl / (ndl * (1.0 - k) + k));
    return (D * G) / max(4.0 * ndv * ndl, 0.001);
  }

  void main() {
    float elevation = earthElevation(vUnitPos);
    float detail = fbm5(vUnitPos * 16.0 + vec3(4.1, -2.3, 1.5));
    float ridge = abs(snoise(vUnitPos * 18.0));

    float lat = abs(vUnitPos.y);
    float signedLat = vUnitPos.y;
    float seaLevel = 0.035;
    bool isLand = elevation > seaLevel;

    vec3 upAxis = abs(vUnitPos.y) < 0.9 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0);
    vec3 t1 = normalize(cross(upAxis, vUnitPos));
    vec3 t2 = normalize(cross(vUnitPos, t1));
    float eps = 0.008;
    float gx = (earthElevation(normalize(vUnitPos + t1 * eps)) - earthElevation(normalize(vUnitPos - t1 * eps))) / (2.0 * eps);
    float gz = (earthElevation(normalize(vUnitPos + t2 * eps)) - earthElevation(normalize(vUnitPos - t2 * eps))) / (2.0 * eps);

    vec3 worldT1 = normalize(cross(upAxis, vWorldNormal));
    vec3 worldT2 = normalize(cross(vWorldNormal, worldT1));
    float reliefAmp = isLand ? 0.045 : 0.002;
    vec3 bumpN = normalize(vWorldNormal - (worldT1 * gx + worldT2 * gz) * reliefAmp);

    float depth = clamp((seaLevel - elevation) * 4.2, 0.0, 1.0);
    vec3 oceanCol = mix(vec3(0.06, 0.50, 0.66), vec3(0.024, 0.102, 0.212), smoothstep(0.0, 0.35, depth));

    float season = sin(uOrbitAngle);
    float moisture = fbm5(vUnitPos * 4.2 + vec3(-3.0, 2.0, 1.0));
    float desertBelt = exp(-pow((lat - 0.36) * 4.2, 2.0));
    float aridity = clamp(moisture + desertBelt * 0.36, -0.5, 1.0);
    float greenBoost = clamp(0.55 + 0.45 * season * sign(signedLat), 0.15, 1.0);

    vec3 rainforest = vec3(0.05, 0.31, 0.12);
    vec3 temperate = mix(vec3(0.16, 0.28, 0.13), vec3(0.08, 0.38, 0.15), greenBoost);
    vec3 desert = vec3(0.72, 0.56, 0.33);
    vec3 mountain = vec3(0.42, 0.39, 0.36);
    vec3 snowPeak = vec3(0.88, 0.91, 0.96);

    vec3 veg = mix(rainforest, temperate, smoothstep(0.12, 0.55, lat));
    vec3 landCol = mix(veg, desert, smoothstep(0.10, 0.48, aridity));
    landCol = mix(landCol, mountain, smoothstep(0.32, 0.58, elevation));
    landCol = mix(landCol, snowPeak, smoothstep(0.56, 0.80, elevation + (1.0 - ridge) * 0.10));

    float northWinterSnow = smoothstep(0.48 + 0.18 * season, 0.72 + 0.14 * season, signedLat + detail * 0.08);
    if (isLand) {
      landCol = mix(landCol, snowPeak, northWinterSnow * 0.85);
    }

    vec3 surface = isLand ? landCol : oceanCol;
    float iceMask = smoothstep(0.91, 0.96, lat + detail * 0.03);
    surface = mix(surface, vec3(0.88, 0.92, 0.97), iceMask);

    float cloudAlphaHere = sampleClouds(vUnitPos, uTime);
    float shadowSample = sampleClouds(normalize(vUnitPos + vLocalSunDir * 0.014), uTime);
    float cloudShadow = 1.0 - shadowSample * 0.42;

    vec3 L = normalize(uSunPos - vWorldPos);
    vec3 V = normalize(vViewDir);
    float rawNdl = dot(bumpN, L);
    float penumbra = smoothstep(-0.06, 0.10, rawNdl);
    float diffuse = max(rawNdl, 0.0) * penumbra * cloudShadow;

    float oceanMask = isLand ? 0.0 : (1.0 - iceMask);
    float spec = ggxSpecular(bumpN, V, L, 0.18) * oceanMask * (1.0 - cloudAlphaHere) * max(rawNdl, 0.0) * 0.28;

    float nightMask = smoothstep(0.06, -0.22, rawNdl);
    float cityNoise = smoothstep(0.42, 0.68, snoise(vUnitPos * 28.0 + vec3(2.4))) * smoothstep(0.24, 0.55, snoise(vUnitPos * 9.0));
    float temperateMask = 1.0 - smoothstep(0.68, 0.84, lat);
    float cityMask = isLand ? temperateMask * (1.0 - iceMask) * (1.0 - smoothstep(0.32, 0.50, elevation)) * cityNoise : 0.0;
    vec3 cityLights = vec3(1.0, 0.74, 0.34) * cityMask * nightMask * (1.0 - cloudAlphaHere * 0.72) * 0.92;

    vec3 finalCol = surface * (diffuse + 0.012) + vec3(1.0, 0.95, 0.85) * spec + cityLights;

    float ndv = max(dot(bumpN, V), 0.0);
    float fresnel = pow(1.0 - ndv, 3.6);
    float twilight = exp(-pow(rawNdl * 4.5, 2.0));
    vec3 rayleighOzone = mix(vec3(0.22, 0.58, 1.0), vec3(1.0, 0.43, 0.22), twilight * 0.68);
    finalCol += rayleighOzone * fresnel * smoothstep(-0.20, 0.25, rawNdl) * 0.45;

    gl_FragColor = vec4(finalCol * uExposure, uSolarOpacity);
  }
`;

export const earthCloudsFragmentShader = /* glsl */ `
  varying vec3 vUnitPos;
  varying vec3 vWorldNormal;
  varying vec3 vWorldPos;
  uniform float uTime;
  uniform float uSolarOpacity;
  uniform float uExposure;
  uniform vec3 uSunPos;
  ${PLANET_NOISE_GLSL}

  void main() {
    float lat = vUnitPos.y;
    float lon = atan(vUnitPos.z, vUnitPos.x);
    float coriolis = sign(lat) * 0.68;
    vec3 swirlPos = vUnitPos * 3.8 + vec3(uTime * 0.045, 0.0, uTime * 0.02);
    float warp = fbm5(swirlPos);
    vec3 stormPos = vec3(
      cos(lon - uTime * 0.06 + warp * coriolis) * 3.3,
      lat * 5.6 + warp * 0.52,
      sin(lon - uTime * 0.06 + warp * coriolis) * 3.3
    );
    float fronts = fbm5(stormPos * 1.5);
    float detail = fbm5(stormPos * 3.4 - vec3(uTime * 0.04, 0.0, 0.0));
    float itcz = exp(-pow(lat * 4.5, 2.0)) * 0.22;
    float clouds = smoothstep(0.05, 0.48, fronts * 0.68 + detail * 0.36 + itcz);
    if (clouds <= 0.02) discard;

    vec3 N = normalize(vWorldNormal);
    vec3 L = normalize(uSunPos - vWorldPos);
    float rawNdl = dot(N, L);
    float lit = smoothstep(-0.10, 0.14, rawNdl);
    float twilight = exp(-pow(rawNdl * 5.0, 2.0));
    vec3 cloudCol = mix(vec3(0.96, 0.98, 1.0), vec3(1.0, 0.68, 0.45), twilight * 0.45);
    gl_FragColor = vec4(cloudCol * (max(rawNdl, 0.0) * lit * 0.94 + 0.025) * uExposure, clouds * 0.90 * uSolarOpacity);
  }
`;

export const marsFragmentShader = /* glsl */ `
  varying vec3 vUnitPos;
  varying vec3 vWorldNormal;
  varying vec3 vWorldPos;
  varying vec3 vViewDir;
  uniform float uTime;
  uniform float uOrbitAngle;
  uniform float uSolarOpacity;
  uniform float uExposure;
  uniform vec3 uSunPos;
  ${PLANET_NOISE_GLSL}

  float shieldVolcano(vec3 p, vec3 center, float radiusScale, float heightAmp, float calderaScale) {
    float d = length(p - normalize(center)) * radiusScale;
    float cone = exp(-d * d * 0.9) * heightAmp;
    float caldera = exp(-pow(d * calderaScale, 2.0)) * heightAmp * 0.42;
    return cone - caldera;
  }

  float marsHeight(vec3 p) {
    float southHighland = smoothstep(0.28, -0.22, p.y + fbm5(p * 2.1) * 0.14);
    float terrain = fbm5(p * 2.8 + vec3(0.7, -0.4, 1.1));
    float detail = fbm5(p * 17.0);

    float c1 = cratersLayer(p + vec3(0.4, 1.2, -0.7), 4.8);
    float c2 = cratersLayer(p - vec3(2.1, 0.3, 1.8), 11.8) * 0.58;
    float c3 = cratersLayer(p + vec3(-1.3, 2.4, 0.6), 24.0) * 0.28;
    float craters = (c1 + c2 + c3) * (0.28 + 0.92 * southHighland);

    float dHellas = length(p - normalize(vec3(0.56, -0.64, -0.52)));
    float hellasBasin = exp(-pow(dHellas * 3.1, 2.0)) * 0.72;
    float dArgyre = length(p - normalize(vec3(-0.62, -0.70, -0.35)));
    float argyreBasin = exp(-pow(dArgyre * 5.2, 2.0)) * 0.42;

    float tharsisBulge = exp(-pow(length(p - normalize(vec3(-0.74, 0.04, 0.67))) * 2.2, 2.0)) * 0.34;
    float olympus = shieldVolcano(p, vec3(-0.60, 0.31, 0.74), 8.2, 0.62, 5.2);
    float ascraeus = shieldVolcano(p, vec3(-0.76, 0.19, 0.62), 11.0, 0.36, 5.0);
    float pavonis = shieldVolcano(p, vec3(-0.80, 0.01, 0.60), 11.5, 0.32, 5.0);
    float arsia = shieldVolcano(p, vec3(-0.77, -0.16, 0.62), 10.5, 0.38, 4.8);

    float vmLon = smoothstep(-0.35, 0.32, p.x) * (1.0 - smoothstep(0.32, 0.58, p.x));
    float vmTrack = abs(p.y + 0.14 + snoise(p * 5.2) * 0.042);
    float vmCanyon = vmLon * (1.0 - smoothstep(0.0, 0.048, vmTrack));
    float vmTrib = vmLon * smoothstep(0.02, 0.11, vmTrack) * (1.0 - smoothstep(0.11, 0.18, vmTrack))
                 * pow(max(0.0, snoise(p * 18.0)), 2.2);

    float valleyCut = pow(1.0 - abs(snoise(p * 9.5 + detail * 0.35)), 4.0) * southHighland * 0.16;

    return southHighland * 0.28 + tharsisBulge + terrain * 0.22 + detail * 0.11
         + craters - hellasBasin - argyreBasin
         + olympus + ascraeus + pavonis + arsia
         - vmCanyon * 0.72 - vmTrib * 0.25 - valleyCut;
  }

  void main() {
    float terrain = fbm5(vUnitPos * 2.8 + vec3(0.7, -0.4, 1.1));
    float detail = fbm5(vUnitPos * 19.0);
    float h0 = marsHeight(vUnitPos);

    vec3 upAxis = abs(vUnitPos.y) < 0.9 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0);
    vec3 t1 = normalize(cross(upAxis, vUnitPos));
    vec3 t2 = normalize(cross(vUnitPos, t1));
    float eps = 0.008;
    float gx = (marsHeight(normalize(vUnitPos + t1 * eps)) - h0) / eps;
    float gz = (marsHeight(normalize(vUnitPos + t2 * eps)) - h0) / eps;
    vec3 worldT1 = normalize(cross(upAxis, vWorldNormal));
    vec3 worldT2 = normalize(cross(vWorldNormal, worldT1));

    float dHellas = length(vUnitPos - normalize(vec3(0.56, -0.64, -0.52)));
    float hellasMask = exp(-pow(dHellas * 3.1, 2.0));
    float northPlain = smoothstep(0.10, 0.42, vUnitPos.y + terrain * 0.15);

    float vmLon = smoothstep(-0.35, 0.32, vUnitPos.x) * (1.0 - smoothstep(0.32, 0.58, vUnitPos.x));
    float vmTrack = abs(vUnitPos.y + 0.14 + snoise(vUnitPos * 5.2) * 0.042);
    float canyonMask = vmLon * (1.0 - smoothstep(0.0, 0.048, vmTrack));

    float dSyrtis = length(vUnitPos - normalize(vec3(0.72, 0.16, -0.67)));
    float syrtisShape = exp(-pow(dSyrtis * 2.9, 2.0)) * smoothstep(-0.2, 0.45, fbm5(vUnitPos * 4.5));
    float acidalia = smoothstep(0.18, 0.62, fbm5(vUnitPos * 2.4 - vec3(1.4, -0.5, 0.9))) * northPlain * 0.72;
    float basaltMask = clamp(syrtisShape * 1.15 + acidalia + smoothstep(0.28, 0.65, -terrain) * 0.48, 0.0, 1.0);

    vec3 brightOchreDust = vec3(0.835, 0.494, 0.290);
    vec3 rustTerracotta = vec3(0.678, 0.306, 0.169);
    vec3 ironRustDark = vec3(0.498, 0.212, 0.118);
    vec3 darkBasalt = vec3(0.227, 0.145, 0.114);

    vec3 col = mix(ironRustDark, rustTerracotta, smoothstep(-0.22, 0.28, terrain));
    col = mix(col, brightOchreDust, smoothstep(0.18, 0.68, terrain + detail * 0.26));
    col = mix(col, brightOchreDust * 1.06, hellasMask * 0.68);
    col = mix(col, darkBasalt, basaltMask * 0.84);
    col = mix(col, darkBasalt * 0.72, canyonMask * 0.85);

    float season = sin(uOrbitAngle);
    float lonAngle = atan(vUnitPos.z, vUnitPos.x);
    float chasmaSpiral = sin(lonAngle * 2.0 + (1.0 - abs(vUnitPos.y)) * 42.0) * 0.014;
    float permN = smoothstep(0.955, 0.975, vUnitPos.y + chasmaSpiral + detail * 0.015);
    float permS = smoothstep(0.955, 0.975, -vUnitPos.y - chasmaSpiral + detail * 0.015);
    float nSeasonalLat = 0.89 - 0.10 * max(0.0, -season) + 0.03 * max(0.0, season);
    float sSeasonalLat = 0.89 - 0.10 * max(0.0, season) + 0.03 * max(0.0, -season);
    float frostN = smoothstep(nSeasonalLat, nSeasonalLat + 0.045, vUnitPos.y + detail * 0.035) * (0.72 + 0.28 * max(0.0, -season));
    float frostS = smoothstep(sSeasonalLat, sSeasonalLat + 0.045, -vUnitPos.y + detail * 0.035) * (0.72 + 0.28 * max(0.0, season));
    float ice = clamp(max(max(permN, permS), max(frostN, frostS) * 0.88), 0.0, 1.0);
    col = mix(col, vec3(0.91, 0.90, 0.89), ice);

    float olympusCloud = exp(-pow(length(vUnitPos - normalize(vec3(-0.56, 0.30, 0.77))) * 6.0, 2.0)) * 0.42;
    float tharsisCloud = exp(-pow(length(vUnitPos - normalize(vec3(-0.74, 0.04, 0.67))) * 3.8, 2.0)) * 0.28;
    float orographic = (olympusCloud + tharsisCloud) * smoothstep(0.05, 0.55, fbm5(vUnitPos * 7.5 + vec3(uTime * 0.03)));

    float perihelion = smoothstep(-0.3, 0.9, cos(uOrbitAngle)) * (0.5 + 0.5 * sin(uTime * 0.24));
    float dustPlume = smoothstep(0.18, 0.74, fbm5(vec3(vUnitPos.x * 2.4 - uTime * 0.05, vUnitPos.y * 2.6, vUnitPos.z * 2.4)) + perihelion * 0.32) * (0.14 + 0.32 * perihelion);
    col = mix(col, brightOchreDust * 1.04, clamp(dustPlume * (1.0 - ice * 0.75), 0.0, 0.48));

    vec3 N = normalize(vWorldNormal - (worldT1 * gx + worldT2 * gz) * 0.075 * (1.0 - dustPlume * 0.45));
    vec3 L = normalize(uSunPos - vWorldPos);
    vec3 V = normalize(vViewDir);
    float rawNdl = dot(N, L);
    float penumbra = smoothstep(-0.06, 0.10, rawNdl);
    float diffuse = orenNayarDiffuse(L, V, N, 0.84) * penumbra;

    float terminatorBand = exp(-pow((rawNdl - 0.06) * 5.0, 2.0));
    float valleyFog = clamp((canyonMask * 0.65 + hellasMask * 0.45) * terminatorBand, 0.0, 0.45);
    float totalIceClouds = clamp(orographic + valleyFog * 0.6, 0.0, 0.55);
    vec3 litSurface = mix(col, vec3(0.86, 0.90, 0.95), totalIceClouds);

    float cosTheta = dot(-V, L);
    float g1 = 0.65;
    float g2 = -0.35;
    float hg1 = (1.0 - g1 * g1) / pow(max(0.08, 1.0 + g1 * g1 - 2.0 * g1 * cosTheta), 1.5);
    float hg2 = (1.0 - g2 * g2) / pow(max(0.08, 1.0 + g2 * g2 - 2.0 * g2 * cosTheta), 1.5);
    float dhg = (0.72 * hg1 + 0.28 * hg2) * 0.055;
    float rim = pow(1.0 - max(dot(N, V), 0.0), 3.4);
    float twilight = exp(-pow(rawNdl * 4.5, 2.0));
    vec3 atmoTint = mix(vec3(0.85, 0.58, 0.42), vec3(0.52, 0.68, 0.84), twilight * 0.72);
    vec3 dustHaze = atmoTint * (0.35 + dhg) * rim * smoothstep(-0.18, 0.22, rawNdl);

    vec3 finalCol = (litSurface * (diffuse * 0.96 + 0.012) + dustHaze) * uExposure;
    gl_FragColor = vec4(finalCol, uSolarOpacity);
  }
`;

export const jupiterFragmentShader = /* glsl */ `
  varying vec3 vUnitPos;
  varying vec3 vWorldNormal;
  varying vec3 vWorldPos;
  varying vec3 vViewDir;
  uniform float uTime;
  uniform float uSolarOpacity;
  uniform float uExposure;
  uniform vec3 uSunPos;
  ${PLANET_NOISE_GLSL}

  void main() {
    float lat = vUnitPos.y;
    float lon = atan(vUnitPos.z, vUnitPos.x);
    float jetSpeed = sin(lat * 19.0) * 0.068;
    float lonSheared = lon + uTime * (0.045 + jetSpeed);
    vec3 jetPos = vec3(cos(lonSheared) * 4.2, lat * 15.0, sin(lonSheared) * 4.2);

    float eddy = fbm5(jetPos);
    float khCurl = fbm5(jetPos * 3.1 + vec3(eddy * 1.85, uTime * 0.035, -eddy * 1.45));
    float upheaval = 0.5 + 0.5 * sin(uTime * 0.22 + lat * 4.5);
    float bands = sin(lat * mix(27.0, 31.0, upheaval) + eddy * 3.4);

    vec3 zoneCream = vec3(0.92, 0.87, 0.76);
    vec3 beltCinnamon = vec3(0.75, 0.49, 0.30);
    vec3 beltRust = vec3(0.56, 0.28, 0.15);
    vec3 beltSlate = vec3(0.42, 0.47, 0.54);

    vec3 col = mix(beltRust, zoneCream, smoothstep(-0.55, 0.55, bands));
    col = mix(col, beltCinnamon, smoothstep(0.1, 0.8, sin(lat * 64.0 - khCurl * 2.5)) * 0.42);
    col = mix(col, beltSlate, smoothstep(0.38, 0.82, khCurl) * exp(-pow((lat - 0.16) * 11.0, 2.0)) * 0.68);
    col = mix(col, vec3(0.44, 0.46, 0.52), smoothstep(0.68, 0.94, abs(lat)));

    vec3 spotCenter = normalize(vec3(0.86, -0.375, 0.34));
    vec3 dVec = vUnitPos - spotCenter;
    float dSpot = length(dVec * vec3(1.0, 1.82, 1.0));
    float angleSpot = atan(dVec.y * 1.82, dVec.x) - uTime * 0.24;
    float swirlSpot = sin(angleSpot * 3.0 + dSpot * 30.0) * 0.5 + 0.5;
    float spotMask = 1.0 - smoothstep(0.095, 0.20, dSpot + eddy * 0.012);
    float hollowCollar = smoothstep(0.175, 0.225, dSpot) * (1.0 - smoothstep(0.225, 0.29, dSpot));

    col = mix(col, vec3(0.95, 0.92, 0.85), hollowCollar * 0.65);
    col = mix(col, mix(vec3(0.78, 0.24, 0.12), vec3(0.91, 0.52, 0.31), swirlSpot), spotMask * 0.96);

    vec3 N = normalize(vWorldNormal);
    vec3 L = normalize(uSunPos - vWorldPos);
    vec3 V = normalize(vViewDir);
    float rawNdl = dot(N, L);
    float lit = smoothstep(-0.06, 0.10, rawNdl);
    float ndl = max(rawNdl, 0.0);
    float limbDark = 0.72 + 0.28 * pow(max(dot(N, V), 0.0), 0.45);

    vec3 finalCol = col * limbDark * (ndl * lit * 0.94 + 0.014) * uExposure;
    gl_FragColor = vec4(finalCol, uSolarOpacity);
  }
`;

export const saturnFragmentShader = /* glsl */ `
  varying vec3 vUnitPos;
  varying vec3 vLocalPos;
  varying vec3 vWorldNormal;
  varying vec3 vWorldPos;
  varying vec3 vViewDir;
  varying vec3 vLocalSunDir;
  uniform float uTime;
  uniform float uOrbitAngle;
  uniform float uSolarOpacity;
  uniform float uExposure;
  uniform vec3 uSunPos;
  uniform float uPlanetRadius;
  ${PLANET_NOISE_GLSL}

  void main() {
    float lat = vUnitPos.y;
    float lon = atan(vUnitPos.z, vUnitPos.x);
    float swirl = fbm5(vec3(cos(lon + uTime * 0.03) * 3.6, lat * 17.0, sin(lon + uTime * 0.03) * 3.6));
    float bands = sin(lat * 34.0 + swirl * 1.45);

    vec3 paleCream = vec3(0.93, 0.86, 0.71);
    vec3 butterGold = vec3(0.82, 0.69, 0.48);
    vec3 warmOchre = vec3(0.67, 0.52, 0.35);

    vec3 col = mix(butterGold, paleCream, smoothstep(-0.7, 0.7, bands));
    col = mix(col, warmOchre, smoothstep(0.2, 0.9, sin(lat * 68.0 - swirl * 0.95)) * 0.26);

    float hexWave = cos(6.0 * lon + 0.4) * 0.032;
    float polarHex = smoothstep(0.77, 0.92, abs(lat) + hexWave);
    vec3 hexCol = mix(vec3(0.39, 0.53, 0.62), vec3(0.72, 0.63, 0.40), 0.5 + 0.5 * sin(uOrbitAngle));
    col = mix(col, hexCol, polarHex);

    vec3 pLocal = vec3(vLocalPos.x, vLocalPos.y * 0.902, vLocalPos.z);
    vec3 lLocal = normalize(vLocalSunDir);
    float ringShadow = 1.0;
    if (abs(lLocal.y) > 0.0005) {
      float t = -pLocal.y / lLocal.y;
      if (t > 0.0) {
        float rHit = length((pLocal + t * lLocal).xz);
        float opticalDepth = saturnRingOpticalDepth(rHit, uPlanetRadius);
        ringShadow = 1.0 - opticalDepth * 0.88;
      }
    }

    vec3 N = normalize(vWorldNormal);
    vec3 L = normalize(uSunPos - vWorldPos);
    vec3 V = normalize(vViewDir);
    float rawNdl = dot(N, L);
    float lit = smoothstep(-0.06, 0.10, rawNdl);
    float ndl = max(rawNdl, 0.0);
    float limbDark = 0.76 + 0.24 * pow(max(dot(N, V), 0.0), 0.42);

    vec3 finalCol = col * limbDark * (ndl * lit * ringShadow * 0.94 + 0.014) * uExposure;
    gl_FragColor = vec4(finalCol, uSolarOpacity);
  }
`;

export const saturnRingVertexShader = /* glsl */ `
  varying vec3 vLocalPos;
  varying vec3 vWorldPos;
  varying vec3 vViewDir;
  varying vec3 vLocalSunDir;
  uniform vec3 uSunPos;
  void main() {
    vLocalPos = position;
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldPos = wp.xyz;
    vViewDir = normalize(cameraPosition - wp.xyz);
    vec3 L = normalize(uSunPos - wp.xyz);
    vLocalSunDir = normalize(vec3(
      dot(normalize(modelMatrix[0].xyz), L),
      dot(normalize(modelMatrix[1].xyz), L),
      dot(normalize(modelMatrix[2].xyz), L)
    ));
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

export const saturnRingFragmentShader = /* glsl */ `
  varying vec3 vLocalPos;
  varying vec3 vWorldPos;
  varying vec3 vViewDir;
  varying vec3 vLocalSunDir;
  uniform float uSolarOpacity;
  uniform float uExposure;
  uniform float uPlanetRadius;
  uniform vec3 uSunPos;
  ${PLANET_NOISE_GLSL}

  void main() {
    float r = length(vLocalPos.xz);
    float ratio = r / uPlanetRadius;
    float density = saturnRingOpticalDepth(r, uPlanetRadius);
    if (density <= 0.005) discard;

    vec3 col = vec3(0.84, 0.76, 0.62);
    if (ratio < 1.525) {
      col = vec3(0.54, 0.49, 0.45);
    } else if (ratio < 1.950) {
      float wave = 0.5 + 0.5 * sin(ratio * 72.0);
      col = mix(vec3(0.86, 0.77, 0.62), vec3(0.94, 0.89, 0.78), wave);
    } else if (ratio < 2.025) {
      col = vec3(0.42, 0.39, 0.35);
    } else {
      col = mix(vec3(0.79, 0.73, 0.62), vec3(0.89, 0.84, 0.74), 0.5 + 0.5 * sin(ratio * 110.0));
    }

    vec3 p = vLocalPos;
    vec3 Lloc = normalize(vLocalSunDir);
    vec3 oc = vec3(p.x, p.y / 0.902, p.z);
    vec3 rd = normalize(vec3(Lloc.x, Lloc.y / 0.902, Lloc.z));
    float b = dot(oc, rd);
    float c = dot(oc, oc) - uPlanetRadius * uPlanetRadius;
    float disc = b * b - c;
    float shadow = 1.0;
    if (b < 0.0 && disc > 0.0) {
      shadow = 1.0 - smoothstep(0.0, uPlanetRadius * uPlanetRadius * 0.14, disc) * 0.94;
    }

    vec3 L = normalize(uSunPos - vWorldPos);
    vec3 V = normalize(vViewDir);
    float phase = dot(L, V);
    float opposition = 1.0 + 0.22 * smoothstep(0.3, 1.0, phase);
    float forwardDust = 0.14 * smoothstep(-0.3, -0.95, phase) * (1.0 - density * 0.4);

    vec3 finalCol = (col * opposition * (0.04 + 0.96 * shadow) + vec3(0.94, 0.88, 0.78) * forwardDust * shadow) * uExposure;
    gl_FragColor = vec4(finalCol, density * uSolarOpacity);
  }
`;

export const narrowRingVertexShader = /* glsl */ `
  varying vec3 vLocalPos;
  varying vec3 vLocalSunDir;
  uniform vec3 uSunPos;
  void main() {
    vLocalPos = position;
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vec3 L = normalize(uSunPos - wp.xyz);
    vLocalSunDir = normalize(vec3(
      dot(normalize(modelMatrix[0].xyz), L),
      dot(normalize(modelMatrix[1].xyz), L),
      dot(normalize(modelMatrix[2].xyz), L)
    ));
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

export const narrowRingFragmentShader = /* glsl */ `
  varying vec3 vLocalPos;
  varying vec3 vLocalSunDir;
  uniform float uInnerR;
  uniform float uOuterR;
  uniform float uPlanetRadius;
  uniform float uSolarOpacity;
  uniform float uExposure;
  uniform vec3 uRingColor;
  uniform float uIsNeptune;

  void main() {
    float r = length(vLocalPos.xz);
    float t = clamp((r - uInnerR) / (uOuterR - uInnerR), 0.0, 1.0);
    float theta = atan(vLocalPos.z, vLocalPos.x);

    float bands = 0.0;
    if (uIsNeptune > 0.5) {
      float r1 = exp(-pow((t - 0.28) * 26.0, 2.0)) * 0.50;
      float arcMod = 0.35 + 0.65 * smoothstep(0.2, 0.9, sin(theta * 3.0 + 0.7));
      bands = clamp(r1 + exp(-pow((t - 0.82) * 24.0, 2.0)) * arcMod, 0.0, 0.65);
    } else {
      float rA = exp(-pow((t - 0.18) * 32.0, 2.0)) * 0.42;
      float rB = exp(-pow((t - 0.44) * 30.0, 2.0)) * 0.48;
      float rE = exp(-pow((t - 0.88) * 18.0, 2.0)) * 0.88 * (0.65 + 0.35 * sin(theta + 0.5));
      bands = clamp(rA + rB + rE, 0.0, 0.84);
    }
    if (bands <= 0.01) discard;

    vec3 oc = vLocalPos;
    vec3 rd = normalize(vLocalSunDir);
    float b = dot(oc, rd);
    float c = dot(oc, oc) - uPlanetRadius * uPlanetRadius;
    float disc = b * b - c;
    float shadow = (b < 0.0 && disc > 0.0) ? (1.0 - smoothstep(0.0, uPlanetRadius * uPlanetRadius * 0.12, disc) * 0.92) : 1.0;

    gl_FragColor = vec4(uRingColor * (0.06 + 0.94 * shadow) * uExposure, bands * 0.52 * uSolarOpacity);
  }
`;

export const iceGiantFragmentShader = /* glsl */ `
  varying vec3 vUnitPos;
  varying vec3 vWorldNormal;
  varying vec3 vWorldPos;
  varying vec3 vViewDir;
  uniform float uTime;
  uniform float uOrbitAngle;
  uniform float uSolarOpacity;
  uniform float uExposure;
  uniform vec3 uSunPos;
  uniform vec3 uColorMain;
  uniform vec3 uColorDeep;
  uniform float uStormIntensity;
  uniform float uHasDarkSpot;
  uniform float uPolarHood;
  ${PLANET_NOISE_GLSL}

  void main() {
    float lat = vUnitPos.y;
    float lon = atan(vUnitPos.z, vUnitPos.x);
    float streak = fbm5(vec3(cos(lon + uTime * 0.05) * 2.5, lat * 14.0, sin(lon + uTime * 0.05) * 2.5));
    float bandWave = sin(lat * 22.0 + streak * 1.6) * 0.14;
    vec3 col = mix(uColorDeep, uColorMain, smoothstep(-0.34, 0.48, streak + lat * 0.22 + bandWave));

    if (uPolarHood > 0.5) {
      float sunlitPole = sign(cos(uOrbitAngle) + 0.001);
      float polarHood = smoothstep(0.32, 0.86, lat * sunlitPole + streak * 0.1) * (0.55 + 0.45 * abs(cos(uOrbitAngle)));
      col = mix(col, vec3(0.78, 0.94, 0.96), polarHood * 0.45);
    }

    if (uHasDarkSpot > 0.5) {
      float spotLat = -0.34 + 0.10 * sin(uTime * 0.22);
      float spotLon = 0.38 + uTime * 0.12;
      vec3 spotCenter = normalize(vec3(cos(spotLon) * cos(spotLat), sin(spotLat), sin(spotLon) * cos(spotLat)));
      float dSpot = length((vUnitPos - spotCenter) * vec3(1.0, 1.8, 1.0));
      float spotMask = (1.0 - smoothstep(0.085, 0.20, dSpot + streak * 0.02)) * (0.55 + 0.45 * sin(uTime * 0.31));
      col = mix(col, uColorDeep * 0.38, spotMask * 0.86);
      float companion = smoothstep(0.17, 0.23, dSpot) * (1.0 - smoothstep(0.23, 0.32, dSpot)) * smoothstep(0.02, 0.38, vUnitPos.y - spotCenter.y + 0.15);
      col = mix(col, vec3(0.88, 0.95, 1.0), companion * 0.82);
    }

    vec3 wispPos = vec3(cos(lon - uTime * 0.16) * 3.5, lat * 23.0, sin(lon - uTime * 0.16) * 3.5);
    float wisps = smoothstep(0.40, 0.70, fbm5(wispPos));
    col = mix(col, vec3(0.88, 0.95, 1.0), wisps * uStormIntensity * 0.70);

    vec3 N = normalize(vWorldNormal);
    vec3 L = normalize(uSunPos - vWorldPos);
    vec3 V = normalize(vViewDir);
    float rawNdl = dot(N, L);
    float lit = smoothstep(-0.06, 0.10, rawNdl);
    float ndl = max(rawNdl, 0.0);
    float limbDark = 0.75 + 0.25 * pow(max(dot(N, V), 0.0), 0.45);

    vec3 finalCol = col * limbDark * (ndl * lit * 0.94 + 0.016) * uExposure;
    gl_FragColor = vec4(finalCol, uSolarOpacity);
  }
`;

export const atmosphereVertexShader = /* glsl */ `
  varying vec3 vWorldNormal;
  varying vec3 vWorldPos;
  varying vec3 vViewDir;
  void main() {
    vWorldNormal = normalize((modelMatrix * vec4(normal, 0.0)).xyz);
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldPos = wp.xyz;
    vViewDir = normalize(cameraPosition - wp.xyz);
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

export const atmosphereFragmentShader = /* glsl */ `
  varying vec3 vWorldNormal;
  varying vec3 vWorldPos;
  varying vec3 vViewDir;
  uniform vec3 uColor;
  uniform vec3 uTwilightColor;
  uniform float uIntensity;
  uniform float uSolarOpacity;
  uniform float uExposure;
  uniform vec3 uSunPos;
  void main() {
    vec3 N = normalize(vWorldNormal);
    vec3 V = normalize(vViewDir);
    vec3 L = normalize(uSunPos - vWorldPos);

    float rimDepth = clamp(-dot(N, V), 0.0, 1.0);
    float shellFalloff = smoothstep(0.0, 0.32, rimDepth);
    float limbPeak = pow(shellFalloff, 2.4);

    float rawNdl = dot(N, L);
    float dayMask = smoothstep(-0.20, 0.15, rawNdl);
    float twilight = exp(-pow(rawNdl * 4.8, 2.0));
    float mieForward = pow(max(dot(-V, L), 0.0), 8.0) * 0.45;
    vec3 scatterCol = mix(uColor, uTwilightColor, twilight * 0.68) + vec3(1.0, 0.85, 0.65) * mieForward;

    float alpha = clamp((limbPeak * dayMask + mieForward * limbPeak) * uIntensity * 0.72, 0.0, 0.78) * uSolarOpacity;
    gl_FragColor = vec4(scatterCol * uExposure, alpha);
  }
`;

export const asteroidVertexShader = /* glsl */ `
  varying vec3 vWorldNormal;
  varying vec3 vWorldPos;
  varying vec3 vInstanceColor;
  void main() {
    vec4 localPos = instanceMatrix * vec4(position, 1.0);
    vec4 wp = modelMatrix * localPos;
    vWorldPos = wp.xyz;
    vWorldNormal = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * normal);
    #ifdef USE_INSTANCING_COLOR
      vInstanceColor = instanceColor;
    #else
      vInstanceColor = vec3(0.55, 0.52, 0.48);
    #endif
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

export const asteroidFragmentShader = /* glsl */ `
  varying vec3 vWorldNormal;
  varying vec3 vWorldPos;
  varying vec3 vInstanceColor;
  uniform vec3 uSunPos;
  uniform float uSolarOpacity;
  uniform float uExposure;
  uniform float uRoughness;
  uniform float uMetalness;

  void main() {
    vec3 N = normalize(vWorldNormal);
    vec3 L = normalize(uSunPos - vWorldPos);
    vec3 V = normalize(cameraPosition - vWorldPos);
    float ndl = max(dot(N, L), 0.0);
    float diffuse = mix(ndl, pow(ndl, 0.88), uRoughness);
    vec3 H = normalize(L + V);
    float spec = pow(max(dot(N, H), 0.0), mix(64.0, 12.0, uRoughness)) * (0.06 + uMetalness * 0.48);
    vec3 col = vInstanceColor * (0.04 + diffuse * 0.96) + vec3(1.0, 0.96, 0.9) * spec * ndl;
    gl_FragColor = vec4(col * uExposure, uSolarOpacity);
  }
`;

// Soft volumetric dark-matter/void lensing envelope (ZERO wireframe grids!)
export const haloMistVertexShader = /* glsl */ `
  varying vec3 vNormal;
  varying vec3 vViewDir;
  void main() {
    vNormal = normalize(normalMatrix * normal);
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    vViewDir = normalize(-mv.xyz);
    gl_Position = projectionMatrix * mv;
  }
`;

export const haloMistFragmentShader = /* glsl */ `
  uniform vec3 uColor;
  uniform float uOpacity;
  varying vec3 vNormal;
  varying vec3 vViewDir;
  void main() {
    float mu = abs(dot(normalize(vNormal), normalize(vViewDir)));
    float rim = pow(1.0 - mu, 2.8);
    float alpha = rim * uOpacity;
    if (alpha < 0.004) discard;
    gl_FragColor = vec4(uColor * alpha, alpha);
  }
`;

export const heliopauseVertexShader = /* glsl */ `
  varying vec3 vNormal;
  varying vec3 vLocalPos;
  varying vec3 vViewDir;
  void main() {
    vLocalPos = position;
    vNormal = normalize(normalMatrix * normal);
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    vViewDir = normalize(-mv.xyz);
    gl_Position = projectionMatrix * mv;
  }
`;

export const heliopauseFragmentShader = /* glsl */ `
  uniform float uTime;
  uniform float uOpacity;
  varying vec3 vNormal;
  varying vec3 vLocalPos;
  varying vec3 vViewDir;
  void main() {
    float mu = abs(dot(normalize(vNormal), normalize(vViewDir)));
    float rim = pow(1.0 - mu, 2.4);
    vec3 dir = normalize(vLocalPos);
    float noseBias = smoothstep(-0.6, 0.95, dir.x);
    float ripple = 0.72 + 0.28 * sin(dir.x * 9.0 + dir.y * 6.0 - uTime * 0.7);
    vec3 col = mix(vec3(0.22, 0.45, 0.92), vec3(0.45, 0.88, 1.0), noseBias);
    float alpha = rim * (0.09 + 0.22 * noseBias) * ripple * uOpacity;
    if (alpha < 0.004) discard;
    gl_FragColor = vec4(col * alpha, alpha);
  }
`;

export const cosmicPointVertexShader = /* glsl */ `
  attribute float aSize;
  attribute vec3 aColor;
  attribute float aAlpha;
  uniform float uPixelRatio;
  uniform float uScaleFactor;
  uniform float uMinSize;
  uniform float uMaxSize;
  varying vec3 vColor;
  varying float vAlpha;
  void main() {
    vColor = aColor;
    vAlpha = aAlpha;
    vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
    float dist = max(0.5, -mvPos.z);
    float ptSize = aSize * uScaleFactor * uPixelRatio / dist;
    gl_PointSize = clamp(ptSize, uMinSize * uPixelRatio, uMaxSize * uPixelRatio);
    gl_Position = projectionMatrix * mvPos;
  }
`;

export const cosmicPointFragmentShader = /* glsl */ `
  uniform float uExposure;
  uniform float uGroupOpacity;
  uniform float uSharpness;
  varying vec3 vColor;
  varying float vAlpha;
  void main() {
    vec2 p = gl_PointCoord - vec2(0.5);
    float r2 = dot(p, p);
    if (r2 > 0.25) discard;
    float d = sqrt(r2);
    // Razor-sharp Gaussian pinpoint stellar PSF (zero bloated fuzzballs!)
    float core = exp(-r2 * uSharpness);
    float edge = smoothstep(0.5, 0.24, d);
    float alpha = clamp(core * edge * vAlpha * uGroupOpacity, 0.0, 1.0);
    if (alpha < 0.008) discard;
    vec3 whiteCore = mix(vColor, vec3(1.0, 0.99, 0.96), exp(-r2 * 55.0) * 0.55);
    gl_FragColor = vec4(whiteCore * uExposure, alpha);
  }
`;

// Dedicated foreground Airy-spike star shader for Hipparcos / Local Stars
export const foregroundStarFragmentShader = /* glsl */ `
  uniform float uExposure;
  uniform float uGroupOpacity;
  varying vec3 vColor;
  varying float vAlpha;
  void main() {
    vec2 p = gl_PointCoord - vec2(0.5);
    float d = length(p);
    if (d > 0.5) discard;
    float r2 = dot(p, p);
    float gaussian = exp(-r2 * 42.0);
    float spike = (exp(-abs(p.x) * 34.0) * exp(-abs(p.y) * 5.5) + exp(-abs(p.y) * 34.0) * exp(-abs(p.x) * 5.5)) * 0.22;
    float intensity = (gaussian + spike * smoothstep(0.48, 0.0, d)) * smoothstep(0.5, 0.26, d);
    float alpha = clamp(intensity * vAlpha * uGroupOpacity, 0.0, 1.0);
    if (alpha < 0.008) discard;
    vec3 col = mix(vColor, vec3(1.0, 0.99, 0.96), smoothstep(0.20, 0.0, d));
    gl_FragColor = vec4(col * 1.15 * uExposure, alpha);
  }
`;
