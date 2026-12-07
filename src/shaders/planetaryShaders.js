import { GLSL_NOISE_COMMON } from './noiseGLSL.js';

export const planetVertexShader = /* glsl */ `
varying vec3 vNormalWorld;
varying vec3 vWorldPos;
varying vec3 vLocalPos;

void main() {
  vLocalPos = normalize(position);
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vWorldPos = wp.xyz;
  vNormalWorld = normalize(mat3(modelMatrix) * normal);
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`;

// Unified physically-shaded planetary shader indexed by uPlanetKind:
// 0=Mercury, 1=Venus, 2=Earth, 3=Mars, 4=Jupiter, 5=Saturn, 6=Uranus, 7=Neptune,
// 8=Moon, 9=Io, 10=Icy(Europa/Enceladus/Eris), 11=Titan, 12=Pluto, 13=Asteroid
export const planetFragmentShader = /* glsl */ `
${GLSL_NOISE_COMMON}

uniform int uPlanetKind;
uniform vec3 uSunWorldPos;
uniform float uTime;
uniform float uExposure;

varying vec3 vNormalWorld;
varying vec3 vWorldPos;
varying vec3 vLocalPos;

float craterField(vec3 p, float scale) {
  vec3 gp = p * scale;
  vec3 cell = floor(gp);
  vec3 f = fract(gp);
  float best = 9.0;
  for (int x = -1; x <= 1; x++) {
    for (int y = -1; y <= 1; y++) {
      for (int z = -1; z <= 1; z++) {
        vec3 off = vec3(float(x), float(y), float(z));
        vec3 cid = cell + off;
        vec3 rnd = fract(sin(vec3(
          dot(cid, vec3(127.1, 311.7, 74.7)),
          dot(cid, vec3(269.5, 183.3, 246.1)),
          dot(cid, vec3(113.5, 271.9, 124.6))
        )) * 43758.5453);
        float d = length(off + rnd - f);
        best = min(best, d);
      }
    }
  }
  float bowl = smoothstep(0.08, 0.42, best);
  float rim = exp(-pow((best - 0.42) / 0.09, 2.0));
  return (1.0 - bowl) * -0.35 + rim * 0.45;
}

void main() {
  vec3 N = normalize(vNormalWorld);
  vec3 L = normalize(uSunWorldPos - vWorldPos);
  vec3 V = normalize(cameraPosition - vWorldPos);
  vec3 p = normalize(vLocalPos);

  float NdotL = dot(N, L);
  float diffuse = smoothstep(-0.08, 0.98, NdotL);
  float nightMask = smoothstep(0.06, -0.18, NdotL);
  float fresnel = pow(1.0 - max(dot(N, V), 0.0), 3.4);

  vec3 albedo = vec3(0.5);
  vec3 emissive = vec3(0.0);
  vec3 atmosRim = vec3(0.0);
  float specMask = 0.0;
  float roughness = 0.72;

  if (uPlanetKind == 0) {
    // Mercury: heavily cratered silicate regolith + Caloris basin contrast
    float c1 = craterField(p, 5.5);
    float c2 = craterField(p + 0.3, 14.0);
    float n = fbm(p * 3.8);
    float heat = clamp(0.4 + 0.35 * n + 0.35 * c1 + 0.2 * c2, 0.0, 1.0);
    albedo = mix(vec3(0.24, 0.22, 0.21), vec3(0.56, 0.53, 0.49), heat);
    atmosRim = vec3(0.18, 0.16, 0.14) * 0.12 * fresnel;
  } else if (uPlanetKind == 1) {
    // Venus: dense sulfur-gold super-rotating Y-wave cloud deck
    float lat = p.y;
    float lon = atan(p.z, p.x);
    float band = fbm(vec3(p.x * 2.5, lat * 6.5, p.z * 2.5) + vec3(uTime * 0.08, 0.0, 0.0));
    float yWave = sin(lon * 2.0 + uTime * 0.15 + band * 3.2) * (1.0 - lat * lat);
    float v = clamp(0.52 + 0.3 * band + 0.18 * yWave, 0.0, 1.0);
    albedo = mix(vec3(0.68, 0.50, 0.24), vec3(0.95, 0.85, 0.62), v);
    atmosRim = vec3(1.0, 0.84, 0.52) * fresnel * 0.75 * max(0.2, diffuse);
    roughness = 0.85;
  } else if (uPlanetKind == 2) {
    // Earth: continents, mountains, GGX specular ocean, swirling cloud deck, city lights & aurora
    float cont = fbm(p * 2.25 + vec3(0.6, 0.2, -0.4));
    float detail = fbm(p * 9.5);
    float elev = cont + 0.22 * detail;
    bool isLand = elev > 0.03;

    if (isLand) {
      float forest = smoothstep(0.03, 0.32, elev) * (1.0 - smoothstep(0.35, 0.75, abs(p.y)));
      float desert = smoothstep(0.15, 0.42, abs(p.y)) * (1.0 - smoothstep(0.42, 0.62, abs(p.y))) * smoothstep(-0.1, 0.4, detail);
      vec3 rock = mix(vec3(0.16, 0.34, 0.14), vec3(0.62, 0.54, 0.34), desert);
      rock = mix(rock, vec3(0.52, 0.50, 0.48), smoothstep(0.28, 0.55, elev));
      albedo = mix(vec3(0.12, 0.28, 0.12), rock, forest + 0.4);
      specMask = 0.08;
      roughness = 0.78;
    } else {
      float shelf = smoothstep(-0.22, 0.03, elev);
      albedo = mix(vec3(0.02, 0.09, 0.24), vec3(0.05, 0.24, 0.46), shelf);
      specMask = 0.92;
      roughness = 0.18;
    }

    // Polar ice sheets
    float polar = smoothstep(0.76, 0.90, abs(p.y) + 0.08 * detail);
    albedo = mix(albedo, vec3(0.92, 0.95, 0.99), polar);
    specMask *= (1.0 - polar);

    // Dynamic swirling clouds + cloud shadow
    vec3 cloudP = vec3(p.x * 3.4 + uTime * 0.025, p.y * 4.2, p.z * 3.4 - uTime * 0.02);
    float clouds = smoothstep(0.06, 0.52, fbm(cloudP) + 0.32 * fbm(cloudP * 2.8));
    albedo = mix(albedo, vec3(0.96, 0.98, 1.0), clouds * 0.82);
    specMask *= (1.0 - clouds * 0.85);

    // Night-side city clusters & polar aurora oval
    if (isLand) {
      float urban = smoothstep(0.45, 0.76, snoise(p * 26.0)) * (1.0 - polar) * (1.0 - smoothstep(0.55, 0.78, abs(p.y)));
      emissive += vec3(1.15, 0.78, 0.32) * urban * nightMask * 0.65 * (1.0 - clouds * 0.6);
    }
    float auroraBand = exp(-pow((abs(p.y) - 0.88) / 0.055, 2.0));
    float auroraRipple = 0.5 + 0.5 * snoise(vec3(p.x * 12.0, uTime * 0.45, p.z * 12.0));
    emissive += vec3(0.18, 0.95, 0.58) * auroraBand * auroraRipple * nightMask * 0.55;

    atmosRim = vec3(0.28, 0.62, 1.05) * fresnel * (0.25 + 0.95 * max(0.0, diffuse));
  } else if (uPlanetKind == 3) {
    // Mars: hemispheric dichotomy, Tharsis/Olympus, Valles Marineris, Hellas, Syrtis Major, dual polar caps
    float lat = p.y;
    float lon = atan(p.z, p.x);
    float regolith = fbm(p * 4.2);
    float micro = fbm(p * 18.0);
    // North low plains vs South ancient cratered highlands
    float highland = smoothstep(0.14, -0.30, lat + 0.14 * regolith);
    float craters = craterField(p, 7.5) * highland;
    // Syrtis Major dark basalt
    float syrtis = exp(-pow(lon - 1.15, 2.0) * 3.8 - pow(lat - 0.14, 2.0) * 6.5);
    // Valles Marineris tectonic canyon scar
    float valles = exp(-pow(lat + 0.22 + 0.04 * sin(lon * 5.0), 2.0) * 280.0)
      * smoothstep(-1.95, -1.65, lon) * smoothstep(-0.78, -1.05, lon);
    // Hellas Basin
    float hellas = exp(-pow(lon - 1.25, 2.0) * 4.2 - pow(lat + 0.72, 2.0) * 6.0);
    // Olympus Mons shield volcano
    float olympus = exp(-pow(lon + 2.34, 2.0) * 28.0 - pow(lat - 0.32, 2.0) * 28.0);

    vec3 ochre = vec3(0.76, 0.36, 0.18);
    vec3 brightDust = vec3(0.88, 0.53, 0.28);
    vec3 basalt = vec3(0.28, 0.16, 0.12);
    albedo = mix(ochre, brightDust, smoothstep(-0.2, 0.5, regolith + 0.3 * micro));
    albedo = mix(albedo, basalt, clamp(0.45 * syrtis + 0.25 * (1.0 - highland) * smoothstep(0.1, 0.5, -regolith), 0.0, 0.72));
    albedo *= (1.0 - 0.42 * valles + 0.18 * craters);
    albedo = mix(albedo, vec3(0.92, 0.62, 0.40), hellas * 0.42);
    albedo = mix(albedo, vec3(0.68, 0.34, 0.20), olympus * 0.6);

    // Orographic water-ice cloud wisps near Tharsis + seasonal CO2/H2O polar caps
    float polarCap = smoothstep(0.84, 0.94, abs(lat) + 0.04 * regolith);
    albedo = mix(albedo, vec3(0.94, 0.92, 0.90), polarCap);
    float oroCloud = smoothstep(0.32, 0.7, olympus * 1.1 + fbm(p * 7.0 + uTime * 0.04) * 0.25) * 0.28;
    albedo = mix(albedo, vec3(0.88, 0.85, 0.84), oroCloud);

    atmosRim = vec3(0.92, 0.52, 0.34) * fresnel * 0.36 * max(0.1, diffuse);
  } else if (uPlanetKind == 4) {
    // Jupiter: turbulent zones/belts + swirling Great Red Spot anticyclone
    float lat = p.y;
    float lon = atan(p.z, p.x);
    float turb = fbm(vec3(p.x * 5.0 + uTime * 0.03, lat * 12.0, p.z * 5.0));
    float yWarp = lat + 0.048 * turb;
    float bands = sin(yWarp * 24.0) * 0.5 + 0.5;
    float fineBands = sin(yWarp * 56.0 + turb * 3.0) * 0.5 + 0.5;

    vec3 zoneCol = vec3(0.92, 0.85, 0.74);
    vec3 beltCol = vec3(0.64, 0.38, 0.22);
    vec3 eqBelt = vec3(0.78, 0.54, 0.34);
    albedo = mix(beltCol, zoneCol, smoothstep(0.22, 0.78, bands));
    albedo = mix(albedo, eqBelt, 0.28 * fineBands);

    // Great Red Spot at 22 deg South
    float dLon = mod(lon + 3.14159 - 0.8, 6.28318) - 3.14159;
    float grsDist = length(vec2(dLon * 2.3, (lat + 0.37) * 5.2));
    float grsMask = 1.0 - smoothstep(0.18, 0.45, grsDist);
    float swirl = fbm(vec3(dLon * 12.0, lat * 18.0, grsDist * 8.0 - uTime * 0.15));
    albedo = mix(albedo, mix(vec3(0.76, 0.25, 0.14), vec3(0.92, 0.48, 0.26), 0.5 + 0.5 * swirl), grsMask * 0.92);

    atmosRim = vec3(0.86, 0.74, 0.58) * fresnel * 0.38 * max(0.1, diffuse);
  } else if (uPlanetKind == 5) {
    // Saturn: silky golden bands + North Polar Hexagonal Jet Stream!
    float lat = p.y;
    float lon = atan(p.z, p.x);
    float turb = fbm(vec3(p.x * 3.2, lat * 9.0, p.z * 3.2) + vec3(uTime * 0.02));
    float band = 0.5 + 0.5 * sin((lat + 0.025 * turb) * 26.0);
    albedo = mix(vec3(0.74, 0.62, 0.42), vec3(0.93, 0.85, 0.66), band);
    // North polar hexagon
    if (lat > 0.76) {
      float hexR = 0.46 + 0.045 * cos(6.0 * lon + uTime * 0.05);
      float rPol = length(p.xz);
      float hexEdge = smoothstep(hexR - 0.04, hexR + 0.04, rPol);
      albedo = mix(vec3(0.42, 0.52, 0.58), albedo, hexEdge);
    }
    atmosRim = vec3(0.92, 0.82, 0.62) * fresnel * 0.42 * max(0.1, diffuse);
  } else if (uPlanetKind == 6) {
    // Uranus: serene cyan-aquamarine methane atmosphere
    float band = 0.5 + 0.5 * sin(p.y * 12.0 + 0.15 * fbm(p * 3.0));
    albedo = mix(vec3(0.45, 0.80, 0.86), vec3(0.66, 0.92, 0.94), band);
    atmosRim = vec3(0.55, 0.92, 0.98) * fresnel * 0.55 * max(0.1, diffuse);
  } else if (uPlanetKind == 7) {
    // Neptune: rich cobalt methane bands + bright high-altitude cirrus + Great Dark Spot
    float lat = p.y;
    float turb = fbm(p * 4.5 + vec3(uTime * 0.04));
    float band = 0.5 + 0.5 * sin((lat + 0.05 * turb) * 18.0);
    float cirrus = smoothstep(0.42, 0.72, fbm(vec3(p.x * 7.0 + uTime * 0.08, lat * 16.0, p.z * 7.0)));
    albedo = mix(vec3(0.10, 0.25, 0.78), vec3(0.24, 0.48, 0.96), band);
    albedo = mix(albedo, vec3(0.82, 0.90, 1.0), cirrus * 0.58);
    atmosRim = vec3(0.32, 0.60, 1.0) * fresnel * 0.62 * max(0.1, diffuse);
  } else if (uPlanetKind == 9) {
    // Io: volcanic sulfur & molten calderas
    float n = fbm(p * 4.2);
    float lava = smoothstep(0.54, 0.78, ridgedFbm(p * 7.5));
    albedo = mix(vec3(0.85, 0.72, 0.18), vec3(0.78, 0.34, 0.08), 0.5 + 0.5 * n);
    emissive = vec3(1.4, 0.38, 0.05) * lava * 0.85;
  } else if (uPlanetKind == 10) {
    // Icy worlds (Europa, Enceladus, Eris): bright ice + reddish-cyan fractured chaos lineae
    float cracks = smoothstep(0.68, 0.92, ridgedFbm(p * 6.5));
    albedo = mix(vec3(0.84, 0.89, 0.95), vec3(0.52, 0.42, 0.38), cracks * 0.65);
    specMask = 0.35;
    roughness = 0.32;
  } else if (uPlanetKind == 11) {
    // Titan: thick golden-orange nitrogen-methane tholin smog
    float band = 0.5 + 0.5 * fbm(p * 3.0);
    albedo = mix(vec3(0.76, 0.48, 0.16), vec3(0.92, 0.66, 0.28), band);
    atmosRim = vec3(0.98, 0.62, 0.22) * fresnel * 0.88 * max(0.15, diffuse);
  } else if (uPlanetKind == 12) {
    // Pluto: nitrogen glacier heart (Tombaugh Regio) + dark red tholin Cthulhu Macula
    float n = fbm(p * 3.6);
    float heart = exp(-pow(p.x - 0.55, 2.0) * 6.0 - pow(p.y - 0.12, 2.0) * 8.0);
    albedo = mix(vec3(0.42, 0.22, 0.16), vec3(0.80, 0.68, 0.58), smoothstep(-0.2, 0.45, n));
    albedo = mix(albedo, vec3(0.94, 0.90, 0.85), clamp(heart * 1.4, 0.0, 0.95));
  } else {
    // Moon / Asteroids
    float c = craterField(p, 5.2) + 0.4 * craterField(p, 14.0);
    float mare = smoothstep(-0.15, 0.28, fbm(p * 2.1));
    albedo = mix(vec3(0.32, 0.32, 0.33), vec3(0.62, 0.61, 0.59), clamp(mare + c * 0.35, 0.0, 1.0));
  }

  // Sunlit Lambert + subtle GGX specular highlight + galactic starlight bounce floor
  vec3 H = normalize(L + V);
  float NdotH = max(dot(N, H), 0.0);
  float specPower = mix(128.0, 12.0, roughness);
  float spec = pow(NdotH, specPower) * specMask * diffuse * 0.65;

  vec3 lit = albedo * (0.045 + 1.08 * diffuse) + vec3(1.0, 0.96, 0.90) * spec + atmosRim + emissive;
  gl_FragColor = vec4(lit * uExposure, 1.0);
}
`;

export const saturnRingVertexShader = /* glsl */ `
varying vec3 vLocalPos;
varying vec3 vWorldPos;

void main() {
  vLocalPos = position;
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vWorldPos = wp.xyz;
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`;

export const saturnRingFragmentShader = /* glsl */ `
uniform vec3 uPlanetWorldPos;
uniform float uPlanetRadius;
uniform vec3 uSunWorldPos;
uniform float uInnerRadius;
uniform float uOuterRadius;
uniform float uExposure;

varying vec3 vLocalPos;
varying vec3 vWorldPos;

void main() {
  float r = length(vLocalPos.xy);
  float t = clamp((r - uInnerRadius) / max(0.0001, uOuterRadius - uInnerRadius), 0.0, 1.0);
  if (t <= 0.001 || t >= 0.999) discard;

  // Physical radial profile: D (0-0.11), C (0.11-0.27), B (0.27-0.61), Cassini (0.61-0.67), A (0.67-0.88), Encke(0.83), Keeler(0.875), F(0.91), G/E faint outer
  float fineRipple = 0.85 + 0.15 * sin(t * 260.0) * sin(t * 95.0);
  float density = 0.0;
  vec3 ringTint = vec3(0.88, 0.81, 0.68);

  if (t < 0.11) {
    density = 0.10; // D ring
    ringTint = vec3(0.55, 0.50, 0.44);
  } else if (t < 0.27) {
    density = 0.24 * fineRipple; // C ring (crepe)
    ringTint = vec3(0.62, 0.57, 0.50);
  } else if (t < 0.61) {
    density = (0.78 + 0.18 * sin(t * 140.0)) * fineRipple; // Dense bright B ring
    ringTint = vec3(0.95, 0.88, 0.74);
  } else if (t < 0.67) {
    density = 0.04; // Cassini Division
  } else if (t < 0.88) {
    density = 0.62 * fineRipple; // A ring
    // Encke & Keeler gaps
    if (abs(t - 0.832) < 0.008 || abs(t - 0.874) < 0.004) density = 0.03;
    ringTint = vec3(0.84, 0.79, 0.70);
  } else if (abs(t - 0.915) < 0.009) {
    density = 0.48; // Narrow F ring braid
    ringTint = vec3(0.92, 0.88, 0.80);
  } else {
    density = 0.07 * exp(-pow((t - 0.96) * 18.0, 2.0)); // G/E diffuse icy haze
    ringTint = vec3(0.75, 0.82, 0.92);
  }

  // Planetary shadow projection across rings
  vec3 toSun = normalize(uSunWorldPos - vWorldPos);
  vec3 relPlanet = vWorldPos - uPlanetWorldPos;
  float proj = dot(relPlanet, toSun);
  float shadow = 1.0;
  if (proj < 0.0) {
    float perpDist = length(relPlanet - toSun * proj);
    shadow = smoothstep(uPlanetRadius * 0.93, uPlanetRadius * 1.05, perpDist);
  }

  float alpha = clamp(density, 0.0, 0.95);
  if (alpha < 0.015) discard;
  vec3 col = ringTint * (0.06 + 0.94 * shadow) * uExposure;
  gl_FragColor = vec4(col, alpha);
}
`;

// Bullet-shaped Heliopause magnetospheric boundary facing interstellar wind
export const heliopauseVertexShader = /* glsl */ `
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

export const heliopauseFragmentShader = /* glsl */ `
${GLSL_NOISE_COMMON}

uniform float uTime;

varying vec3 vNormal;
varying vec3 vLocalPos;
varying vec3 vViewDir;

void main() {
  float mu = abs(dot(normalize(vNormal), normalize(vViewDir)));
  float rim = pow(1.0 - mu, 2.2);
  vec3 dir = normalize(vLocalPos);
  // Nose points toward +X interstellar wind direction
  float noseBias = smoothstep(-0.6, 0.95, dir.x);
  float ripple = 0.55 + 0.45 * snoise(dir * 5.0 - vec3(uTime * 0.35, 0.0, 0.0));
  vec3 col = mix(vec3(0.24, 0.48, 0.95), vec3(0.45, 0.88, 1.0), noseBias);
  float alpha = rim * (0.14 + 0.34 * noseBias) * ripple;
  if (alpha < 0.01) discard;
  gl_FragColor = vec4(col * alpha, alpha);
}
`;

// Zero-square guaranteed circular point sprite shader for stars, clusters, galaxies, and Oort comets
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
  float dist = max(0.05, -mvPos.z);
  float ptSize = aSize * uScaleFactor * uPixelRatio / dist;
  gl_PointSize = clamp(ptSize, uMinSize, uMaxSize);
  gl_Position = projectionMatrix * mvPos;
}
`;

export const cosmicPointFragmentShader = /* glsl */ `
uniform float uExposure;

varying vec3 vColor;
varying float vAlpha;

void main() {
  vec2 cxy = 2.0 * gl_PointCoord - 1.0;
  float r2 = dot(cxy, cxy);
  if (r2 > 1.0) discard;

  // Soft Gaussian Airy core + wide diffraction halo (never hard square or polka dot)
  float core = exp(-r2 * 6.5);
  float halo = exp(-r2 * 2.1) * 0.45;
  float edge = 1.0 - smoothstep(0.65, 1.0, sqrt(r2));
  float intensity = (core + halo) * edge;
  float alpha = clamp(intensity * vAlpha, 0.0, 1.0);
  if (alpha < 0.008) discard;

  vec3 hotCore = mix(vColor, vec3(1.0, 0.98, 0.95), core * 0.45);
  gl_FragColor = vec4(hotCore * intensity * uExposure, alpha);
}
`;
