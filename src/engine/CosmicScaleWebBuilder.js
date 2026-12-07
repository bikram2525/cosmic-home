import * as THREE from 'three';
import {
  COSMIC_WEB_LANDMARKS,
  LOCAL_GROUP_GALAXIES,
  SUPERCLUSTER_NODES,
} from '../data/cosmosCatalog.js';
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
 * Builds Levels 1, 2, and 3:
 * - Level 3: Local Group (1 unit = 100 kly -> M31 at ~25.37 units, span 100 units = 10 Mly)
 * - Level 2: Laniakea & Virgo Superclusters (1 unit = 1 Mly -> Laniakea radius 260, Shapley at 650)
 * - Level 1: Observable Universe & Cosmic Web (1 unit = 100 Mly -> Particle Horizon radius 465 units = 46.5 Gly!)
 */
export function createCosmicScaleWebRig() {
  const rand = mulberry32(8192);

  // =========================================================================
  // LEVEL 3: LOCAL GROUP OF GALAXIES (1 unit = 100 kly)
  // =========================================================================
  const localGroupRoot = new THREE.Group();
  localGroupRoot.name = 'LocalGroupRoot';

  const galaxyMeshes = [];
  const lgParticlesCount = 4200;
  const lgPos = new Float32Array(lgParticlesCount * 3);
  const lgCol = new Float32Array(lgParticlesCount * 3);
  const lgSize = new Float32Array(lgParticlesCount);
  const lgAlpha = new Float32Array(lgParticlesCount);

  // Populate M31 Andromeda & M33 Triangulum spiral discs + dwarfs
  const m31 = LOCAL_GROUP_GALAXIES[1];

  const m31BasePos = new THREE.Vector3(m31.posMly[0] * 10, m31.posMly[1] * 10, m31.posMly[2] * 10);
  const m31Group = new THREE.Group();
  m31Group.position.copy(m31BasePos);
  m31Group.rotation.set(0.95, 0.42, 0.25);

  // Build mini Andromeda particle disk inside m31Group
  const m31Count = 1900;
  const aPos = new Float32Array(m31Count * 3);
  const aCol = new Float32Array(m31Count * 3);
  const aSize = new Float32Array(m31Count);
  const aAlpha = new Float32Array(m31Count);
  for (let i = 0; i < m31Count; i++) {
    const r = 0.2 + Math.pow(rand(), 0.72) * 10.5;
    const arm = i % 2;
    const th = arm * Math.PI + 3.8 * Math.log(Math.max(r, 0.6)) + (rand() - 0.5) * 0.55;
    aPos[i * 3 + 0] = Math.cos(th) * r;
    aPos[i * 3 + 1] = (rand() - 0.5) * (0.28 + 1.1 * Math.exp(-r / 2.2));
    aPos[i * 3 + 2] = Math.sin(th) * r;

    const isCore = r < 2.2;
    aCol[i * 3 + 0] = isCore ? 1.0 : 0.72;
    aCol[i * 3 + 1] = isCore ? 0.88 : 0.84;
    aCol[i * 3 + 2] = isCore ? 0.68 : 1.0;
    aSize[i] = isCore ? 3.2 : 2.1;
    aAlpha[i] = isCore ? 0.85 : 0.62;
  }
  const m31Geo = new THREE.BufferGeometry();
  m31Geo.setAttribute('position', new THREE.BufferAttribute(aPos, 3));
  m31Geo.setAttribute('aColor', new THREE.BufferAttribute(aCol, 3));
  m31Geo.setAttribute('aSize', new THREE.BufferAttribute(aSize, 1));
  m31Geo.setAttribute('aAlpha', new THREE.BufferAttribute(aAlpha, 1));
  const lgPointUniforms = {
    uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 1.5) },
    uScaleFactor: { value: 145.0 },
    uMinSize: { value: 1.4 },
    uMaxSize: { value: 8.5 },
    uExposure: { value: 1.0 },
  };
  const lgPointMat = new THREE.ShaderMaterial({
    vertexShader: cosmicPointVertexShader,
    fragmentShader: cosmicPointFragmentShader,
    uniforms: lgPointUniforms,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  m31Group.add(new THREE.Points(m31Geo, lgPointMat));
  localGroupRoot.add(m31Group);

  // Build M33 & Dwarfs
  for (const g of LOCAL_GROUP_GALAXIES) {
    if (g.id === 'milky-way' || g.id === 'andromeda-m31') continue;
    const mesh = new THREE.Mesh(
      new THREE.SphereGeometry(Math.max(0.24, g.radiusKly * 0.032), 18, 14),
      new THREE.MeshBasicMaterial({ color: g.color, transparent: true, opacity: 0.78 })
    );
    mesh.position.set(g.posMly[0] * 10, g.posMly[1] * 10, g.posMly[2] * 10);
    mesh.scale.set(1.4, 0.35, 1.4);
    localGroupRoot.add(mesh);
    galaxyMeshes.push({ meta: g, mesh, basePos: mesh.position.clone() });
  }

  // Local Group Milky Way proxy & Halo filament clouds (~60 dwarfs + Magellanic Stream)
  for (let i = 0; i < lgParticlesCount; i++) {
    const r = 1.2 + Math.pow(rand(), 0.8) * 58;
    const u = rand() * 2 - 1;
    const th = rand() * Math.PI * 2;
    const sq = Math.sqrt(1 - u * u);
    lgPos[i * 3 + 0] = r * sq * Math.cos(th);
    lgPos[i * 3 + 1] = r * u * 0.65;
    lgPos[i * 3 + 2] = r * sq * Math.sin(th);
    lgCol[i * 3 + 0] = 0.68;
    lgCol[i * 3 + 1] = 0.82;
    lgCol[i * 3 + 2] = 1.0;
    lgSize[i] = i < 65 ? 3.8 : 1.6;
    lgAlpha[i] = i < 65 ? 0.72 : 0.25;
  }
  const lgHaloGeo = new THREE.BufferGeometry();
  lgHaloGeo.setAttribute('position', new THREE.BufferAttribute(lgPos, 3));
  lgHaloGeo.setAttribute('aColor', new THREE.BufferAttribute(lgCol, 3));
  lgHaloGeo.setAttribute('aSize', new THREE.BufferAttribute(lgSize, 1));
  lgHaloGeo.setAttribute('aAlpha', new THREE.BufferAttribute(lgAlpha, 1));
  localGroupRoot.add(new THREE.Points(lgHaloGeo, lgPointMat));

  // Gravitational infall bridge arrow line between Milky Way (0,0,0) and M31
  const bridgeLine = new THREE.Line(
    new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, 0, 0), m31BasePos.clone()]),
    new THREE.LineBasicMaterial({ color: 0x7de2d1, transparent: true, opacity: 0.42 })
  );
  localGroupRoot.add(bridgeLine);

  // =========================================================================
  // LEVEL 2: LANIAKEA & VIRGO SUPERCLUSTERS (1 unit = 1 Mly)
  // =========================================================================
  const superclusterRoot = new THREE.Group();
  superclusterRoot.name = 'SuperclusterRoot';

  const scCount = 4200;
  const scPos = new Float32Array(scCount * 3);
  const scCol = new Float32Array(scCount * 3);
  const scSize = new Float32Array(scCount);
  const scAlpha = new Float32Array(scCount);

  const gaNode = SUPERCLUSTER_NODES[1]; // Great Attractor [-175, -35, 115]
  const shapleyNode = SUPERCLUSTER_NODES[2]; // Shapley [-480, -110, 340]
  const virgoNode = SUPERCLUSTER_NODES[3]; // Virgo [38, 18, -33]

  const anchors = [
    new THREE.Vector3(...gaNode.posMly),
    new THREE.Vector3(...shapleyNode.posMly),
    new THREE.Vector3(...virgoNode.posMly),
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(-90, 45, 70),
    new THREE.Vector3(-260, -60, 190),
  ];

  // Build Laniakea infall filament points + sweeping flow curves
  for (let i = 0; i < scCount; i++) {
    const aIdx = i % anchors.length;
    const bIdx = aIdx === 1 ? 0 : aIdx === 2 ? 3 : 0;
    const t = rand();
    const pA = anchors[aIdx];
    const pB = anchors[bIdx];
    const jitter = 14 + 34 * Math.sin(t * Math.PI);
    scPos[i * 3 + 0] = THREE.MathUtils.lerp(pA.x, pB.x, t) + (rand() - 0.5) * jitter;
    scPos[i * 3 + 1] = THREE.MathUtils.lerp(pA.y, pB.y, t) + (rand() - 0.5) * jitter * 0.72;
    scPos[i * 3 + 2] = THREE.MathUtils.lerp(pA.z, pB.z, t) + (rand() - 0.5) * jitter;

    const nearCore = t < 0.25 || aIdx === 0;
    scCol[i * 3 + 0] = nearCore ? 1.0 : 0.62;
    scCol[i * 3 + 1] = nearCore ? 0.78 : 0.82;
    scCol[i * 3 + 2] = nearCore ? 0.54 : 1.0;
    scSize[i] = nearCore ? 2.6 : 1.9;
    scAlpha[i] = 0.65;
  }

  const scGeo = new THREE.BufferGeometry();
  scGeo.setAttribute('position', new THREE.BufferAttribute(scPos, 3));
  scGeo.setAttribute('aColor', new THREE.BufferAttribute(scCol, 3));
  scGeo.setAttribute('aSize', new THREE.BufferAttribute(scSize, 1));
  scGeo.setAttribute('aAlpha', new THREE.BufferAttribute(scAlpha, 1));
  const scMat = lgPointMat.clone();
  scMat.uniforms = {
    ...lgPointUniforms,
    uScaleFactor: { value: 240.0 },
  };
  superclusterRoot.add(new THREE.Points(scGeo, scMat));

  // Laniakea Gravitational Flow Streamlines toward Great Attractor
  for (let s = 0; s < 16; s++) {
    const angle = (s / 16) * Math.PI * 2;
    const start = new THREE.Vector3(
      Math.cos(angle) * 240 - 80,
      Math.sin(angle * 2) * 85,
      Math.sin(angle) * 240 + 50
    );
    const mid = start.clone().lerp(new THREE.Vector3(...gaNode.posMly), 0.52);
    mid.y += Math.cos(angle) * 28;
    const curve = new THREE.CatmullRomCurve3([start, mid, new THREE.Vector3(...gaNode.posMly)]);
    const line = new THREE.Line(
      new THREE.BufferGeometry().setFromPoints(curve.getPoints(32)),
      new THREE.LineBasicMaterial({ color: 0x56b4ff, transparent: true, opacity: 0.28 })
    );
    superclusterRoot.add(line);
  }

  // Highlight M87 / Virgo Cluster & Great Attractor markers
  for (const node of SUPERCLUSTER_NODES) {
    if (node.id === 'laniakea') continue;
    const sphere = new THREE.Mesh(
      new THREE.SphereGeometry(node.radiusMly * 0.16, 16, 12),
      new THREE.MeshBasicMaterial({
        color: node.id === 'great-attractor' ? 0xffb347 : 0x80c8ff,
        transparent: true,
        opacity: 0.58,
      })
    );
    sphere.position.set(...node.posMly);
    superclusterRoot.add(sphere);
  }

  // =========================================================================
  // LEVEL 1: OBSERVABLE UNIVERSE & COSMIC WEB (1 unit = 100 Mly = 0.1 Gly)
  // =========================================================================
  const cosmicWebRoot = new THREE.Group();
  cosmicWebRoot.name = 'CosmicWebRoot';

  // Generate Voronoi-style Cosmic Web Filament Nodes + Strands inside R_p = 465 units (46.5 Gly)
  const webSeedNodes = [];
  for (let n = 0; n < 48; n++) {
    const r = 45 + rand() * 395;
    const u = rand() * 2 - 1;
    const th = rand() * Math.PI * 2;
    const sq = Math.sqrt(1 - u * u);
    const candidate = new THREE.Vector3(r * sq * Math.cos(th), r * u, r * sq * Math.sin(th));
    // Carve out Boötes Void at (-5.2, 2.6, -4.0) with radius ~1.65 (165 Mly -> 330 Mly diameter)
    const bootesCenter = new THREE.Vector3(-5.2, 2.6, -4.0);
    if (candidate.distanceTo(bootesCenter) < 2.2) continue;
    webSeedNodes.push(candidate);
  }

  // Connect adjacent Cosmic Web supercluster nodes into glowing filament lines + cluster beads
  const webLinePositions = [];
  const webCount = 5200;
  const wPos = new Float32Array(webCount * 3);
  const wCol = new Float32Array(webCount * 3);
  const wSize = new Float32Array(webCount);
  const wAlpha = new Float32Array(webCount);

  const filamentEdges = [];
  for (let i = 0; i < webSeedNodes.length; i++) {
    for (let j = i + 1; j < webSeedNodes.length; j++) {
      const dist = webSeedNodes[i].distanceTo(webSeedNodes[j]);
      if (dist < 175) {
        filamentEdges.push([webSeedNodes[i], webSeedNodes[j]]);
        webLinePositions.push(
          webSeedNodes[i].x,
          webSeedNodes[i].y,
          webSeedNodes[i].z,
          webSeedNodes[j].x,
          webSeedNodes[j].y,
          webSeedNodes[j].z
        );
      }
    }
  }

  const filamentLineGeo = new THREE.BufferGeometry();
  filamentLineGeo.setAttribute('position', new THREE.Float32BufferAttribute(webLinePositions, 3));
  const filamentLines = new THREE.LineSegments(
    filamentLineGeo,
    new THREE.LineBasicMaterial({ color: 0x6f5cff, transparent: true, opacity: 0.24, depthWrite: false })
  );
  cosmicWebRoot.add(filamentLines);

  for (let i = 0; i < webCount; i++) {
    const edge = filamentEdges[i % Math.max(1, filamentEdges.length)];
    const t = rand();
    const jitter = 6.5 + 14.0 * Math.sin(t * Math.PI);
    const px = THREE.MathUtils.lerp(edge[0].x, edge[1].x, t) + (rand() - 0.5) * jitter;
    const py = THREE.MathUtils.lerp(edge[0].y, edge[1].y, t) + (rand() - 0.5) * jitter;
    const pz = THREE.MathUtils.lerp(edge[0].z, edge[1].z, t) + (rand() - 0.5) * jitter;
    wPos[i * 3 + 0] = px;
    wPos[i * 3 + 1] = py;
    wPos[i * 3 + 2] = pz;

    const isNode = t < 0.14 || t > 0.86;
    // Slight cosmological CMB dipole tint along one axis when toggled
    wCol[i * 3 + 0] = isNode ? 1.0 : 0.62;
    wCol[i * 3 + 1] = isNode ? 0.84 : 0.60;
    wCol[i * 3 + 2] = isNode ? 0.68 : 1.0;
    wSize[i] = isNode ? 3.2 : 1.8;
    wAlpha[i] = isNode ? 0.82 : 0.52;
  }

  const wGeo = new THREE.BufferGeometry();
  wGeo.setAttribute('position', new THREE.BufferAttribute(wPos, 3));
  wGeo.setAttribute('aColor', new THREE.BufferAttribute(wCol, 3));
  wGeo.setAttribute('aSize', new THREE.BufferAttribute(wSize, 1));
  wGeo.setAttribute('aAlpha', new THREE.BufferAttribute(wAlpha, 1));
  const wMat = lgPointMat.clone();
  wMat.uniforms = {
    ...lgPointUniforms,
    uScaleFactor: { value: 380.0 },
  };
  cosmicWebRoot.add(new THREE.Points(wGeo, wMat));

  // Cosmic Particle Horizon Spherical Boundary (R_p = 465 units = 46.5 Gly radius = 93 Gly diameter)
  const horizonSphere = new THREE.Mesh(
    new THREE.SphereGeometry(465, 48, 32),
    new THREE.MeshBasicMaterial({
      color: 0x7c6cff,
      wireframe: true,
      transparent: true,
      opacity: 0.12,
      depthWrite: false,
    })
  );
  cosmicWebRoot.add(horizonSphere);

  // Boötes Void marker sphere (~330 Mly wide empty cavity)
  const bootesLandmark = COSMIC_WEB_LANDMARKS[1];
  const bootesMesh = new THREE.Mesh(
    new THREE.SphereGeometry(bootesLandmark.radiusMly * 0.03, 20, 14),
    new THREE.MeshBasicMaterial({
      color: 0x161b33,
      wireframe: true,
      transparent: true,
      opacity: 0.45,
    })
  );
  bootesMesh.position.set(
    bootesLandmark.posMly[0] * 0.01,
    bootesLandmark.posMly[1] * 0.01,
    bootesLandmark.posMly[2] * 0.01
  );
  cosmicWebRoot.add(bootesMesh);

  return {
    localGroupRoot,
    superclusterRoot,
    cosmicWebRoot,
    m31Group,
    update(elapsedTime, options = {}) {
      const { darkEnergyFactor = 1.0, exposure = 1.0, showCmbDipole = false } = options;
      lgPointUniforms.uExposure.value = exposure;
      scMat.uniforms.uExposure.value = exposure;
      wMat.uniforms.uExposure.value = exposure;

      // Preset 4: Local Group merger vs Critical Λ Repulsion Barrier
      // k_Lambda <= 1.2 -> M31 pulls inward (-110 km/s approach toward Milky Way)
      // k_Lambda > 1.8 -> cosmological Dark Energy Λ overcomes gravity and pushes M31 away!
      const mergerCycle = (Math.sin(elapsedTime * 0.25) * 0.5 + 0.5);
      const expansionPush = darkEnergyFactor > 1.45 ? (darkEnergyFactor - 1.45) * 0.45 : -mergerCycle * 0.34;
      const scaleFactor = Math.max(0.28, 1.0 + expansionPush);
      m31Group.position.copy(m31BasePos).multiplyScalar(scaleFactor);
      m31Group.rotation.z = 0.25 + elapsedTime * 0.03;

      for (const item of galaxyMeshes) {
        if (item.meta.id === 'm32' || item.meta.id === 'm110') {
          item.mesh.position.copy(item.basePos).multiplyScalar(scaleFactor);
        } else if (darkEnergyFactor > 1.8) {
          item.mesh.position.copy(item.basePos).multiplyScalar(1.0 + (darkEnergyFactor - 1.8) * 0.28);
        } else {
          item.mesh.position.copy(item.basePos);
        }
      }

      bridgeLine.geometry.setFromPoints([new THREE.Vector3(0, 0, 0), m31Group.position]);
      bridgeLine.material.color.setHex(darkEnergyFactor > 1.65 ? 0xff5c6c : 0x7de2d1);

      // Subtle Hubble cosmic web expansion breathing + optional CMB Dipole tint
      const hubbleBreath = 1.0 + (darkEnergyFactor - 1.0) * 0.04;
      cosmicWebRoot.scale.setScalar(hubbleBreath);
      horizonSphere.material.color.setHex(showCmbDipole ? 0xff9e5e : 0x7c6cff);
      horizonSphere.material.opacity = showCmbDipole ? 0.24 : 0.12;
    },
  };
}
