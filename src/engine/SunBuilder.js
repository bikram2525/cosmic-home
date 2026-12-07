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
 * Build 28 sculpted multi-strand 3D dipolar magnetic flux-loop prominence flames
 * + towering coronal eruptive tongues anchored cleanly inside the solar active zone.
 */
function buildProminenceLoopsMesh(sunRadius, sharedUniforms) {
  const rand = mulberry32(4207);
  const loopCount = 28;
  const tubularSegments = 48;
  const radialSegments = 8;

  const positions = [];
  const normals = [];
  const uvs = [];
  const arcTs = [];
  const strandSeeds = [];
  const indices = [];
  let vertOffset = 0;

  for (let i = 0; i < loopCount; i++) {
    const baseLat = (rand() * 2 - 1) * 0.58; // Solar active latitude zone
    const baseLon = rand() * Math.PI * 2;
    const isTowering = i % 4 === 0;
    const spanAngle = isTowering ? 0.34 + rand() * 0.30 : 0.18 + rand() * 0.24;
    const archHeight = sunRadius * (isTowering ? 0.32 + rand() * 0.32 : 0.12 + rand() * 0.20);
    const skew = (rand() - 0.5) * 0.38;
    const tubeRadius = sunRadius * (isTowering ? 0.038 : 0.022 + rand() * 0.014);

    const pts = [];
    const ptSteps = 12;
    for (let s = 0; s <= ptSteps; s++) {
      const t = s / ptSteps;
      const lat = baseLat + skew * Math.sin(t * Math.PI);
      const lon = baseLon + (t - 0.5) * spanAngle;
      const arch = Math.pow(Math.sin(t * Math.PI), isTowering ? 0.68 : 0.86);
      const r = sunRadius * 0.96 + archHeight * arch;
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
    const tubeGeo = new THREE.TubeGeometry(curve, tubularSegments, tubeRadius, radialSegments, false);
    const posAttr = tubeGeo.attributes.position;
    const normAttr = tubeGeo.attributes.normal;
    const uvAttr = tubeGeo.attributes.uv;
    const idxAttr = tubeGeo.index;
    const vCount = posAttr.count;
    const seedVal = rand();

    for (let v = 0; v < vCount; v++) {
      positions.push(posAttr.getX(v), posAttr.getY(v), posAttr.getZ(v));
      normals.push(normAttr.getX(v), normAttr.getY(v), normAttr.getZ(v));
      uvs.push(uvAttr.getX(v), uvAttr.getY(v));
      arcTs.push(uvAttr.getX(v));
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

  return new THREE.Mesh(mergedGeo, mat);
}

/**
 * Complete upgraded G2V Sun Rig with zero grid lines:
 * - Differential rotation Worley granulation & active sunspot photosphere
 * - Turbulent rising spicule chromosphere shell
 * - 28 sculpted 3D branching arching solar prominence flames
 * - Camera-facing radial helmet-streamer corona billboard
 * - Smooth translucent Parker Spiral & Heliospheric Current Sheet
 */
export function createSunRig(sunRadius = 3.1) {
  const group = new THREE.Group();
  group.name = 'SunRig';

  const sharedUniforms = {
    uTime: { value: 0 },
    uExposure: { value: 1.0 },
    uSolarOpacity: { value: 1.0 },
  };

  // Layer A: High-detail Icosahedron Photosphere
  const photoGeo = new THREE.IcosahedronGeometry(sunRadius, 32);
  const photoMat = new THREE.ShaderMaterial({
    vertexShader: sunPhotosphereVertexShader,
    fragmentShader: sunPhotosphereFragmentShader,
    uniforms: sharedUniforms,
  });
  const photosphere = new THREE.Mesh(photoGeo, photoMat);
  group.add(photosphere);

  // Layer B: Rising Chromosphere Spicule Flame Shell
  const chromoGeo = new THREE.SphereGeometry(sunRadius * 1.032, 64, 48);
  const chromoMat = new THREE.ShaderMaterial({
    vertexShader: sunChromosphereVertexShader,
    fragmentShader: sunChromosphereFragmentShader,
    uniforms: sharedUniforms,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });
  const chromosphere = new THREE.Mesh(chromoGeo, chromoMat);
  photosphere.add(chromosphere);

  // Layer C: 28 Sculpted 3D Arching Prominence Flame Loops attached to rotating Sun
  const prominences = buildProminenceLoopsMesh(sunRadius, sharedUniforms);
  photosphere.add(prominences);

  // Layer D: Volumetric Radial Helmet-Streamer Corona Billboard
  const coronaSize = sunRadius * 6.0;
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

  // Layer E: Smooth Translucent Parker Spiral & Ballerina-Skirt Heliospheric Current Sheet
  const sheetGeo = new THREE.RingGeometry(sunRadius * 1.65, 52, 128, 32);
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
    update(dt, elapsedTime, speedMult, camera, exposure, showSolarWind = true, opacity = 1.0) {
      sharedUniforms.uTime.value = elapsedTime;
      sharedUniforms.uExposure.value = exposure;
      sharedUniforms.uSolarOpacity.value = opacity;
      // Exact normal solar spin speed matching Big Bang (0.12)
      photosphere.rotation.y += dt * 0.12 * speedMult;
      coronaBillboard.quaternion.copy(camera.quaternion);
      heliosphericSheet.visible = showSolarWind;
    },
    setRadiusScale(scaleFactor) {
      photosphere.scale.setScalar(scaleFactor);
      coronaBillboard.scale.setScalar(scaleFactor);
    },
  };
}
