import { GLSL_NOISE_COMMON } from './noiseGLSL.js';

export const milkyWayDiskVertexShader = /* glsl */ `
varying vec2 vDiskXZ;

void main() {
  vDiskXZ = position.xz;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

// Calibrated directly to uploaded NASA/JPL Spitzer milkyway.jpg:
// - Creamy gold-white 27° elongated central boxy/peanut bar (#fff5da -> #dfaf6b) with fine internal dust wisps
// - Two dominant major arms emerging from bar tips (Scutum-Centaurus & Perseus, ~12.5° pitch)
// - Two minor arms (Sagittarius-Carina & Norma-Outer) + Orion Spur pocket at ~51% radius
// - Fine reddish-brown inner-edge dust lanes + delicate rose-pink H-II beads along downstream edges
// - Smooth velvety slate-blue unresolved disk halo tapering cleanly to pitch black (#020308)
export const milkyWayDiskFragmentShader = /* glsl */ `
${GLSL_NOISE_COMMON}

uniform float uTime;
uniform float uOpacity;
uniform float uHollowCore;
uniform float uNfwHalo;

varying vec2 vDiskXZ;

void main() {
  float r = length(vDiskXZ);
  if (r > 1.0) discard;

  float theta = atan(vDiskXZ.y, vDiskXZ.x);
  float rotTheta = theta - uTime * 0.010;

  // 27 deg central boxy/peanut bar
  float barAngle = 0.4712389;
  float cb = cos(barAngle);
  float sb = sin(barAngle);
  vec2 barXY = vec2(cb * vDiskXZ.x + sb * vDiskXZ.y, -sb * vDiskXZ.x + cb * vDiskXZ.y);
  float bx = barXY.x / 0.24;
  float by = barXY.y / 0.105;
  float barEllip = sqrt(bx * bx + by * by);
  float barBox = pow(pow(abs(bx), 3.0) + pow(abs(by), 3.0), 1.0 / 3.0);
  float barDist = mix(barEllip, barBox, 0.36);
  float barGlow = exp(-barDist * barDist * 1.48) * (1.0 - smoothstep(0.30, 0.40, r));
  float coreNuclear = exp(-r * r * 140.0);

  // Subtle swirl dust wisps inside the bar (visible in milkyway.jpg)
  float barDustNoise = snoise(vec3(barXY * 20.0, 1.7));
  float barDust = smoothstep(0.28, 0.72, barDustNoise) * smoothstep(0.03, 0.16, r) * (1.0 - smoothstep(0.18, 0.26, r));

  // Logarithmic spirals calibrated to bar ends: cot(12.5 deg) ≈ 4.51
  float logR = log(max(r, 0.12) / 0.155);
  float majorPhase = 2.0 * ((rotTheta - barAngle) - 4.51 * logR + 0.11 * snoise(vec3(vDiskXZ * 4.2, 0.5)));
  float minorPhase = 2.0 * ((rotTheta - barAngle) - 4.51 * logR + 1.57 + 0.13 * snoise(vec3(vDiskXZ * 5.0, 2.3)));

  float mainArms = pow(max(0.0, 0.5 + 0.5 * cos(majorPhase)), 2.1);
  float minorArms = pow(max(0.0, 0.5 + 0.5 * cos(minorPhase)), 2.9) * 0.56;

  // Orion-Cygnus Spur: branching cleanly around Sun's R0 ≈ 0.513 (-X side in galactocentric coords)
  float spurRing = exp(-pow((r - 0.50) / 0.082, 2.0));
  float spurAngle = rotTheta - 3.14159; // centered toward -X (Sun side!)
  float spurArc = exp(-pow(sin(spurAngle - 2.4 * log(max(r, 0.25) / 0.50)) * 2.6, 2.0));
  float orionSpur = spurRing * spurArc * 0.74;

  float armMask = smoothstep(0.15, 0.30, r) * (1.0 - smoothstep(0.76, 0.98, r));
  float armIntensity = armMask * clamp(mainArms + minorArms + orionSpur, 0.0, 1.25);

  // Inner-edge Beer-Lambert dark reddish-brown dust lanes
  float dustShift = cos(majorPhase - 0.58);
  float dustFilament = ridgedFbm(vec3(vDiskXZ * 14.0, 4.2));
  float dustLane = armMask * smoothstep(0.32, 0.90, dustShift) * smoothstep(0.30, 0.80, dustFilament);
  dustLane = clamp(dustLane + barDust * 0.55, 0.0, 0.88);

  // Subtle rose-magenta H-II emission knots beading the outer dust-lane ridge
  float hiiCell = smoothstep(0.62, 0.88, snoise(vec3(vDiskXZ * 26.0, 3.1)));
  float hiiBeads = armMask * pow(max(0.0, 0.5 + 0.5 * cos(majorPhase + 0.18)), 3.2) * hiiCell;

  // Silky slate-blue unresolved starlight haze from milkyway.jpg
  float diffuseDisk = exp(-r * 2.45) * (1.0 - smoothstep(0.72, 0.98, r));
  float outerSilk = smoothstep(0.34, 0.74, r) * (1.0 - smoothstep(0.80, 0.99, r)) * (0.48 + 0.52 * fbm(vec3(vDiskXZ * 5.5, 0.9)));

  float hollowFactor = 1.0;
  if (uHollowCore > 0.01) {
    float hole = smoothstep(0.08, 0.30, r);
    hollowFactor = mix(1.0, 0.14 + 0.86 * hole, uHollowCore);
    float disruption = 0.5 + 0.5 * sin(r * 25.0 - uTime * 2.1 + fbm(vec3(vDiskXZ * 8.5, 0.0)) * 4.5);
    armIntensity *= mix(1.0, 0.55 + 0.85 * disruption, uHollowCore * 0.7);
  }

  vec3 coreCol = vec3(1.00, 0.96, 0.85);
  vec3 barCol = vec3(0.94, 0.78, 0.49);
  vec3 armBlue = vec3(0.60, 0.75, 0.96);
  vec3 hazeCol = vec3(0.30, 0.40, 0.58);
  vec3 dustCol = vec3(0.16, 0.07, 0.04);
  vec3 hiiCol = vec3(1.0, 0.36, 0.55);

  vec3 col = hazeCol * (diffuseDisk * 0.65 + outerSilk * 0.40);
  col += armBlue * armIntensity * 0.76;
  col += hiiCol * hiiBeads * 0.85;
  col += barCol * barGlow * 0.94;
  col += coreCol * coreNuclear * 1.12;

  float transmittance = exp(-dustLane * 1.45);
  col = mix(dustCol, col * transmittance, transmittance);
  col *= mix(0.88, 1.05, uNfwHalo) * hollowFactor;

  float alpha = clamp((barGlow * 0.96 + coreNuclear + armIntensity * 0.68 + diffuseDisk * 0.52 + outerSilk * 0.28) * uOpacity, 0.0, 0.95);
  alpha *= (1.0 - smoothstep(0.84, 1.0, r));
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
  float edge = pow(1.0 - mu, 1.75);
  float plasma = 0.55 + 0.45 * fbm(vLocalPos * 0.25 + vec3(0.0, -sign(vLocalPos.y) * uTime * 0.16, 0.0));
  vec3 col = mix(vec3(0.56, 0.20, 0.86), vec3(0.92, 0.36, 0.64), edge);
  float alpha = (0.08 + 0.36 * edge) * plasma * uOpacity;
  if (alpha < 0.006) discard;
  gl_FragColor = vec4(col * alpha, alpha);
}
`;
