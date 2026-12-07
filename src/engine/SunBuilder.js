import * as THREE from 'three';
import {
  heliosphericSheetFragmentShader,
  heliosphericSheetVertexShader,
  solarProminenceFragmentShader,
  solarProminenceVertexShader,
  sunChromosphereFragmentShader,
  sunChromosphereVertexShader,
  sunCoronaFragmentShader,
  sunCoronaVertexShader,
  sunPhotosphereFragmentShader,
  sunPhotosphereVertexShader,
} from '../shaders/solarShaders.js';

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
 * Build sculpted 3D dipolar magnetic flux-loop prominence tubes rooted in active sunspot bands.
 */
function buildProminenceLoopsMesh(sunRadius, sharedUniforms) {
  const rand = mulberry32(4207);
  const loopCount = 22;
  const tubularSegments = 44;
  const radialSegments = 8;

  const positions = [];
  const normals = [];
  const uvs = [];
  const arcTs = [];
  const strandSeeds = [];
  const indices = [];
  let vertOffset = 0;

  for (let i = 0; i < loopCount; i++) {
    const baseLat = (rand() * 2 - 1) * 0.62; // butterfly active zone +-35 deg
    const baseLon = rand() * Math.PI * 2;
    const spanAngle = 0.24 + rand() * 0.34;
    const archHeight = sunRadius * (0.14 + rand() * 0.36);
    const skew = (rand() - 0.5) * 0.36;
    const isEruptive = i % 5 === 0;
    const tubeRadiusBase = sunRadius * (isEruptive ? 0.042 : 0.025 + rand() * 0.018);

    const pts = [];
    const ptSteps = 10;
    for (let s = 0; s <= ptSteps; s++) {
      const t = s / ptSteps;
      const lat = baseLat + skew * Math.sin(t * Math.PI);
      const lon = baseLon + (t - 0.5) * spanAngle;
      // Smooth dipole magnetic arch profile dipping cleanly below photosphere at footpoints
      const arch = Math.pow(Math.sin(t * Math.PI), 0.85);
      const r = sunRadius * 0.96 + archHeight * (isEruptive ? Math.pow(arch, 0.72) * 1.4 : arch);
      const cosLat = Math.cos(lat);
      pts.push(
        new THREE.Vector3(
          r * cosLat * Math.cos(lon),
          r * Math.sin(lat),
          r * cosLat * Math.sin(lon)
        )
      );
    }

    const curve = new THREE.CatmullRomCurve3(pts);
    const tubeGeo = new THREE.TubeGeometry(curve, tubularSegments, tubeRadiusBase, radialSegments, false);
    const posAttr = tubeGeo.attributes.position;
    const normAttr = tubeGeo.attributes.normal;
    const uvAttr = tubeGeo.attributes.uv;
    const idxAttr = tubeGeo.index;
    const vCount = posAttr.count;
    const seedVal = rand();

    for (let v = 0; v < vCount; v++) {
      const uVal = uvAttr.getX(v);
      // Taper ends slightly and flare slightly toward upper arch
      positions.push(posAttr.getX(v), posAttr.getY(v), posAttr.getZ(v));
      normals.push(normAttr.getX(v), normAttr.getY(v), normAttr.getZ(v));
      uvs.push(uvAttr.getX(v), uvAttr.getY(v));
      arcTs.push(uVal);
      strandSeeds.push(seedVal);
    }

    if (idxAttr) {
      for (let k = 0; k < idxAttr.count; k++) {
        indices.push(vertOffset + idxAttr.getX(k));
      }
    }
    vertOffset += vCount;
    tubeGeo.dispose();
  }

  const mergedGeo = new THREE.BufferGeometry();
  mergedGeo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  mergedGeo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  mergedGeo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  mergedGeo.setAttribute('aArcT', new THREE.Float32BufferAttribute(arcTs, 1));
  mergedGeo.setAttribute('aStrandSeed', new THREE.Float32BufferAttribute(strandSeeds, 1));
  mergedGeo.setIndex(indices);

  const mat = new THREE.ShaderMaterial({
    vertexShader: solarProminenceVertexShader,
    fragmentShader: solarProminenceFragmentShader,
    uniforms: sharedUniforms,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });

  const mesh = new THREE.Mesh(mergedGeo, mat);
  mesh.name = 'SolarProminenceLoops';
  return mesh;
}

/**
 * Create the complete upgraded G2V Sun rig with:
 * - Granulation & sunspot photosphere
 * - Rising H-alpha spicule chromosphere
 * - Sculpted 3D volumetric prominence flame loops
 * - Camera-facing HDR helmet-streamer corona
 * - Parker Spiral + Heliospheric Current Sheet ("Ballerina Skirt")
 */
export function createSunRig(sunRadius = 2.35) {
  const group = new THREE.Group();
  group.name = 'SunRig';

  const sharedUniforms = {
    uTime: { value: 0 },
    uExposure: { value: 1.0 },
  };

  // 1. Photosphere sphere
  const photoGeo = new THREE.SphereGeometry(sunRadius, 64, 48);
  const photoMat = new THREE.ShaderMaterial({
    vertexShader: sunPhotosphereVertexShader,
    fragmentShader: sunPhotosphereFragmentShader,
    uniforms: sharedUniforms,
  });
  const photosphere = new THREE.Mesh(photoGeo, photoMat);
  group.add(photosphere);

  // 2. Dynamic Chromosphere Spicule Shell
  const chromoGeo = new THREE.SphereGeometry(sunRadius * 1.028, 64, 48);
  const chromoMat = new THREE.ShaderMaterial({
    vertexShader: sunChromosphereVertexShader,
    fragmentShader: sunChromosphereFragmentShader,
    uniforms: sharedUniforms,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const chromosphere = new THREE.Mesh(chromoGeo, chromoMat);
  group.add(chromosphere);

  // 3. 3D Volumetric Arching Solar Prominence Flame Loops
  const prominences = buildProminenceLoopsMesh(sunRadius, sharedUniforms);
  group.add(prominences);

  // 4. Radial Helmet-Streamer Corona Billboard
  const coronaSize = sunRadius * 7.8;
  const coronaGeo = new THREE.PlaneGeometry(coronaSize, coronaSize);
  const coronaMat = new THREE.ShaderMaterial({
    vertexShader: sunCoronaVertexShader,
    fragmentShader: sunCoronaFragmentShader,
    uniforms: sharedUniforms,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });
  const coronaBillboard = new THREE.Mesh(coronaGeo, coronaMat);
  group.add(coronaBillboard);

  // 5. Parker Spiral & Heliospheric Current Sheet (Ballerina Skirt) out to ~95 AU in orrery coords
  const sheetGeo = new THREE.RingGeometry(sunRadius * 1.6, 86, 128, 36);
  sheetGeo.rotateX(-Math.PI / 2);
  const sheetMat = new THREE.ShaderMaterial({
    vertexShader: heliosphericSheetVertexShader,
    fragmentShader: heliosphericSheetFragmentShader,
    uniforms: sharedUniforms,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });
  const heliosphericSheet = new THREE.Mesh(sheetGeo, sheetMat);
  group.add(heliosphericSheet);

  return {
    group,
    photosphere,
    chromosphere,
    prominences,
    coronaBillboard,
    heliosphericSheet,
    update(elapsedTime, camera, exposure, showSolarWind = true) {
      sharedUniforms.uTime.value = elapsedTime;
      sharedUniforms.uExposure.value = exposure;
      coronaBillboard.quaternion.copy(camera.quaternion);
      heliosphericSheet.visible = showSolarWind;
    },
    setRadiusScale(scaleFactor) {
      photosphere.scale.setScalar(scaleFactor);
      chromosphere.scale.setScalar(scaleFactor);
      prominences.scale.setScalar(scaleFactor);
      coronaBillboard.scale.setScalar(scaleFactor);
    },
  };
}
