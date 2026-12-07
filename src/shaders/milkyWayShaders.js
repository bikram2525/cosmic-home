import { GLSL_NOISE_COMMON } from './noiseGLSL.js';

export const milkyWayDiskVertexShader = /* glsl */ `
varying vec2 vDiskUV;

void main() {
  // PlaneGeometry width = 124 centered at (0,0), so position.xz / 62.0 maps cleanly into [-1, 1]
  vDiskUV = position.xz / 62.0;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

// Photorealistic Spitzer SBbc Continuum Shader calibrated to uploaded milkyway.jpg:
// - Compact creamy-gold 27 deg oval bar (#fff7df -> #dfb26e) with delicate swirling bar-core dust filaments
// - Multi-frequency feathered spiral sub-filaments across Scutum-Centaurus, Perseus, Sagittarius & Norma + Orion Spur
// - Fine concave inner-edge dark reddish-brown dust veins + sparse rose H-II beads along downstream edges
// - Silky velvet slate-blue starlight disk haze tapering organically into pure deep-space black (#020308)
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
  float rotTheta = theta - uTime * 0.008;

  // 1. Compact Glowing Oval Galactic Bar (~27 deg)
  float barAngle = 0.4712389;
  float cb = cos(barAngle);
  float sb = sin(barAngle);
  vec2 barXY = vec2(cb * vDiskUV.x + sb * vDiskUV.y, -sb * vDiskUV.x + cb * vDiskUV.y);
  float bx = barXY.x / 0.21;
  float by = barXY.y / 0.088;
  float barEllip = sqrt(bx * bx + by * by);
  float barCore = exp(-barEllip * barEllip * 1.65) * (1.0 - smoothstep(0.24, 0.34, r));
  float sgrNuclear = exp(-r * r * 185.0);

  // Delicate swirling dust streaks curling inside the bar ends (characteristic of milkyway.jpg)
  float barSwirl = snoise(vec3(barXY * 26.0 + vec2(sin(barEllip * 8.0), cos(barEllip * 8.0)) * 0.35, 1.4));
  float barDust = smoothstep(0.30, 0.72, barSwirl) * smoothstep(0.025, 0.14, r) * (1.0 - smoothstep(0.16, 0.24, r));

  // 2. Feathery Multi-Filament Logarithmic Spiral Arms (pitch 12.5 deg -> cot(12.5) ≈ 4.51)
  float logR = log(max(r, 0.11) / 0.15);
  float warpNoise = snoise(vec3(vDiskUV * 3.8, 0.5)) * 0.14 + snoise(vec3(vDiskUV * 9.5, 2.1)) * 0.055;
  float phaseMaj = 2.0 * ((rotTheta - barAngle) - 4.51 * logR + warpNoise);
  float phaseMin = 2.0 * ((rotTheta - barAngle) - 4.51 * logR + 1.57 + warpNoise * 1.15);

  float armStrandA = pow(max(0.0, 0.5 + 0.5 * cos(phaseMaj)), 1.9);
  float armStrandB = pow(max(0.0, 0.5 + 0.5 * cos(phaseMaj * 2.0 + 1.1)), 3.2) * 0.35;
  float minorStrand = pow(max(0.0, 0.5 + 0.5 * cos(phaseMin)), 2.8) * 0.52;

  // Orion-Cygnus Spur: tight luminous bridge passing through Sun's exact galactocentric anchor (-0.513, 0)
  float spurRing = exp(-pow((r - 0.505) / 0.072, 2.0));
  float spurArc = exp(-pow(sin((rotTheta - 3.14159) - 2.6 * log(max(r, 0.25) / 0.505)) * 2.7, 2.0));
  float orionSpur = spurRing * spurArc * 0.72;

  // Fine clumpy star-cloud modulation so arms look mottled & gaseous rather than smooth geometry
  float clump = 0.58 + 0.42 * fbm(vec3(vDiskUV * 16.0, 0.7));
  float fineSpurs = 0.72 + 0.28 * ridgedFbm(vec3(vDiskUV * 24.0, 3.1));

  float armEnv = smoothstep(0.14, 0.28, r) * (1.0 - smoothstep(0.72, 0.94, r));
  float armIntensity = armEnv * clamp((armStrandA + armStrandB + minorStrand + orionSpur) * clump * fineSpurs, 0.0, 1.35);

  // 3. Sharp Dark Reddish-Brown Concave Inner-Edge Dust Lanes & Feathers
  float dustRidge = cos(phaseMaj - 0.52);
  float dustFeather = ridgedFbm(vec3(vDiskUV * 19.0, 4.8));
  float dustLane = armEnv * smoothstep(0.26, 0.88, dustRidge) * smoothstep(0.32, 0.80, dustFeather);
  dustLane = clamp(dustLane * 0.92 + barDust * 0.58, 0.0, 0.88);

  // 4. Compact Bead-Like Rose-Pink H-II Emission Knots along downstream dust edges
  float hiiCell = smoothstep(0.68, 0.90, snoise(vec3(vDiskUV * 34.0, 5.2)));
  float hiiKnots = armEnv * pow(max(0.0, 0.5 + 0.5 * cos(phaseMaj + 0.14)), 2.8) * hiiCell;

  // 5. Silky Velvety Unresolved Blue-Silver Outer Disk (matches reference outer glow)
  float baseDisk = exp(-r * 2.65) * (1.0 - smoothstep(0.68, 0.95, r));
  float outerVelvet = smoothstep(0.28, 0.70, r) * (1.0 - smoothstep(0.76, 0.96, r)) * (0.55 + 0.45 * fbm(vec3(vDiskUV * 4.5, 1.1)));

  // Hollow-Core Instability mode
  float hollowFactor = 1.0;
  if (uHollowCore > 0.01) {
    float hole = smoothstep(0.08, 0.30, r);
    hollowFactor = mix(1.0, 0.14 + 0.86 * hole, uHollowCore);
    float ringWave = 0.55 + 0.45 * sin(r * 28.0 - uTime * 2.0 + fbm(vec3(vDiskUV * 9.0, 0.0)) * 4.0);
    armIntensity *= mix(1.0, 0.55 + 0.85 * ringWave, uHollowCore * 0.7);
  }

  vec3 coreCol = vec3(1.00, 0.97, 0.88);
  vec3 barCol = vec3(0.95, 0.80, 0.52);
  vec3 armBlue = vec3(0.58, 0.72, 0.94);
  vec3 velvetCol = vec3(0.28, 0.36, 0.54);
  vec3 dustCol = vec3(0.14, 0.06, 0.035);
  vec3 hiiCol = vec3(1.00, 0.34, 0.52);

  vec3 col = velvetCol * (baseDisk * 0.62 + outerVelvet * 0.42);
  col += armBlue * armIntensity * 0.74;
  col += hiiCol * hiiKnots * 0.92;
  col += barCol * barCore * 0.96;
  col += coreCol * sgrNuclear * 1.12;

  float transmittance = exp(-dustLane * 1.50);
  col = mix(dustCol, col * transmittance, transmittance);
  col *= mix(0.88, 1.04, uNfwHalo) * hollowFactor;

  float alpha = clamp((barCore * 0.96 + sgrNuclear + armIntensity * 0.70 + baseDisk * 0.52 + outerVelvet * 0.28) * uOpacity, 0.0, 0.95);
  alpha *= (1.0 - smoothstep(0.82, 0.98, r));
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
  float alpha = (0.06 + 0.30 * edge) * plasma * uOpacity;
  if (alpha < 0.006) discard;
  gl_FragColor = vec4(col * alpha, alpha);
}
`;
