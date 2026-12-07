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
  foregroundStarFragmentShader,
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
 * Milky Way (Level 4, 1 unit = 1 kly) + Orion Spur / Local Bubble (Level 5, 1 unit = 1 ly).
 * Uses coherent Lin-Shu Density Wave rotation so stars stay locked cleanly to spiral arms!
 */
export function createMilkyWayAndLocalBubbleRig(registerLabel) {
  const mwRoot = new THREE.Group();
  mwRoot.name = 'MilkyWayRoot';

  const mwRotator = new THREE.Group();
  mwRoot.add(mwRotator);

  const rand = mulberry32(133742);
  const pixelRatio = Math.min(window.devicePixelRatio || 1, 1.5);

  // 1. Spitzer-Calibrated 124 kly Volumetric Disk Plane
  const diskUniforms = {
    uTime: { value: 0 },
    uOpacity: { value: 1.0 },
    uHollowCore: { value: 0.0 },
    uNfwHalo: { value: 1.0 },
  };
  const diskMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(124, 124, 1, 1).rotateX(-Math.PI / 2),
    new THREE.ShaderMaterial({
      vertexShader: milkyWayDiskVertexShader,
      fragmentShader: milkyWayDiskFragmentShader,
      uniforms: diskUniforms,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
    })
  );
  mwRotator.add(diskMesh);

  // 2. 36,000 Crisp Pinpoint Bulge/Spiral/Orion-Spur/Globular Stars locked cleanly to arm density waves
  const starCount = 36000;
  const sPos = new Float32Array(starCount * 3);
  const sBasePos = new Float32Array(starCount * 3);
  const sCol = new Float32Array(starCount * 3);
  const sSize = new Float32Array(starCount);
  const sAlpha = new Float32Array(starCount);

  const barAngle = THREE.MathUtils.degToRad(27);
  const cosB = Math.cos(barAngle);
  const sinB = Math.sin(barAngle);
  const cotPitch = 1.0 / Math.tan(THREE.MathUtils.degToRad(12.5));

  const sunGalacticPos = new THREE.Vector3(
    SUN_GALACTIC_LY.x / 1000,
    SUN_GALACTIC_LY.y / 1000,
    SUN_GALACTIC_LY.z / 1000
  );
  const solR = Math.hypot(sunGalacticPos.x, sunGalacticPos.z);
  const solTheta = Math.atan2(sunGalacticPos.z, sunGalacticPos.x);
  const rBar = 13.0;
  const orionBaseAngle = solTheta - cotPitch * Math.log(Math.max(solR, 9.0) / 9.0);

  for (let i = 0; i < starCount; i++) {
    const pick = rand();
    let x = 0;
    let y = 0;
    let z = 0;

    if (pick < 0.25) {
      // Compact luminous 27° boxy/peanut bulge
      const bx = (rand() * 2 - 1) * 12.6 * Math.pow(rand(), 0.72);
      const bz = (rand() * 2 - 1) * 4.9 * Math.pow(rand(), 0.78);
      x = cosB * bx - sinB * bz;
      z = sinB * bx + cosB * bz;
      y = gaussianRand(rand) * 1.1 * Math.exp(-Math.hypot(x, z) / 13.5);

      sCol[i * 3 + 0] = 1.0;
      sCol[i * 3 + 1] = 0.92 - rand() * 0.14;
      sCol[i * 3 + 2] = 0.72 - rand() * 0.18;
      sSize[i] = 0.65 + rand() * 0.95;
      sAlpha[i] = 0.34 + rand() * 0.34;
    } else if (pick < 0.97) {
      const isSpur = i % 13 === 0;
      let r;
      let th;
      if (isSpur) {
        r = solR * (0.68 + rand() * 0.38);
        th = orionBaseAngle + cotPitch * Math.log(Math.max(r, 9.0) / 9.0) + gaussianRand(rand) * 0.068;
      } else {
        const armIdx = i % 4;
        const armBase = barAngle + (armIdx * Math.PI) / 2;
        r = 7.5 + Math.pow(rand(), 0.88) * 48.0;
        const offset = gaussianRand(rand) * (armIdx % 2 === 0 ? 0.16 : 0.22);
        th = armBase + cotPitch * Math.log(Math.max(r, rBar * 0.62) / (rBar * 0.62)) + offset;
      }

      x = Math.cos(th) * r;
      z = Math.sin(th) * r;
      const warpY = r > 34 ? Math.sin(th) * 0.04 * (r - 34) : 0;
      y = (rand() + rand() - 1) * (0.48 + 0.02 * r) + warpY;

      const roll = rand();
      if (roll < 0.08) {
        sCol[i * 3 + 0] = 1.0;
        sCol[i * 3 + 1] = 0.32 + rand() * 0.14;
        sCol[i * 3 + 2] = 0.52 + rand() * 0.20;
        sSize[i] = 0.95 + rand() * 1.1;
        sAlpha[i] = 0.52;
      } else if (roll < 0.54) {
        sCol[i * 3 + 0] = 0.72 + rand() * 0.18;
        sCol[i * 3 + 1] = 0.86 + rand() * 0.12;
        sCol[i * 3 + 2] = 1.0;
        sSize[i] = 0.60 + rand() * 0.90;
        sAlpha[i] = 0.44;
      } else {
        const rgb = kelvinToRGB(4200 + rand() * 6200);
        sCol[i * 3 + 0] = rgb[0];
        sCol[i * 3 + 1] = rgb[1];
        sCol[i * 3 + 2] = rgb[2];
        sSize[i] = 0.55 + rand() * 0.85;
        sAlpha[i] = 0.36;
      }
    } else {
      // ~160+ Globular Clusters in outer stellar halo
      const r = 14 + rand() * 82;
      const u = rand() * 2 - 1;
      const sq = Math.sqrt(Math.max(0, 1 - u * u));
      const th = rand() * Math.PI * 2;
      x = r * sq * Math.cos(th);
      y = r * u * 0.72;
      z = r * sq * Math.sin(th);
      sCol[i * 3 + 0] = 1.0;
      sCol[i * 3 + 1] = 0.86;
      sCol[i * 3 + 2] = 0.64;
      sSize[i] = 1.2 + rand() * 1.1;
      sAlpha[i] = 0.48;
    }

    sPos[i * 3 + 0] = x;
    sPos[i * 3 + 1] = y;
    sPos[i * 3 + 2] = z;
    sBasePos[i * 3 + 0] = x;
    sBasePos[i * 3 + 1] = y;
    sBasePos[i * 3 + 2] = z;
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
    uScaleFactor: { value: 30.0 },
    uMinSize: { value: 1.0 },
    uMaxSize: { value: 2.8 },
    uSharpness: { value: 42.0 },
    uExposure: { value: 1.0 },
    uGroupOpacity: { value: 1.0 },
  };
  mwRotator.add(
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

  // Sgr A* + S2 Orbit + Arm Labels attached inside mwRotator
  const sgrAAnchor = new THREE.Object3D();
  mwRotator.add(sgrAAnchor);
  if (registerLabel) registerLabel('Sgr A* (Galactic Center · 4.15M M☉)', sgrAAnchor, 'star', 80);

  const s2Pts = [];
  for (let i = 0; i <= 64; i++) {
    const th = (i / 64) * Math.PI * 2;
    const e = 0.8846;
    const r = (1.65 * (1 - e * e)) / (1 + e * Math.cos(th));
    s2Pts.push(new THREE.Vector3(Math.cos(th) * r, Math.sin(th) * 0.45 * r, Math.sin(th) * r));
  }
  mwRotator.add(
    new THREE.Line(
      new THREE.BufferGeometry().setFromPoints(s2Pts),
      new THREE.LineBasicMaterial({ color: 0x80d8ff, transparent: true, opacity: 0.42 })
    )
  );
  const s2Star = new THREE.Mesh(
    new THREE.SphereGeometry(0.14, 12, 10),
    new THREE.MeshBasicMaterial({ color: 0xcce8ff })
  );
  mwRotator.add(s2Star);

  const armMarkers = [
    { name: 'Scutum–Centaurus Arm', pos: [18, 0.5, 22] },
    { name: 'Perseus Arm', pos: [-38, 0.5, -18] },
    { name: 'Sagittarius–Carina Arm', pos: [-18, 0.5, 11] },
    { name: 'Solar System (Orion Spur · 26,670 ly)', pos: [sunGalacticPos.x, sunGalacticPos.y, sunGalacticPos.z] },
  ];
  for (const m of armMarkers) {
    const obj = new THREE.Object3D();
    obj.position.set(...m.pos);
    mwRotator.add(obj);
    if (registerLabel) registerLabel(m.name, obj, m.name.includes('Solar') ? 'star' : 'galaxy', m.name.includes('Solar') ? 96 : 60);
  }

  const eclipticRing = new THREE.Mesh(
    new THREE.RingGeometry(0.95, 1.06, 64),
    new THREE.MeshBasicMaterial({ color: 0x38bdf8, side: THREE.DoubleSide, transparent: true, opacity: 0.65 })
  );
  eclipticRing.position.copy(sunGalacticPos);
  eclipticRing.rotation.x = Math.PI / 2 + ECLIPTIC_TO_GALACTIC_TILT_RAD;
  mwRotator.add(eclipticRing);

  const fermiUniforms = { uTime: { value: 0 }, uOpacity: { value: 0.5 } };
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
  mwRotator.add(fermiGroup);

  // =========================================================================
  // LEVEL 5: ORION-CYGNUS SPUR & LOCAL BUBBLE (1 unit = 1 ly)
  // =========================================================================
  const localBubbleRoot = new THREE.Group();
  localBubbleRoot.name = 'LocalBubbleRoot';

  const bgStarCount = 6200;
  const lbBgPos = new Float32Array(bgStarCount * 3);
  const lbBgCol = new Float32Array(bgStarCount * 3);
  const lbBgSize = new Float32Array(bgStarCount);
  const lbBgAlpha = new Float32Array(bgStarCount);

  for (let i = 0; i < bgStarCount; i++) {
    const bandPick = i % 5;
    let x = 0;
    let z = 0;
    if (bandPick <= 1) {
      x = gaussianRand(rand) * 1050;
      z = (rand() * 2 - 1) * 5200;
    } else if (bandPick === 2) {
      x = -5600 + gaussianRand(rand) * 900;
      z = (rand() * 2 - 1) * 6500;
    } else if (bandPick === 3) {
      x = 4800 + gaussianRand(rand) * 850;
      z = (rand() * 2 - 1) * 6200;
    } else {
      const r = 8 + Math.pow(rand(), 0.72) * 1400;
      const th = rand() * Math.PI * 2;
      x = Math.cos(th) * r;
      z = Math.sin(th) * r;
    }
    const y = gaussianRand(rand) * 240;

    lbBgPos[i * 3 + 0] = x;
    lbBgPos[i * 3 + 1] = y;
    lbBgPos[i * 3 + 2] = z;

    const rgb = kelvinToRGB(3400 + Math.pow(rand(), 1.5) * 14000);
    lbBgCol[i * 3 + 0] = rgb[0];
    lbBgCol[i * 3 + 1] = rgb[1];
    lbBgCol[i * 3 + 2] = rgb[2];
    lbBgSize[i] = 0.75 + rand() * 1.25;
    lbBgAlpha[i] = 0.44 + rand() * 0.38;
  }

  const lbBgGeo = new THREE.BufferGeometry();
  lbBgGeo.setAttribute('position', new THREE.BufferAttribute(lbBgPos, 3));
  lbBgGeo.setAttribute('aColor', new THREE.BufferAttribute(lbBgCol, 3));
  lbBgGeo.setAttribute('aSize', new THREE.BufferAttribute(lbBgSize, 1));
  lbBgGeo.setAttribute('aAlpha', new THREE.BufferAttribute(lbBgAlpha, 1));
  const lbPointUniforms = {
    uPixelRatio: { value: pixelRatio },
    uScaleFactor: { value: 40.0 },
    uMinSize: { value: 1.0 },
    uMaxSize: { value: 3.0 },
    uSharpness: { value: 42.0 },
    uExposure: { value: 1.0 },
    uGroupOpacity: { value: 1.0 },
  };
  localBubbleRoot.add(
    new THREE.Points(
      lbBgGeo,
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

  const fgList = [...NEARBY_STARS, ...ORION_SPUR_LANDMARKS];
  const fgPos = new Float32Array(fgList.length * 3);
  const fgCol = new Float32Array(fgList.length * 3);
  const fgSize = new Float32Array(fgList.length);
  const fgAlpha = new Float32Array(fgList.length);

  fgList.forEach((item, idx) => {
    fgPos[idx * 3 + 0] = item.positionLy[0];
    fgPos[idx * 3 + 1] = item.positionLy[1];
    fgPos[idx * 3 + 2] = item.positionLy[2];
    const c = item.kelvin ? new THREE.Color(...kelvinToRGB(item.kelvin)) : new THREE.Color(item.color);
    fgCol[idx * 3 + 0] = c.r;
    fgCol[idx * 3 + 1] = c.g;
    fgCol[idx * 3 + 2] = c.b;
    fgSize[idx] = 2.4 + (item.luminosity ? Math.min(2.0, item.luminosity * 0.5) : 1.4);
    fgAlpha[idx] = 0.96;

    const anchor = new THREE.Object3D();
    anchor.position.set(...item.positionLy);
    localBubbleRoot.add(anchor);
    if (registerLabel) registerLabel(item.name, anchor, item.kind === 'nebula' ? 'nebula' : 'local-star', 65);
  });

  const fgGeo = new THREE.BufferGeometry();
  fgGeo.setAttribute('position', new THREE.BufferAttribute(fgPos, 3));
  fgGeo.setAttribute('aColor', new THREE.BufferAttribute(fgCol, 3));
  fgGeo.setAttribute('aSize', new THREE.BufferAttribute(fgSize, 1));
  fgGeo.setAttribute('aAlpha', new THREE.BufferAttribute(fgAlpha, 1));
  const fgUniforms = {
    uPixelRatio: { value: pixelRatio },
    uScaleFactor: { value: 52.0 },
    uMinSize: { value: 2.2 },
    uMaxSize: { value: 6.0 },
    uExposure: { value: 1.0 },
    uGroupOpacity: { value: 1.0 },
  };
  localBubbleRoot.add(
    new THREE.Points(
      fgGeo,
      new THREE.ShaderMaterial({
        vertexShader: cosmicPointVertexShader,
        fragmentShader: foregroundStarFragmentShader,
        uniforms: fgUniforms,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      })
    )
  );

  const sunBeacon = new THREE.Object3D();
  localBubbleRoot.add(sunBeacon);
  if (registerLabel) registerLabel('Sun (Solar System · LSR)', sunBeacon, 'star', 100);

  let wasHollow = false;

  return {
    mwRoot,
    localBubbleRoot,
    sunGalacticPos,
    update(dt, elapsedTime, speedMult, options = {}) {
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

      // Coherent Lin-Shu Density Wave rotation so stars NEVER shear out of spiral arms!
      mwRotator.rotation.y += dt * 0.015 * speedMult;

      fermiUniforms.uTime.value = elapsedTime;
      fermiUniforms.uOpacity.value = 0.50 * mwOpacity;
      fermiGroup.visible = fermiBubbles;

      mwPointUniforms.uExposure.value = exposure;
      mwPointUniforms.uGroupOpacity.value = mwOpacity;
      lbPointUniforms.uExposure.value = exposure;
      lbPointUniforms.uGroupOpacity.value = lbOpacity;
      fgUniforms.uExposure.value = exposure;
      fgUniforms.uGroupOpacity.value = lbOpacity;

      const s2Phase = elapsedTime * 0.72;
      const e = 0.8846;
      const r = (1.65 * (1 - e * e)) / (1 + e * Math.cos(s2Phase));
      s2Star.position.set(Math.cos(s2Phase) * r, Math.sin(s2Phase) * 0.45 * r, Math.sin(s2Phase) * r);

      // Apply radial instability scatter ONLY when Hollow-Core toggle is enabled; reset cleanly when off
      if (hollowCore || wasHollow) {
        const mp = mwPosAttr.array;
        for (let i = 0; i < starCount; i++) {
          const bx = sBasePos[i * 3 + 0];
          const by = sBasePos[i * 3 + 1];
          const bz = sBasePos[i * 3 + 2];
          if (hollowCore) {
            const baseR = Math.hypot(bx, bz);
            const scatter = baseR < 26 ? (26 - baseR) * 0.16 : 1.1;
            const wave = Math.sin(elapsedTime * 1.4 + i * 0.03) * scatter;
            const invR = 1.0 / Math.max(0.1, baseR);
            mp[i * 3 + 0] = bx + bx * invR * wave;
            mp[i * 3 + 1] = by + Math.cos(elapsedTime * 1.1 + i) * 0.85;
            mp[i * 3 + 2] = bz + bz * invR * wave;
          } else {
            mp[i * 3 + 0] = bx;
            mp[i * 3 + 1] = by;
            mp[i * 3 + 2] = bz;
          }
        }
        mwPosAttr.needsUpdate = true;
        wasHollow = hollowCore;
      }
    },
  };
}
