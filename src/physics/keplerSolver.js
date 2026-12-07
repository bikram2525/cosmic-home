import { ECLIPTIC_TO_GALACTIC_TILT_RAD } from './constants.js';

const DEG2RAD = Math.PI / 180;
const RAD2DEG = 180 / Math.PI;

/**
 * Solve Kepler's Equation M = E - e*sin(E) in radians to <= 1e-6 deg precision.
 */
export function solveEccentricAnomaly(M, e) {
  const eStar = e * RAD2DEG;
  let E = M + e * Math.sin(M);
  const tolRad = 1e-6 * DEG2RAD;
  for (let iter = 0; iter < 5; iter++) {
    const f = E - e * Math.sin(E) - M;
    const fp = 1 - e * Math.cos(E);
    const dE = f / (fp > 1e-5 ? fp : 1e-5);
    E -= dE;
    if (Math.abs(dE) < tolRad && Math.abs(eStar) < 57) break;
  }
  return E;
}

/**
 * Compute 3D heliocentric scene vector (x, y, z) from Keplerian orbital elements & precomputed trig.
 */
export function keplerPosition(aScene, e, M, cosInc, sinInc, cosOm, sinOm, cosW, sinW, outVec) {
  const E = solveEccentricAnomaly(M, e);
  const cosE = Math.cos(E);
  const halfFac = Math.sqrt((1 + e) / Math.max(1e-5, 1 - e));
  const nu = 2 * Math.atan2(halfFac * Math.sin(E * 0.5), Math.cos(E * 0.5));
  const r = aScene * (1 - e * cosE);

  const xp = r * Math.cos(nu);
  const zp = r * Math.sin(nu);

  const xw = xp * cosW - zp * sinW;
  const zw = xp * sinW + zp * cosW;

  const xi = xw;
  const yi = zw * sinInc;
  const zi = zw * cosInc;

  outVec.set(xi * cosOm - zi * sinOm, yi, xi * sinOm + zi * cosOm);
  return nu;
}

export const JPL_TABLE_2B_OUTER = {
  jupiter: { b: -0.00012452, c: 0.0606406, s: -0.35635438, f: 38.35125 },
  saturn: { b: 0.00025899, c: -0.13434469, s: 0.87320147, f: 38.35125 },
  uranus: { b: 0.00058331, c: -0.97731848, s: 0.17689245, f: 7.67025 },
  neptune: { b: -0.00041348, c: 0.68346318, s: -0.10162547, f: 7.67025 },
};

export function jplSecularOffsetRad(planetId, julianCenturiesT) {
  const row = JPL_TABLE_2B_OUTER[planetId];
  if (!row) return 0;
  const fRad = row.f * DEG2RAD * julianCenturiesT;
  const dMDeg =
    row.b * julianCenturiesT * julianCenturiesT +
    row.c * Math.cos(fRad) +
    row.s * Math.sin(fRad);
  return dMDeg * DEG2RAD;
}

export const KIRKWOOD_GAPS_AU = [
  { ratio: '4:1', a: 2.065, width: 0.032 },
  { ratio: '3:1', a: 2.501, width: 0.045 },
  { ratio: '5:2', a: 2.825, width: 0.042 },
  { ratio: '7:3', a: 2.958, width: 0.035 },
  { ratio: '2:1', a: 3.279, width: 0.045 },
];

export function eclipticToGalactic(vx, vy, vz) {
  const c = Math.cos(ECLIPTIC_TO_GALACTIC_TILT_RAD);
  const s = Math.sin(ECLIPTIC_TO_GALACTIC_TILT_RAD);
  return {
    x: vx,
    y: vy * c - vz * s,
    z: vy * s + vz * c,
  };
}
