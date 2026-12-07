import { GLSL_NOISE_COMMON } from './noiseGLSL.js';

export const milkyWayDiskVertexShader = /* glsl */ `
varying vec2 vDiskUV;

void main() {
  // Normalized disk coordinates [-1, +1] across 124-unit (124 kly) diameter plane
  vDiskUV = position.xz / 62.0;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

// 1. Photorealistic Milky Way SBbc Continuum Shader calibrated to NASA/Spitzer milkyway.jpg:
// - Compact creamy-ivory 27 deg oval bar (#fff7df -> #dfb26e) with delicate inner swirling dust wisps
// - Clean high-contrast 2 major arms (Scutum-Centaurus & Perseus) + 2 minor arms + Orion Spur at R0 = 26.67 kly
// - Crisp dark reddish-brown inner concave Beer-Lambert dust lanes + feathered spurs + subtle rose H-II beads
export const milkyWayDiskFragmentShader = /* glsl */ `
${GLSL_NOISE_COMMON}

uniform float uTime;
uniform float uOpacity;
uniform float uHollowCore;
uniform float uNfwHalo;

varying vec2 vDiskUV;

void main() {
  float r = length(vDiskUV);
  if (r > 0.98) discard;

  float theta = atan(vDiskUV.y, vDiskUV.x);

  // Compact Glowing Oval 27° Galactic Bar
  float barAngle = 0.4712389;
  float cb = cos(barAngle);
  float sb = sin(barAngle);
  vec2 barXY = vec2(cb * vDiskUV.x + sb * vDiskUV.y, -sb * vDiskUV.x + cb * vDiskUV.y);
  float bx = barXY.x / 0.205;
  float by = barXY.y / 0.084;
  float barEllip = sqrt(bx * bx + by * by);
  float barCore = exp(-barEllip * barEllip * 1.85) * (1.0 - smoothstep(0.22, 0.31, r));
  float sgrNuclear = exp(-r * r * 210.0);

  // Internal bar spiral dust swirls
  float barSwirl = snoise(vec3(barXY * 28.0 + vec2(sin(barEllip * 9.0), cos(barEllip * 9.0)) * 0.3, 1.4));
  float barDust = smoothstep(0.28, 0.72, barSwirl) * smoothstep(0.025, 0.13, r) * (1.0 - smoothstep(0.15, 0.22, r));

  // Tight logarithmic spiral arms (12.5° pitch -> cot(12.5) = 4.51)
  float logR = log(max(r, 0.105) / 0.15);
  float warpNoise = snoise(vec3(vDiskUV * 4.2, 0.5)) * 0.12 + snoise(vec3(vDiskUV * 11.0, 2.1)) * 0.05;
  float phaseMaj = 2.0 * ((theta - barAngle) - 4.51 * logR + warpNoise);
  float phaseMin = 2.0 * ((theta - barAngle) - 4.51 * logR + 1.57 + warpNoise * 1.15);

  float armMajor = pow(max(0.0, 0.5 + 0.5 * cos(phaseMaj)), 2.4);
  float armFeather = pow(max(0.0, 0.5 + 0.5 * cos(phaseMaj * 2.0 + 1.15)), 3.6) * 0.34;
  float armMinor = pow(max(0.0, 0.5 + 0.5 * cos(phaseMin)), 3.2) * 0.50;

  // Orion-Cygnus Spur centered cleanly through Sun (-0.513, 0) between Sagittarius & Perseus
  float spurRing = exp(-pow((r - 0.505) / 0.068, 2.0));
  float spurArc = exp(-pow(sin((theta - 3.14159) - 2.6 * log(max(r, 0.25) / 0.505)) * 2.8, 2.0));
  float orionSpur = spurRing * spurArc * 0.72;

  float clump = 0.56 + 0.44 * fbm(vec3(vDiskUV * 18.0, 0.7));
  float fineSpurs = 0.74 + 0.26 * ridgedFbm(vec3(vDiskUV * 26.0, 3.1));

  float armEnv = smoothstep(0.14, 0.27, r) * (1.0 - smoothstep(0.70, 0.94, r));
  float armIntensity = armEnv * clamp((armMajor + armFeather + armMinor + orionSpur) * clump * fineSpurs, 0.0, 1.32);

  // Dark Reddish-Brown Concave Inner-Edge Beer-Lambert Dust Lanes
  float dustRidge = cos(phaseMaj - 0.50);
  float dustFeather = ridgedFbm(vec3(vDiskUV * 22.0, 4.8));
  float dustLane = armEnv * smoothstep(0.22, 0.86, dustRidge) * smoothstep(0.28, 0.78, dustFeather);
  dustLane = clamp(dustLane * 0.95 + barDust * 0.62, 0.0, 0.90);

  // Rose H-II Emission Beads along outer edges of dust lanes
  float hiiCell = smoothstep(0.66, 0.89, snoise(vec3(vDiskUV * 36.0, 5.2)));
  float hiiKnots = armEnv * pow(max(0.0, 0.5 + 0.5 * cos(phaseMaj + 0.16)), 2.8) * hiiCell;

  // Unresolved velvet slate-blue outer disk haze
  float baseDisk = exp(-r * 2.75) * (1.0 - smoothstep(0.68, 0.94, r));
  float outerVelvet = smoothstep(0.28, 0.72, r) * (1.0 - smoothstep(0.76, 0.96, r)) * (0.55 + 0.45 * fbm(vec3(vDiskUV * 4.5, 1.1)));

  float hollowFactor = 1.0;
  if (uHollowCore > 0.01) {
    float hole = smoothstep(0.08, 0.30, r);
    hollowFactor = mix(1.0, 0.12 + 0.88 * hole, uHollowCore);
    float ringWave = 0.55 + 0.45 * sin(r * 28.0 - uTime * 2.0 + fbm(vec3(vDiskUV * 9.0, 0.0)) * 4.0);
    armIntensity *= mix(1.0, 0.55 + 0.85 * ringWave, uHollowCore * 0.7);
  }

  vec3 coreCol = vec3(1.00, 0.97, 0.88);
  vec3 barCol = vec3(0.95, 0.80, 0.52);
  vec3 armBlue = vec3(0.56, 0.71, 0.94);
  vec3 velvetCol = vec3(0.26, 0.34, 0.52);
  vec3 dustCol = vec3(0.11, 0.045, 0.025);
  vec3 hiiCol = vec3(1.00, 0.32, 0.52);

  vec3 col = velvetCol * (baseDisk * 0.58 + outerVelvet * 0.38);
  col += armBlue * armIntensity * 0.74;
  col += hiiCol * hiiKnots * 0.88;
  col += barCol * barCore * 0.95;
  col += coreCol * sgrNuclear * 1.05;

  float transmittance = exp(-dustLane * 1.65);
  col = mix(dustCol, col * transmittance, transmittance);
  col *= mix(0.86, 1.02, uNfwHalo) * hollowFactor;

  float alpha = clamp((barCore * 0.94 + sgrNuclear + armIntensity * 0.68 + baseDisk * 0.48 + outerVelvet * 0.25) * uOpacity, 0.0, 0.94);
  alpha *= (1.0 - smoothstep(0.80, 0.97, r));
  if (alpha < 0.008) discard;

  gl_FragColor = vec4(col, alpha);
}
`;

// 2. Morphologically Distinct External Galaxies Shader (`uGalaxyType`):
//   0 = Andromeda M31 (SA(s)b unbarred grand concentric dusty golden-to-ice-blue spiral rings)
//   1 = Triangulum M33 (SA(s)cd small core, wide flocculent open blue arms + vivid H-II magenta complexes)
//   2 = Giant Elliptical (M87 / NGC 205 smooth warm golden-amber spheroidal de Vaucouleurs profile)
export const externalGalaxyVertexShader = /* glsl */ `
varying vec2 vUV;
void main() {
  vUV = uv * 2.0 - 1.0;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

export const externalGalaxyFragmentShader = /* glsl */ `
${GLSL_NOISE_COMMON}

uniform int uGalaxyType;
uniform float uOpacity;
uniform float uSeed;

varying vec2 vUV;

void main() {
  float r = length(vUV);
  if (r > 0.98) discard;
  float theta = atan(vUV.y, vUV.x);

  vec3 col = vec3(0.0);
  float alpha = 0.0;

  if (uGalaxyType == 0) {
    // Andromeda M31 SA(s)b: Large smooth elliptical golden-peach bulge + tightly wound dusty rings
    float bulge = exp(-r * r * 14.5) + exp(-r * 6.5) * 0.45;
    float logR = log(max(r, 0.08) / 0.14);
    float ringPhase = 2.0 * (theta - 7.8 * logR + 0.18 * snoise(vec3(vUV * 4.5, uSeed)));
    float rings = pow(max(0.0, 0.5 + 0.5 * cos(ringPhase)), 2.2) * smoothstep(0.16, 0.34, r);
    float clumps = 0.55 + 0.45 * fbm(vec3(vUV * 14.0, uSeed + 2.0));
    float dust = smoothstep(0.25, 0.85, cos(ringPhase - 0.55)) * smoothstep(0.15, 0.35, r) * ridgedFbm(vec3(vUV * 18.0, uSeed));

    vec3 m31Core = vec3(1.0, 0.93, 0.78);
    vec3 m31Disk = vec3(0.84, 0.86, 0.96);
    vec3 m31Outer = vec3(0.58, 0.74, 0.98);
    col = mix(m31Disk, m31Outer, smoothstep(0.35, 0.82, r)) * rings * clumps * 0.85;
    col += m31Core * bulge * 0.95;
    col *= exp(-dust * 1.4);
    alpha = clamp((bulge * 0.88 + rings * clumps * 0.58) * (1.0 - smoothstep(0.75, 0.98, r)) * uOpacity, 0.0, 0.95);
  } else if (uGalaxyType == 1) {
    // Triangulum M33 SA(s)cd: Very tiny core, wide loose ragged open arms + vibrant pink H-II knots
    float core = exp(-r * r * 42.0);
    float logR = log(max(r, 0.08) / 0.12);
    float armA = pow(max(0.0, 0.5 + 0.5 * cos(2.0 * (theta - 2.35 * logR + fbm(vec3(vUV * 3.8, uSeed)) * 0.35))), 2.0);
    float floc = 0.45 + 0.55 * fbm(vec3(vUV * 12.0, uSeed));
    float hii = smoothstep(0.62, 0.88, snoise(vec3(vUV * 20.0, uSeed + 5.0))) * armA;

    vec3 openBlue = vec3(0.55, 0.78, 1.0);
    vec3 hAlpha = vec3(1.0, 0.34, 0.62);
    vec3 softCore = vec3(1.0, 0.92, 0.80);
    col = openBlue * armA * floc * 0.92 + hAlpha * hii * 0.95 + softCore * core;
    alpha = clamp((core * 0.85 + armA * floc * 0.68) * (1.0 - smoothstep(0.65, 0.98, r)) * uOpacity, 0.0, 0.92);
  } else {
    // Smooth Elliptical Galaxy (M32 / M110 / M87 Virgo): De Vaucouleurs golden-ivory spheroid
    float profile = exp(-pow(r * 2.8, 0.85));
    col = mix(vec3(0.88, 0.68, 0.44), vec3(1.0, 0.95, 0.84), exp(-r * 3.5)) * profile;
    alpha = clamp(profile * 0.85 * (1.0 - smoothstep(0.70, 0.98, r)) * uOpacity, 0.0, 0.92);
  }

  if (alpha < 0.008) discard;
  gl_FragColor = vec4(col, alpha);
}
`;

export const fermiBubbleVertexShader = /* glsl */ `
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

export const fermiBubbleFragmentShader = /* glsl */ `
${GLSL_NOISE_COMMON}

uniform float uTime;
uniform float uOpacity;

varying vec3 vNormal;
varying vec3 vLocalPos;
varying vec3 vViewDir;

void main() {
  float mu = abs(dot(normalize(vNormal), normalize(vViewDir)));
  float edge = pow(1.0 - mu, 1.85);
  float plasma = 0.55 + 0.45 * fbm(vLocalPos * 0.25 + vec3(0.0, -sign(vLocalPos.y) * uTime * 0.14, 0.0));
  vec3 col = mix(vec3(0.54, 0.22, 0.84), vec3(0.90, 0.36, 0.62), edge);
  float alpha = (0.06 + 0.28 * edge) * plasma * uOpacity;
  if (alpha < 0.006) discard;
  gl_FragColor = vec4(col * alpha, alpha);
}
`;
