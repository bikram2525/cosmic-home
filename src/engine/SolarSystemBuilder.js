import * as THREE from 'three';
import { HELIOSPHERE_PROBES, SOLAR_SYSTEM_PLANETS } from '../data/cosmosCatalog.js';
import {
  AU_TO_KM,
  AU_TO_LY,
  FROST_LINE_AU,
  HELIOPAUSE_AU,
  TERMINATION_SHOCK_AU,
} from '../physics/constants.js';
import { computeSpecificOrbitalEnergy } from '../physics/floatingOrigin.js';
import { keplerStateAU, KIRKWOOD_GAPS_AU } from '../physics/keplerSolver.js';
import {
  cosmicPointFragmentShader,
  cosmicPointVertexShader,
  heliopauseFragmentShader,
  heliopauseVertexShader,
  planetFragmentShader,
  planetVertexShader,
  saturnRingFragmentShader,
  saturnRingVertexShader,
} from '../shaders/planetaryShaders.js';
import { createSunRig } from './SunBuilder.js';

const PLANET_KIND_MAP = {
  mercury: 0,
  venus: 1,
  earth: 2,
  mars: 3,
  jupiter: 4,
  saturn: 5,
  uranus: 6,
  neptune: 7,
  moon: 8,
  io: 9,
  icy: 10,
  titan: 11,
  pluto: 12,
  asteroid: 13,
};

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
 * Nonlinear semi-major axis compression inside Orrery / Solar System view
 * so inner rocky planets (0.38 - 1.52 AU) and outer giants / Kuiper (5.2 - 50 AU)
 * are simultaneously distinct, readable, and preserve true AU telemetry!
 */
export function auToSceneUnits(au) {
  if (au <= 0) return 0;
  // Smooth hybrid power-log mapping: 1 AU -> ~11 units, 5.2 AU -> ~28, 30 AU -> ~72, 121 AU -> ~138
  return 11.0 * Math.pow(au, 0.56);
}

function mapVecAUtoScene(xAU, yAU, zAU, out) {
  const rAU = Math.hypot(xAU, yAU, zAU);
  if (rAU < 1e-8) {
    out.set(0, 0, 0);
    return out;
  }
  const s = auToSceneUnits(rAU) / rAU;
  out.set(xAU * s, yAU * s, zAU * s);
  return out;
}

function buildOrbitLoop(el, segments = 180, colorHex = 0x3b4d70, opacity = 0.36) {
  const pts = [];
  const P = el.periodYears || Math.pow(Math.max(el.a, 0.1), 1.5);
  const tmp = new THREE.Vector3();
  for (let i = 0; i <= segments; i++) {
    const t = (i / segments) * P;
    const st = keplerStateAU(el, t);
    mapVecAUtoScene(st.x, st.y, st.z, tmp);
    pts.push(tmp.clone());
  }
  const geo = new THREE.BufferGeometry().setFromPoints(pts);
  const mat = new THREE.LineBasicMaterial({
    color: colorHex,
    transparent: true,
    opacity,
    depthWrite: false,
  });
  return new THREE.Line(geo, mat);
}

function buildCircleRing(radiusUnits, segments = 160, colorHex = 0x4cc9f0, opacity = 0.25) {
  const pts = [];
  for (let i = 0; i <= segments; i++) {
    const th = (i / segments) * Math.PI * 2;
    pts.push(new THREE.Vector3(Math.cos(th) * radiusUnits, 0, Math.sin(th) * radiusUnits));
  }
  const geo = new THREE.BufferGeometry().setFromPoints(pts);
  const mat = new THREE.LineBasicMaterial({
    color: colorHex,
    transparent: true,
    opacity,
    depthWrite: false,
  });
  return new THREE.Line(geo, mat);
}

export function createSolarSystemRig() {
  const root = new THREE.Group();
  root.name = 'SolarSystemRoot';

  // Tilted 60.2° to Galactic Plane when embedded inside Level 5 / Level 4!
  const sunRig = createSunRig(2.35);
  root.add(sunRig.group);

  const planetEntries = [];
  const bodyMeshesById = new Map();
  const moonEntries = [];
  const sunWorldPos = new THREE.Vector3();

  // Shared sphere geometry for planets & moons (low draw overhead)
  const sphereGeo = new THREE.SphereGeometry(1, 56, 40);

  for (const body of SOLAR_SYSTEM_PLANETS) {
    if (body.id === 'sun') {
      bodyMeshesById.set('sun', { meta: body, mesh: sunRig.photosphere, state: { rAU: 0, speedKms: 0, escapeKms: 617.7 } });
      continue;
    }

    const holder = new THREE.Group();
    holder.rotation.z = THREE.MathUtils.degToRad(body.axialTiltDeg || 0);

    const uniforms = {
      uPlanetKind: { value: PLANET_KIND_MAP[body.shaderKind] ?? 0 },
      uSunWorldPos: { value: sunWorldPos },
      uTime: { value: 0 },
      uExposure: { value: 1.0 },
    };

    const mat = new THREE.ShaderMaterial({
      vertexShader: planetVertexShader,
      fragmentShader: planetFragmentShader,
      uniforms,
    });

    const mesh = new THREE.Mesh(sphereGeo, mat);
    mesh.scale.setScalar(body.orreryRadius);
    if (body.id === 'saturn' || body.id === 'jupiter') {
      // Physical oblate J2 flattening (~9.8% Saturn, ~6.5% Jupiter)
      mesh.scale.y *= body.id === 'saturn' ? 0.902 : 0.935;
    }
    holder.add(mesh);

    // Rings for Saturn or Uranus
    let ringMesh = null;
    if (body.hasRings) {
      const innerR = body.orreryRadius * 1.24;
      const outerR = body.orreryRadius * 2.55;
      const rGeo = new THREE.RingGeometry(innerR, outerR, 128, 2);
      const rMat = new THREE.ShaderMaterial({
        vertexShader: saturnRingVertexShader,
        fragmentShader: saturnRingFragmentShader,
        uniforms: {
          uPlanetWorldPos: { value: new THREE.Vector3() },
          uPlanetRadius: { value: body.orreryRadius },
          uSunWorldPos: { value: sunWorldPos },
          uInnerRadius: { value: innerR },
          uOuterRadius: { value: outerR },
          uExposure: { value: 1.0 },
        },
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
      });
      ringMesh = new THREE.Mesh(rGeo, rMat);
      ringMesh.rotation.x = Math.PI / 2;
      holder.add(ringMesh);
    } else if (body.hasThinRings) {
      const rGeo = new THREE.RingGeometry(body.orreryRadius * 1.45, body.orreryRadius * 1.88, 96);
      const rMat = new THREE.MeshBasicMaterial({
        color: 0x7da4b8,
        transparent: true,
        opacity: 0.22,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      ringMesh = new THREE.Mesh(rGeo, rMat);
      ringMesh.rotation.x = Math.PI / 2;
      holder.add(ringMesh);
    }

    // Orbit line
    const orbitColor =
      body.id === 'earth' ? 0x4ea8ff : body.id === 'mars' ? 0xc95f3c : body.a > 30 ? 0x56648a : 0x3b4d70;
    const orbitLine = buildOrbitLoop(body, 192, orbitColor, body.id === 'earth' ? 0.55 : 0.34);
    root.add(orbitLine);
    root.add(holder);

    // Moons subsystem (Level 7!)
    const bodyMoonList = [];
    for (const moon of body.moons || []) {
      const mUniforms = {
        uPlanetKind: { value: PLANET_KIND_MAP[moon.shaderKind] ?? 8 },
        uSunWorldPos: { value: sunWorldPos },
        uTime: { value: 0 },
        uExposure: { value: 1.0 },
      };
      const mMat = new THREE.ShaderMaterial({
        vertexShader: planetVertexShader,
        fragmentShader: planetFragmentShader,
        uniforms: mUniforms,
      });
      const mMesh = new THREE.Mesh(sphereGeo, mMat);
      mMesh.scale.setScalar(moon.orreryRadius);

      const moonOrbit = buildCircleRing(moon.orreryDist, 72, 0x627494, 0.28);
      const moonHolder = new THREE.Group();
      moonHolder.rotation.x = THREE.MathUtils.degToRad(moon.incDeg || 0);
      moonHolder.add(moonOrbit);
      moonHolder.add(mMesh);
      holder.add(moonHolder);

      const mEntry = {
        meta: moon,
        parent: body,
        mesh: mMesh,
        uniforms: mUniforms,
        orbitRing: moonOrbit,
      };
      bodyMoonList.push(mEntry);
      moonEntries.push(mEntry);
    }

    const entry = {
      meta: body,
      holder,
      mesh,
      ringMesh,
      orbitLine,
      uniforms,
      moons: bodyMoonList,
      state: keplerStateAU(body, 0),
    };
    planetEntries.push(entry);
    bodyMeshesById.set(body.id, entry);
  }

  // Frost Line (~2.9 AU), Termination Shock (90 AU), Heliopause (121 AU) & Probes
  const frostLineUnits = auToSceneUnits(FROST_LINE_AU);
  const frostRing = buildCircleRing(frostLineUnits, 180, 0x5ce1e6, 0.38);
  root.add(frostRing);

  const termShockUnits = auToSceneUnits(TERMINATION_SHOCK_AU);
  const termRing = buildCircleRing(termShockUnits, 180, 0x6b7cff, 0.25);
  root.add(termRing);

  // Bullet-shaped MHD Heliopause Bubble around 121 AU
  const heliopauseRadius = auToSceneUnits(HELIOPAUSE_AU);
  const helioGeo = new THREE.SphereGeometry(heliopauseRadius, 48, 36);
  // Elongate into heliotail (-X) and blunt nose (+X facing interstellar medium wind)
  const hPos = helioGeo.attributes.position;
  for (let i = 0; i < hPos.count; i++) {
    const vx = hPos.getX(i);
    if (vx < 0) hPos.setX(i, vx * 1.58);
  }
  const helioUniforms = { uTime: { value: 0 } };
  const helioMat = new THREE.ShaderMaterial({
    vertexShader: heliopauseVertexShader,
    fragmentShader: heliopauseFragmentShader,
    uniforms: helioUniforms,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });
  const heliopauseMesh = new THREE.Mesh(helioGeo, helioMat);
  root.add(heliopauseMesh);

  // Voyager 1 & 2 Probes outside Heliopause
  const probeMarkers = [];
  for (const probe of HELIOSPHERE_PROBES) {
    const dir = new THREE.Vector3(...probe.dir).normalize();
    const rUnits = auToSceneUnits(probe.distAU);
    const pPos = dir.clone().multiplyScalar(rUnits);
    const lineGeo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, 0, 0), pPos]);
    const lineMat = new THREE.LineBasicMaterial({ color: 0xffd166, transparent: true, opacity: 0.45 });
    root.add(new THREE.Line(lineGeo, lineMat));
    const beacon = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.45, 0),
      new THREE.MeshBasicMaterial({ color: 0xffd166 })
    );
    beacon.position.copy(pPos);
    root.add(beacon);
    probeMarkers.push({ meta: probe, mesh: beacon });
  }

  // --- Dynamic Asteroid Belt (with Kirkwood Gaps!) + Jupiter Trojans + Kuiper Belt + Oort Cloud ---
  const rand = mulberry32(99173);
  const asteroidCount = 3400;
  const astPos = new Float32Array(asteroidCount * 3);
  const astCol = new Float32Array(asteroidCount * 3);
  const astSize = new Float32Array(asteroidCount);
  const astAlpha = new Float32Array(asteroidCount);
  // Kinematic Verlet state for Asteroid Belt (a_AU, angle, angularVel, radiusPerturb, yAU)
  const astData = new Float32Array(asteroidCount * 4);

  for (let i = 0; i < asteroidCount; i++) {
    let a = 2.08 + rand() * 1.28; // 2.08 - 3.36 AU
    // Carve out physical Kirkwood Resonance Gaps!
    for (const gap of KIRKWOOD_GAPS_AU) {
      if (Math.abs(a - gap.a) < gap.width) {
        a += (a >= gap.a ? 1 : -1) * (gap.width + 0.02 * rand());
      }
    }
    const isTrojan = i >= asteroidCount - 520;
    if (isTrojan) {
      // L4 / L5 Jupiter Trojans (+60 deg or -60 deg from Jupiter)
      a = 5.204 + (rand() - 0.5) * 0.28;
    }
    const theta = isTrojan
      ? (i % 2 === 0 ? Math.PI / 3 : -Math.PI / 3) + (rand() - 0.5) * 0.55
      : rand() * Math.PI * 2;
    const yOff = (rand() - 0.5) * (isTrojan ? 0.35 : 0.22);

    astData[i * 4 + 0] = a; // semi-major axis in AU (dynamically sculpted by anti-gravity emitter!)
    astData[i * 4 + 1] = theta;
    astData[i * 4 + 2] = 0; // radial outward velocity in AU/yr for Verlet scattering
    astData[i * 4 + 3] = yOff;

    const rUnits = auToSceneUnits(a);
    astPos[i * 3 + 0] = Math.cos(theta) * rUnits;
    astPos[i * 3 + 1] = yOff * 4.5;
    astPos[i * 3 + 2] = Math.sin(theta) * rUnits;

    const shade = 0.55 + rand() * 0.42;
    if (isTrojan) {
      astCol[i * 3 + 0] = 0.65 * shade;
      astCol[i * 3 + 1] = 0.72 * shade;
      astCol[i * 3 + 2] = 0.85 * shade;
    } else {
      astCol[i * 3 + 0] = 0.78 * shade;
      astCol[i * 3 + 1] = 0.68 * shade;
      astCol[i * 3 + 2] = 0.58 * shade;
    }
    astSize[i] = 1.6 + rand() * 2.2;
    astAlpha[i] = 0.78;
  }

  const astGeo = new THREE.BufferGeometry();
  const astPosAttr = new THREE.BufferAttribute(astPos, 3);
  astPosAttr.setUsage(THREE.DynamicDrawUsage);
  const astColAttr = new THREE.BufferAttribute(astCol, 3);
  astColAttr.setUsage(THREE.DynamicDrawUsage);
  astGeo.setAttribute('position', astPosAttr);
  astGeo.setAttribute('aColor', astColAttr);
  astGeo.setAttribute('aSize', new THREE.BufferAttribute(astSize, 1));
  astGeo.setAttribute('aAlpha', new THREE.BufferAttribute(astAlpha, 1));

  const pointUniforms = {
    uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 1.5) },
    uScaleFactor: { value: 26.0 },
    uMinSize: { value: 1.1 },
    uMaxSize: { value: 4.5 },
    uExposure: { value: 1.0 },
  };
  const astMat = new THREE.ShaderMaterial({
    vertexShader: cosmicPointVertexShader,
    fragmentShader: cosmicPointFragmentShader,
    uniforms: pointUniforms,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const asteroidPoints = new THREE.Points(astGeo, astMat);
  root.add(asteroidPoints);

  // Kuiper Belt & Oort Cloud (Extending smoothly 30 AU -> 100,000 AU)
  const outerCount = 4600;
  const oPos = new Float32Array(outerCount * 3);
  const oCol = new Float32Array(outerCount * 3);
  const oSize = new Float32Array(outerCount);
  const oAlpha = new Float32Array(outerCount);
  const oBaseR = new Float32Array(outerCount * 4); // dirX, dirY, dirZ, rAU

  for (let i = 0; i < outerCount; i++) {
    const isKuiper = i < 2200;
    let rAU;
    let dx;
    let dy;
    let dz;
    if (isKuiper) {
      rAU = 30.5 + rand() * 24.0;
      const th = rand() * Math.PI * 2;
      const lat = (rand() - 0.5) * 0.28;
      dx = Math.cos(lat) * Math.cos(th);
      dy = Math.sin(lat);
      dz = Math.cos(lat) * Math.sin(th);
      oCol[i * 3 + 0] = 0.62;
      oCol[i * 3 + 1] = 0.80;
      oCol[i * 3 + 2] = 0.98;
      oAlpha[i] = 0.65;
      oSize[i] = 1.8 + rand() * 2.1;
    } else {
      // Inner Hills (2,000 - 20,000 AU) + Outer Spherical Oort Cloud (20,000 - 100,000 AU)
      const isHills = i < 3100;
      rAU = isHills ? 2000 + Math.pow(rand(), 1.4) * 18000 : 20000 + rand() * 80000;
      const u = rand() * 2 - 1;
      const th = rand() * Math.PI * 2;
      const latFactor = isHills ? 0.35 : 1.0;
      const sq = Math.sqrt(Math.max(0, 1 - (u * latFactor) ** 2));
      dx = sq * Math.cos(th);
      dy = u * latFactor;
      dz = sq * Math.sin(th);
      oCol[i * 3 + 0] = 0.74;
      oCol[i * 3 + 1] = 0.88;
      oCol[i * 3 + 2] = 1.0;
      oAlpha[i] = isHills ? 0.5 : 0.42;
      oSize[i] = 2.0 + rand() * 2.5;
    }
    oBaseR[i * 4 + 0] = dx;
    oBaseR[i * 4 + 1] = dy;
    oBaseR[i * 4 + 2] = dz;
    oBaseR[i * 4 + 3] = rAU;

    const uR = auToSceneUnits(rAU);
    oPos[i * 3 + 0] = dx * uR;
    oPos[i * 3 + 1] = dy * uR;
    oPos[i * 3 + 2] = dz * uR;
  }

  const outerGeo = new THREE.BufferGeometry();
  const oPosAttr = new THREE.BufferAttribute(oPos, 3);
  oPosAttr.setUsage(THREE.DynamicDrawUsage);
  outerGeo.setAttribute('position', oPosAttr);
  outerGeo.setAttribute('aColor', new THREE.BufferAttribute(oCol, 3));
  outerGeo.setAttribute('aSize', new THREE.BufferAttribute(oSize, 1));
  outerGeo.setAttribute('aAlpha', new THREE.BufferAttribute(oAlpha, 1));

  const outerMat = new THREE.ShaderMaterial({
    vertexShader: cosmicPointVertexShader,
    fragmentShader: cosmicPointFragmentShader,
    uniforms: {
      ...pointUniforms,
      uScaleFactor: { value: 44.0 },
    },
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const outerBeltPoints = new THREE.Points(outerGeo, outerMat);
  root.add(outerBeltPoints);

  // Visible Anti-Gravity Emitter Sphere inside Main Belt when enabled
  const emitterMesh = new THREE.Mesh(
    new THREE.SphereGeometry(1.15, 24, 18),
    new THREE.MeshBasicMaterial({
      color: 0xff4d6d,
      wireframe: true,
      transparent: true,
      opacity: 0.72,
    })
  );
  emitterMesh.visible = false;
  root.add(emitterMesh);

  let scaleMode = 'orrery';

  return {
    root,
    sunRig,
    planetEntries,
    bodyMeshesById,
    setScaleMode(mode) {
      scaleMode = mode;
      // True scale keeps realistic planetary relative sizes while keeping Sun readable inside orbital view
      const trueRatioFactor = 1.0 / 6371.0; // Earth radius = 1 unit -> 0.042 at true scale
      if (mode === 'true') {
        sunRig.setRadiusScale(0.75);
        for (const p of planetEntries) {
          const r = Math.max(0.025, Math.min(1.4, p.meta.radiusKm * trueRatioFactor * 0.08));
          p.mesh.scale.setScalar(r);
          if (p.meta.id === 'saturn' || p.meta.id === 'jupiter') {
            p.mesh.scale.y *= p.meta.id === 'saturn' ? 0.902 : 0.935;
          }
          if (p.ringMesh) p.ringMesh.scale.setScalar(r / p.meta.orreryRadius);
          for (const m of p.moons) {
            m.mesh.scale.setScalar(Math.max(0.012, m.meta.radiusKm * trueRatioFactor * 0.08));
          }
        }
      } else {
        sunRig.setRadiusScale(1.0);
        for (const p of planetEntries) {
          p.mesh.scale.setScalar(p.meta.orreryRadius);
          if (p.meta.id === 'saturn' || p.meta.id === 'jupiter') {
            p.mesh.scale.y *= p.meta.id === 'saturn' ? 0.902 : 0.935;
          }
          if (p.ringMesh) p.ringMesh.scale.setScalar(1.0);
          for (const m of p.moons) {
            m.mesh.scale.setScalar(m.meta.orreryRadius);
          }
        }
      }
    },
    getBodyWorldPos(id, out) {
      if (id === 'sun') {
        sunRig.photosphere.getWorldPosition(out);
        return true;
      }
      const entry = bodyMeshesById.get(id);
      if (!entry) return false;
      entry.holder.getWorldPosition(out);
      return true;
    },
    getBodyTelemetry(id, physicsOptions) {
      const entry = bodyMeshesById.get(id) || bodyMeshesById.get('earth');
      const st = entry.state;
      const isSun = entry.meta.id === 'sun';
      const rAU = isSun ? 0.00465 : st.rAU;
      const vKms = isSun ? 220.0 : st.speedKms;
      const vEscKms = isSun ? 550.0 : st.escapeKms;
      // Specific heliocentric orbital energy ε = ½ v² - GM/r (+ Λ/emitter perturbation)
      const phiGrav = -0.5 * vEscKms * vEscKms;
      const lambdaShift = ((physicsOptions.darkEnergyFactor || 1.0) - 1.0) * rAU * 1.4;
      const energy = computeSpecificOrbitalEnergy(vKms, phiGrav + lambdaShift);
      return {
        name: entry.meta.name,
        type: entry.meta.type,
        facts: entry.meta.facts,
        rAU,
        distLy: rAU * AU_TO_LY,
        distKm: rAU * AU_TO_KM,
        vOrbKms: vKms,
        vEscKms,
        aNetMmS2: (887.13 / Math.max(0.01, rAU * rAU)) * 1e-3,
        energy,
        radiusKm: entry.meta.radiusKm,
        scaleMode,
      };
    },
    update(simYears, elapsedTime, camera, exposure, options = {}) {
      const {
        showSolarWind = true,
        emitterStrength = 0.0,
        emitterRadiusAU = 2.77,
        oortTideBoost = 1.0,
        darkEnergyFactor = 1.0,
      } = options;

      sunRig.photosphere.getWorldPosition(sunWorldPos);
      sunRig.update(elapsedTime, camera, exposure, showSolarWind);
      helioUniforms.uTime.value = elapsedTime;
      pointUniforms.uExposure.value = exposure;
      outerMat.uniforms.uExposure.value = exposure;

      let jupiterAngle = 0;
      for (const entry of planetEntries) {
        const st = keplerStateAU(entry.meta, simYears);
        entry.state = st;
        mapVecAUtoScene(st.x, st.y, st.z, entry.holder.position);
        if (entry.meta.id === 'jupiter') {
          jupiterAngle = Math.atan2(st.z, st.x);
        }

        // Axial spin
        const rotRate = entry.meta.rotationHours ? 24.0 / entry.meta.rotationHours : 0.4;
        entry.mesh.rotation.y = elapsedTime * 0.28 * rotRate;
        entry.uniforms.uTime.value = elapsedTime;
        entry.uniforms.uExposure.value = exposure;

        if (entry.ringMesh && entry.meta.hasRings) {
          entry.holder.getWorldPosition(entry.ringMesh.material.uniforms.uPlanetWorldPos.value);
          entry.ringMesh.material.uniforms.uExposure.value = exposure;
        }

        for (const m of entry.moons) {
          const pYr = m.meta.periodDays / 365.25;
          const mTheta = (simYears / pYr) * Math.PI * 2;
          m.mesh.position.set(
            Math.cos(mTheta) * m.meta.orreryDist,
            0,
            Math.sin(mTheta) * m.meta.orreryDist
          );
          m.uniforms.uTime.value = elapsedTime;
          m.uniforms.uExposure.value = exposure;
        }
      }

      // Dynamic Negative-Mass Emitter & Asteroid Belt Verlet Sculpting
      const hasEmitter = emitterStrength > 0.05;
      emitterMesh.visible = hasEmitter;
      if (hasEmitter) {
        const emAngle = elapsedTime * 0.12;
        const emRUnits = auToSceneUnits(emitterRadiusAU);
        emitterMesh.position.set(Math.cos(emAngle) * emRUnits, 0, Math.sin(emAngle) * emRUnits);
        emitterMesh.rotation.y = elapsedTime * 1.4;
      }

      const emAngle = elapsedTime * 0.12;
      const emXAU = Math.cos(emAngle) * emitterRadiusAU;
      const emZAU = Math.sin(emAngle) * emitterRadiusAU;

      // Update Asteroid Belt positions smoothly without allocations
      const ap = astPosAttr.array;
      const ac = astColAttr.array;
      for (let i = 0; i < asteroidCount; i++) {
        let a = astData[i * 4 + 0];
        let th = astData[i * 4 + 1];
        let vr = astData[i * 4 + 2];
        const yOff = astData[i * 4 + 3];

        const isTrojan = i >= asteroidCount - 520;
        const omega = 0.08 / Math.pow(Math.max(a, 0.8), 1.5);
        th += omega * (options.dtVisual || 0.016) * (isTrojan ? 1.0 : 1.0);
        if (isTrojan) {
          const targetTh = jupiterAngle + (i % 2 === 0 ? Math.PI / 3 : -Math.PI / 3) + ((i % 97) - 48) * 0.012;
          th += (targetTh - th) * 0.03;
        }

        // Anti-gravity negative-mass emitter or Lambda scattering check
        if (hasEmitter && !isTrojan) {
          const dx = Math.cos(th) * a - emXAU;
          const dz = Math.sin(th) * a - emZAU;
          const d2 = dx * dx + dz * dz + 0.06;
          if (d2 < 1.2) {
            vr += (emitterStrength * 0.0022) / d2;
          }
        }
        // Dark energy outward radial drift when k_Lambda > 1.5
        if (darkEnergyFactor > 1.5) {
          vr += (darkEnergyFactor - 1.0) * 0.00018;
        }
        // Damping back when emitter disabled
        if (!hasEmitter && darkEnergyFactor <= 1.2) {
          vr *= 0.96;
        }

        a = Math.max(1.5, Math.min(7.8, a + vr));
        astData[i * 4 + 0] = a;
        astData[i * 4 + 1] = th;
        astData[i * 4 + 2] = vr * 0.992;

        const rU = auToSceneUnits(a);
        ap[i * 3 + 0] = Math.cos(th) * rU;
        ap[i * 3 + 1] = yOff * 4.5;
        ap[i * 3 + 2] = Math.sin(th) * rU;

        // Highlight unbound (ε > 0) scattered rocks in hot crimson-magenta!
        const isUnbound = vr > 0.005 || a > 3.95 && !isTrojan;
        if (isUnbound) {
          ac[i * 3 + 0] = 1.0;
          ac[i * 3 + 1] = 0.28;
          ac[i * 3 + 2] = 0.44;
        }
      }
      astPosAttr.needsUpdate = true;
      if (hasEmitter || darkEnergyFactor > 1.5) astColAttr.needsUpdate = true;

      // Update Oort Cloud tidal perturbation when Preset 5 boosts galactic tide
      if (oortTideBoost > 1.1) {
        const op = oPosAttr.array;
        for (let i = 2200; i < outerCount; i++) {
          const dx = oBaseR[i * 4 + 0];
          const dy = oBaseR[i * 4 + 1];
          const dz = oBaseR[i * 4 + 2];
          const baseR = oBaseR[i * 4 + 3];
          const tideWave = 1.0 - 0.35 * Math.sin(elapsedTime * 0.55 + i * 0.01) * (oortTideBoost - 1.0);
          const uR = auToSceneUnits(baseR * Math.max(0.25, tideWave));
          op[i * 3 + 0] = dx * uR;
          op[i * 3 + 1] = dy * uR;
          op[i * 3 + 2] = dz * uR;
        }
        oPosAttr.needsUpdate = true;
      }
    },
  };
}
