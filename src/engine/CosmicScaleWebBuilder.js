import * as THREE from 'three';
import {
  COSMIC_WEB_LANDMARKS,
  LOCAL_GROUP_GALAXIES,
  SUPERCLUSTER_NODES,
} from '../data/cosmosCatalog.js';
import { externalGalaxyFragmentShader, externalGalaxyVertexShader } from '../shaders/milkyWayShaders.js';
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

function gaussianRand(rng) {
  const u = Math.max(1e-6, rng());
  return Math.sqrt(-2.0 * Math.log(u)) * Math.cos(2.0 * Math.PI * rng());
}

/**
 * Levels 1, 2 & 3 with DISTINCT galaxy morphologies, ZERO duplicate Milky Way, and authentic cosmic watershed filaments!
 * - Level 3 (Local Group): Uses EXACT 1 unit = 1 kly coordinate frame so Milky Way (r = 62 units) IS the single shared Milky Way!
 *   - Andromeda M31: 2,537 units away, SA(s)b tight unbarred concentric spiral (r = 110)
 *   - Triangulum M33: 2,730 units away, SA(s)cd flocculent wide open blue+rose spiral (r = 30)
 *   - LMC & SMC: Irregular dwarf star clouds (r = 16 & 9) at 163 & 200 units from MW
 *   - M32 & M110: Smooth golden E2/E5 elliptical dwarfs (type 2) orbiting M31
 * - Level 2 (Laniakea & Virgo): 11,500 crisp pinpoint galaxies distributed strictly along 7 organic cosmic watershed rivers draining into Great Attractor & Virgo/M87 + Shapley!
 * - Level 1 (Cosmic Web): 11,000 crisp galaxies forming a 3D cellular gyroid sponge web with wide pitch-black Boötes & Local Voids!
 */
export function createCosmicScaleWebRig(registerLabel) {
  const rand = mulberry32(8192);
  const pixelRatio = Math.min(window.devicePixelRatio || 1, 1.5);

  const sharpUniforms = {
    uPixelRatio: { value: pixelRatio },
    uScaleFactor: { value: 48.0 },
    uMinSize: { value: 1.0 },
    uMaxSize: { value: 2.8 },
    uSharpness: { value: 42.0 },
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

  // Internal helper tags level domain ('lg' | 'sc' | 'cw') so off-level labels never leak across scales
  const regLG = (t, o, k, p) => registerLabel && registerLabel(t, o, k, p, 'lg');
  const regSC = (t, o, k, p) => registerLabel && registerLabel(t, o, k, p, 'sc');
  const regCW = (t, o, k, p) => registerLabel && registerLabel(t, o, k, p, 'cw');

  // LEVEL 3: LOCAL GROUP (1 unit = 1 kly — SHARED WITH MILKY WAY, NO DUPLICATE MW!)
  const localGroupRoot = new THREE.Group();
  localGroupRoot.name = 'LocalGroupRoot';

  function createDistinctExternalGalaxy(radiusKly, galaxyType, seed, starCount) {
    const gGroup = new THREE.Group();
    const plane = new THREE.Mesh(
      new THREE.PlaneGeometry(radiusKly * 2, radiusKly * 2, 1, 1).rotateX(-Math.PI / 2),
      new THREE.ShaderMaterial({
        vertexShader: externalGalaxyVertexShader,
        fragmentShader: externalGalaxyFragmentShader,
        uniforms: {
          uGalaxyType: { value: galaxyType },
          uOpacity: { value: 0.94 },
          uSeed: { value: seed },
        },
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
      })
    );
    gGroup.add(plane);

    const pArr = new Float32Array(starCount * 3);
    const cArr = new Float32Array(starCount * 3);
    const sArr = new Float32Array(starCount);
    const aArr = new Float32Array(starCount);
    for (let i = 0; i < starCount; i++) {
      const r = Math.pow(rand(), 1.1) * radiusKly * 0.9;
      const th = rand() * Math.PI * 2;
      pArr[i * 3 + 0] = Math.cos(th) * r;
      pArr[i * 3 + 1] = gaussianRand(rand) * radiusKly * (galaxyType === 2 ? 0.35 : 0.045);
      pArr[i * 3 + 2] = Math.sin(th) * r;
      const core = r < radiusKly * 0.25;
      cArr[i * 3 + 0] = core ? 1.0 : galaxyType === 1 ? 0.72 : 0.85;
      cArr[i * 3 + 1] = core ? 0.92 : 0.86;
      cArr[i * 3 + 2] = core ? 0.76 : 1.0;
      sArr[i] = 0.7 + rand() * 0.95;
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

  // Andromeda M31 (2,537 kly away, SA(s)b tight concentric rings, radius 110 kly = 220 kly diameter!)
  const m31 = LOCAL_GROUP_GALAXIES[1];
  const m31BasePos = new THREE.Vector3(m31.posMly[0] * 1000, m31.posMly[1] * 1000, m31.posMly[2] * 1000);
  const m31Group = createDistinctExternalGalaxy(110, 0, 2.3, 1400);
  m31Group.position.copy(m31BasePos);
  m31Group.rotation.set(0.95, 0.42, 0.25);
  localGroupRoot.add(m31Group);
  regLG('Andromeda M31 (SA(s)b · 2.54 Mly · -110 km/s)', m31Group, 'galaxy', 95);

  // Triangulum M33 (2,730 kly away, SA(s)cd wide flocculent blue+pink spiral, radius 30 kly!)
  const m33 = LOCAL_GROUP_GALAXIES[2];
  const m33BasePos = new THREE.Vector3(m33.posMly[0] * 1000, m33.posMly[1] * 1000, m33.posMly[2] * 1000);
  const m33Group = createDistinctExternalGalaxy(34, 1, 7.1, 650);
  m33Group.position.copy(m33BasePos);
  m33Group.rotation.set(0.62, -0.38, 0.18);
  localGroupRoot.add(m33Group);
  regLG('Triangulum M33 (SA(s)cd · 2.73 Mly)', m33Group, 'galaxy', 75);

  // M32 & M110 Elliptical dwarfs (type 2 = smooth golden E2/E5 spheroids) + LMC & SMC irregular clouds
  const dwarfItems = [];
  for (const g of LOCAL_GROUP_GALAXIES) {
    if (g.id === 'milky-way' || g.id === 'andromeda-m31' || g.id === 'triangulum-m33') continue;
    const basePos = new THREE.Vector3(g.posMly[0] * 1000, g.posMly[1] * 1000, g.posMly[2] * 1000);
    let mesh;
    if (g.id === 'm32' || g.id === 'm110') {
      mesh = createDistinctExternalGalaxy(g.radiusKly * 1.4, 2, 11.4, 120);
    } else {
      // Irregular cloud (LMC/SMC) with faint elongated bar + crisp blue stars + Tarantula rose highlight
      mesh = new THREE.Group();
      const cnt = 260;
      const dp = new Float32Array(cnt * 3);
      const dc = new Float32Array(cnt * 3);
      const ds = new Float32Array(cnt);
      const da = new Float32Array(cnt);
      const spread = Math.max(8, g.radiusKly * 1.15);
      for (let i = 0; i < cnt; i++) {
        dp[i * 3 + 0] = gaussianRand(rand) * spread * 0.55;
        dp[i * 3 + 1] = gaussianRand(rand) * spread * 0.22;
        dp[i * 3 + 2] = gaussianRand(rand) * spread * 0.38;
        const isTarantula = i < 18 && g.id === 'lmc';
        dc[i * 3 + 0] = isTarantula ? 1.0 : 0.72;
        dc[i * 3 + 1] = isTarantula ? 0.35 : 0.86;
        dc[i * 3 + 2] = isTarantula ? 0.58 : 1.0;
        ds[i] = isTarantula ? 1.5 : 0.8 + rand() * 0.8;
        da[i] = isTarantula ? 0.88 : 0.62;
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(dp, 3));
      geo.setAttribute('aColor', new THREE.BufferAttribute(dc, 3));
      geo.setAttribute('aSize', new THREE.BufferAttribute(ds, 1));
      geo.setAttribute('aAlpha', new THREE.BufferAttribute(da, 1));
      mesh.add(new THREE.Points(geo, sharpPointMat));
    }
    mesh.position.copy(basePos);
    localGroupRoot.add(mesh);
    dwarfItems.push({ meta: g, mesh, basePos });
    if (g.id === 'lmc' || g.id === 'smc' || g.id === 'm110') {
      regLG(g.name, mesh, 'galaxy', 65);
    }
  }

  // Subtle MW <-> M31 radial velocity vector line (units: 1 kly)
  const bridgeLine = new THREE.Line(
    new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, 0, 0), m31BasePos.clone()]),
    new THREE.LineBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.16 })
  );
  localGroupRoot.add(bridgeLine);

  // LEVEL 2: LANIAKEA & VIRGO WATERSHED SUPERCLUSTERS (1 unit = 1 Mly)
  const superclusterRoot = new THREE.Group();
  superclusterRoot.name = 'SuperclusterRoot';

  const gaPos = new THREE.Vector3(...SUPERCLUSTER_NODES[1].posMly);       // Great Attractor [-175, -35, 115]
  const shapleyPos = new THREE.Vector3(...SUPERCLUSTER_NODES[2].posMly);  // Shapley [-480, -110, 340]
  const virgoPos = new THREE.Vector3(...SUPERCLUSTER_NODES[3].posMly);    // Virgo Cluster [38, 18, -33]

  // Build authentic curved watershed cosmic rivers (Tully et al. 2014 style — ZERO umbrella hoops!)
  const watershedRivers = [
    [new THREE.Vector3(120, 45, -75), virgoPos, new THREE.Vector3(-42, -8, 22), gaPos], // Virgo -> Local Group -> Great Attractor
    [new THREE.Vector3(-45, 115, -60), new THREE.Vector3(-105, 52, 20), gaPos],          // Hydra / Northern ridge -> GA
    [new THREE.Vector3(-280, 95, -40), new THREE.Vector3(-220, 30, 50), gaPos],          // Antlia -> Centaurus -> GA
    [new THREE.Vector3(25, -135, 145), new THREE.Vector3(-75, -78, 128), gaPos],         // Pavo-Indus southern tributary -> GA
    [new THREE.Vector3(-190, -165, -20), new THREE.Vector3(-180, -92, 65), gaPos],       // Telescopium filament -> GA
    [gaPos, new THREE.Vector3(-320, -70, 225), shapleyPos],                              // Laniakea bulk flow -> Shapley Concentration
    [new THREE.Vector3(195, -45, -140), new THREE.Vector3(95, -5, -72), virgoPos],       // Perseus-Pisces edge -> Virgo
  ];
  const riverCurves = watershedRivers.map((pts) => new THREE.CatmullRomCurve3(pts));

  const scCount = 10500;
  const scPos = new Float32Array(scCount * 3);
  const scCol = new Float32Array(scCount * 3);
  const scSize = new Float32Array(scCount);
  const scAlpha = new Float32Array(scCount);

  for (let i = 0; i < scCount; i++) {
    const curve = riverCurves[i % riverCurves.length];
    const t = rand();
    const pOnCurve = curve.getPoint(t);
    // Concentrate tightly near river core and swell organically into cluster knots
    const spread = 5.5 + 14.0 * Math.pow(rand(), 1.6);
    const px = pOnCurve.x + gaussianRand(rand) * spread;
    const py = pOnCurve.y + gaussianRand(rand) * spread * 0.72;
    const pz = pOnCurve.z + gaussianRand(rand) * spread;
    scPos[i * 3 + 0] = px;
    scPos[i * 3 + 1] = py;
    scPos[i * 3 + 2] = pz;

    const dGA = Math.hypot(px - gaPos.x, py - gaPos.y, pz - gaPos.z);
    const dVirgo = Math.hypot(px - virgoPos.x, py - virgoPos.y, pz - virgoPos.z);
    const dShap = Math.hypot(px - shapleyPos.x, py - shapleyPos.y, pz - shapleyPos.z);
    const inRichNode = dGA < 32 || dVirgo < 18 || dShap < 48;

    scCol[i * 3 + 0] = inRichNode ? 1.0 : 0.65;
    scCol[i * 3 + 1] = inRichNode ? 0.82 : 0.80;
    scCol[i * 3 + 2] = inRichNode ? 0.56 : 1.0;
    scSize[i] = inRichNode ? 1.05 + rand() * 1.05 : 0.65 + rand() * 0.75;
    scAlpha[i] = inRichNode ? 0.72 : 0.45;
  }

  const scGeo = new THREE.BufferGeometry();
  scGeo.setAttribute('position', new THREE.BufferAttribute(scPos, 3));
  scGeo.setAttribute('aColor', new THREE.BufferAttribute(scCol, 3));
  scGeo.setAttribute('aSize', new THREE.BufferAttribute(scSize, 1));
  scGeo.setAttribute('aAlpha', new THREE.BufferAttribute(scAlpha, 1));
  const scMat = sharpPointMat.clone();
  scMat.uniforms = { ...sharpUniforms, uScaleFactor: { value: 95.0 }, uMaxSize: { value: 2.6 } };
  superclusterRoot.add(new THREE.Points(scGeo, scMat));

  // Delicate curved watershed flow spines ONLY along the real tributaries (low opacity 0.14)
  for (const curve of riverCurves) {
    superclusterRoot.add(
      new THREE.Line(
        new THREE.BufferGeometry().setFromPoints(curve.getPoints(48)),
        new THREE.LineBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.14 })
      )
    );
  }

  // Distinct M87 Giant Elliptical Core inside Virgo Cluster + Great Attractor + Shapley labels
  const m87Elliptical = createDistinctExternalGalaxy(9.0, 2, 4.2, 80);
  m87Elliptical.position.copy(virgoPos);
  superclusterRoot.add(m87Elliptical);

  for (const node of SUPERCLUSTER_NODES) {
    if (node.id === 'laniakea') continue;
    const glowAnchor = new THREE.Object3D();
    glowAnchor.position.set(...node.posMly);
    superclusterRoot.add(glowAnchor);
    regSC(node.name, glowAnchor, 'galaxy', 80);
  }

  // LEVEL 1: OBSERVABLE UNIVERSE GYROID CELLULAR COSMIC WEB (1 unit = 100 Mly)
  const cosmicWebRoot = new THREE.Group();
  cosmicWebRoot.name = 'CosmicWebRoot';

  const webCount = 11500;
  const wPos = new Float32Array(webCount * 3);
  const wCol = new Float32Array(webCount * 3);
  const wSize = new Float32Array(webCount);
  const wAlpha = new Float32Array(webCount);
  const bootesCenter = new THREE.Vector3(-5.2, 2.6, -4.0);

  let placed = 0;
  let attempts = 0;
  const webScale = 0.036;
  while (placed < webCount && attempts < 220000) {
    attempts++;
    const x = (rand() * 2 - 1) * 445;
    const y = (rand() * 2 - 1) * 445;
    const z = (rand() * 2 - 1) * 445;
    const r = Math.hypot(x, y, z);
    if (r > 455) continue;
    if (Math.hypot(x - bootesCenter.x, y - bootesCenter.y, z - bootesCenter.z) < 2.2) continue;

    const wx = x * webScale + Math.sin(y * 0.021) * 1.15;
    const wy = y * webScale + Math.cos(z * 0.019) * 1.15;
    const wz = z * webScale + Math.sin(x * 0.023) * 1.15;
    const gyroid = Math.sin(wx) * Math.cos(wy) + Math.sin(wy) * Math.cos(wz) + Math.sin(wz) * Math.cos(wx);
    if (Math.abs(gyroid) > 0.145) continue;

    wPos[placed * 3 + 0] = x;
    wPos[placed * 3 + 1] = y;
    wPos[placed * 3 + 2] = z;

    const isNode = Math.abs(gyroid) < 0.032;
    wCol[placed * 3 + 0] = isNode ? 1.0 : 0.60;
    wCol[placed * 3 + 1] = isNode ? 0.86 : 0.66;
    wCol[placed * 3 + 2] = isNode ? 0.68 : 1.0;
    wSize[placed] = isNode ? 1.15 + rand() * 0.85 : 0.65 + rand() * 0.55;
    wAlpha[placed] = (isNode ? 0.78 : 0.42) * (1.0 - THREE.MathUtils.smoothstep(r, 385, 455));
    placed++;
  }

  const wGeo = new THREE.BufferGeometry();
  wGeo.setAttribute('position', new THREE.BufferAttribute(wPos.subarray(0, placed * 3), 3));
  wGeo.setAttribute('aColor', new THREE.BufferAttribute(wCol.subarray(0, placed * 3), 3));
  wGeo.setAttribute('aSize', new THREE.BufferAttribute(wSize.subarray(0, placed), 1));
  wGeo.setAttribute('aAlpha', new THREE.BufferAttribute(wAlpha.subarray(0, placed), 1));
  const wMat = sharpPointMat.clone();
  wMat.uniforms = { ...sharpUniforms, uScaleFactor: { value: 185.0 }, uMaxSize: { value: 2.5 } };
  cosmicWebRoot.add(new THREE.Points(wGeo, wMat));

  const horizonPts = [];
  for (let i = 0; i <= 144; i++) {
    const a = (i / 144) * Math.PI * 2;
    horizonPts.push(new THREE.Vector3(Math.cos(a) * 465, 0, Math.sin(a) * 465));
  }
  const horizonRing = new THREE.Line(
    new THREE.BufferGeometry().setFromPoints(horizonPts),
    new THREE.LineBasicMaterial({ color: 0x6f5cff, transparent: true, opacity: 0.20 })
  );
  cosmicWebRoot.add(horizonRing);

  for (const lm of COSMIC_WEB_LANDMARKS) {
    if (lm.id === 'particle-horizon') continue;
    const anchor = new THREE.Object3D();
    anchor.position.set(lm.posMly[0] * 0.01, lm.posMly[1] * 0.01, lm.posMly[2] * 0.01);
    cosmicWebRoot.add(anchor);
    regCW(lm.name, anchor, 'galaxy', 75);
  }

  return {
    localGroupRoot,
    superclusterRoot,
    cosmicWebRoot,
    m31Group,
    update(elapsedTime, options = {}) {
      const {
        darkEnergyFactor = 1.0,
        exposure = 1.0,
        showCmbDipole = false,
        lgOpacity = 1.0,
        scOpacity = 1.0,
        cwOpacity = 1.0,
      } = options;

      sharpUniforms.uExposure.value = exposure;
      sharpUniforms.uGroupOpacity.value = lgOpacity;
      m31Group.children[0].material.uniforms.uOpacity.value = 0.94 * lgOpacity;
      m33Group.children[0].material.uniforms.uOpacity.value = 0.94 * lgOpacity;

      scMat.uniforms.uExposure.value = exposure;
      scMat.uniforms.uGroupOpacity.value = scOpacity;
      wMat.uniforms.uExposure.value = exposure;
      wMat.uniforms.uGroupOpacity.value = cwOpacity;

      const mergerCycle = Math.sin(elapsedTime * 0.25) * 0.5 + 0.5;
      const expansionPush = darkEnergyFactor > 1.45 ? (darkEnergyFactor - 1.45) * 0.45 : -mergerCycle * 0.34;
      const scaleFactor = Math.max(0.28, 1.0 + expansionPush);
      m31Group.position.copy(m31BasePos).multiplyScalar(scaleFactor);

      for (const item of dwarfItems) {
        if (item.mesh.children[0]?.material?.uniforms?.uOpacity) {
          item.mesh.children[0].material.uniforms.uOpacity.value = 0.9 * lgOpacity;
        }
        if (item.meta.id === 'm32' || item.meta.id === 'm110') {
          item.mesh.position.copy(item.basePos).multiplyScalar(scaleFactor);
        } else if (darkEnergyFactor > 1.8) {
          item.mesh.position.copy(item.basePos).multiplyScalar(1.0 + (darkEnergyFactor - 1.8) * 0.28);
        } else {
          item.mesh.position.copy(item.basePos);
        }
      }

      bridgeLine.geometry.setFromPoints([new THREE.Vector3(0, 0, 0), m31Group.position]);
      bridgeLine.material.color.setHex(darkEnergyFactor > 1.65 ? 0xff5c6c : 0x38bdf8);
      bridgeLine.material.opacity = 0.16 * lgOpacity;

      cosmicWebRoot.scale.setScalar(1.0 + (darkEnergyFactor - 1.0) * 0.04);
      horizonRing.material.color.setHex(showCmbDipole ? 0xff9e5e : 0x6f5cff);
      horizonRing.material.opacity = (showCmbDipole ? 0.48 : 0.20) * cwOpacity;
    },
  };
}
