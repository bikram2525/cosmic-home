import * as THREE from 'three';
import { NEARBY_STARS, ORION_SPUR_LANDMARKS, SUN_GALACTIC_LY } from '../data/nearbyStars.js';
import { kelvinToRGB } from '../physics/blackbodySpectral.js';
import { ECLIPTIC_TO_GALACTIC_TILT_RAD } from '../physics/constants.js';
import {
  fermiBubbleFragmentShader,
  fermiBubbleVertexShader,
  milkyWayDiskFragmentShader,
  milkyWayDiskVertexShader,
} from '../shaders/milkyWayShaders.js';
import {
  cosmicPointFragmentShader,
  cosmicPointVertexShader,
  haloMistFragmentShader,
  haloMistVertexShader,
} from '../shaders/planetaryShaders.js';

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

function gaussianRand(rng) {
  const u = Math.max(1e-6, rng());
  return Math.sqrt(-2.0 * Math.log(u)) * Math.cos(2.0 * Math.PI * rng());
}

/**
 * Galactic unit convention:
 *   Level 4 Milky Way: 1 scene unit = 1,000 ly (1 kly) -> 120 kly disk = 60 unit radius
 *   Solar System position: (-26.670, +0.068, 0) on the inner edge of Orion Spur!
 *   Level 5 Orion-Cygnus & Local Bubble: 1 scene unit = 1 ly (centered cleanly at Sun = (0,0,0))
 *   ZERO wireframe grids anywhere!
 */
export function createMilkyWayAndLocalBubbleRig(registerLabel) {
  const mwRoot = new THREE.Group();
  mwRoot.name = 'MilkyWayRoot';

  const rand = mulberry32(133742);
  const pixelRatio = Math.min(window.devicePixelRatio || 1, 1.5);

  // 1. Spitzer-Matched Continuum Volumetric Disk (124 kly diameter)
  const diskUniforms = {
    uTime: { value: 0 },
    uOpacity: { value: 1.0 },
    uHollowCore: { value: 0.0 },
    uNfwHalo: { value: 1.0 },
  };
  const diskMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(126, 126, 1, 1).rotateX(-Math.PI / 2),
    new THREE.ShaderMaterial({
      vertexShader: milkyWayDiskVertexShader,
      fragmentShader: milkyWayDiskFragmentShader,
      uniforms: diskUniforms,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
    })
  );
  mwRoot.add(diskMesh);

  // 2. 16,500 Resolved Stars, OB Blue Clusters, Rose H-II Knots & 160 Globular Clusters
  const starCount = 16500;
  const sPos = new Float32Array(starCount * 3);
  const sCol = new Float32Array(starCount * 3);
  const sSize = new Float32Array(starCount);
  const sAlpha = new Float32Array(starCount);
  const sMeta = new Float32Array(starCount * 3); // r, theta, y

  const barAngle = THREE.MathUtils.degToRad(27);
  const cosB = Math.cos(barAngle);
  const sinB = Math.sin(barAngle);
  const cotPitch = 1.0 / Math.tan(THREE.MathUtils.degToRad(12.5));

  const sunGalacticPos = new THREE.Vector3(
    SUN_GALACTIC_LY.x / 1000,
    SUN_GALACTIC_LY.y / 1000,
    SUN_GALACTIC_LY.z / 1000
  );
  const solR = Math.hypot(sunGalacticPos.x, sunGalacticPos.z); // 26.67 kly
  const solTheta = Math.atan2(sunGalacticPos.z, sunGalacticPos.x); // PI (-X)
  const rBar = 14.5;
  const orionBaseAngle = solTheta - cotPitch * Math.log(Math.max(solR, 9.0) / 9.0);

  for (let i = 0; i < starCount; i++) {
    const pick = rand();
    let x = 0;
    let y = 0;
    let z = 0;

    if (pick < 0.21) {
      // 27 deg Boxy/Peanut Bulge
      const bx = (rand() * 2 - 1) * 14.0 * Math.pow(rand(), 0.6);
      const bz = (rand() * 2 - 1) * 5.5 * Math.pow(rand(), 0.72);
      x = cosB * bx - sinB * bz;
      z = sinB * bx + cosB * bz;
      y = (rand() - 0.5) * 3.4 * Math.exp(-Math.hypot(x, z) / 13.0);

      sCol[i * 3 + 0] = 1.0;
      sCol[i * 3 + 1] = 0.90 - rand() * 0.14;
      sCol[i * 3 + 2] = 0.66 - rand() * 0.18;
      sSize[i] = 1.6 + rand() * 2.1;
      sAlpha[i] = 0.45 + rand() * 0.35;
    } else if (pick < 0.96) {
      const isSpur = i % 13 === 0;
      let r;
      let th;
      if (isSpur) {
        // Orion-Cygnus Spur passing through exact Sun position at 26.67 kly (-X)
        r = solR * (0.68 + rand() * 0.42);
        const spread = gaussianRand(rand) * 0.08;
        th = orionBaseAngle + cotPitch * Math.log(Math.max(r, 9.0) / 9.0) + spread;
      } else {
        const armIdx = i % 4;
        const armBase = barAngle + (armIdx * Math.PI) / 2;
        r = 8.5 + Math.pow(rand(), 0.85) * 49.0;
        const offset = gaussianRand(rand) * (armIdx % 2 === 0 ? 0.20 : 0.26);
        th = armBase + cotPitch * Math.log(Math.max(r, rBar * 0.62) / (rBar * 0.62)) + offset;
      }

      x = Math.cos(th) * r;
      z = Math.sin(th) * r;
      const warpY = r > 34 ? Math.sin(th) * 0.04 * (r - 34) : 0;
      y = (rand() + rand() - 1) * (0.65 + 0.025 * r) + warpY;

      const roll = rand();
      if (roll < 0.12) {
        sCol[i * 3 + 0] = 1.0;
        sCol[i * 3 + 1] = 0.30 + rand() * 0.15;
        sCol[i * 3 + 2] = 0.50 + rand() * 0.22;
        sSize[i] = 2.6 + rand() * 2.8;
        sAlpha[i] = 0.65;
      } else if (roll < 0.55) {
        sCol[i * 3 + 0] = 0.72 + rand() * 0.18;
        sCol[i * 3 + 1] = 0.86 + rand() * 0.12;
        sCol[i * 3 + 2] = 1.0;
        sSize[i] = 1.7 + rand() * 2.2;
        sAlpha[i] = 0.55;
      } else {
        const rgb = kelvinToRGB(3900 + rand() * 6200);
        sCol[i * 3 + 0] = rgb[0];
        sCol[i * 3 + 1] = rgb[1];
        sCol[i * 3 + 2] = rgb[2];
        sSize[i] = 1.2 + rand() * 1.6;
        sAlpha[i] = 0.42;
      }
    } else {
      // ~160+ Globular Clusters in spherical stellar halo
      const r = 12 + rand() * 88;
      const u = rand() * 2 - 1;
      const sq = Math.sqrt(Math.max(0, 1 - u * u));
      const th = rand() * Math.PI * 2;
      x = r * sq * Math.cos(th);
      y = r * u * 0.72;
      z = r * sq * Math.sin(th);
      sCol[i * 3 + 0] = 1.0;
      sCol[i * 3 + 1] = 0.85;
      sCol[i * 3 + 2] = 0.62;
      sSize[i] = 2.8 + rand() * 2.4;
      sAlpha[i] = 0.68;
    }

    sPos[i * 3 + 0] = x;
    sPos[i * 3 + 1] = y;
    sPos[i * 3 + 2] = z;
    sMeta[i * 3 + 0] = Math.hypot(x, z);
    sMeta[i * 3 + 1] = Math.atan2(z, x);
    sMeta[i * 3 + 2] = y;
  }

  const mwStarGeo = new THREE.BufferGeometry();
  const mwPosAttr = new THREE.BufferAttribute(sPos, 3);
  mwPosAttr.setUsage(THREE.DynamicDrawUsage);
  mwStarGeo.setAttribute('position', mwPosAttr);
  mwStarGeo.setAttribute('aColor', new THREE.BufferAttribute(sCol, 3));
  mwStarGeo.setAttribute('aSize', new THREE.BufferAttribute(sSize, 1));
  mwStarGeo.setAttribute('aAlpha', new THREE.BufferAttribute(sAlpha, 1));

  const mwPointUniforms = {
    uPixelRatio: { value: pixelRatio },
    uScaleFactor: { value: 64.0 },
    uMinSize: { value: 1.0 },
    uMaxSize: { value: 5.8 },
    uExposure: { value: 1.0 },
    uGroupOpacity: { value: 1.0 },
  };
  mwRoot.add(
    new THREE.Points(
      mwStarGeo,
      new THREE.ShaderMaterial({
        vertexShader: cosmicPointVertexShader,
        fragmentShader: cosmicPointFragmentShader,
        uniforms: mwPointUniforms,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      })
    )
  );

  // Sgr A* Black Hole + Relativistic Accretion Glow + S2 High-Eccentricity Orbit
  const sgrAAnchor = new THREE.Object3D();
  mwRoot.add(sgrAAnchor);
  if (registerLabel) registerLabel('Sgr A* (Galactic Center · 4.15M M☉)', sgrAAnchor, 'star', 80);

  const sgrGlow = new THREE.Mesh(
    new THREE.RingGeometry(0.45, 1.30, 64),
    new THREE.MeshBasicMaterial({
      color: 0xffb357,
      transparent: true,
      opacity: 0.72,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  sgrGlow.rotation.x = Math.PI / 2;
  mwRoot.add(sgrGlow);

  const s2Pts = [];
  for (let i = 0; i <= 64; i++) {
    const th = (i / 64) * Math.PI * 2;
    const e = 0.8846;
    const r = (1.65 * (1 - e * e)) / (1 + e * Math.cos(th));
    s2Pts.push(new THREE.Vector3(Math.cos(th) * r, Math.sin(th) * 0.45 * r, Math.sin(th) * r));
  }
  mwRoot.add(
    new THREE.Line(
      new THREE.BufferGeometry().setFromPoints(s2Pts),
      new THREE.LineBasicMaterial({ color: 0x80d8ff, transparent: true, opacity: 0.55 })
    )
  );
  const s2Star = new THREE.Mesh(
    new THREE.SphereGeometry(0.16, 12, 10),
    new THREE.MeshBasicMaterial({ color: 0xcce8ff })
  );
  mwRoot.add(s2Star);

  // Accurate Galactic Arm & Orion Spur Anchor Labels
  const armMarkers = [
    { name: 'Scutum–Centaurus Arm', pos: [18, 0.5, 22] },
    { name: 'Perseus Arm', pos: [-38, 0.5, -18] },
    { name: 'Sagittarius–Carina Arm', pos: [-19, 0.5, 12] },
    { name: 'Solar System (Orion Spur · 26,670 ly)', pos: [sunGalacticPos.x, sunGalacticPos.y, sunGalacticPos.z] },
  ];
  for (const m of armMarkers) {
    const obj = new THREE.Object3D();
    obj.position.set(...m.pos);
    mwRoot.add(obj);
    if (registerLabel) registerLabel(m.name, obj, m.name.includes('Solar') ? 'star' : 'galaxy', m.name.includes('Solar') ? 96 : 60);
  }

  // Sun 60.2° Ecliptic Tilt Orientation Indicator Ring at (-26.67, +0.068, 0)
  const eclipticRing = new THREE.Mesh(
    new THREE.RingGeometry(1.05, 1.18, 64),
    new THREE.MeshBasicMaterial({ color: 0x38bdf8, side: THREE.DoubleSide, transparent: true, opacity: 0.65 })
  );
  eclipticRing.position.copy(sunGalacticPos);
  eclipticRing.rotation.x = Math.PI / 2 + ECLIPTIC_TO_GALACTIC_TILT_RAD;
  mwRoot.add(eclipticRing);

  // Bipolar Fermi Bubbles (±25,000 ly gamma-ray lobes above/below Sgr A*)
  const fermiUniforms = { uTime: { value: 0 }, uOpacity: { value: 0.68 } };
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

  // Smooth Volumetric NFW Dark Matter Halo Envelope (NO wireframe grid!)
  const nfwHaloMist = new THREE.Mesh(
    new THREE.SphereGeometry(110, 48, 36),
    new THREE.ShaderMaterial({
      vertexShader: haloMistVertexShader,
      fragmentShader: haloMistFragmentShader,
      uniforms: {
        uColor: { value: new THREE.Color('#3b6eff') },
        uOpacity: { value: 0.22 },
      },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    })
  );
  mwRoot.add(nfwHaloMist);

  // =========================================================================
  // LEVEL 5: ORION-CYGNUS SPUR & LOCAL BUBBLE (1 unit = 1 ly, centered at Sun)
  // Faithful to Orion_Arm.jpg! Zero wireframe spheres or grids!
  // =========================================================================
  const localBubbleRoot = new THREE.Group();
  localBubbleRoot.name = 'LocalBubbleRoot';

  // Soft Volumetric Local Bubble Cavity Mist (300 ly across) — no wireframe!
  const localBubbleMist = new THREE.Mesh(
    new THREE.SphereGeometry(165, 36, 24),
    new THREE.ShaderMaterial({
      vertexShader: haloMistVertexShader,
      fragmentShader: haloMistFragmentShader,
      uniforms: {
        uColor: { value: new THREE.Color('#38bdf8') },
        uOpacity: { value: 0.14 },
      },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    })
  );
  localBubbleMist.scale.set(1.15, 0.85, 1.35);
  localBubbleRoot.add(localBubbleMist);

  // Populate accurate Nearby Hipparcos Stars + Orion Spur / Perseus / Sagittarius Arms from Orion_Arm.jpg!
  const fieldCount = NEARBY_STARS.length + ORION_SPUR_LANDMARKS.length + 5200;
  const lbPos = new Float32Array(fieldCount * 3);
  const lbCol = new Float32Array(fieldCount * 3);
  const lbSize = new Float32Array(fieldCount);
  const lbAlpha = new Float32Array(fieldCount);

  let cursor = 0;
  for (const st of NEARBY_STARS) {
    lbPos[cursor * 3 + 0] = st.positionLy[0];
    lbPos[cursor * 3 + 1] = st.positionLy[1];
    lbPos[cursor * 3 + 2] = st.positionLy[2];
    const rgb = kelvinToRGB(st.kelvin);
    lbCol[cursor * 3 + 0] = rgb[0];
    lbCol[cursor * 3 + 1] = rgb[1];
    lbCol[cursor * 3 + 2] = rgb[2];
    lbSize[cursor] = 4.5 + Math.min(3.5, st.luminosity);
    lbAlpha[cursor] = 0.96;

    const anchor = new THREE.Object3D();
    anchor.position.set(...st.positionLy);
    localBubbleRoot.add(anchor);
    if (registerLabel) registerLabel(st.name, anchor, 'local-star', 50);
    cursor++;
  }

  for (const lm of ORION_SPUR_LANDMARKS) {
    lbPos[cursor * 3 + 0] = lm.positionLy[0];
    lbPos[cursor * 3 + 1] = lm.positionLy[1];
    lbPos[cursor * 3 + 2] = lm.positionLy[2];
    const c = new THREE.Color(lm.color);
    lbCol[cursor * 3 + 0] = c.r;
    lbCol[cursor * 3 + 1] = c.g;
    lbCol[cursor * 3 + 2] = c.b;
    lbSize[cursor] = lm.size;
    lbAlpha[cursor] = 0.92;

    const anchor = new THREE.Object3D();
    anchor.position.set(...lm.positionLy);
    localBubbleRoot.add(anchor);
    if (registerLabel) registerLabel(lm.name, anchor, lm.kind === 'nebula' ? 'nebula' : 'local-star', 75);
    cursor++;
  }

  // Organic Dusty Blue Star Clouds sculpting the three real bands from Orion_Arm.jpg:
  //   - Orion Spur band centered at +X = 0 (running Z-wise l = 90 <-> 270 deg)
  //   - Perseus Arm band outward at X ≈ -5,500 ly (Anticenter side)
  //   - Sagittarius Arm band inward at X ≈ +4,800 ly (Galactic Center side)
  while (cursor < fieldCount) {
    const bandPick = cursor % 4;
    let x = 0;
    let z = 0;
    if (bandPick === 0 || bandPick === 1) {
      // Orion-Cygnus Spur running around X ≈ -400..+600 ly, spanning Z across +-4,500 ly
      x = gaussianRand(rand) * 1150;
      z = (rand() * 2 - 1) * 5200;
    } else if (bandPick === 2) {
      // Outer Perseus Arm band (-X ≈ -4800 to -6800 ly)
      x = -5600 + gaussianRand(rand) * 950;
      z = (rand() * 2 - 1) * 6500;
    } else {
      // Inner Sagittarius Arm band (+X ≈ +4000 to +5800 ly)
      x = 4800 + gaussianRand(rand) * 900;
      z = (rand() * 2 - 1) * 6200;
    }
    const y = gaussianRand(rand) * 290;

    lbPos[cursor * 3 + 0] = x;
    lbPos[cursor * 3 + 1] = y;
    lbPos[cursor * 3 + 2] = z;

    const isBlueCloud = rand() < 0.62;
    lbCol[cursor * 3 + 0] = isBlueCloud ? 0.56 + rand() * 0.2 : 0.92;
    lbCol[cursor * 3 + 1] = isBlueCloud ? 0.72 + rand() * 0.18 : 0.84;
    lbCol[cursor * 3 + 2] = isBlueCloud ? 0.98 : 0.72;
    lbSize[cursor] = rand() < 0.18 ? 7.5 + rand() * 7.0 : 1.5 + rand() * 2.4;
    lbAlpha[cursor] = rand() < 0.18 ? 0.16 : 0.58;
    cursor++;
  }

  const lbGeo = new THREE.BufferGeometry();
  lbGeo.setAttribute('position', new THREE.BufferAttribute(lbPos, 3));
  lbGeo.setAttribute('aColor', new THREE.BufferAttribute(lbCol, 3));
  lbGeo.setAttribute('aSize', new THREE.BufferAttribute(lbSize, 1));
  lbGeo.setAttribute('aAlpha', new THREE.BufferAttribute(lbAlpha, 1));
  const lbPointUniforms = {
    uPixelRatio: { value: pixelRatio },
    uScaleFactor: { value: 120.0 },
    uMinSize: { value: 1.2 },
    uMaxSize: { value: 14.0 },
    uExposure: { value: 1.0 },
    uGroupOpacity: { value: 1.0 },
  };
  localBubbleRoot.add(
    new THREE.Points(
      lbGeo,
      new THREE.ShaderMaterial({
        vertexShader: cosmicPointVertexShader,
        fragmentShader: cosmicPointFragmentShader,
        uniforms: lbPointUniforms,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      })
    )
  );

  // Astrometric distance rings in Orion Spur plane (smooth thin lines matching Big Bang, no grid meshes!)
  [5, 15, 30, 300, 1000].forEach((rLy) => {
    const pts = [];
    for (let i = 0; i <= 96; i++) {
      const a = (i / 96) * Math.PI * 2;
      pts.push(new THREE.Vector3(Math.cos(a) * rLy, 0, Math.sin(a) * rLy));
    }
    localBubbleRoot.add(
      new THREE.Line(
        new THREE.BufferGeometry().setFromPoints(pts),
        new THREE.LineBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: rLy >= 300 ? 0.12 : 0.20 })
      )
    );
  });

  // Sun beacon at center (0,0,0) in Local Bubble
  const sunBeacon = new THREE.Object3D();
  localBubbleRoot.add(sunBeacon);
  if (registerLabel) registerLabel('Sun (Solar System · LSR)', sunBeacon, 'star', 100);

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
        mwOpacity = 1.0,
        lbOpacity = 1.0,
      } = options;

      diskUniforms.uTime.value = elapsedTime;
      diskUniforms.uOpacity.value = mwOpacity;
      diskUniforms.uHollowCore.value = hollowCore ? 1.0 : 0.0;
      diskUniforms.uNfwHalo.value = nfwHalo ? 1.0 : 0.0;

      fermiUniforms.uTime.value = elapsedTime;
      fermiUniforms.uOpacity.value = 0.68 * mwOpacity;
      fermiGroup.visible = fermiBubbles;
      nfwHaloMist.visible = nfwHalo;

      mwPointUniforms.uExposure.value = exposure;
      mwPointUniforms.uGroupOpacity.value = mwOpacity;
      lbPointUniforms.uExposure.value = exposure;
      lbPointUniforms.uGroupOpacity.value = lbOpacity;

      // Animate S2 star orbiting Sgr A*
      const s2Phase = elapsedTime * 0.72;
      const e = 0.8846;
      const r = (1.65 * (1 - e * e)) / (1 + e * Math.cos(s2Phase));
      s2Star.position.set(Math.cos(s2Phase) * r, Math.sin(s2Phase) * 0.45 * r, Math.sin(s2Phase) * r);

      // Flat v_circ ≈ 220 km/s with NFW Halo vs Hollow-Core instability
      const mp = mwPosAttr.array;
      for (let i = 0; i < starCount; i++) {
        const baseR = sMeta[i * 3 + 0];
        const baseTh = sMeta[i * 3 + 1];
        const baseY = sMeta[i * 3 + 2];
        const speedScale = nfwHalo
          ? 220.0 / Math.max(baseR, 3.0)
          : 155.0 / Math.pow(Math.max(baseR, 3.0), 1.45);
        const th = baseTh + elapsedTime * 0.008 * speedScale;
        let curR = baseR;
        if (hollowCore) {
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
