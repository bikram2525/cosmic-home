import { GLSL_NOISE_COMMON } from './noiseGLSL.js';

// Big Bang Photosphere Shader (Snodgrass-Ulrich Differential Rotation, Worley Granulation & Claret Limb Darkening)
export const sunPhotosphereVertexShader = /* glsl */ `
varying vec3 vUnitPos;
varying vec3 vWorldNormal;
varying vec3 vViewDir;

void main() {
  vUnitPos = normalize(position);
  vWorldNormal = normalize((modelMatrix * vec4(normal, 0.0)).xyz);
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vViewDir = normalize(cameraPosition - wp.xyz);
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`;

export const sunPhotosphereFragmentShader = /* glsl */ `
${GLSL_NOISE_COMMON}

uniform float uTime;
uniform float uExposure;

varying vec3 vUnitPos;
varying vec3 vWorldNormal;
varying vec3 vViewDir;

float worley2F(vec3 p) {
  vec3 ip = floor(p);
  vec3 fp = fract(p);
  float d1 = 9.0;
  float d2 = 9.0;
  for (int z = -1; z <= 1; z++) {
    for (int y = -1; y <= 1; y++) {
      for (int x = -1; x <= 1; x++) {
        vec3 cell = ip + vec3(float(x), float(y), float(z));
        vec3 rnd = fract(sin(vec3(
          dot(cell, vec3(127.1, 311.7, 74.7)),
          dot(cell, vec3(269.5, 183.3, 246.1)),
          dot(cell, vec3(113.5, 271.9, 124.6))
        )) * 43758.5453);
        vec3 pt = vec3(float(x), float(y), float(z)) + rnd;
        float d = length(pt - fp);
        if (d < d1) { d2 = d1; d1 = d; }
        else if (d < d2) { d2 = d; }
      }
    }
  }
  return clamp(d2 - d1, 0.0, 1.0);
}

void main() {
  float sinLat = vUnitPos.y;
  float sinLat2 = sinLat * sinLat;
  float omega = 1.0 - 0.14 * sinLat2 - 0.16 * sinLat2 * sinLat2;
  float rotAng = uTime * 0.036 * omega;
  float cr = cos(rotAng);
  float sr = sin(rotAng);
  vec3 rotPos = vec3(
    vUnitPos.x * cr - vUnitPos.z * sr,
    vUnitPos.y,
    vUnitPos.x * sr + vUnitPos.z * cr
  );

  float warp = fbm(rotPos * 3.8 + vec3(uTime * 0.04));
  vec3 granCoord = rotPos * 14.5 + vec3(warp * 0.72 + uTime * 0.045);
  float f2f1 = worley2F(granCoord);
  float micro = worley2F(rotPos * 29.0 - vec3(uTime * 0.06));
  float granules = smoothstep(0.06, 0.54, f2f1) * 0.72 + smoothstep(0.07, 0.50, micro) * 0.28;

  // Mid-latitude active sunspots (umbra + penumbra + magnetic faculae)
  float spotBelt = (1.0 - smoothstep(0.48, 0.62, abs(sinLat))) * smoothstep(0.04, 0.14, abs(sinLat));
  float spotField = snoise(rotPos * 5.0 + vec3(1.4, -0.7, 2.3));
  float spotEdgeNoise = fbm(rotPos * 24.0);
  float radialStriation = snoise(vec3(atan(rotPos.z, rotPos.x) * 28.0, rotPos.y * 28.0, 1.2));
  float spotVal = spotField + spotEdgeNoise * 0.08;

  float umbra = smoothstep(0.65, 0.76, spotVal) * spotBelt;
  float penumbra = smoothstep(0.52, 0.68, spotVal + radialStriation * 0.05) * (1.0 - umbra) * spotBelt;
  float faculae = smoothstep(0.38, 0.55, spotVal) * (1.0 - smoothstep(0.54, 0.64, spotVal)) * spotBelt;

  float mu = clamp(dot(normalize(vWorldNormal), normalize(vViewDir)), 0.0, 1.0);
  float oneMinusMu = 1.0 - mu;
  float ld = 1.0 - 0.47 * oneMinusMu - 0.23 * oneMinusMu * oneMinusMu;

  vec3 colCenter = vec3(1.0, 0.976, 0.922);
  vec3 colMid = vec3(1.0, 0.612, 0.220);
  vec3 colLimb = vec3(0.788, 0.227, 0.031);
  vec3 diskTemp = mix(colLimb, colMid, smoothstep(0.0, 0.45, mu));
  diskTemp = mix(diskTemp, colCenter, smoothstep(0.35, 0.95, mu));

  float cellLuminance = mix(0.64, 1.14, granules);
  vec3 col = diskTemp * cellLuminance * ld;

  vec3 umbraCol = vec3(0.110, 0.027, 0.008);
  vec3 penumbraCol = vec3(0.478, 0.149, 0.024) * (0.85 + 0.30 * radialStriation);
  vec3 faculaeCol = vec3(1.0, 0.969, 0.863) * 1.26;

  col = mix(col, penumbraCol * ld, penumbra * 0.92);
  col = mix(col, umbraCol * ld, umbra * 0.97);
  col = mix(col, faculaeCol, faculae * (0.55 + 0.45 * oneMinusMu));

  gl_FragColor = vec4(col * uExposure, 1.0);
}
`;

// Volumetric 3D IGN-Dithered Raymarched Solar Flames & Coronal Prominences (ZERO Tube/Snake Meshes!)
export const sunFlamesVertexShader = /* glsl */ `
varying vec3 vLocalPos;
varying vec3 vWorldPos;

void main() {
  vLocalPos = position;
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vWorldPos = wp.xyz;
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`;

export const sunFlamesFragmentShader = /* glsl */ `
${GLSL_NOISE_COMMON}

uniform float uTime;
uniform float uExposure;
uniform float uSolarOpacity;
uniform float uSunRadius;
uniform float uOuterRadius;

varying vec3 vLocalPos;
varying vec3 vWorldPos;

vec2 intersectSphereLocal(vec3 ro, vec3 rd, float r) {
  float b = dot(ro, rd);
  float c = dot(ro, ro) - r * r;
  float h = b * b - c;
  if (h < 0.0) return vec2(-1.0);
  h = sqrt(h);
  return vec2(-b - h, -b + h);
}

void main() {
  // Ray in Sun's local frame (note: world uniform scale = 1 on photosphere, or apply inverse scale)
  vec3 camLocal = (inverse(modelMatrix) * vec4(cameraPosition, 1.0)).xyz;
  vec3 rayVec = vLocalPos - camLocal;
  float distToBack = length(rayVec);
  vec3 rd = rayVec / max(1e-5, distToBack);

  vec2 hitOuter = intersectSphereLocal(camLocal, rd, uOuterRadius);
  if (hitOuter.y <= 0.0) discard;

  float tStart = max(0.0, hitOuter.x);
  float tEnd = min(distToBack, hitOuter.y);

  // Stop ray cleanly at opaque photosphere disk!
  vec2 hitInner = intersectSphereLocal(camLocal, rd, uSunRadius * 0.996);
  if (hitInner.x > 0.0) {
    tEnd = min(tEnd, hitInner.x);
  }
  float span = tEnd - tStart;
  if (span <= 0.001) discard;

  const int STEPS = 18;
  float dt = span / float(STEPS);
  float dither = ignDither(gl_FragCoord.xy);

  vec3 accum = vec3(0.0);
  float rotAng = uTime * 0.04;
  float cr = cos(rotAng);
  float sr = sin(rotAng);

  for (int i = 0; i < STEPS; i++) {
    float t = tStart + (float(i) + dither) * dt;
    vec3 p = camLocal + rd * t;
    float r = length(p);
    float hNorm = clamp((r - uSunRadius) / max(0.001, uOuterRadius - uSunRadius), 0.0, 1.0);
    if (hNorm >= 1.0) continue;

    vec3 dir = p / max(0.001, r);
    // Rotate solar atmosphere gently with photosphere
    vec3 rotDir = vec3(dir.x * cr - dir.z * sr, dir.y, dir.x * sr + dir.z * cr);

    // 1. Chromospheric Spicule Grass Fire hugging [0.0 .. 0.25]
    float spiculeWave = ridgedFbm(rotDir * 14.0 - rotDir * uTime * 1.45);
    float spiculeDensity = exp(-hNorm * 11.5) * (0.45 + 0.85 * spiculeWave);

    // 2. Towering Active-Zone Magnetic Prominence Plasma Curtains & Erupting Tongues
    float activeLat = exp(-pow((abs(rotDir.y) - 0.22) * 3.2, 2.0));
    float lon = atan(rotDir.z, rotDir.x);
    float domainWarp = fbm(rotDir * 3.8 + vec3(uTime * 0.16, -uTime * 0.14, uTime * 0.12));
    float archPhase = sin(lon * 5.0 + rotDir.y * 6.5 + domainWarp * 4.5);
    float prominenceCurtain = smoothstep(0.32, 0.92, archPhase) * activeLat;

    // Wispy filamentous plasma tongues rising radially outward along the curtains
    float flameRibbons = ridgedFbm(rotDir * 7.2 + vec3(0.0, 0.0, uTime * 0.22) - rotDir * (hNorm * 3.8 + uTime * 0.95));
    float flameLicks = smoothstep(0.30, 0.86, flameRibbons + domainWarp * 0.25);

    float archHeightMask = exp(-hNorm * 3.6) * (1.0 - smoothstep(0.55, 1.0, hNorm));
    float promDensity = prominenceCurtain * flameLicks * archHeightMask * 1.65;

    float density = spiculeDensity + promDensity;
    if (density < 0.01) continue;

    // Physical SDO / H-alpha Solar Flame Palette:
    // White-gold hot chromosphere root -> Vivid solar amber-orange -> Translucent crimson-rose prominences
    vec3 rootCol = vec3(1.55, 1.12, 0.48);
    vec3 orangeFire = vec3(1.38, 0.40, 0.06);
    vec3 hAlphaCrimson = vec3(0.98, 0.16, 0.22);

    vec3 col = mix(rootCol, orangeFire, smoothstep(0.02, 0.28, hNorm));
    col = mix(col, hAlphaCrimson, smoothstep(0.28, 0.82, hNorm));

    accum += col * density * (dt / max(0.2, uOuterRadius - uSunRadius)) * 0.82;
  }

  float lum = max(accum.r, max(accum.g, accum.b));
  if (lum < 0.008) discard;
  gl_FragColor = vec4(accum * uExposure * uSolarOpacity, clamp(lum * uSolarOpacity, 0.0, 0.95));
}
`;

// Volumetric Radial Helmet-Streamer Corona Billboard
export const sunCoronaVertexShader = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

export const sunCoronaFragmentShader = /* glsl */ `
${GLSL_NOISE_COMMON}

uniform float uTime;
uniform float uExposure;
uniform float uSolarOpacity;

varying vec2 vUv;

void main() {
  vec2 d = vUv * 2.0 - 1.0;
  float r = length(d);
  float outerMask = smoothstep(0.96, 0.32, r);
  if (outerMask <= 0.002) discard;

  float theta = atan(d.y, d.x);
  float raysA = snoise(vec3(cos(theta) * 4.5, sin(theta) * 4.5, r * 2.4 - uTime * 0.18));
  float raysB = snoise(vec3(cos(theta) * 11.5, sin(theta) * 11.5, r * 3.8 - uTime * 0.36));
  float streamers = 0.58 + 0.42 * clamp(0.62 * raysA + 0.38 * raysB, -1.0, 1.0);
  float eqBias = 0.72 + 0.38 * pow(abs(cos(theta)), 1.6);

  float innerGlow = exp(-max(0.0, r - 0.19) * 8.5);
  float outerCorona = exp(-max(0.0, r - 0.19) * 3.4) * streamers * eqBias;
  vec3 col = mix(vec3(1.05, 0.38, 0.09), vec3(1.42, 0.98, 0.52), innerGlow);
  float intensity = (innerGlow * 0.62 + outerCorona * 0.34) * outerMask * uSolarOpacity;
  if (intensity < 0.005) discard;

  gl_FragColor = vec4(col * intensity * uExposure, intensity);
}
`;
