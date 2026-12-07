import * as THREE from 'three';
import {
  COSMIC_WEB_LANDMARKS,
  LOCAL_GROUP_GALAXIES,
  SUPERCLUSTER_NODES,
} from '../data/cosmosCatalog.js';
import { milkyWayDiskFragmentShader, milkyWayDiskVertexShader } from '../shaders/milkyWayShaders.js';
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
 * Uncongested, Razor-Sharp Levels 1, 2 & 3:
 * - Level 3 Local Group (1 unit = 100 kly): Authentic tilted spiral galaxy discs (MW, M31, M33) + delicate irregular dwarfs (LMC, SMC), spacious dark background!
 * - Level 2 Laniakea & Virgo Superclusters (1 unit = 1 Mly): Crisp filamentary supercluster concentrations + gentle curved flow trajectories!
 * - Level 1 Observable Universe Cosmic Web (1 unit = 100 Mly): True 3D Gyroid-carved cellular filament web with vast dark Boötes & Local Voids (zero stick triangles, zero bubble domes)!
 */
export function createCosmicScaleWebRig(registerLabel) {
  const rand = mulberry32(8192);
  const pixelRatio = Math.min(window.devicePixelRatio || 1, 1.5);

  const sharpUniforms = {
    uPixelRatio: { value: pixelRatio },
    uScaleFactor: { value: 42.0 },
    uMinSize: { value: 1.0 },
    uMaxSize: { value: 3.4 },
    uSharpness: { value: 38.0 },
    uExposure: { value: 1.0 },
    uGroupOpacity: { value: 1.0 },
  };
  const sharpPointMat = new THREE.ShaderMaterial({
    vertexShader: cosmicPointVertexShader,
    fragmentShader: cosmicPointFragmentShader,
    uniforms: sharpUniforms,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });

  // =========================================================================
  // LEVEL 3: LOCAL GROUP OF GALAXIES (1 unit = 100 kly) — SPACIOUS & SHARP!
  // =========================================================================
  const localGroupRoot = new THREE.Group();
  localGroupRoot.name = 'LocalGroupRoot';

  function createMiniSpiralGalaxy(radiusUnits, seedOffset, isAndromeda = false) {
    const gGroup = new THREE.Group();
    const diskMat = new THREE.ShaderMaterial({
      vertexShader: milkyWayDiskVertexShader,
      fragmentShader: milkyWayDiskFragmentShader,
      uniforms: {
        uTime: { value: seedOffset },
        uOpacity: { value: 0.92 },
        uHollowCore: { value: 0.0 },
        uNfwHalo: { value: 1.0 },
      },
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    // Use PlaneGeometry(124, 124) scaled cleanly so vertex shader UV / 62.0 works identically!
    const plane = new THREE.Mesh(
      new THREE.PlaneGeometry(124, 124, 1, 1).rotateX(-Math.PI / 2),
      diskMat
    );
    plane.scale.setScalar(radiusUnits / 60.0);
    gGroup.add(plane);

    // Sparse crisp stars around core & arms
    const cnt = isAndromeda ? 900 : 480;
    const pArr = new Float32Array(cnt * 3);
    const cArr = new Float32Array(cnt * 3);
    const sArr = new Float32Array(cnt);
    const aArr = new Float32Array(cnt);
    for (let i = 0; i < cnt; i++) {
      const r = (0.04 + Math.pow(rand(), 0.9) * 0.85) * radiusUnits;
      const th = (i % 2) * Math.PI + 3.6 * Math.log(Math.max(r / radiusUnits, 0.08)) + (rand() - 0.5) * 0.65;
      pArr[i * 3 + 0] = Math.cos(th) * r;
      pArr[i * 3 + 1] = (rand() - 0.5) * radiusUnits * 0.06;
      pArr[i * 3 + 2] = Math.sin(th) * r;
      const core = r < radiusUnits * 0.22;
      cArr[i * 3 + 0] = core ? 1.0 : 0.72;
      cArr[i * 3 + 1] = core ? 0.90 : 0.84;
      cArr[i * 3 + 2] = core ? 0.72 : 1.0;
      sArr[i] = 0.8 + rand() * 1.1;
      aArr[i] = 0.55;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pArr, 3));
    geo.setAttribute('aColor', new THREE.BufferAttribute(cArr, 3));
    geo.setAttribute('aSize', new THREE.BufferAttribute(sArr, 1));
    geo.setAttribute('aAlpha', new THREE.BufferAttribute(aArr, 1));
    gGroup.add(new THREE.Points(geo, sharpPointMat));
    return gGroup;
  }

  // Milky Way at (0, 0, 0) in Local Group
  const mwMini = createMiniSpiralGalaxy(6.0, 0.0, false);
  localGroupRoot.add(mwMini);
  if (registerLabel) registerLabel('Milky Way (Home · SBbc)', mwMini, 'star', 98);

  // Andromeda M31 at ~25.37 units (2.537 Mly) — inclined 77°
  const m31 = LOCAL_GROUP_GALAXIES[1];
  const m31BasePos = new THREE.Vector3(m31.posMly[0] * 10, m31.posMly[1] * 10, m31.posMly[2] * 10);
  const m31Group = createMiniSpiralGalaxy(10.5, 1.7, true);
  m31Group.position.copy(m31BasePos);
  m31Group.rotation.set(0.95, 0.42, 0.25);
  localGroupRoot.add(m31Group);
  if (registerLabel) registerLabel('Andromeda M31 (2.54 Mly · -110 km/s)', m31Group, 'galaxy', 95);

  // Triangulum M33 (smaller clean tilted spiral!)
  const m33 = LOCAL_GROUP_GALAXIES[2];
  const m33BasePos = new THREE.Vector3(m33.posMly[0] * 10, m33.posMly[1] * 10, m33.posMly[2] * 10);
  const m33Group = createMiniSpiralGalaxy(3.8, 3.1, false);
  m33Group.position.copy(m33BasePos);
  m33Group.rotation.set(0.65, -0.35, 0.15);
  localGroupRoot.add(m33Group);
  if (registerLabel) registerLabel('Triangulum M33 (2.73 Mly)', m33Group, 'galaxy', 75);

  // Delicate Irregular Star Clouds for LMC, SMC & subtle dwarf galaxies (zero pancake spheres!)
  const dwarfItems = [];
  for (const g of LOCAL_GROUP_GALAXIES) {
    if (g.id === 'milky-way' || g.id === 'andromeda-m31' || g.id === 'triangulum-m33') continue;
    const dGroup = new THREE.Group();
    const basePos = new THREE.Vector3(g.posMly[0] * 10, g.posMly[1] * 10, g.posMly[2] * 10);
    dGroup.position.copy(basePos);
    const cnt = 110;
    const dp = new Float32Array(cnt * 3);
    const dc = new Float32Array(cnt * 3);
    const ds = new Float32Array(cnt);
    const da = new Float32Array(cnt);
    const spread = Math.max(0.45, g.radiusKly * 0.09);
    const col = new THREE.Color(g.color);
    for (let i = 0; i < cnt; i++) {
      dp[i * 3 + 0] = (rand() - 0.5) * spread * 1.4;
      dp[i * 3 + 1] = (rand() - 0.5) * spread * 0.55;
      dp[i * 3 + 2] = (rand() - 0.5) * spread;
      dc[i * 3 + 0] = col.r;
      dc[i * 3 + 1] = col.g;
      dc[i * 3 + 2] = col.b;
      ds[i] = 0.7 + rand() * 0.9;
      da[i] = 0.65;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(dp, 3));
    geo.setAttribute('aColor', new THREE.BufferAttribute(dc, 3));
    geo.setAttribute('aSize', new THREE.BufferAttribute(ds, 1));
    geo.setAttribute('aAlpha', new THREE.BufferAttribute(da, 1));
    dGroup.add(new THREE.Points(geo, sharpPointMat));
    localGroupRoot.add(dGroup);
    dwarfItems.push({ meta: g, mesh: dGroup, basePos });
    if (registerLabel && (g.id === 'lmc' || g.id === 'smc')) {
      registerLabel(g.name, dGroup, 'galaxy', 65);
    }
  }

  // Faint vector guide between MW and M31
  const bridgeLine = new THREE.Line(
    new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, 0, 0), m31BasePos.clone()]),
    new THREE.LineBasicMaterial({ color: 0x5ce1e6, transparent: true, opacity: 0.24 })
  );
  localGroupRoot.add(bridgeLine);

  // =========================================================================
  // LEVEL 2: LANIAKEA & VIRGO SUPERCLUSTERS (1 unit = 1 Mly)
  // =========================================================================
  const superclusterRoot = new THREE.Group();
  superclusterRoot.name = 'SuperclusterRoot';

  const gaNode = SUPERCLUSTER_NODES[1];
  const shapleyNode = SUPERCLUSTER_NODES[2];
  const virgoNode = SUPERCLUSTER_NODES[3];
  const scClusters = [
    new THREE.Vector3(...gaNode.posMly),
    new THREE.Vector3(...shapleyNode.posMly),
    new THREE.Vector3(...virgoNode.posMly),
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(-85, 42, 65),
    new THREE.Vector3(-250, -55, 185),
    new THREE.Vector3(-125, -90, -80),
  ];

  // Curved organic supercluster filaments + pinpoint galaxies (no straight triangular mess)
  const scCount = 3200;
  const scPos = new Float32Array(scCount * 3);
  const scCol = new Float32Array(scCount * 3);
  const scSize = new Float32Array(scCount);
  const scAlpha = new Float32Array(scCount);

  for (let i = 0; i < scCount; i++) {
    const aIdx = i % scClusters.length;
    const pA = scClusters[aIdx];
    const pB = aIdx === 1 ? scClusters[0] : scClusters[0];
    const t = Math.pow(rand(), 0.92);
    // Natural curved arch between filaments
    const arch = Math.sin(t * Math.PI) * (aIdx % 2 === 0 ? 28 : -24);
    const jitter = 8 + 20 * Math.sin(t * Math.PI);
    scPos[i * 3 + 0] = THREE.MathUtils.lerp(pA.x, pB.x, t) + (rand() - 0.5) * jitter;
    scPos[i * 3 + 1] = THREE.MathUtils.lerp(pA.y, pB.y, t) + arch + (rand() - 0.5) * jitter * 0.7;
    scPos[i * 3 + 2] = THREE.MathUtils.lerp(pA.z, pB.z, t) + (rand() - 0.5) * jitter;

    const nearCore = t < 0.22 || aIdx === 0;
    scCol[i * 3 + 0] = nearCore ? 1.0 : 0.68;
    scCol[i * 3 + 1] = nearCore ? 0.84 : 0.84;
    scCol[i * 3 + 2] = nearCore ? 0.62 : 1.0;
    scSize[i] = nearCore ? 1.4 + rand() * 1.1 : 0.85 + rand() * 0.9;
    scAlpha[i] = nearCore ? 0.72 : 0.55;
  }

  const scGeo = new THREE.BufferGeometry();
  scGeo.setAttribute('position', new THREE.BufferAttribute(scPos, 3));
  scGeo.setAttribute('aColor', new THREE.BufferAttribute(scCol, 3));
  scGeo.setAttribute('aSize', new THREE.BufferAttribute(scSize, 1));
  scGeo.setAttribute('aAlpha', new THREE.BufferAttribute(scAlpha, 1));
  const scMat = sharpPointMat.clone();
  scMat.uniforms = { ...sharpUniforms, uScaleFactor: { value: 120.0 } };
  superclusterRoot.add(new THREE.Points(scGeo, scMat));

  // Delicate Laniakea infall streamlines
  for (let s = 0; s < 12; s++) {
    const angle = (s / 12) * Math.PI * 2;
    const start = new THREE.Vector3(Math.cos(angle) * 230 - 80, Math.sin(angle * 2) * 75, Math.sin(angle) * 230 + 50);
    const mid = start.clone().lerp(new THREE.Vector3(...gaNode.posMly), 0.52);
    mid.y += Math.cos(angle) * 24;
    const curve = new THREE.CatmullRomCurve3([start, mid, new THREE.Vector3(...gaNode.posMly)]);
    superclusterRoot.add(
      new THREE.Line(
        new THREE.BufferGeometry().setFromPoints(curve.getPoints(32)),
        new THREE.LineBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.14 })
      )
    );
  }

  for (const node of SUPERCLUSTER_NODES) {
    if (node.id === 'laniakea') continue;
    const glowAnchor = new THREE.Object3D();
    glowAnchor.position.set(...node.posMly);
    superclusterRoot.add(glowAnchor);
    if (registerLabel) registerLabel(node.name, glowAnchor, 'galaxy', 80);
  }

  // =========================================================================
  // LEVEL 1: OBSERVABLE UNIVERSE GYROID CELLULAR COSMIC WEB (NO LINES/DOME!)
  // =========================================================================
  const cosmicWebRoot = new THREE.Group();
  cosmicWebRoot.name = 'CosmicWebRoot';

  // Generate 7,200 crisp galaxy points carved by a smooth 3D gyroid cosmic web potential
  // leaving 80%+ true pitch-black Cosmic Voids (Boötes Void & Local Void) -> zero congestion!
  const webCount = 7200;
  const wPos = new Float32Array(webCount * 3);
  const wCol = new Float32Array(webCount * 3);
  const wSize = new Float32Array(webCount);
  const wAlpha = new Float32Array(webCount);
  const bootesCenter = new THREE.Vector3(-5.2, 2.6, -4.0);

  let placed = 0;
  let attempts = 0;
  const webScale = 0.038;
  while (placed < webCount && attempts < 140000) {
    attempts++;
    const x = (rand() * 2 - 1) * 440;
    const y = (rand() * 2 - 1) * 440;
    const z = (rand() * 2 - 1) * 440;
    const r = Math.hypot(x, y, z);
    if (r > 455) continue;
    // Empty out Boötes Void
    if (Math.hypot(x - bootesCenter.x, y - bootesCenter.y, z - bootesCenter.z) < 2.2) continue;

    // Warped 3D gyroid filament density: thin filament walls where |gyroid| < threshold
    const wx = x * webScale + Math.sin(y * 0.021) * 1.15;
    const wy = y * webScale + Math.cos(z * 0.019) * 1.15;
    const wz = z * webScale + Math.sin(x * 0.023) * 1.15;
    const gyroid =
      Math.sin(wx) * Math.cos(wy) +
      Math.sin(wy) * Math.cos(wz) +
      Math.sin(wz) * Math.cos(wx);

    if (Math.abs(gyroid) > 0.16) continue;

    wPos[placed * 3 + 0] = x;
    wPos[placed * 3 + 1] = y;
    wPos[placed * 3 + 2] = z;

    const isNode = Math.abs(gyroid) < 0.035;
    wCol[placed * 3 + 0] = isNode ? 1.0 : 0.62;
    wCol[placed * 3 + 1] = isNode ? 0.85 : 0.68;
    wCol[placed * 3 + 2] = isNode ? 0.68 : 1.0;
    wSize[placed] = isNode ? 1.35 + rand() * 0.9 : 0.75 + rand() * 0.7;
    wAlpha[placed] = (isNode ? 0.78 : 0.44) * (1.0 - THREE.MathUtils.smoothstep(r, 380, 455));
    placed++;
  }

  const wGeo = new THREE.BufferGeometry();
  wGeo.setAttribute('position', new THREE.BufferAttribute(wPos.subarray(0, placed * 3), 3));
  wGeo.setAttribute('aColor', new THREE.BufferAttribute(wCol.subarray(0, placed * 3), 3));
  wGeo.setAttribute('aSize', new THREE.BufferAttribute(wSize.subarray(0, placed), 1));
  wGeo.setAttribute('aAlpha', new THREE.BufferAttribute(wAlpha.subarray(0, placed), 1));
  const wMat = sharpPointMat.clone();
  wMat.uniforms = { ...sharpUniforms, uScaleFactor: { value: 210.0 } };
  cosmicWebRoot.add(new THREE.Points(wGeo, wMat));

  // Faint Equatorial Horizon Ring only (clean cosmic boundary, zero glow dome!)
  const horizonPts = [];
  for (let i = 0; i <= 144; i++) {
    const a = (i / 144) * Math.PI * 2;
    horizonPts.push(new THREE.Vector3(Math.cos(a) * 465, 0, Math.sin(a) * 465));
  }
  const horizonRing = new THREE.Line(
    new THREE.BufferGeometry().setFromPoints(horizonPts),
    new THREE.LineBasicMaterial({ color: 0x6f5cff, transparent: true, opacity: 0.24 })
  );
  cosmicWebRoot.add(horizonRing);

  for (const lm of COSMIC_WEB_LANDMARKS) {
    if (lm.id === 'particle-horizon') continue;
    const anchor = new THREE.Object3D();
    anchor.position.set(lm.posMly[0] * 0.01, lm.posMly[1] * 0.01, lm.posMly[2] * 0.01);
    cosmicWebRoot.add(anchor);
    if (registerLabel) registerLabel(lm.name, anchor, 'galaxy', 75);
  }

  return {
    localGroupRoot,
    superclusterRoot,
    cosmicWebRoot,
    m31Group,
    update(elapsedTime, options = {}) {
      const { darkEnergyFactor = 1.0, exposure = 1.0, showCmbDipole = false } = options;
      sharpUniforms.uExposure.value = exposure;
      scMat.uniforms.uExposure.value = exposure;
      wMat.uniforms.uExposure.value = exposure;

      const mergerCycle = Math.sin(elapsedTime * 0.25) * 0.5 + 0.5;
      const expansionPush = darkEnergyFactor > 1.45 ? (darkEnergyFactor - 1.45) * 0.45 : -mergerCycle * 0.34;
      const scaleFactor = Math.max(0.28, 1.0 + expansionPush);
      m31Group.position.copy(m31BasePos).multiplyScalar(scaleFactor);

      for (const item of dwarfItems) {
        if (item.meta.id === 'm32' || item.meta.id === 'm110') {
          item.mesh.position.copy(item.basePos).multiplyScalar(scaleFactor);
        } else if (darkEnergyFactor > 1.8) {
          item.mesh.position.copy(item.basePos).multiplyScalar(1.0 + (darkEnergyFactor - 1.8) * 0.28);
        } else {
          item.mesh.position.copy(item.basePos);
        }
      }

      bridgeLine.geometry.setFromPoints([new THREE.Vector3(0, 0, 0), m31Group.position]);
      bridgeLine.material.color.setHex(darkEnergyFactor > 1.65 ? 0xff5c6c : 0x5ce1e6);

      cosmicWebRoot.scale.setScalar(1.0 + (darkEnergyFactor - 1.0) * 0.04);
      horizonRing.material.color.setHex(showCmbDipole ? 0xff9e5e : 0x6f5cff);
      horizonRing.material.opacity = showCmbDipole ? 0.52 : 0.24;
    },
  };
}
