// Physical & astrophysical constants (double precision IEEE-754 float64)
export const AU_TO_KM = 149_597_870.7;
export const LY_TO_KM = 9.460_730_472_580_8e12;
export const LY_TO_AU = LY_TO_KM / AU_TO_KM; // ~63,241.077 AU
export const AU_TO_LY = 1.0 / LY_TO_AU;
export const KM_TO_LY = 1.0 / LY_TO_KM;
export const PC_TO_LY = 3.261563777;
export const MPC_TO_LY = PC_TO_LY * 1e6;

// Gravitational constants
export const G_SI = 6.6743e-11; // m^3 kg^-1 s^-2
export const G_ASTRO_KMS = 4.30091e-3; // pc (km/s)^2 / M_sun
export const GM_SUN_AU_YR = 4.0 * Math.PI * Math.PI; // AU^3 / yr^2
export const M_SUN_KG = 1.98847e30;
export const M_EARTH_KG = 5.9722e24;
export const SGR_A_STAR_MASS_MSUN = 4.154e6;
export const MILKY_WAY_VIRIAL_MASS_MSUN = 1.15e12;
export const M31_VIRIAL_MASS_MSUN = 1.5e12;
export const LOCAL_GROUP_MASS_MSUN = 3.0e12;

// Cosmology
export const H0_DEFAULT = 67.4; // km s^-1 Mpc^-1 (Planck)
export const H0_LOCAL = 73.0; // km s^-1 Mpc^-1 (SH0ES)
export const PARTICLE_HORIZON_LY = 4.65e10; // 46.5 Gly radius (93 Gly diameter)
export const SPEED_OF_LIGHT_KMS = 299_792.458;

// Solar System coordinates in Milky Way (Galactocentric)
export const SOLAR_GALACTOCENTRIC_RADIUS_LY = 26_670;
export const SOLAR_HEIGHT_ABOVE_PLANE_LY = 68;
export const ECLIPTIC_TO_GALACTIC_TILT_DEG = 60.2;
export const ECLIPTIC_TO_GALACTIC_TILT_RAD = (60.2 * Math.PI) / 180.0;
export const FROST_LINE_AU = 2.9; // ~2.7 - 3.1 AU
export const TERMINATION_SHOCK_AU = 90;
export const HELIOPAUSE_AU = 121;

// Universal logarithmic zoom scale S = log10(camera_span_ly)
export const LOG_SCALE_MIN = -9.6; // ~2,400 km planetary close-up
export const LOG_SCALE_MAX = 11.15; // ~1.4e11 ly Observable Universe framing

export const COSMIC_LEVELS = [
  {
    level: 1,
    name: 'Observable Universe & Cosmic Web',
    shortName: 'Cosmic Web',
    spanLabel: '9.3 × 10¹⁰ ly',
    anchor: 'Earth (Observer Horizon)',
    law: 'Hubble flow (v = H₀ d) + Dark Matter Filament Potential',
    stepLabel: 'Δt = 10⁷ yr',
    logMin: 8.85,
    logMax: 11.2,
    defaultLog: 10.68,
    accent: '#9f87ff',
    description:
      'Particle horizon R_p ≈ 46.5 Gly (93 Gly diameter). Interconnected dark-matter filaments, planar walls, cluster nodes, Boötes Void (~330 Mly), and Local Void.',
  },
  {
    level: 2,
    name: 'Laniakea & Virgo Superclusters',
    shortName: 'Superclusters',
    spanLabel: '5.2 × 10⁸ ly',
    anchor: 'Great Attractor / Virgo Core',
    law: 'Peculiar velocity infall + Cosmological Λ expansion',
    stepLabel: 'Δt = 10⁶ yr',
    logMin: 7.05,
    logMax: 8.85,
    defaultLog: 8.42,
    accent: '#76b5ff',
    description:
      'Laniakea basin (520 Mly, ~10¹⁷ M☉, ~100,000 galaxies) draining toward the Great Attractor (~220 Mly) & Shapley (~650 Mly), with Virgo Cluster / M87 at 54 Mly.',
  },
  {
    level: 3,
    name: 'Local Group of Galaxies',
    shortName: 'Local Group',
    spanLabel: '1.0 × 10⁷ ly',
    anchor: 'MW–M31 Barycenter',
    law: 'Mutual N-body halo gravity (M_vir ≈ 3 × 10¹² M☉)',
    stepLabel: 'Δt = 10⁵ yr',
    logMin: 5.95,
    logMax: 7.05,
    defaultLog: 6.68,
    accent: '#7de2d1',
    description:
      'Milky Way & Andromeda (M31, 2.537 Mly, v_rad = -110 km/s) falling together toward the ~4.5 Gyr Milkomeda merger, accompanied by M33, LMC, SMC, and >60 dwarfs.',
  },
  {
    level: 4,
    name: 'Milky Way Galaxy (SBbc)',
    shortName: 'Milky Way',
    spanLabel: '1.2 × 10⁵ ly (10⁶ ly halo)',
    anchor: 'Sagittarius A* (4.15 × 10⁶ M☉)',
    law: 'Sgr A* + Miyamoto–Nagai disk + NFW dark matter halo',
    stepLabel: 'Δt = 10⁴ yr',
    logMin: 3.35,
    logMax: 5.95,
    defaultLog: 4.92,
    accent: '#ffcf7d',
    description:
      '27° boxy/peanut bar, Scutum–Centaurus & Perseus primary arms, Orion–Cygnus spur, Great Rift dust lanes, ~160 globular clusters, Fermi Bubbles, and NFW halo.',
  },
  {
    level: 5,
    name: 'Orion–Cygnus & Local Bubble',
    shortName: 'Local Bubble',
    spanLabel: '1.0 × 10³ ly',
    anchor: 'Local Standard of Rest (LSR)',
    law: 'Galactic epicyclic oscillation + local stellar N-body',
    stepLabel: 'Δt = 10² yr',
    logMin: 0.72,
    logMax: 3.35,
    defaultLog: 2.15,
    accent: '#82d8ff',
    description:
      'Sun at R₀ = 26,670 ly, z₀ = +68 ly inside the 300-ly Local Cavity & 30-ly Local Interstellar Cloud; ecliptic plane tilted 60.2° to the galactic plane.',
  },
  {
    level: 6,
    name: 'Solar System & Oort Cloud',
    shortName: 'Solar System',
    spanLabel: '2.0 × 10⁵ AU (~3.16 ly)',
    anchor: 'Solar Barycenter (G2V Sun)',
    law: 'Symplectic Velocity Verlet (GM☉) + Solar Wind & Parker Spiral',
    stepLabel: 'Δt = 1 hr – 1 day',
    logMin: -5.45,
    logMax: 0.72,
    defaultLog: -4.15,
    accent: '#ffa84c',
    description:
      'Frost line at 2.9 AU, 8 planets + dwarfs, Main Belt Kirkwood gaps (4:1, 3:1, 5:2, 7:3, 2:1), Kuiper Belt, Heliopause (121 AU), and Hills/Oort Cloud out to 100,000+ AU.',
  },
  {
    level: 7,
    name: 'Planetary & Moon Subsystems',
    shortName: 'Planetary',
    spanLabel: '10⁴ – 10⁷ km',
    anchor: 'Host Planet',
    law: 'Oblate J₂ gravity + 1:2:4 Laplace resonance + Roche limit',
    stepLabel: 'Δt = 10 s – 10 min',
    logMin: LOG_SCALE_MIN,
    logMax: -5.45,
    defaultLog: -7.45,
    accent: '#63e6be',
    description:
      'Close-range planetary surfaces, atmospheres, rings (D–C–B–Cassini–A–F–G–E), Io–Europa–Ganymede 1:2:4 resonance, Titan, Enceladus plumes, and retrograde Triton.',
  },
];

export function getLevelForLogScale(logScale) {
  for (let i = 0; i < COSMIC_LEVELS.length; i++) {
    const lvl = COSMIC_LEVELS[i];
    if (logScale >= lvl.logMin && logScale <= lvl.logMax) {
      return lvl;
    }
  }
  return logScale > 10 ? COSMIC_LEVELS[0] : COSMIC_LEVELS[COSMIC_LEVELS.length - 1];
}

export function formatDistanceLy(ly) {
  const abs = Math.abs(ly);
  if (abs >= 1e9) return `${(ly / 1e9).toFixed(2)} Gly`;
  if (abs >= 1e6) return `${(ly / 1e6).toFixed(2)} Mly`;
  if (abs >= 1000) return `${(ly / 1e3).toFixed(2)} kly`;
  if (abs >= 0.5) return `${ly.toFixed(2)} ly`;
  const au = ly * LY_TO_AU;
  if (Math.abs(au) >= 0.05) {
    if (Math.abs(au) >= 1000) return `${(au / 1000).toFixed(2)}k AU`;
    return `${au.toFixed(2)} AU`;
  }
  const km = ly * LY_TO_KM;
  if (Math.abs(km) >= 1e6) return `${(km / 1e6).toFixed(2)} M km`;
  if (Math.abs(km) >= 1000) return `${Math.round(km).toLocaleString()} km`;
  return `${km.toFixed(1)} km`;
}
