import * as THREE from 'three';
import { LOCAL_BUBBLE_STARS } from '../data/cosmosCatalog.js';
import { kelvinToRGB } from '../physics/blackbodySpectral.js';
import {
  ECLIPTIC_TO_GALACTIC_TILT_RAD,
  SOLAR_GALACTOCENTRIC_RADIUS_LY,
  SOLAR_HEIGHT_ABOVE_PLANE_LY,
} from '../physics/constants.js';
import {
  fermiBubbleFragmentShader,
  fermiBubbleVertexShader,
  milkyWayDiskFragmentShader,
  milkyWayDiskVertexShader,
} from '../shaders/milkyWayShaders.js';
import { cosmicPointFragmentShader, cosmicPointVertexShader } from '../shaders/planetaryShaders.js';

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Galactic unit convention for Level 4 Milky Way Rig:
 *   1 scene unit = 1,000 ly (1 kly)
 *   Milky Way Disk radius ≈ 60 units (60 kly radius / 120 kly diameter)
 *   Sun position: R0 = 26.670 units, z0 = +0.068 units
 *   Virial NFW Halo: R_halo ≈ 500 units (1M ly diameter)
 */
export function createMilkyWayAndLocalBubbleRig() {
  const mwRoot = new THREE.Group();
  mwRoot.name = 'MilkyWayRoot';

  const rand = mulberry32(26670);

  // 1. Spitzer-Calibrated SBbc Continuum Volumetric Disk (128 kly across)
  const diskUniforms = {
    uTime: { value: 0 },
    uOpacity: { value: 1.0 },
    uHollowCore: { value: 0.0 },
    uNfwHalo: { value: 1.0 },
  };
  const diskGeo = new THREE.PlaneGeometry(132, 132, 1, 1);
  diskGeo.rotateX(-Math.PI / 2);
  const diskMat = new THREE.ShaderMaterial({
    vertexShader: milkyWayDiskVertexShader,
    fragmentShader: milkyWayDiskFragmentShader,
    uniforms: diskUniforms,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const continuumDisk = new THREE.Mesh(diskGeo, diskMat);
  mwRoot.add(continuumDisk);

  // 2. 14,500 Resolved SBbc Star-Forming Clusters, OB Blue Knots, H-II Rose Nebulae & S-Warped Disk Stars
  const starCount = 14500;
  const sPos = new Float32Array(starCount * 3);
  const sCol = new Float32Array(starCount * 3);
  const sSize = new Float32Array(starCount);
  const sAlpha = new Float32Array(starCount);
  const sOrbitMeta = new Float32Array(starCount * 3); // baseR, baseTheta, baseY

  const barAngle = (27 * Math.PI) / 180;
  const cosB = Math.cos(barAngle);
  const sinB = Math.sin(barAngle);

  for (let i = 0; i < starCount; i++) {
    const pick = rand();
    let x = 0;
    let y = 0;
    let z = 0;
    let r = 0;
    let th = 0;

    if (pick < 0.22) {
      // 27 deg Boxy/Peanut Bar + Central Bulge
      const bx = (rand() * 2 - 1) * 14.5 * Math.pow(rand(), 0.55);
      const bz = (rand() * 2 - 1) * 5.6 * Math.pow(rand(), 0.7);
      x = cosB * bx - sinB * bz;
      z = sinB * bx + cosB * bz;
      y = (rand() - 0.5) * 3.8 * Math.exp(-Math.hypot(x, z) / 14);
      r = Math.hypot(x, z);
      th = Math.atan2(z, x);

      // Creamy warm golden bar light matching reference image
      sCol[i * 3 + 0] = 1.0;
      sCol[i * 3 + 1] = 0.88 - rand() * 0.14;
      sCol[i * 3 + 2] = 0.62 - rand() * 0.16;
      sSize[i] = 1.8 + rand() * 2.4;
      sAlpha[i] = 0.42 + rand() * 0.42;
    } else if (pick < 0.96) {
      // Spiral Arms (2 major Scutum-Centaurus/Perseus, 2 minor Sagittarius/Norma, Orion Spur)
      const armIdx = i % 5;
      const isMinor = armIdx === 2 || armIdx === 3;
      const isSpur = armIdx === 4;
      r = isSpur
        ? 23.0 + rand() * 14.0
        : 9.0 + Math.pow(rand(), 0.78) * 49.0;

      const baseOffset =
        armIdx === 0
          ? 0
          : armIdx === 1
            ? Math.PI
            : armIdx === 2
              ? Math.PI * 0.5
              : armIdx === 3
                ? Math.PI * 1.5
                : 0.92;

      const logArm = 4.45 * Math.log(Math.max(r, 7.0) / 9.5);
      const spread = (rand() - 0.5) * (isSpur ? 0.34 : isMinor ? 0.44 : 0.38);
      th = baseOffset + logArm + spread;

      x = Math.cos(th) * r;
      z = Math.sin(th) * r;
      // Thin + thick disk vertical scale + gentle galactic S-warp beyond R > 34 kly
      const warpY = r > 34 ? Math.sin(th) * 0.045 * (r - 34) : 0;
      const diskThickness = 0.75 + 0.03 * r;
      y = (rand() + rand() - 1) * diskThickness + warpY;

      // Spectral distribution along arms: OB ice-blue (#b8d4ff), bead-like H-II rose (#ff4f79), or disk stars
      const knotRoll = rand();
      if (knotRoll < 0.14) {
        // Rose-crimson H-II emission nebulae
        sCol[i * 3 + 0] = 1.0;
        sCol[i * 3 + 1] = 0.28 + rand() * 0.16;
        sCol[i * 3 + 2] = 0.48 + rand() * 0.22;
        sSize[i] = 2.8 + rand() * 3.2;
        sAlpha[i] = 0.68;
      } else if (knotRoll < 0.52) {
        // Ice-blue OB stellar associations
        sCol[i * 3 + 0] = 0.68 + rand() * 0.2;
        sCol[i * 3 + 1] = 0.84 + rand() * 0.14;
        sCol[i * 3 + 2] = 1.0;
        sSize[i] = 1.9 + rand() * 2.6;
        sAlpha[i] = 0.55;
      } else {
        const temp = 3600 + rand() * 6800;
        const rgb = kelvinToRGB(temp);
        sCol[i * 3 + 0] = rgb[0];
        sCol[i * 3 + 1] = rgb[1];
        sCol[i * 3 + 2] = rgb[2];
        sSize[i] = 1.2 + rand() * 1.8;
        sAlpha[i] = 0.45;
      }
    } else {
      // ~160+ Globular Clusters + Stellar Halo (spherical halo out to ~95 kly)
      r = 12 + rand() * 88;
      const u = rand() * 2 - 1;
      const sq = Math.sqrt(Math.max(0, 1 - u * u));
      th = rand() * Math.PI * 2;
      x = r * sq * Math.cos(th);
      y = r * u * 0.72;
      z = r * sq * Math.sin(th);
      sCol[i * 3 + 0] = 1.0;
      sCol[i * 3 + 1] = 0.84;
      sCol[i * 3 + 2] = 0.58;
      sSize[i] = 3.0 + rand() * 2.6;
      sAlpha[i] = 0.72;
    }

    sPos[i * 3 + 0] = x;
    sPos[i * 3 + 1] = y;
    sPos[i * 3 + 2] = z;
    sOrbitMeta[i * 3 + 0] = Math.hypot(x, z);
    sOrbitMeta[i * 3 + 1] = Math.atan2(z, x);
    sOrbitMeta[i * 3 + 2] = y;
  }

  const mwStarGeo = new THREE.BufferGeometry();
  const mwPosAttr = new THREE.BufferAttribute(sPos, 3);
  mwPosAttr.setUsage(THREE.DynamicDrawUsage);
  const mwColAttr = new THREE.BufferAttribute(sCol, 3);
  mwStarGeo.setAttribute('position', mwPosAttr);
  mwStarGeo.setAttribute('aColor', mwColAttr);
  mwStarGeo.setAttribute('aSize', new THREE.BufferAttribute(sSize, 1));
  mwStarGeo.setAttribute('aAlpha', new THREE.BufferAttribute(sAlpha, 1));

  const mwPointUniforms = {
    uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 1.5) },
    uScaleFactor: { value: 65.0 },
    uMinSize: { value: 1.0 },
    uMaxSize: { value: 6.2 },
    uExposure: { value: 1.0 },
  };
  const mwStarMat = new THREE.ShaderMaterial({
    vertexShader: cosmicPointVertexShader,
    fragmentShader: cosmicPointFragmentShader,
    uniforms: mwPointUniforms,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const mwStars = new THREE.Points(mwStarGeo, mwStarMat);
  mwRoot.add(mwStars);

  // 3. Sagittarius A* (4.15 × 10^6 M_sun) + S2 High-Eccentricity Star Orbit Ring
  const sgrA = new THREE.Mesh(
    new THREE.SphereGeometry(0.45, 24, 18),
    new THREE.MeshBasicMaterial({ color: 0x050306 })
  );
  mwRoot.add(sgrA);

  const sgrGlow = new THREE.Mesh(
    new THREE.RingGeometry(0.48, 1.35, 64),
    new THREE.MeshBasicMaterial({
      color: 0xffb357,
      transparent: true,
      opacity: 0.78,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  sgrGlow.rotation.x = Math.PI / 2;
  mwRoot.add(sgrGlow);

  // S2 star orbit ellipse (visually amplified inside galactic core for inspectability)
  const s2Pts = [];
  for (let i = 0; i <= 64; i++) {
    const th = (i / 64) * Math.PI * 2;
    const e = 0.8846;
    const aVis = 1.65;
    const r = (aVis * (1 - e * e)) / (1 + e * Math.cos(th));
    s2Pts.push(new THREE.Vector3(Math.cos(th) * r, Math.sin(th) * 0.45 * r, Math.sin(th) * r));
  }
  const s2Orbit = new THREE.Line(
    new THREE.BufferGeometry().setFromPoints(s2Pts),
    new THREE.LineBasicMaterial({ color: 0x80d8ff, transparent: true, opacity: 0.65 })
  );
  mwRoot.add(s2Orbit);
  const s2Star = new THREE.Mesh(
    new THREE.SphereGeometry(0.16, 12, 10),
    new THREE.MeshBasicMaterial({ color: 0xcce8ff })
  );
  mwRoot.add(s2Star);

  // 4. Bipolar Fermi Bubbles (±25,000 ly gamma-ray hourglass lobes)
  const fermiUniforms = { uTime: { value: 0 }, uOpacity: { value: 0.72 } };
  const fermiMat = new THREE.ShaderMaterial({
    vertexShader: fermiBubbleVertexShader,
    fragmentShader: fermiBubbleFragmentShader,
    uniforms: fermiUniforms,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });
  const fermiGroup = new THREE.Group();
  const lobeGeo = new THREE.SphereGeometry(12.5, 36, 24);
  lobeGeo.scale(0.68, 1.0, 0.68);
  const northLobe = new THREE.Mesh(lobeGeo, fermiMat);
  northLobe.position.y = 12.5;
  const southLobe = new THREE.Mesh(lobeGeo, fermiMat);
  southLobe.position.y = -12.5;
  fermiGroup.add(northLobe, southLobe);
  mwRoot.add(fermiGroup);

  // 5. NFW Dark Matter Halo Virial Sphere (~500 kly radius = 1M ly halo!)
  const nfwHaloWire = new THREE.Mesh(
    new THREE.IcosahedronGeometry(380, 2),
    new THREE.MeshBasicMaterial({
      color: 0x3b66ff,
      wireframe: true,
      transparent: true,
      opacity: 0.08,
      depthWrite: false,
    })
  );
  mwRoot.add(nfwHaloWire);

  // 6. Sun Galactocentric Anchor Marker (R0 = 26.67 kly, z0 = +0.068 kly) + 60.2° Ecliptic Ring
  const sunGalacticPos = new THREE.Vector3(SOLAR_GALACTOCENTRIC_RADIUS_LY / 1000, SOLAR_HEIGHT_ABOVE_PLANE_LY / 1000, 0);
  const solarBeaconGroup = new THREE.Group();
  solarBeaconGroup.position.copy(sunGalacticPos);
  const eclipticGuide = new THREE.Mesh(
    new THREE.RingGeometry(1.1, 1.25, 64),
    new THREE.MeshBasicMaterial({ color: 0x4cc9f0, side: THREE.DoubleSide, transparent: true, opacity: 0.72 })
  );
  eclipticGuide.rotation.x = Math.PI / 2 + ECLIPTIC_TO_GALACTIC_TILT_RAD;
  solarBeaconGroup.add(eclipticGuide);
  mwRoot.add(solarBeaconGroup);

  // --- LEVEL 5: ORION-CYGNUS & LOCAL BUBBLE (1 unit = 1 ly, radius = 550 ly) ---
  const localBubbleRoot = new THREE.Group();
  localBubbleRoot.name = 'LocalBubbleRoot';

  // Local Interstellar Cloud (30 ly shell) & Local Bubble Cavity (300 ly peanut cavity)
  const licShell = new THREE.Mesh(
    new THREE.IcosahedronGeometry(15, 2),
    new THREE.MeshBasicMaterial({
      color: 0x4ea8de,
      wireframe: true,
      transparent: true,
      opacity: 0.14,
      depthWrite: false,
    })
  );
  localBubbleRoot.add(licShell);

  const cavityShell = new THREE.Mesh(
    new THREE.IcosahedronGeometry(150, 2),
    new THREE.MeshBasicMaterial({
      color: 0x72efdd,
      wireframe: true,
      transparent: true,
      opacity: 0.08,
      depthWrite: false,
    })
  );
  cavityShell.scale.set(1.15, 1.45, 0.92);
  localBubbleRoot.add(cavityShell);

  // 60.2 deg Ecliptic Plane Indicator around the Sun inside Local Bubble
  const eclipticGrid = new THREE.Mesh(
    new THREE.RingGeometry(4.2, 4.5, 96),
    new THREE.MeshBasicMaterial({ color: 0xffcf70, side: THREE.DoubleSide, transparent: true, opacity: 0.5 })
  );
  eclipticGrid.rotation.x = Math.PI / 2 + ECLIPTIC_TO_GALACTIC_TILT_RAD;
  localBubbleRoot.add(eclipticGrid);

  // Exact Hipparcos/Gaia Neighboring Stars + 2,600 Orion-Cygnus Background Field Stars
  const lbTotal = LOCAL_BUBBLE_STARS.length + 2600;
  const lbPos = new Float32Array(lbTotal * 3);
  const lbCol = new Float32Array(lbTotal * 3);
  const lbSize = new Float32Array(lbTotal);
  const lbAlpha = new Float32Array(lbTotal);

  const DEG2RAD = Math.PI / 180;
  LOCAL_BUBBLE_STARS.forEach((st, idx) => {
    const l = st.glon * DEG2RAD;
    const b = st.glat * DEG2RAD;
    const x = st.distLy * Math.cos(b) * Math.cos(l);
    const y = st.distLy * Math.sin(b);
    const z = st.distLy * Math.cos(b) * Math.sin(l);
    lbPos[idx * 3 + 0] = x;
    lbPos[idx * 3 + 1] = y;
    lbPos[idx * 3 + 2] = z;

    const rgb = kelvinToRGB(st.kelvin);
    lbCol[idx * 3 + 0] = rgb[0];
    lbCol[idx * 3 + 1] = rgb[1];
    lbCol[idx * 3 + 2] = rgb[2];
    lbSize[idx] = 4.2 + Math.min(4.8, Math.log10(Math.max(1, st.lum * 100)) * 0.9);
    lbAlpha[idx] = 0.98;
  });

  for (let i = LOCAL_BUBBLE_STARS.length; i < lbTotal; i++) {
    const d = 12 + Math.pow(rand(), 0.72) * 520;
    const th = rand() * Math.PI * 2;
    const b = (rand() - 0.5) * 1.15;
    lbPos[i * 3 + 0] = d * Math.cos(b) * Math.cos(th);
    lbPos[i * 3 + 1] = d * Math.sin(b);
    lbPos[i * 3 + 2] = d * Math.cos(b) * Math.sin(th);
    const temp = 3100 + Math.pow(rand(), 1.8) * 18000;
    const rgb = kelvinToRGB(temp);
    lbCol[i * 3 + 0] = rgb[0];
    lbCol[i * 3 + 1] = rgb[1];
    lbCol[i * 3 + 2] = rgb[2];
    lbSize[i] = 1.4 + rand() * 2.5;
    lbAlpha[i] = 0.55;
  }

  const lbGeo = new THREE.BufferGeometry();
  lbGeo.setAttribute('position', new THREE.BufferAttribute(lbPos, 3));
  lbGeo.setAttribute('aColor', new THREE.BufferAttribute(lbCol, 3));
  lbGeo.setAttribute('aSize', new THREE.BufferAttribute(lbSize, 1));
  lbGeo.setAttribute('aAlpha', new THREE.BufferAttribute(lbAlpha, 1));

  const lbPointUniforms = {
    uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 1.5) },
    uScaleFactor: { value: 92.0 },
    uMinSize: { value: 1.4 },
    uMaxSize: { value: 9.0 },
    uExposure: { value: 1.0 },
  };
  const lbMat = new THREE.ShaderMaterial({
    vertexShader: cosmicPointVertexShader,
    fragmentShader: cosmicPointFragmentShader,
    uniforms: lbPointUniforms,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const lbStars = new THREE.Points(lbGeo, lbMat);
  localBubbleRoot.add(lbStars);

  return {
    mwRoot,
    localBubbleRoot,
    sunGalacticPos,
    update(elapsedTime, options = {}) {
      const {
        nfwHalo = true,
        hollowCore = false,
        fermiBubbles = true,
        exposure = 1.0,
      } = options;

      diskUniforms.uTime.value = elapsedTime;
      diskUniforms.uHollowCore.value = hollowCore ? 1.0 : 0.0;
      diskUniforms.uNfwHalo.value = nfwHalo ? 1.0 : 0.0;

      fermiUniforms.uTime.value = elapsedTime;
      fermiGroup.visible = fermiBubbles;
      nfwHaloWire.visible = nfwHalo;

      mwPointUniforms.uExposure.value = exposure;
      lbPointUniforms.uExposure.value = exposure;

      // Animate S2 orbiting Sgr A*
      const s2Phase = elapsedTime * 0.72;
      const e = 0.8846;
      const r = (1.65 * (1 - e * e)) / (1 + e * Math.cos(s2Phase));
      s2Star.position.set(Math.cos(s2Phase) * r, Math.sin(s2Phase) * 0.45 * r, Math.sin(s2Phase) * r);

      // Update Galactic Rotation Curve (flat ~220 km/s with NFW Halo vs Keplerian/Hollow instability!)
      const mp = mwPosAttr.array;
      for (let i = 0; i < starCount; i++) {
        const baseR = sOrbitMeta[i * 3 + 0];
        const baseTh = sOrbitMeta[i * 3 + 1];
        const baseY = sOrbitMeta[i * 3 + 2];

        const speedScale = nfwHalo
          ? 220.0 / Math.max(baseR, 3.0)
          : 155.0 / Math.pow(Math.max(baseR, 3.0), 1.45);
        let th = baseTh + elapsedTime * 0.008 * speedScale;
        let curR = baseR;

        if (hollowCore) {
          // Without central gravitational binding + halo, inner stars scatter radially & vertically
          const scatterAmp = baseR < 26 ? (26 - baseR) * 0.14 : 1.2;
          curR += Math.sin(elapsedTime * 1.3 + i * 0.03) * scatterAmp;
        }
        mp[i * 3 + 0] = Math.cos(th) * curR;
        mp[i * 3 + 1] = baseY + (hollowCore ? Math.cos(elapsedTime * 1.1 + i) * 0.85 : 0);
        mp[i * 3 + 2] = Math.sin(th) * curR;
      }
      mwPosAttr.needsUpdate = true;
    },
  };
}
