import * as THREE from 'three';
import { HELIOSPHERE_PROBES, SOLAR_SYSTEM_CATALOG } from '../data/solarSystemCatalog.js';
import { AU_TO_KM, AU_TO_LY, FROST_LINE_AU } from '../physics/constants.js';
import { computeSpecificOrbitalEnergy } from '../physics/floatingOrigin.js';
import { jplSecularOffsetRad, keplerPosition } from '../physics/keplerSolver.js';
import {
  asteroidFragmentShader,
  asteroidVertexShader,
  atmosphereFragmentShader,
  atmosphereVertexShader,
  cosmicPointFragmentShader,
  cosmicPointVertexShader,
  earthCloudsFragmentShader,
  earthFragmentShader,
  haloMistFragmentShader,
  haloMistVertexShader,
  heliopauseFragmentShader,
  heliopauseVertexShader,
  iceGiantFragmentShader,
  jupiterFragmentShader,
  marsFragmentShader,
  narrowRingFragmentShader,
  narrowRingVertexShader,
  planetBaseVertexShader,
  rockyCraterFragmentShader,
  saturnFragmentShader,
  saturnRingFragmentShader,
  saturnRingVertexShader,
  venusFragmentShader,
} from '../shaders/planetaryShaders.js';
import { createSunRig } from './SunBuilder.js';

// Exact Big Bang AU -> scene radius mapping calibrated for clean orbits & zero crowding
export function auToSceneRadius(aAU) {
  if (aAU <= 1.8) return 4.0 + 7.6 * Math.pow(aAU, 0.72);
  if (aAU <= 4.0) return 16.6 + ((aAU - 2.15) / 1.15) * 4.2;
  if (aAU <= 31.0) return 14.0 + 4.8 * Math.pow(aAU, 0.51);
  if (aAU <= 150.0) return 42.8 + ((Math.max(39.4, aAU) - 39.4) / 110.6) * 24.0;
  // Extended Oort Cloud log compression (2,000 - 100,000 AU -> 75 - 195 scene units)
  return 68.0 + Math.log10(Math.max(1.0, aAU / 150.0)) * 45.0;
}

function mulberry32(seed) {
  let t = seed >>> 0;
  return () => {
    t += 0x6d2b79f5;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r ^= r + Math.imul(r ^ (r >>> 7), 61 | r);
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

function gaussianRand(rng) {
  const u = Math.max(1e-6, rng());
  return Math.sqrt(-2.0 * Math.log(u)) * Math.cos(2.0 * Math.PI * rng());
}

// 3D faceted rocky asteroid geometry (zero square sprites)
function buildRockGeometry(seed) {
  const base = new THREE.IcosahedronGeometry(1, 1);
  const nonIdx = base.toNonIndexed();
  base.dispose();

  const pos = nonIdx.attributes.position;
  const sx = 0.78 + ((seed * 37) % 100) / 220;
  const sy = 0.70 + ((seed * 53) % 100) / 280;
  const sz = 0.85 + ((seed * 71) % 100) / 200;

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const len = Math.hypot(x, y, z) || 1;
    const nx = x / len;
    const ny = y / len;
    const nz = z / len;
    const n1 = Math.sin(nx * 4.7 + seed * 1.3) * Math.cos(ny * 5.3 - seed * 0.9) * Math.sin(nz * 4.1 + seed * 2.1);
    const n2 = Math.cos(nx * 9.1 - ny * 7.4 + nz * 8.2 + seed * 3.7) * 0.35;
    const disp = 0.82 + 0.24 * (n1 + n2);
    pos.setXYZ(i, nx * disp * sx, ny * disp * sy, nz * disp * sz);
  }
  nonIdx.computeVertexNormals();
  return nonIdx;
}

function addAtmoHalo(parentMesh, radius, colorHex, twilightHex, intensity, sunPosUniform, solarOpacityUniform, exposureUniform) {
  const halo = new THREE.Mesh(
    new THREE.SphereGeometry(radius, 48, 36),
    new THREE.ShaderMaterial({
      vertexShader: atmosphereVertexShader,
      fragmentShader: atmosphereFragmentShader,
      uniforms: {
        uColor: { value: new THREE.Color(colorHex) },
        uTwilightColor: { value: new THREE.Color(twilightHex) },
        uIntensity: { value: intensity },
        uSolarOpacity: solarOpacityUniform,
        uExposure: exposureUniform,
        uSunPos: sunPosUniform,
      },
      transparent: true,
      blending: THREE.AdditiveBlending,
      side: THREE.BackSide,
      depthWrite: false,
    })
  );
  parentMesh.add(halo);
  return halo;
}

function getMoonType(name) {
  if (name === 'Io') return 1.0;
  if (name === 'Europa') return 2.0;
  if (name === 'Enceladus') return 3.0;
  if (name === 'Titan') return 4.0;
  return 0.0;
}

export function createSolarSystemRig(registerLabel) {
  const root = new THREE.Group();
  root.name = 'SolarSystemRoot';

  const bodyEntriesById = new Map();
  const planetAnimators = [];
  const moonAnimators = [];
  const orbitLineMaterials = [];
  const colliders = [];

  const uSunPos = { value: new THREE.Vector3(0, 0, 0) };
  const uTime = { value: 0 };
  const uSolarOpacity = { value: 1 };
  const uExposure = { value: 1.0 };

  const tmpPos = new THREE.Vector3();
  const tmpDiff = new THREE.Vector3();
  const tmpQuat = new THREE.Quaternion();
  const tmpEuler = new THREE.Euler();
  const tmpScale = new THREE.Vector3();
  const tmpMat4 = new THREE.Matrix4();

  let sunRig = null;

  SOLAR_SYSTEM_CATALOG.forEach((body) => {
    if (body.id === 'sun') {
      sunRig = createSunRig(body.visualRadius);
      root.add(sunRig.group);
      bodyEntriesById.set('sun', { meta: body, root: sunRig.group, mesh: sunRig.photosphere });
      if (registerLabel) registerLabel('The Sun', sunRig.photosphere, 'star', 100);
      colliders.push({
        mesh: sunRig.photosphere,
        pos: new THREE.Vector3(0, 0, 0),
        exclusionRadius: body.visualRadius * 1.65,
      });
      return;
    }

    const a = body.orbitRadius;
    const e = body.eccentricity || 0;
    const inc = THREE.MathUtils.degToRad(body.inclinationDeg || 0);
    const omegaNode = THREE.MathUtils.degToRad(body.ascNodeDeg || 0);
    const argPeri = THREE.MathUtils.degToRad(body.argPerihelionDeg || 0);
    const M0 = THREE.MathUtils.degToRad(body.meanAnomalyDeg || 0);
    const cosInc = Math.cos(inc);
    const sinInc = Math.sin(inc);
    const cosOm = Math.cos(omegaNode);
    const sinOm = Math.sin(omegaNode);
    const cosW = Math.cos(argPeri);
    const sinW = Math.sin(argPeri);

    // Keplerian orbit path
    const orbitPts = [];
    for (let i = 0; i <= 180; i++) {
      const mSample = (i / 180) * Math.PI * 2;
      const pSample = new THREE.Vector3();
      keplerPosition(a, e, mSample, cosInc, sinInc, cosOm, sinOm, cosW, sinW, pSample);
      orbitPts.push(pSample);
    }
    const orbitMat = new THREE.LineBasicMaterial({
      color: body.id === 'earth' ? '#38bdf8' : '#334155',
      transparent: true,
      opacity: body.id === 'earth' ? 0.50 : 0.30,
    });
    orbitLineMaterials.push({ mat: orbitMat, baseOpacity: orbitMat.opacity });
    root.add(new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(orbitPts), orbitMat));

    const sharedUniforms = {
      uTime,
      uOrbitAngle: { value: 0 },
      uSunPos,
      uSolarOpacity,
      uExposure,
    };

    let planetMat;
    if (body.id === 'mercury') {
      planetMat = new THREE.ShaderMaterial({
        vertexShader: planetBaseVertexShader,
        fragmentShader: rockyCraterFragmentShader,
        uniforms: {
          ...sharedUniforms,
          uBaseColor: { value: new THREE.Color('#9e9890') },
          uMariaColor: { value: new THREE.Color('#57534e') },
          uHighlightColor: { value: new THREE.Color('#d6d3ce') },
          uCraterStrength: { value: 0.95 },
          uMoonType: { value: 0.0 },
        },
      });
    } else if (body.id === 'venus') {
      planetMat = new THREE.ShaderMaterial({
        vertexShader: planetBaseVertexShader,
        fragmentShader: venusFragmentShader,
        uniforms: sharedUniforms,
      });
    } else if (body.id === 'earth') {
      planetMat = new THREE.ShaderMaterial({
        vertexShader: planetBaseVertexShader,
        fragmentShader: earthFragmentShader,
        uniforms: sharedUniforms,
      });
    } else if (body.id === 'mars') {
      planetMat = new THREE.ShaderMaterial({
        vertexShader: planetBaseVertexShader,
        fragmentShader: marsFragmentShader,
        uniforms: sharedUniforms,
      });
    } else if (body.id === 'jupiter') {
      planetMat = new THREE.ShaderMaterial({
        vertexShader: planetBaseVertexShader,
        fragmentShader: jupiterFragmentShader,
        uniforms: sharedUniforms,
      });
    } else if (body.id === 'saturn') {
      planetMat = new THREE.ShaderMaterial({
        vertexShader: planetBaseVertexShader,
        fragmentShader: saturnFragmentShader,
        uniforms: { ...sharedUniforms, uPlanetRadius: { value: body.visualRadius } },
      });
    } else if (body.id === 'uranus') {
      planetMat = new THREE.ShaderMaterial({
        vertexShader: planetBaseVertexShader,
        fragmentShader: iceGiantFragmentShader,
        uniforms: {
          ...sharedUniforms,
          uColorMain: { value: new THREE.Color('#9be0e8') },
          uColorDeep: { value: new THREE.Color('#6cbcc9') },
          uStormIntensity: { value: 0.25 },
          uHasDarkSpot: { value: 0.0 },
          uPolarHood: { value: 1.0 },
        },
      });
    } else {
      planetMat = new THREE.ShaderMaterial({
        vertexShader: planetBaseVertexShader,
        fragmentShader: iceGiantFragmentShader,
        uniforms: {
          ...sharedUniforms,
          uColorMain: { value: new THREE.Color('#2b6de0') },
          uColorDeep: { value: new THREE.Color('#1d4ed8') },
          uStormIntensity: { value: 0.92 },
          uHasDarkSpot: { value: 1.0 },
          uPolarHood: { value: 0.0 },
        },
      });
    }

    const planetRoot = new THREE.Group();
    planetRoot.rotation.z = THREE.MathUtils.degToRad(body.axialTilt);
    root.add(planetRoot);

    const planetGeo = new THREE.SphereGeometry(body.visualRadius, 96, 64);
    const planetMesh = new THREE.Mesh(planetGeo, planetMat);
    if (body.id === 'jupiter') planetMesh.scale.set(1, 0.935, 1);
    if (body.id === 'saturn') planetMesh.scale.set(1, 0.902, 1);
    planetRoot.add(planetMesh);

    if (body.id === 'venus') {
      addAtmoHalo(planetRoot, body.visualRadius * 1.028, '#ebd8ae', '#cfa766', 0.95, uSunPos, uSolarOpacity, uExposure);
    } else if (body.id === 'earth') {
      const earthClouds = new THREE.Mesh(
        new THREE.SphereGeometry(body.visualRadius * 1.012, 80, 56),
        new THREE.ShaderMaterial({
          vertexShader: planetBaseVertexShader,
          fragmentShader: earthCloudsFragmentShader,
          uniforms: sharedUniforms,
          transparent: true,
          depthWrite: false,
        })
      );
      planetMesh.add(earthClouds);
      addAtmoHalo(planetRoot, body.visualRadius * 1.042, '#3d9bff', '#ff6e3a', 1.15, uSunPos, uSolarOpacity, uExposure);
    } else if (body.id === 'mars') {
      addAtmoHalo(planetRoot, body.visualRadius * 1.015, '#d8936c', '#7aa4cc', 0.34, uSunPos, uSolarOpacity, uExposure);
    } else if (body.id === 'uranus') {
      addAtmoHalo(planetRoot, body.visualRadius * 1.026, '#9be0e8', '#6cbcc9', 0.45, uSunPos, uSolarOpacity, uExposure);
    } else if (body.id === 'neptune') {
      addAtmoHalo(planetRoot, body.visualRadius * 1.028, '#3b82f6', '#1d4ed8', 0.55, uSunPos, uSolarOpacity, uExposure);
    }

    let ringOuterR = 0;
    if (body.hasRings) {
      const innerR = body.visualRadius * 1.235;
      ringOuterR = body.visualRadius * 2.30;
      const ringGeo = new THREE.RingGeometry(innerR, ringOuterR, 128, 4);
      ringGeo.rotateX(Math.PI / 2);
      planetRoot.add(
        new THREE.Mesh(
          ringGeo,
          new THREE.ShaderMaterial({
            vertexShader: saturnRingVertexShader,
            fragmentShader: saturnRingFragmentShader,
            uniforms: {
              uSolarOpacity,
              uExposure,
              uPlanetRadius: { value: body.visualRadius },
              uSunPos,
            },
            side: THREE.DoubleSide,
            transparent: true,
            depthWrite: false,
          })
        )
      );
    } else if (body.id === 'uranus' || body.id === 'neptune') {
      const isNep = body.id === 'neptune';
      const innerR = body.visualRadius * (isNep ? 1.44 : 1.38);
      ringOuterR = body.visualRadius * (isNep ? 1.72 : 1.82);
      const nRingGeo = new THREE.RingGeometry(innerR, ringOuterR, 128);
      nRingGeo.rotateX(Math.PI / 2);
      planetRoot.add(
        new THREE.Mesh(
          nRingGeo,
          new THREE.ShaderMaterial({
            vertexShader: narrowRingVertexShader,
            fragmentShader: narrowRingFragmentShader,
            uniforms: {
              uInnerR: { value: innerR },
              uOuterR: { value: ringOuterR },
              uPlanetRadius: { value: body.visualRadius },
              uSolarOpacity,
              uExposure,
              uSunPos,
              uRingColor: { value: new THREE.Color(isNep ? '#93c5fd' : '#6b8896') },
              uIsNeptune: { value: isNep ? 1.0 : 0.0 },
            },
            side: THREE.DoubleSide,
            transparent: true,
            depthWrite: false,
          })
        )
      );
    }

    if (body.moonList && body.moonList.length > 0) {
      body.moonList.forEach((m) => {
        const mPivot = new THREE.Group();
        mPivot.rotation.y = Math.random() * Math.PI * 2;
        if (m.name === 'Moon') mPivot.rotation.x = THREE.MathUtils.degToRad(5.145);
        const mMat = new THREE.ShaderMaterial({
          vertexShader: planetBaseVertexShader,
          fragmentShader: rockyCraterFragmentShader,
          uniforms: {
            uTime,
            uSolarOpacity,
            uExposure,
            uSunPos,
            uBaseColor: { value: new THREE.Color(m.color) },
            uMariaColor: {
              value: m.mariaColor ? new THREE.Color(m.mariaColor) : new THREE.Color(m.color).multiplyScalar(0.55),
            },
            uHighlightColor: {
              value: m.highlightColor ? new THREE.Color(m.highlightColor) : new THREE.Color('#f8fafc'),
            },
            uCraterStrength: { value: m.hasHaze ? 0.2 : 0.92 },
            uMoonType: { value: getMoonType(m.name) },
          },
        });
        const mMesh = new THREE.Mesh(new THREE.SphereGeometry(m.radius, 36, 24), mMat);
        if (m.name === 'Phobos' || m.name === 'Deimos' || m.name === 'Proteus' || m.name === 'Nereid') {
          mMesh.scale.set(1.24, 0.86, 0.94);
        }
        mMesh.position.set(m.dist, 0, 0);
        if (m.hasHaze) {
          addAtmoHalo(mMesh, m.radius * 1.18, '#f59e0b', '#d97706', 0.95, uSunPos, uSolarOpacity, uExposure);
        }
        mPivot.add(mMesh);
        planetRoot.add(mPivot);
        moonAnimators.push({ pivot: mPivot, speed: m.speed });
        colliders.push({ mesh: mMesh, pos: new THREE.Vector3(), exclusionRadius: m.radius * 1.65 });
      });
    }

    keplerPosition(a, e, M0, cosInc, sinInc, cosOm, sinOm, cosW, sinW, planetRoot.position);
    const pAnim = {
      root: planetRoot,
      mesh: planetMesh,
      body,
      uniforms: sharedUniforms,
      a,
      e,
      cosInc,
      sinInc,
      cosOm,
      sinOm,
      cosW,
      sinW,
      M: M0,
    };
    planetAnimators.push(pAnim);
    bodyEntriesById.set(body.id, { meta: body, root: planetRoot, mesh: planetMesh, anim: pAnim });
    if (registerLabel) registerLabel(body.name, planetMesh, 'planet', body.id === 'earth' ? 95 : 80);

    const exclR = ringOuterR > 0 ? Math.max(body.visualRadius * 1.65, ringOuterR * 1.15) : body.visualRadius * 1.65;
    colliders.push({ mesh: planetRoot, pos: new THREE.Vector3(), exclusionRadius: exclR });
  });

  // Frost Line (~2.9 AU), Smooth Non-Grid Heliopause Envelope & Voyager 1/2
  const frostPts = [];
  const frostR = auToSceneRadius(FROST_LINE_AU);
  for (let i = 0; i <= 140; i++) {
    const th = (i / 140) * Math.PI * 2;
    frostPts.push(new THREE.Vector3(Math.cos(th) * frostR, 0, Math.sin(th) * frostR));
  }
  root.add(
    new THREE.Line(
      new THREE.BufferGeometry().setFromPoints(frostPts),
      new THREE.LineBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.22 })
    )
  );

  // Smooth volumetric Heliopause MHD shell (NO wireframe lines!)
  const helioGeo = new THREE.SphereGeometry(62, 48, 36);
  const hPos = helioGeo.attributes.position;
  for (let i = 0; i < hPos.count; i++) {
    const vx = hPos.getX(i);
    if (vx < 0) hPos.setX(i, vx * 1.55);
  }
  const helioUniforms = { uTime, uOpacity: { value: 0.65 } };
  const heliopauseMesh = new THREE.Mesh(
    helioGeo,
    new THREE.ShaderMaterial({
      vertexShader: heliopauseVertexShader,
      fragmentShader: heliopauseFragmentShader,
      uniforms: helioUniforms,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    })
  );
  root.add(heliopauseMesh);

  for (const probe of HELIOSPHERE_PROBES) {
    const dir = new THREE.Vector3(...probe.dir).normalize();
    const pPos = dir.clone().multiplyScalar(probe.distUnits);
    const pLine = new THREE.Line(
      new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, 0, 0), pPos]),
      new THREE.LineBasicMaterial({ color: 0xfbbf24, transparent: true, opacity: 0.35 })
    );
    root.add(pLine);
    const beacon = new THREE.Mesh(
      new THREE.SphereGeometry(0.18, 12, 10),
      new THREE.MeshBasicMaterial({ color: 0xfbbf24 })
    );
    beacon.position.copy(pPos);
    root.add(beacon);
    if (registerLabel) registerLabel(probe.name, beacon, 'probe', 30);
  }

  // =========================================================================
  // ASTEROID BELT + KUIPER BELT (3,500 3D Faceted Rocks in 3 C/S/M Batches)
  // =========================================================================
  const batchConfigs = [
    { count: 2625, roughness: 0.94, metalness: 0.06, palette: ['#24211f', '#2d2825', '#36312d'], seed: 11 },
    { count: 595, roughness: 0.90, metalness: 0.10, palette: ['#59524a', '#665d53', '#73695e'], seed: 29 },
    { count: 280, roughness: 0.56, metalness: 0.55, palette: ['#606164', '#6a6b6e', '#76777a'], seed: 47 },
  ];

  const rng = mulberry32(90210);
  const rockCol = new THREE.Color();
  const batches = [];

  for (let bIdx = 0; bIdx < batchConfigs.length; bIdx++) {
    const cfg = batchConfigs[bIdx];
    const count = cfg.count;
    const rockGeo = buildRockGeometry(cfg.seed);
    const rockMat = new THREE.ShaderMaterial({
      vertexShader: asteroidVertexShader,
      fragmentShader: asteroidFragmentShader,
      uniforms: {
        uSunPos,
        uSolarOpacity,
        uExposure,
        uRoughness: { value: cfg.roughness },
        uMetalness: { value: cfg.metalness },
      },
      transparent: false,
      depthWrite: true,
    });
    const instMesh = new THREE.InstancedMesh(rockGeo, rockMat, count);

    const aArr = new Float32Array(count);
    const aBaseArr = new Float32Array(count);
    const eArr = new Float32Array(count);
    const cosIncArr = new Float32Array(count);
    const sinIncArr = new Float32Array(count);
    const cosOmArr = new Float32Array(count);
    const sinOmArr = new Float32Array(count);
    const cosWArr = new Float32Array(count);
    const sinWArr = new Float32Array(count);
    const mArr = new Float32Array(count);
    const nArr = new Float32Array(count);
    const scaleArr = new Float32Array(count);
    const rotArr = new Float32Array(count * 3);
    const spinArr = new Float32Array(count * 2);
    const radialVelArr = new Float32Array(count);
    const isKuiperArr = new Uint8Array(count);

    root.updateMatrixWorld(true);
    for (let c = 0; c < colliders.length; c++) {
      colliders[c].mesh.getWorldPosition(colliders[c].pos);
    }

    for (let i = 0; i < count; i++) {
      const isKuiper = i % 5 === 0;
      isKuiperArr[i] = isKuiper ? 1 : 0;
      let aAU;
      let ecc;
      if (isKuiper) {
        aAU = 39.4 + rng() * 8.4;
        ecc = 0.01 + rng() * 0.14;
      } else {
        do {
          aAU = 2.02 + rng() * 1.3;
        } while (
          Math.abs(aAU - 2.06) < 0.032 ||
          Math.abs(aAU - 2.50) < 0.045 ||
          Math.abs(aAU - 2.82) < 0.042 ||
          Math.abs(aAU - 2.95) < 0.035 ||
          Math.abs(aAU - 3.27) < 0.045
        );
        ecc = 0.02 + rng() * 0.18;
      }

      const aScene = auToSceneRadius(aAU);
      const incRad = THREE.MathUtils.degToRad(Math.max(-18, Math.min(18, gaussianRand(rng) * (isKuiper ? 7.5 : 5.5))));
      aArr[i] = aScene;
      aBaseArr[i] = aScene;
      eArr[i] = ecc;
      cosIncArr[i] = Math.cos(incRad);
      sinIncArr[i] = Math.sin(incRad);
      const omRad = rng() * Math.PI * 2;
      const wRad = rng() * Math.PI * 2;
      cosOmArr[i] = Math.cos(omRad);
      sinOmArr[i] = Math.sin(omRad);
      cosWArr[i] = Math.cos(wRad);
      sinWArr[i] = Math.sin(wRad);
      mArr[i] = rng() * Math.PI * 2;
      nArr[i] = (isKuiper ? 0.016 : 0.11) / Math.pow(aAU, 1.5);

      scaleArr[i] = (isKuiper ? 0.045 : 0.022) + Math.pow(rng(), 4.2) * 0.095;
      rotArr[i * 3] = rng() * Math.PI * 2;
      rotArr[i * 3 + 1] = rng() * Math.PI * 2;
      rotArr[i * 3 + 2] = rng() * Math.PI * 2;
      spinArr[i * 2] = (rng() - 0.5) * 0.8;
      spinArr[i * 2 + 1] = (rng() - 0.5) * 0.8;

      keplerPosition(aArr[i], eArr[i], mArr[i], cosIncArr[i], sinIncArr[i], cosOmArr[i], sinOmArr[i], cosWArr[i], sinWArr[i], tmpPos);

      for (let c = 0; c < colliders.length; c++) {
        const col = colliders[c];
        const rExcl = col.exclusionRadius;
        if (tmpPos.distanceToSquared(col.pos) < rExcl * rExcl) {
          tmpDiff.subVectors(tmpPos, col.pos);
          if (tmpDiff.lengthSq() < 1e-6) tmpDiff.set(0, 1, 0);
          tmpDiff.normalize();
          tmpPos.copy(col.pos).addScaledVector(tmpDiff, rExcl * 1.05);
          aArr[i] += rExcl * 0.65;
          mArr[i] += 0.35;
        }
      }

      tmpEuler.set(rotArr[i * 3], rotArr[i * 3 + 1], rotArr[i * 3 + 2]);
      tmpQuat.setFromEuler(tmpEuler);
      tmpScale.setScalar(scaleArr[i]);
      tmpMat4.compose(tmpPos, tmpQuat, tmpScale);
      instMesh.setMatrixAt(i, tmpMat4);

      const hex = cfg.palette[i % cfg.palette.length];
      rockCol.set(hex).offsetHSL(0, 0, (rng() - 0.5) * 0.04);
      if (isKuiper) rockCol.multiplyScalar(0.68);
      instMesh.setColorAt(i, rockCol);
    }

    instMesh.instanceMatrix.needsUpdate = true;
    instMesh.instanceColor.needsUpdate = true;
    root.add(instMesh);
    batches.push({
      instMesh,
      count,
      aArr,
      aBaseArr,
      eArr,
      cosIncArr,
      sinIncArr,
      cosOmArr,
      sinOmArr,
      cosWArr,
      sinWArr,
      mArr,
      nArr,
      scaleArr,
      rotArr,
      spinArr,
      radialVelArr,
      isKuiperArr,
    });
  }

  // Smooth Spherical Hills + Outer Oort Cloud (2,000 - 100,000 AU -> 75 - 195 scene units, zero squares!)
  const oortCount = 2600;
  const oPos = new Float32Array(oortCount * 3);
  const oCol = new Float32Array(oortCount * 3);
  const oSize = new Float32Array(oortCount);
  const oAlpha = new Float32Array(oortCount);
  const oBase = new Float32Array(oortCount * 4);
  for (let i = 0; i < oortCount; i++) {
    const rAU = i < 800 ? 2000 + Math.pow(rng(), 1.3) * 18000 : 20000 + rng() * 80000;
    const rU = auToSceneRadius(rAU);
    const u = rng() * 2 - 1;
    const th = rng() * Math.PI * 2;
    const sq = Math.sqrt(Math.max(0, 1 - u * u));
    const dx = sq * Math.cos(th);
    const dy = u * (i < 800 ? 0.35 : 1.0);
    const dz = sq * Math.sin(th);
    oBase[i * 4 + 0] = dx;
    oBase[i * 4 + 1] = dy;
    oBase[i * 4 + 2] = dz;
    oBase[i * 4 + 3] = rU;
    oPos[i * 3 + 0] = dx * rU;
    oPos[i * 3 + 1] = dy * rU;
    oPos[i * 3 + 2] = dz * rU;
    oCol[i * 3 + 0] = 0.72;
    oCol[i * 3 + 1] = 0.86;
    oCol[i * 3 + 2] = 1.0;
    oSize[i] = 1.8 + rng() * 2.2;
    oAlpha[i] = 0.45;
  }
  const oortGeo = new THREE.BufferGeometry();
  const oPosAttr = new THREE.BufferAttribute(oPos, 3);
  oPosAttr.setUsage(THREE.DynamicDrawUsage);
  oortGeo.setAttribute('position', oPosAttr);
  oortGeo.setAttribute('aColor', new THREE.BufferAttribute(oCol, 3));
  oortGeo.setAttribute('aSize', new THREE.BufferAttribute(oSize, 1));
  oortGeo.setAttribute('aAlpha', new THREE.BufferAttribute(oAlpha, 1));
  const oortUniforms = {
    uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 1.5) },
    uScaleFactor: { value: 28.0 },
    uMinSize: { value: 1.0 },
    uMaxSize: { value: 3.4 },
    uSharpness: { value: 38.0 },
    uExposure,
    uGroupOpacity: { value: 0.0 },
  };
  const oortPoints = new THREE.Points(
    oortGeo,
    new THREE.ShaderMaterial({
      vertexShader: cosmicPointVertexShader,
      fragmentShader: cosmicPointFragmentShader,
      uniforms: oortUniforms,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    })
  );
  root.add(oortPoints);

  // Smooth volumetric Negative-Mass Emitter Sphere (ZERO wireframe grid!)
  const emitterMesh = new THREE.Mesh(
    new THREE.SphereGeometry(1.4, 32, 24),
    new THREE.ShaderMaterial({
      vertexShader: haloMistVertexShader,
      fragmentShader: haloMistFragmentShader,
      uniforms: {
        uColor: { value: new THREE.Color('#ff4f79') },
        uOpacity: { value: 0.9 },
      },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    })
  );
  emitterMesh.visible = false;
  root.add(emitterMesh);

  let scaleMode = 'orrery';

  return {
    root,
    setScaleMode(mode) {
      scaleMode = mode;
      const ratioToTrue = 0.08;
      for (const entry of bodyEntriesById.values()) {
        if (entry.meta.id === 'sun') {
          sunRig.setRadiusScale(mode === 'true' ? 0.58 : 1.0);
          continue;
        }
        const s = mode === 'true' ? ratioToTrue : 1.0;
        entry.mesh.scale.set(
          s,
          s * (entry.meta.id === 'saturn' ? 0.902 : entry.meta.id === 'jupiter' ? 0.935 : 1.0),
          s
        );
      }
    },
    getBodyWorldPos(id, out) {
      const entry = bodyEntriesById.get(id);
      if (!entry) return false;
      entry.mesh.getWorldPosition(out);
      return true;
    },
    getBodyRadius(id) {
      const entry = bodyEntriesById.get(id);
      return entry ? entry.meta.visualRadius : 0.5;
    },
    getBodyTelemetry(id, physicsOptions) {
      const entry = bodyEntriesById.get(id) || bodyEntriesById.get('earth');
      const m = entry.meta;
      const rAU = m.id === 'sun' ? 0.00465 : m.semiMajorAxisAU;
      const vKms = m.id === 'sun' ? 220.0 : m.orbitalSpeedKmS;
      const vEscKms = Math.sqrt(2 * 887.13 / Math.max(0.00465, rAU));
      const phiGrav = -0.5 * vEscKms * vEscKms;
      const lambdaShift = ((physicsOptions.darkEnergyFactor || 1.0) - 1.0) * rAU * 1.4;
      const energy = computeSpecificOrbitalEnergy(vKms, phiGrav + lambdaShift);
      return {
        meta: m,
        rAU,
        distLy: rAU * AU_TO_LY,
        distKm: rAU * AU_TO_KM,
        vOrbKms: vKms,
        vEscKms,
        aNetMmS2: (887.13 / Math.max(0.01, rAU * rAU)) * 1e-3,
        energy,
        scaleMode,
      };
    },
    update(dt, elapsed, spd, exposure, camera, options = {}) {
      const {
        solarOpacity = 1.0,
        showSolarWind = true,
        emitterStrength = 0.0,
        darkEnergyFactor = 1.0,
        oortTideBoost = 1.0,
        distToFocus = 25,
        focusedRadius = 0.5,
        logScale = -3.65,
      } = options;

      uTime.value = elapsed;
      uSolarOpacity.value = solarOpacity;
      uExposure.value = exposure;

      // Fade Heliopause & Oort Cloud smoothly ONLY as camera pulls out beyond Kuiper Belt (S > -2.5)
      const outerFade = THREE.MathUtils.smoothstep(logScale, -2.5, -1.4);
      heliopauseMesh.visible = outerFade > 0.02;
      helioUniforms.uOpacity.value = 0.55 * solarOpacity * outerFade;
      oortPoints.visible = outerFade > 0.02;
      oortUniforms.uGroupOpacity.value = solarOpacity * outerFade;

      sunRig.update(dt, elapsed, spd, camera, exposure, showSolarWind, solarOpacity);
      sunRig.photosphere.getWorldPosition(uSunPos.value);

      // Orbit line fade smoothly when zoomed near a planet
      const orbitFade = focusedRadius > 0
        ? THREE.MathUtils.smoothstep(distToFocus, focusedRadius * 3.5, focusedRadius * 15.0)
        : 1.0;
      for (let i = 0; i < orbitLineMaterials.length; i++) {
        orbitLineMaterials[i].mat.opacity = orbitLineMaterials[i].baseOpacity * orbitFade * solarOpacity;
      }

      // Advance planets with EXACT Big Bang normal rotation & orbital speed!
      const julianT = elapsed * 0.0005;
      for (let i = 0; i < planetAnimators.length; i++) {
        const pa = planetAnimators[i];
        pa.M += dt * pa.body.orbitSpeed * 0.16 * spd;
        const mTotal = pa.M + jplSecularOffsetRad(pa.body.id, julianT);
        const nu = keplerPosition(
          pa.a,
          pa.e,
          mTotal,
          pa.cosInc,
          pa.sinInc,
          pa.cosOm,
          pa.sinOm,
          pa.cosW,
          pa.sinW,
          pa.root.position
        );
        pa.mesh.rotation.y += dt * pa.body.rotationSpeed * spd;
        pa.uniforms.uOrbitAngle.value = nu;
      }

      for (let i = 0; i < moonAnimators.length; i++) {
        moonAnimators[i].pivot.rotation.y += dt * moonAnimators[i].speed * 0.5 * spd;
      }

      // Negative-Mass Belt Emitter in Main Asteroid Belt
      const hasEmitter = emitterStrength > 0.05;
      emitterMesh.visible = hasEmitter;
      const emAngle = elapsed * 0.18;
      const emRadiusUnits = auToSceneRadius(2.77);
      const emX = Math.cos(emAngle) * emRadiusUnits;
      const emZ = Math.sin(emAngle) * emRadiusUnits;
      if (hasEmitter) {
        emitterMesh.position.set(emX, 0, emZ);
      }

      root.updateMatrixWorld(false);
      for (let c = 0; c < colliders.length; c++) {
        colliders[c].mesh.getWorldPosition(colliders[c].pos);
      }

      for (let bIdx = 0; bIdx < batches.length; bIdx++) {
        const b = batches[bIdx];
        for (let i = 0; i < b.count; i++) {
          b.mArr[i] += dt * b.nArr[i] * spd;

          keplerPosition(
            b.aArr[i],
            b.eArr[i],
            b.mArr[i],
            b.cosIncArr[i],
            b.sinIncArr[i],
            b.cosOmArr[i],
            b.sinOmArr[i],
            b.cosWArr[i],
            b.sinWArr[i],
            tmpPos
          );

          // Repulsive scattering when Negative-Mass Emitter is active
          if (hasEmitter && !b.isKuiperArr[i]) {
            const dx = tmpPos.x - emX;
            const dz = tmpPos.z - emZ;
            const d2 = dx * dx + dz * dz + 0.35;
            if (d2 < 16.0) {
              b.radialVelArr[i] += (emitterStrength * 0.045) / d2;
            }
          } else {
            b.radialVelArr[i] *= 0.94;
            b.aArr[i] += (b.aBaseArr[i] - b.aArr[i]) * 0.025;
          }
          if (darkEnergyFactor > 1.5 && !b.isKuiperArr[i]) {
            b.radialVelArr[i] += (darkEnergyFactor - 1.0) * 0.004;
          }
          b.aArr[i] = Math.max(14.5, Math.min(34.0, b.aArr[i] + b.radialVelArr[i]));
          b.radialVelArr[i] *= 0.985;

          for (let c = 0; c < colliders.length; c++) {
            const col = colliders[c];
            const rExcl = col.exclusionRadius;
            if (tmpPos.distanceToSquared(col.pos) < rExcl * rExcl) {
              tmpDiff.subVectors(tmpPos, col.pos);
              if (tmpDiff.lengthSq() < 1e-6) tmpDiff.set(0, 1, 0);
              tmpDiff.normalize();
              tmpPos.copy(col.pos).addScaledVector(tmpDiff, rExcl * 1.05);
              b.aArr[i] += rExcl * 0.25;
              b.mArr[i] += 0.22;
            }
          }

          const r3 = i * 3;
          const s2 = i * 2;
          b.rotArr[r3] += dt * b.spinArr[s2] * spd;
          b.rotArr[r3 + 1] += dt * b.spinArr[s2 + 1] * spd;
          tmpEuler.set(b.rotArr[r3], b.rotArr[r3 + 1], b.rotArr[r3 + 2]);
          tmpQuat.setFromEuler(tmpEuler);
          tmpScale.setScalar(b.scaleArr[i]);
          tmpMat4.compose(tmpPos, tmpQuat, tmpScale);
          b.instMesh.setMatrixAt(i, tmpMat4);
        }
        b.instMesh.instanceMatrix.needsUpdate = true;
      }

      // Oort Cloud galactic tide perturbation
      if (oortTideBoost > 1.1) {
        const op = oPosAttr.array;
        for (let i = 0; i < oortCount; i++) {
          const tide = 1.0 - 0.34 * Math.sin(elapsed * 0.5 + i * 0.01) * (oortTideBoost - 1.0);
          const r = oBase[i * 4 + 3] * Math.max(0.28, tide);
          op[i * 3 + 0] = oBase[i * 4 + 0] * r;
          op[i * 3 + 1] = oBase[i * 4 + 1] * r;
          op[i * 3 + 2] = oBase[i * 4 + 2] * r;
        }
        oPosAttr.needsUpdate = true;
      }
    },
  };
}
