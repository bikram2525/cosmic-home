/**
 * Planckian Blackbody Color Ramp (3,000 K M-dwarf -> 5,778 K Sun -> 30,000 K O-star)
 * Using Tanner Helland / Mitchell Charity sRGB Planckian locus approximation
 * mapped smoothly into normalized [r, g, b] in [0, 1].
 */
export function kelvinToRGB(kelvin) {
  const temp = Math.max(1200, Math.min(40000, kelvin)) / 100.0;
  let r;
  let g;
  let b;

  if (temp <= 66) {
    r = 255;
    g = 99.4708025861 * Math.log(temp) - 161.1195681661;
    if (temp <= 19) {
      b = 0;
    } else {
      b = 138.5177312231 * Math.log(temp - 10) - 305.0447927307;
    }
  } else {
    r = 329.698727446 * Math.pow(temp - 60, -0.1332047592);
    g = 288.1221695283 * Math.pow(temp - 60, -0.0755148492);
    b = 255;
  }

  return [
    Math.min(1, Math.max(0, r / 255)),
    Math.min(1, Math.max(0, g / 255)),
    Math.min(1, Math.max(0, b / 255)),
  ];
}

/**
 * Ballesteros (2012) formula for B-V color index -> Effective Temperature (Kelvin)
 */
export function bvToKelvin(bv) {
  const bvc = Math.max(-0.35, Math.min(2.0, bv));
  const term1 = 1.0 / (0.92 * bvc + 1.7);
  const term2 = 1.0 / (0.92 * bvc + 0.62);
  return 4600.0 * (term1 + term2);
}

/**
 * Inverse-square solar irradiance auto-exposure factor:
 * When approaching Mercury/Sun (< 0.4 AU), stops down exposure;
 * when visiting Pluto/Kuiper Belt (30 - 50 AU), boosts dynamic sensitivity smoothly.
 */
export function computeAutoExposure(distanceFromSunAU, enabled = true) {
  if (!enabled) return 1.0;
  const r = Math.max(0.05, distanceFromSunAU);
  // 1 AU reference irradiance = 1361 W/m^2 -> gain = 1.0
  // Smooth log-compressed adaptation to emulate human iris + HDR sensor
  const rawBoost = Math.pow(r, 0.32);
  return Math.max(0.55, Math.min(2.6, rawBoost));
}
