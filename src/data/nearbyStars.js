// Exact Hipparcos / Gaia DR3 J2000 -> Galactic Cartesian Astrometry
// + Faithful Orion Spur / Perseus Arm / Sagittarius Arm landmarks matching Orion_Arm.jpg!

const DEG2RAD = Math.PI / 180;

export function j2000ToGalacticThree(raDeg, decDeg, distLy) {
  const ra = raDeg * DEG2RAD;
  const dec = decDeg * DEG2RAD;
  const xEq = distLy * Math.cos(dec) * Math.cos(ra);
  const yEq = distLy * Math.cos(dec) * Math.sin(ra);
  const zEq = distLy * Math.sin(dec);

  const xG = -0.054876 * xEq - 0.873437 * yEq - 0.483835 * zEq; // +X toward Galactic Center (l=0)
  const yG = 0.494109 * xEq - 0.44483 * yEq + 0.746982 * zEq;    // +Y along Galactic Rotation (l=90)
  const zG = -0.867666 * xEq - 0.198076 * yEq + 0.455984 * zEq;  // +Z toward North Galactic Pole
  return [xG, zG, -yG];
}

export function galacticLbdToThree(lDeg, bDeg, distLy) {
  const l = lDeg * DEG2RAD;
  const b = bDeg * DEG2RAD;
  const xG = distLy * Math.cos(b) * Math.cos(l);
  const yG = distLy * Math.cos(b) * Math.sin(l);
  const zG = distLy * Math.sin(b);
  return [xG, zG, -yG];
}

// Sun inside the Milky Way: R0 = 26,670 ly (~8.18 kpc), z0 = +68 ly north of plane
export const SUN_GALACTIC_LY = {
  x: -26670,
  y: 68,
  z: 0,
};

export const NEARBY_STARS = [
  { id: 'proxima', name: 'Proxima Centauri (4.25 ly)', kelvin: 3042, color: '#ff7b5c', luminosity: 0.25, positionLy: j2000ToGalacticThree(217.43, -62.68, 4.25) },
  { id: 'alpha-cen', name: 'Alpha Centauri AB (4.34 ly)', kelvin: 5790, color: '#fff3cf', luminosity: 1.52, positionLy: j2000ToGalacticThree(219.9, -60.83, 4.34) },
  { id: 'barnard', name: "Barnard's Star (5.96 ly)", kelvin: 3134, color: '#ff825c', luminosity: 0.35, positionLy: j2000ToGalacticThree(269.45, 4.69, 5.96) },
  { id: 'sirius', name: 'Sirius AB (8.60 ly)', kelvin: 9940, color: '#d4e8ff', luminosity: 2.55, positionLy: j2000ToGalacticThree(101.29, -16.72, 8.6) },
  { id: 'epsilon-eri', name: 'Epsilon Eridani (10.48 ly)', kelvin: 5084, color: '#ffd8a8', luminosity: 0.75, positionLy: j2000ToGalacticThree(53.23, -9.46, 10.48) },
  { id: 'procyon', name: 'Procyon AB (11.46 ly)', kelvin: 6530, color: '#f4f7ff', luminosity: 1.85, positionLy: j2000ToGalacticThree(114.83, 5.23, 11.46) },
  { id: 'tau-ceti', name: 'Tau Ceti (11.91 ly)', kelvin: 5344, color: '#ffe8bc', luminosity: 0.85, positionLy: j2000ToGalacticThree(26.02, -15.94, 11.91) },
  { id: 'altair', name: 'Altair (16.73 ly)', kelvin: 7550, color: '#e0ecff', luminosity: 2.1, positionLy: j2000ToGalacticThree(297.7, 8.87, 16.73) },
  { id: 'vega', name: 'Vega (25.04 ly)', kelvin: 9602, color: '#c4e0ff', luminosity: 2.85, positionLy: j2000ToGalacticThree(279.23, 38.78, 25.04) },
  { id: 'fomalhaut', name: 'Fomalhaut (25.13 ly)', kelvin: 8590, color: '#d0e6ff', luminosity: 2.2, positionLy: j2000ToGalacticThree(344.41, -29.62, 25.13) },
  { id: 'arcturus', name: 'Arcturus (36.7 ly)', kelvin: 4286, color: '#ffc078', luminosity: 2.9, positionLy: j2000ToGalacticThree(213.92, 19.18, 36.7) },
  { id: 'aldebaran', name: 'Aldebaran (65.3 ly)', kelvin: 3910, color: '#ffa960', luminosity: 3.1, positionLy: j2000ToGalacticThree(68.98, 16.51, 65.3) },
];

// Orion Spur, Sagittarius Arm & Perseus Arm prominent nebulae & supergiants (matching Orion_Arm.jpg!)
export const ORION_SPUR_LANDMARKS = [
  { id: 'polaris', name: 'Polaris (433 ly)', kind: 'star', color: '#fff3c4', size: 3.4, positionLy: galacticLbdToThree(123.3, 26.5, 433) },
  { id: 'betelgeuse', name: 'Betelgeuse (548 ly)', kind: 'star', color: '#ff8e5e', size: 4.2, positionLy: galacticLbdToThree(199.8, -8.9, 548) },
  { id: 'rigel', name: 'Rigel (863 ly)', kind: 'star', color: '#a8d1ff', size: 4.2, positionLy: galacticLbdToThree(209.2, -25.2, 863) },
  { id: 'orion-nebula', name: 'Orion Nebula M42 (1,344 ly)', kind: 'nebula', color: '#ff5c8a', size: 5.5, positionLy: galacticLbdToThree(209.0, -19.4, 1344) },
  { id: 'deneb', name: 'Deneb (2,615 ly)', kind: 'star', color: '#d8ebff', size: 4.4, positionLy: galacticLbdToThree(84.3, 2.0, 2615) },
  { id: 'north-america', name: 'North America Nebula (2,590 ly)', kind: 'nebula', color: '#ff4f79', size: 5.4, positionLy: galacticLbdToThree(85.3, -0.6, 2590) },
  { id: 'rosette-nebula', name: 'Rosette Nebula · Perseus Edge (5,200 ly)', kind: 'nebula', color: '#ff557f', size: 6.0, positionLy: galacticLbdToThree(206.3, -2.1, 5200) },
  { id: 'crab-nebula', name: 'Crab Nebula M1 · Perseus Arm (6,500 ly)', kind: 'nebula', color: '#8ad8ff', size: 5.8, positionLy: galacticLbdToThree(184.6, -5.8, 6500) },
  { id: 'lagoon-nebula', name: 'Lagoon Nebula M8 · Sagittarius Arm (4,100 ly)', kind: 'nebula', color: '#ff4b78', size: 5.8, positionLy: galacticLbdToThree(6.0, -1.2, 4100) },
  { id: 'trifid-nebula', name: 'Trifid Nebula M20 · Sagittarius Arm (4,100 ly)', kind: 'nebula', color: '#ff6ba0', size: 5.2, positionLy: galacticLbdToThree(7.0, -0.3, 4100) },
  { id: 'omega-nebula', name: 'Omega Nebula M17 · Sagittarius Arm (5,500 ly)', kind: 'nebula', color: '#ff4974', size: 5.6, positionLy: galacticLbdToThree(15.0, -0.7, 5500) },
  { id: 'eagle-nebula', name: 'Eagle Nebula M16 · Sagittarius Arm (5,700 ly)', kind: 'nebula', color: '#ff527d', size: 5.6, positionLy: galacticLbdToThree(17.0, 0.8, 5700) },
];
