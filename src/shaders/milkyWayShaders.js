import { GLSL_NOISE_COMMON } from './noiseGLSL.js';

export const milkyWayDiskVertexShader = /* glsl */ `
varying vec2 vDiskXZ;
varying vec3 vLocalPos;

void main() {
  vLocalPos = position;
  vDiskXZ = position.xz;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

// Direct visual calibration to the Spitzer SBbc Milky Way illustration:
// - Creamy gold-white 27° elongated central boxy/peanut bar (#ffefcb -> #e2b06b)
// - Subtle dust tendrils spiraling inside the bar ends
// - 2 dominant major logarithmic arms (Scutum-Centaurus, Perseus) + 2 minor arms + Orion Spur
// - Crisp dark reddish-brown inner-edge Beer-Lambert dust lanes (Great Rift)
// - Velvety unresolved silver-blue outer disk haze fading into #020306
// - Supports uHollowCore dispersion wave & central depletion when Preset 3 toggles!
export const milkyWayDiskFragmentShader = /* glsl */ `
${GLSL_NOISE_COMMON}

uniform float uTime;
uniform float uOpacity;
uniform float uHollowCore;
uniform float uNfwHalo;

varying vec2 vDiskXZ;

void main() {
  float r = length(vDiskXZ); // normalized disk radius in [0, 1] (~65 kly)
  if (r > 1.0) discard;

  float theta = atan(vDiskXZ.y, vDiskXZ.x);
  // Slow differential galactic rotation cue
  float rotTheta = theta - uTime * 0.014;

  // 27 deg central boxy/peanut bar coordinate frame
  float barAngle = 0.4712; // 27 deg
  float cb = cos(barAngle);
  float sb = sin(barAngle);
  vec2 barXY = vec2(cb * vDiskXZ.x + sb * vDiskXZ.y, -sb * vDiskXZ.x + cb * vDiskXZ.y);
  // Boxy-peanut factor (x^4 + y^4 blended with ellipse)
  float bx = barXY.x / 0.245;
  float by = barXY.y / 0.108;
  float barEllip = sqrt(bx * bx + by * by);
  float barBox = pow(pow(abs(bx), 3.0) + pow(abs(by), 3.0), 1.0 / 3.0);
  float barDist = mix(barEllip, barBox, 0.35);
  float barGlow = exp(-barDist * barDist * 1.45) * (1.0 - smoothstep(0.32, 0.42, r));
  float coreNuclear = exp(-r * r * 145.0);

  // Subtle dark swirl dust filaments inside bar core (visible in reference image)
  float barDustNoise = snoise(vec3(barXY * 18.0, 1.3));
  float barDust = smoothstep(0.25, 0.72, barDustNoise) * smoothstep(0.03, 0.16, r) * (1.0 - smoothstep(0.18, 0.26, r));

  // Logarithmic spiral pattern outside bar ends (pitch angle ~12.5 deg -> k = 1/tan(12.5 deg) ≈ 4.51)
  float logR = log(max(r, 0.11) / 0.15);
  float spiralPhase = 2.0 * (rotTheta - 4.45 * logR + 0.12 * snoise(vec3(vDiskXZ * 4.5, 0.4)));
  float spiralMinorPhase = 2.0 * (rotTheta - 4.45 * logR + 1.57 + 0.15 * snoise(vec3(vDiskXZ * 5.2, 2.7)));

  // Arm ridges
  float mainArms = pow(max(0.0, 0.5 + 0.5 * cos(spiralPhase)), 2.2);
  float minorArms = pow(max(0.0, 0.5 + 0.5 * cos(spiralMinorPhase)), 3.0) * 0.55;

  // Orion-Cygnus Spur branching off between Sagittarius & Perseus around r ≈ 0.38 - 0.56
  float spurRing = exp(-pow((r - 0.44) / 0.085, 2.0));
  float spurArc = pow(max(0.0, 0.5 + 0.5 * cos(rotTheta - 4.0 * logR - 0.85)), 5.0);
  float orionSpur = spurRing * spurArc * 0.72;

  float armMask = smoothstep(0.15, 0.32, r) * (1.0 - smoothstep(0.76, 0.98, r));
  float armIntensity = armMask * clamp(mainArms + minorArms + orionSpur, 0.0, 1.25);

  // Inner-edge Beer-Lambert reddish-brown dust lanes tracing the concave side of arms
  float dustShift = cos(spiralPhase - 0.58);
  float dustFilament = ridgedFbm(vec3(vDiskXZ * 13.5, 4.2));
  float dustLane = armMask * smoothstep(0.35, 0.92, dustShift) * smoothstep(0.32, 0.82, dustFilament);
  dustLane = clamp(dustLane + barDust * 0.55, 0.0, 0.92);

  // Unresolved velvety bluish-ivory disk starlight haze
  float diffuseDisk = exp(-r * 2.55) * (1.0 - smoothstep(0.72, 0.98, r));
  // Faint outer flocculent blue halo rim
  float outerSilk = smoothstep(0.35, 0.75, r) * (1.0 - smoothstep(0.80, 0.99, r)) * (0.45 + 0.55 * fbm(vec3(vDiskXZ * 6.0, 0.9)));

  // Hollow-Core instability mode: depletes r < 0.25 core and excites frayed radial tidal ripples
  float hollowFactor = 1.0;
  if (uHollowCore > 0.01) {
    float hole = smoothstep(0.08, 0.30, r);
    hollowFactor = mix(1.0, 0.15 + 0.85 * hole, uHollowCore);
    float disruption = 0.5 + 0.5 * sin(r * 26.0 - uTime * 2.2 + fbm(vec3(vDiskXZ * 9.0, 0.0)) * 5.0);
    armIntensity *= mix(1.0, 0.55 + 0.85 * disruption, uHollowCore * 0.7);
  }

  // Reference image palette:
  // Core/Bar: warm ivory-gold (#fff1ca -> #e4ad63)
  // Arms: soft ice-blue (#9abfff -> #cfe2ff) + silver-blue disk (#4a628d)
  // Dust extinction: rich dark sienna (#2c140b)
  vec3 coreCol = vec3(1.00, 0.94, 0.80);
  vec3 barCol = vec3(0.95, 0.76, 0.46);
  vec3 armBlue = vec3(0.62, 0.78, 1.00);
  vec3 hazeCol = vec3(0.32, 0.44, 0.66);
  vec3 dustCol = vec3(0.14, 0.05, 0.025);

  vec3 col = hazeCol * (diffuseDisk * 0.62 + outerSilk * 0.38);
  col += armBlue * armIntensity * 0.78;
  col += barCol * barGlow * 0.95;
  col += coreCol * coreNuclear * 1.15;

  // Apply Beer-Lambert dust absorption
  float transmittance = exp(-dustLane * 1.55);
  col = mix(dustCol, col * transmittance, transmittance);

  // Subtle boost when NFW dark matter halo stabilizes outer disk
  col *= mix(0.86, 1.06, uNfwHalo) * hollowFactor;

  float alpha = clamp((barGlow * 0.95 + coreNuclear + armIntensity * 0.68 + diffuseDisk * 0.46 + outerSilk * 0.24) * uOpacity, 0.0, 0.96);
  alpha *= (1.0 - smoothstep(0.84, 1.0, r));
  if (alpha < 0.008) discard;

  gl_FragColor = vec4(col, alpha);
}
`;

// Bipolar Fermi Bubbles (±25,000 ly gamma-ray hourglass lobes above/below Sgr A*)
export const fermiBubbleVertexShader = /* glsl */ `
varying vec3 vNormal;
varying vec3 vLocalPos;
varying vec3 vViewDir;

void main() {
  vLocalPos = position;
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vNormal = normalize(normalMatrix * normal);
  vec4 mv = viewMatrix * wp;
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
  float edge = pow(1.0 - mu, 1.65);
  float plasma = 0.55 + 0.45 * fbm(vLocalPos * 2.2 + vec3(0.0, -sign(vLocalPos.y) * uTime * 0.18, 0.0));
  vec3 col = mix(vec3(0.62, 0.16, 0.88), vec3(1.0, 0.34, 0.62), edge);
  float alpha = (0.12 + 0.45 * edge) * plasma * uOpacity;
  if (alpha < 0.008) discard;
  gl_FragColor = vec4(col * alpha, alpha);
}
`;
