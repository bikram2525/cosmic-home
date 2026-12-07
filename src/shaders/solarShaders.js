import { GLSL_NOISE_COMMON } from './noiseGLSL.js';

export const sunPhotosphereVertexShader = /* glsl */ `
varying vec3 vNormal;
varying vec3 vWorldPos;
varying vec3 vLocalPos;
varying vec3 vViewDir;

void main() {
  vLocalPos = normalize(position);
  vec4 worldPosition = modelMatrix * vec4(position, 1.0);
  vWorldPos = worldPosition.xyz;
  vNormal = normalize(normalMatrix * normal);
  vec4 mvPos = viewMatrix * worldPosition;
  vViewDir = normalize(-mvPos.xyz);
  gl_Position = projectionMatrix * mvPos;
}
`;

export const sunPhotosphereFragmentShader = /* glsl */ `
${GLSL_NOISE_COMMON}

uniform float uTime;
uniform float uExposure;

varying vec3 vNormal;
varying vec3 vLocalPos;
varying vec3 vViewDir;

void main() {
  vec3 p = normalize(vLocalPos);
  float lat = p.y;
  // Snodgrass-Ulrich differential solar rotation (equator spins faster than poles)
  float omega = 1.0 - 0.14 * lat * lat - 0.19 * pow(lat, 4.0);
  float angle = uTime * 0.085 * omega;
  float c = cos(angle);
  float s = sin(angle);
  vec3 rotP = vec3(c * p.x - s * p.z, p.y, s * p.x + c * p.z);

  // Domain-warped convective boiling plasma granulation
  vec3 warp = vec3(
    snoise(rotP * 4.5 + vec3(0.0, uTime * 0.14, 0.0)),
    snoise(rotP * 4.5 + vec3(5.2, -uTime * 0.11, 2.7)),
    snoise(rotP * 4.5 + vec3(1.9, 3.1, uTime * 0.13))
  );
  vec3 q = rotP + 0.13 * warp;

  // Supergranulation & fine convection cells (bright granule tops, cooler dark lanes)
  float superCells = ridgedFbm(q * 3.8 + vec3(uTime * 0.06));
  float fineCells = ridgedFbm(q * 14.5 - vec3(uTime * 0.18));
  float boiling = clamp(0.45 * superCells + 0.55 * fineCells, 0.0, 1.0);

  // Mid-latitude active magnetic sunspot groups (umbral core + filamentary penumbra + hot faculae)
  float beltMask = smoothstep(0.04, 0.16, abs(lat)) * (1.0 - smoothstep(0.32, 0.58, abs(lat)));
  float spotField = snoise(rotP * 3.1 + vec3(2.1, 0.0, -uTime * 0.015));
  float spotZone = beltMask * smoothstep(0.46, 0.78, spotField);
  float umbra = smoothstep(0.55, 0.92, spotZone);
  float penumbra = smoothstep(0.18, 0.62, spotZone) * (1.0 - umbra);
  float faculae = beltMask * smoothstep(0.24, 0.50, spotField) * (1.0 - spotZone);

  // Base Planckian thermal color palette (4200 K intergranular lane -> 6400 K bright core)
  vec3 laneCol = vec3(0.76, 0.24, 0.03);
  vec3 granuleCol = vec3(1.18, 0.72, 0.24);
  vec3 hotCoreCol = vec3(1.55, 1.28, 0.86);
  vec3 col = mix(laneCol, granuleCol, smoothstep(0.18, 0.68, boiling));
  col = mix(col, hotCoreCol, smoothstep(0.68, 0.96, boiling));

  // Add bright magnetic faculae plages and darken sunspots
  col += vec3(0.55, 0.42, 0.22) * faculae * (0.6 + 0.4 * fineCells);
  float penStripe = 0.65 + 0.35 * sin(snoise(rotP * 28.0) * 14.0);
  col = mix(col, vec3(0.42, 0.14, 0.04) * penStripe, penumbra * 0.82);
  col = mix(col, vec3(0.08, 0.02, 0.005), umbra * 0.92);

  // Claret Solar Limb Darkening I(mu)
  float mu = clamp(dot(normalize(vNormal), normalize(vViewDir)), 0.0, 1.0);
  float limb = 0.28 + 0.72 * pow(mu, 0.56);
  vec3 limbTint = mix(vec3(1.12, 0.38, 0.08), vec3(1.0), smoothstep(0.0, 0.45, mu));
  col *= limb * limbTint;

  // Chromospheric hot limb ignition rim
  float rim = pow(1.0 - mu, 3.6);
  col += vec3(1.45, 0.44, 0.08) * rim * (0.55 + 0.45 * fineCells);

  gl_FragColor = vec4(col * uExposure, 1.0);
}
`;

export const sunChromosphereVertexShader = /* glsl */ `
${GLSL_NOISE_COMMON}

uniform float uTime;
varying vec3 vNormal;
varying vec3 vLocalPos;
varying vec3 vViewDir;

void main() {
  vLocalPos = normalize(position);
  // Subtle dynamic spicule radial breathing displacement along surface normal
  float spicule = fbm(vLocalPos * 10.0 + vec3(uTime * 0.65, -uTime * 0.42, uTime * 0.3));
  vec3 displaced = position + normal * (0.014 + 0.022 * max(0.0, spicule));
  vec4 worldPos = modelMatrix * vec4(displaced, 1.0);
  vNormal = normalize(normalMatrix * normal);
  vec4 mvPos = viewMatrix * worldPos;
  vViewDir = normalize(-mvPos.xyz);
  gl_Position = projectionMatrix * mvPos;
}
`;

export const sunChromosphereFragmentShader = /* glsl */ `
${GLSL_NOISE_COMMON}

uniform float uTime;
uniform float uExposure;

varying vec3 vNormal;
varying vec3 vLocalPos;
varying vec3 vViewDir;

void main() {
  float mu = clamp(dot(normalize(vNormal), normalize(vViewDir)), 0.0, 1.0);
  // Concentrated at the solar limb as translucent rising H-alpha spicules & plasma wisps
  float limbRing = pow(1.0 - mu, 2.2) * smoothstep(0.0, 0.16, mu + 0.05);
  vec3 p = normalize(vLocalPos);
  float plume = ridgedFbm(p * 8.5 + vec3(uTime * 0.48, -uTime * 0.35, uTime * 0.25));
  float wisps = smoothstep(0.26, 0.85, plume);

  vec3 col = mix(vec3(1.15, 0.20, 0.03), vec3(1.65, 0.72, 0.22), wisps);
  float alpha = limbRing * (0.28 + 0.72 * wisps);
  gl_FragColor = vec4(col * alpha * uExposure, alpha);
}
`;

// Sculpted 3D Arching Solar Prominences & Magnetic Coronal Flame Loops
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

  // Dynamic Magnetohydrodynamic (MHD) wave oscillation peaking near loop apex
  float apexFactor = sin(aArcT * 3.14159265);
  float wave = snoise(vec3(position * 1.8 + vec3(uTime * 0.9, aStrandSeed * 4.1, -uTime * 0.75)));
  float gust = snoise(vec3(position * 4.2 - vec3(uTime * 1.4, 0.0, uTime * 1.1)));

  vec3 normPos = normalize(position + vec3(0.0001));
  vec3 animPos = position + normal * (wave * 0.045 * apexFactor) + normPos * (max(0.0, gust) * 0.08 * apexFactor);

  vec4 worldPos = modelMatrix * vec4(animPos, 1.0);
  vec4 mvPos = viewMatrix * worldPos;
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
  // Plasma packets racing along magnetic flux loop from one sunspot footpoint to the other
  float flow = fract(vArcT * 2.5 - uTime * (0.45 + 0.35 * fract(vSeed * 13.7)) + vSeed);
  float reverseFlow = fract((1.0 - vArcT) * 2.0 - uTime * 0.38 + vSeed * 0.5);
  float turbulence = snoise(vec3(vArcT * 11.0 - uTime * 1.7, vUv.y * 6.0, vSeed * 9.0));

  float packet = exp(-pow(flow - 0.5, 2.0) * 18.0) + 0.65 * exp(-pow(reverseFlow - 0.5, 2.0) * 14.0);
  float coreTube = smoothstep(0.95, 0.12, abs(vUv.y - 0.5) * 2.0);
  float footHot = pow(1.0 - sin(vArcT * 3.14159265), 1.4);

  // Hot footpoints (#fff0bf) -> vivid solar prominence orange (#ff5a12) -> deep H-alpha crimson-rose (#e81e4a)
  vec3 crimson = vec3(1.15, 0.14, 0.24);
  vec3 orangeFlame = vec3(1.55, 0.48, 0.08);
  vec3 whiteHot = vec3(1.75, 1.28, 0.72);

  float heat = clamp(0.45 * packet + 0.55 * footHot + 0.22 * turbulence, 0.0, 1.0);
  vec3 col = mix(crimson, orangeFlame, smoothstep(0.1, 0.65, heat));
  col = mix(col, whiteHot, smoothstep(0.65, 1.0, heat));

  float lick = smoothstep(-0.35, 0.55, turbulence + 0.4 * packet);
  float alpha = coreTube * (0.35 + 0.65 * lick) * (0.65 + 0.35 * (1.0 - vFresnel));
  // Soft fade right inside photosphere anchor
  alpha *= smoothstep(0.0, 0.06, vArcT) * smoothstep(1.0, 0.94, vArcT);

  if (alpha < 0.015) discard;
  gl_FragColor = vec4(col * alpha * uExposure * 1.25, alpha);
}
`;

// Volumetric Radial Solar Corona + Dynamic Helmet Streamers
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
  if (r > 1.0) discard;

  float theta = atan(d.y, d.x);
  // Radial streamer rays sweeping outward smoothly
  float raysA = snoise(vec3(cos(theta) * 4.5, sin(theta) * 4.5, r * 2.5 - uTime * 0.28));
  float raysB = snoise(vec3(cos(theta) * 11.0, sin(theta) * 11.0, r * 4.0 - uTime * 0.52));
  float streamers = 0.55 + 0.45 * clamp(0.6 * raysA + 0.4 * raysB, -1.0, 1.0);

  // Equatorial streamer belt boost (butterfly diagram magnetic dipole bias)
  float eqBias = 0.65 + 0.45 * pow(abs(cos(theta)), 1.6);

  float innerGlow = exp(-max(0.0, r - 0.16) * 8.2);
  float outerCorona = exp(-max(0.0, r - 0.16) * 3.3) * streamers * eqBias;
  float edgeFade = smoothstep(1.0, 0.38, r);

  vec3 col = mix(vec3(1.15, 0.42, 0.09), vec3(1.55, 1.08, 0.58), innerGlow);
  float intensity = (innerGlow * 0.85 + outerCorona * 0.48) * edgeFade;
  if (intensity < 0.008) discard;

  gl_FragColor = vec4(col * intensity * uExposure, intensity);
}
`;

// Parker Spiral Magnetic Field & Wavy Heliospheric Current Sheet ("Ballerina Skirt")
export const heliosphericSheetVertexShader = /* glsl */ `
uniform float uTime;
varying vec3 vLocalPos;
varying float vWave;

void main() {
  vLocalPos = position;
  float r = length(position.xz);
  float phi = atan(position.z, position.x);
  // Parker spiral phase lag: φ_spiral = φ - r * Ω / v_wind
  float wave = sin(phi * 2.0 - r * 0.18 + uTime * 0.55) * (0.04 + 0.08 * smoothstep(2.0, 45.0, r));
  vWave = wave;
  vec3 displaced = vec3(position.x, position.y + wave * 3.2, position.z);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(displaced, 1.0);
}
`;

export const heliosphericSheetFragmentShader = /* glsl */ `
uniform float uTime;
varying vec3 vLocalPos;
varying float vWave;

void main() {
  float r = length(vLocalPos.xz);
  float phi = atan(vLocalPos.z, vLocalPos.x);
  float spiralLine = pow(0.5 + 0.5 * cos(phi * 4.0 - r * 0.22 + uTime * 0.7), 6.0);
  float radialFade = smoothstep(3.0, 12.0, r) * (1.0 - smoothstep(42.0, 95.0, r));
  vec3 col = mix(vec3(0.28, 0.56, 1.0), vec3(1.0, 0.58, 0.22), 0.5 + 0.5 * sin(vWave * 8.0));
  float alpha = radialFade * (0.045 + 0.14 * spiralLine);
  if (alpha < 0.006) discard;
  gl_FragColor = vec4(col, alpha);
}
`;
