import * as THREE from 'three';
import {
  sunCoronaFragmentShader,
  sunCoronaVertexShader,
  sunFlamesFragmentShader,
  sunFlamesVertexShader,
  sunPhotosphereFragmentShader,
  sunPhotosphereVertexShader,
} from '../shaders/solarShaders.js';

/**
 * Clean, zero-snake G2V Sun Rig:
 * - Differential Worley-granulation & sunspot photosphere
 * - Volumetric 3D raymarched solar flame atmosphere (chromospheric spicules + gaseous prominence curtains)
 * - Soft camera-facing radial helmet-streamer corona billboard
 * (Zero tube worms, zero flat spinning spiral ring!)
 */
export function createSunRig(sunRadius = 3.1) {
  const group = new THREE.Group();
  group.name = 'SunRig';

  const outerFlameRadius = sunRadius * 1.46;

  const sharedUniforms = {
    uTime: { value: 0 },
    uExposure: { value: 1.0 },
    uSolarOpacity: { value: 1.0 },
    uSunRadius: { value: sunRadius },
    uOuterRadius: { value: outerFlameRadius },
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

  // Layer B: Pure Volumetric Raymarched 3D Solar Flames & Prominence Curtains (zero polygons/snakes!)
  const flameGeo = new THREE.SphereGeometry(outerFlameRadius, 48, 36);
  const flameMat = new THREE.ShaderMaterial({
    vertexShader: sunFlamesVertexShader,
    fragmentShader: sunFlamesFragmentShader,
    uniforms: sharedUniforms,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.BackSide,
  });
  const solarFlamesVolume = new THREE.Mesh(flameGeo, flameMat);
  photosphere.add(solarFlamesVolume);

  // Layer C: Soft Volumetric Radial Helmet-Streamer Corona Billboard
  const coronaSize = sunRadius * 5.6;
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

  return {
    group,
    photosphere,
    solarFlamesVolume,
    coronaBillboard,
    update(dt, elapsedTime, speedMult, camera, exposure, showSolarWind = true, opacity = 1.0) {
      sharedUniforms.uTime.value = elapsedTime;
      sharedUniforms.uExposure.value = exposure;
      sharedUniforms.uSolarOpacity.value = opacity;
      solarFlamesVolume.visible = showSolarWind;
      // Normal Big Bang solar spin speed
      photosphere.rotation.y += dt * 0.12 * speedMult;
      coronaBillboard.quaternion.copy(camera.quaternion);
    },
    setRadiusScale(scaleFactor) {
      photosphere.scale.setScalar(scaleFactor);
      coronaBillboard.scale.setScalar(scaleFactor);
    },
  };
}
