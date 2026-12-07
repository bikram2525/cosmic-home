import { GLSL_NOISE_COMMON } from './noiseGLSL.js';

// Big Bang Photosphere Shader (Snodgrass-Ulrich Differential Rotation, Worley Convective Granulation & Claret Limb Darkening)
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
  // Snodgrass-Ulrich differential rotation: equator faster than poles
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

  // Mid-latitude active sunspots (umbra + penumbral striations + glowing faculae plages)
  float spotBelt = (1.0 - smoothstep(0.48, 0.62, abs(sinLat))) * smoothstep(0.04, 0.14, abs(sinLat));
  float spotField = snoise(rotPos * 5.0 + vec3(1.4, -0.7, 2.3));
  float spotEdgeNoise = fbm(rotPos * 24.0);
  float radialStriation = snoise(vec3(atan(rotPos.z, rotPos.x) * 28.0, rotPos.y * 28.0, 1.2));
  float spotVal = spotField + spotEdgeNoise * 0.08;

  float umbra = smoothstep(0.65, 0.76, spotVal) * spotBelt;
  float penumbra = smoothstep(0.52, 0.68, spotVal + radialStriation * 0.05) * (1.0 - umbra) * spotBelt;
  float faculae = smoothstep(0.38, 0.55, spotVal) * (1.0 - smoothstep(0.54, 0.64, spotVal)) * spotBelt;

  // Claret quadratic limb darkening
  float mu = clamp(dot(normalize(vWorldNormal), normalize(vViewDir)), 0.0, 1.0);
  float oneMinusMu = 1.0 - mu;
  float ld = 1.0 - 0.47 * oneMinusMu - 0.23 * oneMinusMu * oneMinusMu;

  vec3 colCenter = vec3(1.0, 0.976, 0.922);
  vec3 colMid = vec3(1.0, 0.612, 0.220);
  vec3 colLimb = vec3(0.788, 0.227, 0.031);
  vec3 diskTemp = mix(colLimb, colMid, smoothstep(0.0, 0.45, mu));
  diskTemp = mix(diskTemp, colCenter, smoothstep(0.35, 0.95, mu));

  float cellLuminance = mix(0.64, 1.15, granules);
  vec3 col = diskTemp * cellLuminance * ld;

  vec3 umbraCol = vec3(0.110, 0.027, 0.008);
  vec3 penumbraCol = vec3(0.478, 0.149, 0.024) * (0.85 + 0.30 * radialStriation);
  vec3 faculaeCol = vec3(1.0, 0.969, 0.863) * 1.28;

  col = mix(col, penumbraCol * ld, penumbra * 0.92);
  col = mix(col, umbraCol * ld, umbra * 0.97);
  col = mix(col, faculaeCol, faculae * (0.55 + 0.45 * oneMinusMu));

  gl_FragColor = vec4(col * uExposure, 1.0);
}
`;

// Layer B: Turbulent Boiling H-alpha Spicule & Plasma Chromosphere Shell
export const sunChromosphereVertexShader = /* glsl */ `
${GLSL_NOISE_COMMON}

uniform float uTime;
varying vec3 vUnitPos;
varying vec3 vNormal;
varying vec3 vViewDir;

void main() {
  vUnitPos = normalize(position);
  float spicule = ridgedFbm(vUnitPos * 11.5 + vec3(uTime * 0.55, -uTime * 0.42, uTime * 0.32));
  vec3 displaced = position + normal * (0.015 + 0.048 * spicule);
  vNormal = normalize(normalMatrix * normal);
  vec4 mvPos = modelViewMatrix * vec4(displaced, 1.0);
  vViewDir = normalize(-mvPos.xyz);
  gl_Position = projectionMatrix * mvPos;
}
`;

export const sunChromosphereFragmentShader = /* glsl */ `
${GLSL_NOISE_COMMON}

uniform float uTime;
uniform float uExposure;

varying vec3 vUnitPos;
varying vec3 vNormal;
varying vec3 vViewDir;

void main() {
  float mu = clamp(dot(normalize(vNormal), normalize(vViewDir)), 0.0, 1.0);
  float limb = pow(1.0 - mu, 2.2) * smoothstep(0.0, 0.14, mu + 0.06);
  float wisps = ridgedFbm(vUnitPos * 10.5 + vec3(uTime * 0.42, -uTime * 0.35, uTime * 0.25));
  float fineFlames = fbm(vUnitPos * 22.0 - vec3(0.0, uTime * 0.8, 0.0));
  float spicules = smoothstep(0.18, 0.82, wisps + fineFlames * 0.25);

  vec3 col = mix(vec3(1.18, 0.20, 0.04), vec3(1.65, 0.65, 0.18), spicules);
  float alpha = limb * (0.28 + 0.72 * spicules) * 0.88;
  if (alpha < 0.01) discard;
  gl_FragColor = vec4(col * alpha * uExposure, alpha);
}
`;

// Layer C: Sculpted 3D Arching Solar Prominence Flames & Eruptive Flare Loops
export const solarProminenceVertexShader = /* glsl */ `
${GLSL_NOISE_COMMON}

attribute float aArcT;
attribute float aStrandSeed;

uniform float uTime;

varying float vArcT;
varying float vSeed;
varying vec2 vUv;
varying float vFresnel;

void main() {
  vArcT = aArcT;
  vSeed = aStrandSeed;
  vUv = uv;

  float apexFactor = sin(aArcT * 3.14159265);
  float wave = snoise(vec3(position * 1.9 + vec3(uTime * 0.72, aStrandSeed * 4.5, -uTime * 0.65)));
  float gust = snoise(vec3(position * 4.4 - vec3(uTime * 1.15, 0.0, uTime * 0.92)));
  float sway = cos(uTime * 0.85 + aStrandSeed * 12.0 + aArcT * 5.0) * 0.025;

  vec3 radDir = normalize(position + vec3(0.0001));
  vec3 animPos = position
    + normal * ((wave * 0.055 + sway) * apexFactor)
    + radDir * (max(0.0, gust) * 0.11 * apexFactor);

  vec4 mvPos = modelViewMatrix * vec4(animPos, 1.0);
  vec3 viewDir = normalize(-mvPos.xyz);
  vec3 vN = normalize(normalMatrix * normal);
  vFresnel = 1.0 - abs(dot(vN, viewDir));

  gl_Position = projectionMatrix * mvPos;
}
`;

export const solarProminenceFragmentShader = /* glsl */ `
${GLSL_NOISE_COMMON}

uniform float uTime;
uniform float uExposure;

varying float vArcT;
varying float vSeed;
varying vec2 vUv;
varying float vFresnel;

void main() {
  // Asymmetric magnetized plasma packets flowing cleanly along coronal archways
  float flowA = fract(vArcT * 2.4 - uTime * (0.38 + 0.28 * fract(vSeed * 13.7)) + vSeed);
  float flowB = fract((1.0 - vArcT) * 1.8 - uTime * 0.30 + vSeed * 0.6);
  float fibrilNoise = snoise(vec3(vArcT * 14.0 - uTime * 1.35, vUv.y * 8.0, vSeed * 11.0));
  float curlFibril = 0.5 + 0.5 * sin(vUv.y * 18.8 + fibrilNoise * 3.5);

  float packet = exp(-pow(flowA - 0.5, 2.0) * 16.0) + 0.7 * exp(-pow(flowB - 0.5, 2.0) * 14.0);
  float coreTube = smoothstep(0.98, 0.14, abs(vUv.y - 0.5) * 2.0);
  float footHot = pow(1.0 - sin(vArcT * 3.14159265), 1.3);

  vec3 deepHAlpha = vec3(1.10, 0.14, 0.26);
  vec3 prominenceOrange = vec3(1.52, 0.46, 0.08);
  vec3 whiteHot = vec3(1.80, 1.34, 0.78);

  float heat = clamp(0.42 * packet + 0.52 * footHot + 0.25 * fibrilNoise, 0.0, 1.0);
  vec3 col = mix(deepHAlpha, prominenceOrange, smoothstep(0.08, 0.62, heat));
  col = mix(col, whiteHot, smoothstep(0.62, 1.0, heat));

  float lick = smoothstep(-0.32, 0.55, fibrilNoise + 0.36 * packet) * (0.68 + 0.32 * curlFibril);
  float alpha = coreTube * (0.28 + 0.72 * lick) * (0.62 + 0.38 * (1.0 - vFresnel));
  alpha *= smoothstep(0.0, 0.05, vArcT) * smoothstep(1.0, 0.95, vArcT);

  if (alpha < 0.012) discard;
  gl_FragColor = vec4(col * alpha * uExposure * 1.32, alpha);
}
`;

// Layer D: Volumetric Radial Helmet-Streamer Corona Billboard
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

varying vec2 vUv;

void main() {
  vec2 d = vUv * 2.0 - 1.0;
  float r = length(d);
  float outerMask = smoothstep(0.98, 0.36, r);
  if (outerMask <= 0.002) discard;

  float theta = atan(d.y, d.x);
  float raysA = snoise(vec3(cos(theta) * 4.5, sin(theta) * 4.5, r * 2.2 - uTime * 0.22));
  float raysB = snoise(vec3(cos(theta) * 11.5, sin(theta) * 11.5, r * 3.8 - uTime * 0.42));
  float streamers = 0.56 + 0.44 * clamp(0.62 * raysA + 0.38 * raysB, -1.0, 1.0);
  float eqBias = 0.70 + 0.40 * pow(abs(cos(theta)), 1.6);

  float innerGlow = exp(-max(0.0, r - 0.18) * 7.8);
  float outerCorona = exp(-max(0.0, r - 0.18) * 3.1) * streamers * eqBias;
  vec3 col = mix(vec3(1.12, 0.40, 0.09), vec3(1.52, 1.06, 0.56), innerGlow);
  float intensity = (innerGlow * 0.78 + outerCorona * 0.44) * outerMask;
  if (intensity < 0.006) discard;

  gl_FragColor = vec4(col * intensity * uExposure, intensity);
}
`;

// Translucent Parker Spiral & Ballerina-Skirt Heliospheric Current Sheet (smooth gradient, zero wireframes!)
export const heliosphericSheetVertexShader = /* glsl */ `
uniform float uTime;
varying vec3 vLocalPos;
varying float vWave;

void main() {
  vLocalPos = position;
  float r = length(position.xz);
  float phi = atan(position.z, position.x);
  float wave = sin(phi * 2.0 - r * 0.24 + uTime * 0.45) * (0.04 + 0.09 * smoothstep(2.0, 32.0, r));
  vWave = wave;
  vec3 displaced = vec3(position.x, position.y + wave * 2.2, position.z);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(displaced, 1.0);
}
`;

export const heliosphericSheetFragmentShader = /* glsl */ `
uniform float uTime;
uniform float uSolarOpacity;
varying vec3 vLocalPos;
varying float vWave;

void main() {
  float r = length(vLocalPos.xz);
  float phi = atan(vLocalPos.z, vLocalPos.x);
  float spiralLine = pow(0.5 + 0.5 * cos(phi * 4.0 - r * 0.28 + uTime * 0.55), 5.0);
  float radialFade = smoothstep(3.5, 9.0, r) * (1.0 - smoothstep(26.0, 56.0, r));
  vec3 col = mix(vec3(0.26, 0.52, 0.96), vec3(1.0, 0.56, 0.22), 0.5 + 0.5 * sin(vWave * 7.0));
  float alpha = radialFade * (0.03 + 0.11 * spiralLine) * uSolarOpacity;
  if (alpha < 0.005) discard;
  gl_FragColor = vec4(col, alpha);
}
`;
