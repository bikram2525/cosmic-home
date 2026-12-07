import {
  G_ASTRO_KMS,
  H0_DEFAULT,
  MPC_TO_LY,
  SGR_A_STAR_MASS_MSUN,
} from './constants.js';

/**
 * 64-bit IEEE-754 double-precision position relative to a chosen cosmic frame,
 * subtracted on the CPU (`r_body - r_camera`) before single-precision WebGL GPU upload.
 */
export function computeCameraRelativeFloat32(bodyPos64, camPos64, unitsPerLy, outVec3) {
  const dx = (bodyPos64.x - camPos64.x) * unitsPerLy;
  const dy = (bodyPos64.y - camPos64.y) * unitsPerLy;
  const dz = (bodyPos64.z - camPos64.z) * unitsPerLy;
  outVec3.set(dx, dy, dz);
  return outVec3;
}

/**
 * Milky Way 3-component axisymmetric galactic potential Φ(R, z):
 *   1) Sgr A* supermassive black hole (point mass) + Central Plummer bulge
 *   2) Miyamoto-Nagai stellar disk (a = 6.5 kpc, b = 0.26 kpc, M_disk = 6.5e10 M_sun)
 *   3) NFW dark matter halo (r_s = 18 kpc, M_200 = 1.05e12 M_sun) — toggleable!
 *   4) Optional Hollow-Core instability mode (removes central binding core r < 3.5 kpc)
 * Returns { phi (km/s)^2, vCirc (km/s), vEsc (km/s), aNet (km/s / Myr) }.
 */
export function evaluateGalacticPotential(rKpc, zKpc = 0, options = {}) {
  const {
    nfwHaloEnabled = true,
    hollowCoreEnabled = false,
    darkEnergyFactor = 1.0,
    emitterStrength = 0.0, // >0 acts as repulsive negative-mass core at r_emitter
    emitterRadiusKpc = 8.178,
  } = options;

  const rSafe = Math.max(rKpc, 0.02);
  const r3D = Math.sqrt(rSafe * rSafe + zKpc * zKpc);
  const G_KPC = G_ASTRO_KMS * 1e-3; // kpc (km/s)^2 / M_sun

  // 1. Sgr A* + Central Bulge (Hernquist/Plummer)
  const coreScale = hollowCoreEnabled ? 2.4 : 0.48;
  const M_bulge = hollowCoreEnabled ? 1.8e9 : 1.45e10;
  const M_bh = hollowCoreEnabled ? 0.0 : SGR_A_STAR_MASS_MSUN;

  const phiBH = -(G_KPC * M_bh) / Math.max(r3D, 0.004);
  const phiBulge = -(G_KPC * M_bulge) / (r3D + coreScale);
  const dPhiBulge_dR =
    (G_KPC * M_bh * rSafe) / Math.pow(Math.max(r3D, 0.004), 3) +
    (G_KPC * M_bulge * rSafe) / (Math.max(r3D, 0.01) * Math.pow(r3D + coreScale, 2));

  // 2. Miyamoto-Nagai Disk
  const aDisk = 5.4; // kpc
  const bDisk = 0.28; // kpc
  const mDisk = hollowCoreEnabled ? 4.2e10 : 6.6e10;
  const Bz = Math.sqrt(zKpc * zKpc + bDisk * bDisk);
  const denomDisk = Math.sqrt(rSafe * rSafe + Math.pow(aDisk + Bz, 2));
  const phiDisk = -(G_KPC * mDisk) / denomDisk;
  const dPhiDisk_dR = (G_KPC * mDisk * rSafe) / Math.pow(denomDisk, 3);

  // Hollow-core central Gaussian density depletion barrier
  let phiHollow = 0;
  let dPhiHollow_dR = 0;
  if (hollowCoreEnabled) {
    const coreHole = 3.2; // kpc hollowed region
    const repAmp = 24500.0; // repulsive bump (km/s)^2 causing bar/disk Jeans dispersion
    const gauss = Math.exp(-(rSafe * rSafe) / (coreHole * coreHole));
    phiHollow = repAmp * gauss;
    dPhiHollow_dR = -(2 * rSafe / (coreHole * coreHole)) * repAmp * gauss;
  }

  // 3. NFW Dark Matter Halo: Φ_NFW(r) = -(4π G ρ_0 r_s^3 / r) * ln(1 + r / r_s)
  let phiHalo = 0;
  let dPhiHalo_dR = 0;
  if (nfwHaloEnabled) {
    const rScale = 17.5; // kpc
    const mScale = 9.4e11; // effective mass scale M_sun
    const x = r3D / rScale;
    const lnTerm = Math.log(1 + x);
    phiHalo = -(G_KPC * mScale * lnTerm) / Math.max(r3D, 0.05);
    const mEncFactor = lnTerm - x / (1 + x);
    dPhiHalo_dR = (G_KPC * mScale * mEncFactor * rSafe) / Math.pow(Math.max(r3D, 0.05), 3);
  }

  // 4. Cosmological Lambda repulsive potential term Φ_Λ(r) = -(1/6) Λ c^2 r^2
  const h0Sec = (H0_DEFAULT * 1000) / (3.08567758e22); // s^-1
  const omegaLambda = 0.685 * darkEnergyFactor;
  // Convert small local cosmological acceleration in (km/s)^2 / kpc^2
  const kpcMeters = 3.08567758e19;
  const lambdaTermKm2 = omegaLambda * (h0Sec * h0Sec) * (kpcMeters * kpcMeters) * 1e-6;
  const phiLambda = -0.5 * lambdaTermKm2 * r3D * r3D;
  const dPhiLambda_dR = -lambdaTermKm2 * rSafe;

  // 5. Optional localized negative-mass repulsive emitter
  let phiEmitter = 0;
  let dPhiEmitter_dR = 0;
  if (emitterStrength > 0.001) {
    const dr = rSafe - emitterRadiusKpc;
    const soft = 0.65;
    const dist = Math.sqrt(dr * dr + soft * soft);
    const repScale = emitterStrength * 4500.0;
    phiEmitter = repScale / dist;
    dPhiEmitter_dR = (-repScale * dr) / Math.pow(dist, 3);
  }

  const phi = phiBH + phiBulge + phiDisk + phiHollow + phiHalo + phiLambda + phiEmitter;
  const dPhi_dR = dPhiBulge_dR + dPhiDisk_dR + dPhiHollow_dR + dPhiHalo_dR + dPhiLambda_dR + dPhiEmitter_dR;

  const vCirc = Math.sqrt(Math.max(0.0, rSafe * dPhi_dR));
  const vEsc = Math.sqrt(Math.max(0.0, -2.0 * phi));
  // 1 kpc / Myr ≈ 977.79 km/s -> acceleration in km/s per Myr
  const aNet = -dPhi_dR * 1.0227;

  return {
    phi,
    vCirc,
    vEsc,
    aNet,
    components: {
      phiBH,
      phiBulge,
      phiDisk,
      phiHalo,
      phiHollow,
      phiLambda,
    },
  };
}

/**
 * Specific orbital energy ε = ½ v² + Φ_eff(r).
 * Classifies trajectory: bound (ε < 0), parabolic (|ε| ~ 0), or unbound (ε > 0).
 */
export function computeSpecificOrbitalEnergy(speedKms, phiEffKm2S2) {
  const kinetic = 0.5 * speedKms * speedKms;
  const eps = kinetic + phiEffKm2S2;
  let regime = 'BOUND';
  let regimeColor = '#4ee8a8';
  if (eps > Math.max(5.0, Math.abs(phiEffKm2S2) * 0.02)) {
    regime = 'UNBOUND (HYPERBOLIC)';
    regimeColor = '#ff5c6c';
  } else if (Math.abs(eps) <= Math.max(5.0, Math.abs(phiEffKm2S2) * 0.02)) {
    regime = 'PARABOLIC (CRITICAL)';
    regimeColor = '#ffd166';
  }
  return {
    kinetic,
    potential: phiEffKm2S2,
    epsilon: eps,
    regime,
    regimeColor,
  };
}

/**
 * Symplectic Velocity Verlet step in 3D for a collection of particles under a central
 * gravitational attractor + dark energy expansion factor + optional negative-mass emitter.
 * Preserves phase-space volume and orbital energy over thousands of steps.
 */
export function stepSymplecticVerlet(state, dt, accelFn) {
  const { pos, vel, acc, count } = state;
  const halfDt = 0.5 * dt;

  for (let i = 0; i < count; i++) {
    const idx = i * 3;
    // 1. Half-step velocity + full-step position
    const vxHalf = vel[idx] + acc[idx] * halfDt;
    const vyHalf = vel[idx + 1] + acc[idx + 1] * halfDt;
    const vzHalf = vel[idx + 2] + acc[idx + 2] * halfDt;

    pos[idx] += vxHalf * dt;
    pos[idx + 1] += vyHalf * dt;
    pos[idx + 2] += vzHalf * dt;

    vel[idx] = vxHalf;
    vel[idx + 1] = vyHalf;
    vel[idx + 2] = vzHalf;
  }

  // 2. Recompute forces at new position
  accelFn(pos, acc, count);

  // 3. Second half-step velocity
  for (let i = 0; i < count; i++) {
    const idx = i * 3;
    vel[idx] += acc[idx] * halfDt;
    vel[idx + 1] += acc[idx + 1] * halfDt;
    vel[idx + 2] += acc[idx + 2] * halfDt;
  }
}

/**
 * Hubble recession velocity v = H₀ * d with H₀ in km/s/Mpc and d in ly.
 */
export function hubbleRecessionVelocity(distanceLy, h0 = H0_DEFAULT) {
  const dMpc = distanceLy / MPC_TO_LY;
  return h0 * dMpc;
}
