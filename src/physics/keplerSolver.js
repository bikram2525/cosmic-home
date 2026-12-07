import { ECLIPTIC_TO_GALACTIC_TILT_RAD, GM_SUN_AU_YR } from './constants.js';

const DEG2RAD = Math.PI / 180.0;
const AU_YR_TO_KMS = 4.74047; // 1 AU/yr = 4.74047 km/s

/**
 * Solve Kepler's Equation M = E - e * sin(E) via Newton-Raphson.
 */
export function solveEccentricAnomaly(meanAnomalyRad, ecc) {
  let M = meanAnomalyRad % (2 * Math.PI);
  if (M < 0) M += 2 * Math.PI;
  let E = ecc < 0.8 ? M + ecc * Math.sin(M) : Math.PI;
  for (let iter = 0; iter < 10; iter++) {
    const f = E - ecc * Math.sin(E) - M;
    const fp = 1 - ecc * Math.cos(E);
    const delta = f / fp;
    E -= delta;
    if (Math.abs(delta) < 1e-10) break;
  }
  return E;
}

/**
 * Compute 3D heliocentric position (AU) and velocity (km/s) at time tYears from J2000.
 * Elements: { a, e, iDeg, omegaDeg, nodeDeg, meanAnomalyDeg, periodYears }
 */
export function keplerStateAU(el, tYears = 0) {
  const {
    a,
    e = 0,
    iDeg = 0,
    omegaDeg = 0,
    nodeDeg = 0,
    meanAnomalyDeg = 0,
    periodYears,
  } = el;

  const P = periodYears || Math.pow(Math.max(a, 1e-4), 1.5);
  const n = (2 * Math.PI) / P;
  const M = meanAnomalyDeg * DEG2RAD + n * tYears;
  const E = solveEccentricAnomaly(M, e);

  const cosE = Math.cos(E);
  const sinE = Math.sin(E);
  const sqrtOneMinusE2 = Math.sqrt(Math.max(0, 1 - e * e));

  const xOrb = a * (cosE - e);
  const zOrb = a * sqrtOneMinusE2 * sinE;
  const r = Math.max(1e-7, a * (1 - e * cosE));

  // Orbital velocities in AU/yr
  const fac = Math.sqrt(GM_SUN_AU_YR * a) / r;
  const vxOrb = -fac * sinE;
  const vzOrb = fac * sqrtOneMinusE2 * cosE;

  const inc = iDeg * DEG2RAD;
  const om = omegaDeg * DEG2RAD;
  const Om = nodeDeg * DEG2RAD;

  const cO = Math.cos(Om);
  const sO = Math.sin(Om);
  const ci = Math.cos(inc);
  const si = Math.sin(inc);
  const cw = Math.cos(om);
  const sw = Math.sin(om);

  // Rotate orbital (xOrb, 0, zOrb) into ecliptic X-Z plane (Y up)
  const px = (cO * cw - sO * sw * ci) * xOrb + (-cO * sw - sO * cw * ci) * zOrb;
  const pz = (sO * cw + cO * sw * ci) * xOrb + (-sO * sw + cO * cw * ci) * zOrb;
  const py = (sw * si) * xOrb + (cw * si) * zOrb;

  const vx = (cO * cw - sO * sw * ci) * vxOrb + (-cO * sw - sO * cw * ci) * vzOrb;
  const vz = (sO * cw + cO * sw * ci) * vxOrb + (-sO * sw + cO * cw * ci) * vzOrb;
  const vy = (sw * si) * vxOrb + (cw * si) * vzOrb;

  const vKms = Math.hypot(vx, vy, vz) * AU_YR_TO_KMS;
  const vEscKms = Math.sqrt((2 * GM_SUN_AU_YR) / r) * AU_YR_TO_KMS;

  return {
    x: px,
    y: py,
    z: pz,
    vx: vx * AU_YR_TO_KMS,
    vy: vy * AU_YR_TO_KMS,
    vz: vz * AU_YR_TO_KMS,
    rAU: r,
    speedKms: vKms,
    escapeKms: vEscKms,
  };
}

/**
 * Transform an ecliptic Solar System vector by the true 60.2° tilt into Galactic coordinates.
 */
export function eclipticToGalactic(vx, vy, vz) {
  const c = Math.cos(ECLIPTIC_TO_GALACTIC_TILT_RAD);
  const s = Math.sin(ECLIPTIC_TO_GALACTIC_TILT_RAD);
  return {
    x: vx,
    y: vy * c - vz * s,
    z: vy * s + vz * c,
  };
}

/**
 * Kirkwood resonance semi-major axes in AU inside the Main Asteroid Belt:
 * P / P_jupiter = p / q -> a = a_J * (p / q)^(2/3)
 * a_Jupiter ≈ 5.2044 AU
 */
export const KIRKWOOD_GAPS_AU = [
  { ratio: '4:1', a: 5.2044 * Math.pow(1 / 4, 2 / 3), width: 0.045 }, // ~2.065 AU
  { ratio: '3:1', a: 5.2044 * Math.pow(1 / 3, 2 / 3), width: 0.055 }, // ~2.501 AU
  { ratio: '5:2', a: 5.2044 * Math.pow(2 / 5, 2 / 3), width: 0.048 }, // ~2.825 AU
  { ratio: '7:3', a: 5.2044 * Math.pow(3 / 7, 2 / 3), width: 0.036 }, // ~2.958 AU
  { ratio: '2:1', a: 5.2044 * Math.pow(1 / 2, 2 / 3), width: 0.068 }, // ~3.279 AU
];
