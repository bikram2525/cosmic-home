import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { computeAutoExposure } from '../physics/blackbodySpectral.js';
import {
  AU_TO_LY,
  ECLIPTIC_TO_GALACTIC_TILT_RAD,
  getLevelForLogScale,
  LOG_SCALE_MAX,
  LOG_SCALE_MIN,
} from '../physics/constants.js';
import {
  computeSpecificOrbitalEnergy,
  evaluateGalacticPotential,
  hubbleRecessionVelocity,
} from '../physics/floatingOrigin.js';
import { createCosmicScaleWebRig } from './CosmicScaleWebBuilder.js';
import { createMilkyWayAndLocalBubbleRig } from './MilkyWayBuilder.js';
import { createSolarSystemRig } from './SolarSystemBuilder.js';

/**
 * Compute smooth logarithmic crossfade weights across hierarchical scenes so zooming
 * across 26 orders of magnitude feels unbroken, fluid, and jitter-free.
 */
function smoothWindow(x, min, max, fade = 0.65) {
  const inUp = THREE.MathUtils.smoothstep(x, min - fade, min + fade * 0.5);
  const outDown = 1.0 - THREE.MathUtils.smoothstep(x, max - fade * 0.5, max + fade);
  return THREE.MathUtils.clamp(inUp * outDown, 0, 1);
}

export class CosmicEngine {
  constructor(container, onTelemetry) {
    this.container = container;
    this.onTelemetry = onTelemetry;
    this.disposed = false;

    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);

    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: 'high-performance',
      logarithmicDepthBuffer: true,
    });
    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(width, height);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x020308);

    this.camera = new THREE.PerspectiveCamera(48, width / height, 0.02, 50000);

    // Subtle deep background starfield sphere fixed at infinity
    const bgStars = this._createInfiniteStarSphere();
    this.scene.add(bgStars);

    // Post-processing half-res bloom tuned cleanly for solar prominence fire & galactic bar
    this.composer = new EffectComposer(this.renderer);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.bloomPass = new UnrealBloomPass(
      new THREE.Vector2(Math.max(1, Math.floor(width / 2)), Math.max(1, Math.floor(height / 2))),
      0.48,
      0.55,
      0.78
    );
    this.composer.addPass(this.bloomPass);
    this.composer.addPass(new OutputPass());

    // Build all 7 Cosmic Hierarchical Rigs
    this.solarSystemRig = createSolarSystemRig();
    this.milkyWayRig = createMilkyWayAndLocalBubbleRig();
    this.cosmicWebRig = createCosmicScaleWebRig();

    // Tilted wrapper for Solar System so in Level 5 (Local Bubble) its 60.2° ecliptic tilt is physical!
    this.solarSystemWrapper = new THREE.Group();
    this.solarSystemWrapper.add(this.solarSystemRig.root);
    this.scene.add(this.solarSystemWrapper);

    this.scene.add(this.milkyWayRig.localBubbleRoot);
    this.scene.add(this.milkyWayRig.mwRoot);
    this.scene.add(this.cosmicWebRig.localGroupRoot);
    this.scene.add(this.cosmicWebRig.superclusterRoot);
    this.scene.add(this.cosmicWebRig.cosmicWebRoot);

    // Simulation & Camera State
    this.state = {
      logScale: -4.45,
      targetLogScale: -4.45,
      yaw: 0.62,
      pitch: 0.38,
      targetYaw: 0.62,
      targetPitch: 0.38,
      targetBodyId: 'earth',
      nightSkyMode: false,
      paused: false,
      timeScale: 1.0,
      scaleMode: 'orrery',
      autoExposure: true,
      showSolarWind: true,
      showFermiBubbles: true,
      showNfwHalo: true,
      hollowCore: false,
      showZodiacalDust: true,
      showCmbDipole: false,
      darkEnergyFactor: 1.0,
      emitterStrength: 0.0,
      emitterRadiusAU: 2.77,
      oortTideBoost: 1.0,
      tourMode: false,
    };

    this.simYears = 0;
    this.elapsedTime = 0;
    this._lastTime = performance.now();
    this._fpsAccum = 0;
    this._fpsFrames = 0;
    this._currentFps = 60;
    this._lastTelemetryPush = 0;

    // Pre-allocated scratch vectors (zero frame GC overhead)
    this._targetWorldPos = new THREE.Vector3();
    this._earthPos = new THREE.Vector3();
    this._mwCenterPos = new THREE.Vector3();
    this._desiredCamPos = new THREE.Vector3();
    this._lookAtPos = new THREE.Vector3();

    this._bindEvents();
    this._animate();
  }

  _createInfiniteStarSphere() {
    const count = 2400;
    const pos = new Float32Array(count * 3);
    const col = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      const u = Math.random() * 2 - 1;
      const th = Math.random() * Math.PI * 2;
      const sq = Math.sqrt(1 - u * u);
      const r = 16000;
      pos[i * 3 + 0] = r * sq * Math.cos(th);
      pos[i * 3 + 1] = r * u;
      pos[i * 3 + 2] = r * sq * Math.sin(th);
      const b = 0.25 + Math.random() * 0.65;
      col[i * 3 + 0] = b * 0.9;
      col[i * 3 + 1] = b * 0.94;
      col[i * 3 + 2] = b;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    return new THREE.Points(
      geo,
      new THREE.PointsMaterial({ size: 14, vertexColors: true, transparent: true, opacity: 0.55, depthWrite: false })
    );
  }

  _bindEvents() {
    const dom = this.renderer.domElement;
    let dragging = false;
    let prevX = 0;
    let prevY = 0;

    this._onPointerDown = (e) => {
      dragging = true;
      prevX = e.clientX;
      prevY = e.clientY;
    };
    this._onPointerMove = (e) => {
      if (!dragging) return;
      const dx = e.clientX - prevX;
      const dy = e.clientY - prevY;
      prevX = e.clientX;
      prevY = e.clientY;
      this.state.targetYaw -= dx * 0.0055;
      this.state.targetPitch = THREE.MathUtils.clamp(this.state.targetPitch + dy * 0.0055, -1.45, 1.45);
    };
    this._onPointerUp = () => {
      dragging = false;
    };
    this._onWheel = (e) => {
      e.preventDefault();
      // Smooth continuous logarithmic scroll wheel zoom synchronized with UI controls!
      const delta = Math.sign(e.deltaY) * Math.min(0.45, Math.abs(e.deltaY) * 0.0018);
      this.setTargetLogScale(this.state.targetLogScale + delta);
      this.state.tourMode = false;
    };
    this._onResize = () => {
      if (this.disposed) return;
      const w = this.container.clientWidth || window.innerWidth;
      const h = this.container.clientHeight || window.innerHeight;
      this.camera.aspect = w / h;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(w, h);
      this.composer.setSize(w, h);
    };

    dom.addEventListener('pointerdown', this._onPointerDown);
    window.addEventListener('pointermove', this._onPointerMove);
    window.addEventListener('pointerup', this._onPointerUp);
    dom.addEventListener('wheel', this._onWheel, { passive: false });
    window.addEventListener('resize', this._onResize);
  }

  setTargetLogScale(val) {
    this.state.targetLogScale = THREE.MathUtils.clamp(val, LOG_SCALE_MIN, LOG_SCALE_MAX);
  }

  stepZoom(delta) {
    this.state.tourMode = false;
    this.setTargetLogScale(this.state.targetLogScale + delta);
  }

  focusBody(id, desiredLogScale = null) {
    this.state.targetBodyId = id;
    this.state.nightSkyMode = false;
    this.state.tourMode = false;
    if (desiredLogScale !== null) {
      this.setTargetLogScale(desiredLogScale);
    }
  }

  updateSettings(patch) {
    Object.assign(this.state, patch);
    if (patch.scaleMode) {
      this.solarSystemRig.setScaleMode(patch.scaleMode);
    }
  }

  applyPreset(preset) {
    this.updateSettings(preset.config);
    if (preset.targetBody) {
      this.state.targetBodyId = preset.targetBody;
    }
    if (typeof preset.targetLogScale === 'number') {
      this.setTargetLogScale(preset.targetLogScale);
    }
    if (preset.config.tourMode) {
      this.state.logScale = -7.6;
      this.state.targetLogScale = LOG_SCALE_MAX - 0.3;
      this.state.targetBodyId = 'earth';
    }
  }

  _animate = () => {
    if (this.disposed) return;
    requestAnimationFrame(this._animate);

    const now = performance.now();
    const dtMs = Math.min(60, now - this._lastTime);
    const dtSec = dtMs / 1000;
    this._lastTime = now;

    // FPS tracking
    this._fpsAccum += dtMs;
    this._fpsFrames += 1;
    if (this._fpsAccum >= 450) {
      this._currentFps = Math.round((this._fpsFrames * 1000) / this._fpsAccum);
      this._fpsAccum = 0;
      this._fpsFrames = 0;
    }

    if (!this.state.paused) {
      this.elapsedTime += dtSec * this.state.timeScale;
      const lvl = getLevelForLogScale(this.state.logScale);
      // Scale simulation orbital cadence gracefully based on active frame
      const simYearRate =
        lvl.level === 7 ? 0.025 : lvl.level === 6 ? 0.08 : lvl.level === 5 ? 0.14 : 0.25;
      this.simYears += dtSec * this.state.timeScale * simYearRate;
    }

    // Preset 1 Auto-Pilot 26-Order Tour
    if (this.state.tourMode) {
      this.state.targetLogScale += dtSec * 0.42;
      this.state.targetYaw += dtSec * 0.12;
      if (this.state.targetLogScale >= LOG_SCALE_MAX - 0.25) {
        this.state.tourMode = false;
      }
    }

    // Smoothly damp camera parameters
    const damp = 1.0 - Math.exp(-dtSec * 6.5);
    this.state.logScale = THREE.MathUtils.lerp(this.state.logScale, this.state.targetLogScale, damp);
    this.state.yaw = THREE.MathUtils.lerp(this.state.yaw, this.state.targetYaw, damp);
    this.state.pitch = THREE.MathUtils.lerp(this.state.pitch, this.state.targetPitch, damp);

    const S = this.state.logScale;
    const activeLvl = getLevelForLogScale(S);

    // -------------------------------------------------------------------------
    // Floating-Origin Frame Visibility & Coordinate Bridging Across 7 Levels
    // -------------------------------------------------------------------------
    const wSolar = smoothWindow(S, -10.0, -1.2, 1.05);
    const wLocalBubble = smoothWindow(S, 0.2, 3.65, 0.68);
    const wMilkyWay = smoothWindow(S, 3.1, 6.2, 0.65);
    const wLocalGroup = smoothWindow(S, 5.7, 7.35, 0.55);
    const wSupercluster = smoothWindow(S, 6.9, 9.05, 0.55);
    const wCosmicWeb = smoothWindow(S, 8.6, 12.0, 0.65);

    this.solarSystemWrapper.visible = wSolar > 0.02;
    this.milkyWayRig.localBubbleRoot.visible = wLocalBubble > 0.02 || this.state.nightSkyMode;
    this.milkyWayRig.mwRoot.visible = wMilkyWay > 0.02 || this.state.nightSkyMode;
    this.cosmicWebRig.localGroupRoot.visible = wLocalGroup > 0.02;
    this.cosmicWebRig.superclusterRoot.visible = wSupercluster > 0.02;
    this.cosmicWebRig.cosmicWebRoot.visible = wCosmicWeb > 0.02;

    // Auto-exposure calibration based on solar distance
    const distFromSunAU = Math.pow(10, S) / AU_TO_LY;
    const exposure = computeAutoExposure(distFromSunAU, this.state.autoExposure);

    // Update active physics rigs
    this.solarSystemRig.update(this.simYears, this.elapsedTime, this.camera, exposure, {
      showSolarWind: this.state.showSolarWind && this.state.showZodiacalDust,
      emitterStrength: this.state.emitterStrength,
      emitterRadiusAU: this.state.emitterRadiusAU,
      oortTideBoost: this.state.oortTideBoost,
      darkEnergyFactor: this.state.darkEnergyFactor,
      dtVisual: this.state.paused ? 0 : dtSec * this.state.timeScale,
    });

    this.milkyWayRig.update(this.elapsedTime, {
      nfwHalo: this.state.showNfwHalo,
      hollowCore: this.state.hollowCore,
      fermiBubbles: this.state.showFermiBubbles,
      exposure,
    });

    this.cosmicWebRig.update(this.elapsedTime, {
      darkEnergyFactor: this.state.darkEnergyFactor,
      exposure,
      showCmbDipole: this.state.showCmbDipole,
    });

    // Apply 60.2° Ecliptic-to-Galactic tilt smoothly as we zoom from Solar System out to Local Bubble!
    const tiltBlend = THREE.MathUtils.smoothstep(S, -1.6, 0.8);
    this.solarSystemWrapper.rotation.x = ECLIPTIC_TO_GALACTIC_TILT_RAD * tiltBlend;

    // -------------------------------------------------------------------------
    // Floating-Origin Camera Orbit Radius Normalized per Hierarchical Frame
    // -------------------------------------------------------------------------
    if (this.state.nightSkyMode) {
      // Interior "Night Sky View from Earth": sit at Earth & look outward through tilted Milky Way
      this.solarSystemRig.getBodyWorldPos('earth', this._earthPos);
      this.camera.position.copy(this._earthPos).add(new THREE.Vector3(0, 0.9, 0));
      const lookDir = new THREE.Vector3(
        Math.cos(this.state.pitch) * Math.cos(this.state.yaw),
        Math.sin(this.state.pitch),
        Math.cos(this.state.pitch) * Math.sin(this.state.yaw)
      );
      this.camera.lookAt(this._lookAtPos.copy(this.camera.position).add(lookDir));
      // Orient Milky Way band overhead along 60.2 deg ecliptic plane
      this.milkyWayRig.mwRoot.position.copy(this.milkyWayRig.sunGalacticPos).negate().multiplyScalar(0.8);
      this.milkyWayRig.mwRoot.scale.setScalar(18.0);
      this.milkyWayRig.mwRoot.rotation.x = ECLIPTIC_TO_GALACTIC_TILT_RAD;
      this.milkyWayRig.localBubbleRoot.position.set(0, 0, 0);
      this.milkyWayRig.localBubbleRoot.scale.setScalar(2.4);
      this.milkyWayRig.localBubbleRoot.rotation.x = ECLIPTIC_TO_GALACTIC_TILT_RAD;
    } else {
      // Restore unskewed group transforms
      this.milkyWayRig.mwRoot.position.set(0, 0, 0);
      this.milkyWayRig.mwRoot.scale.setScalar(1.0);
      this.milkyWayRig.mwRoot.rotation.set(0, 0, 0);
      this.milkyWayRig.localBubbleRoot.position.set(0, 0, 0);
      this.milkyWayRig.localBubbleRoot.scale.setScalar(1.0);
      this.milkyWayRig.localBubbleRoot.rotation.set(0, 0, 0);

      // Compute exact normalized orbit radius in active frame units
      let orbitDist = 32;
      this._targetWorldPos.set(0, 0, 0);

      if (S < -1.0) {
        // Levels 7 & 6: Solar System frame (10^-9.6 to 10^-1 ly)
        // Map S from -9.6..-1.0 into ~0.95 -> ~420 world units smoothly
        const normT = THREE.MathUtils.clamp((S - LOG_SCALE_MIN) / (-1.0 - LOG_SCALE_MIN), 0, 1);
        orbitDist = 1.05 * Math.pow(460, normT);
        if (this.state.targetBodyId && this.state.targetBodyId !== 'milky-way' && this.state.targetBodyId !== 'andromeda-m31') {
          this.solarSystemRig.getBodyWorldPos(this.state.targetBodyId, this._targetWorldPos);
        }
        // Rescale Solar System seamlessly as we exit toward Local Bubble
        const exitShrink = 1.0 - THREE.MathUtils.smoothstep(S, -1.8, 0.25) * 0.85;
        this.solarSystemWrapper.scale.setScalar(exitShrink);
      } else if (S < 3.4) {
        // Level 5: Orion-Cygnus Local Bubble (1 unit = 1 ly -> S = log10(ly))
        this.solarSystemWrapper.scale.setScalar(0.08);
        orbitDist = THREE.MathUtils.clamp(Math.pow(10, S) * 0.45, 2.5, 920);
      } else if (S < 6.0) {
        // Level 4: Milky Way Galaxy (1 unit = 1 kly)
        orbitDist = THREE.MathUtils.clamp(Math.pow(10, S - 3.0) * 1.15, 2.8, 720);
        // Center smoothly on Sgr A* as we enter Level 4, or Solar Beacon at edge
        if (this.state.targetBodyId === 'earth' || this.state.targetBodyId === 'sun') {
          const toCenterBlend = THREE.MathUtils.smoothstep(S, 3.45, 4.4);
          this._targetWorldPos.copy(this.milkyWayRig.sunGalacticPos).lerp(this._mwCenterPos, toCenterBlend);
        }
      } else if (S < 7.15) {
        // Level 3: Local Group (1 unit = 100 kly -> 10^5 ly)
        orbitDist = THREE.MathUtils.clamp(Math.pow(10, S - 5.0) * 1.2, 8.0, 260);
        if (this.state.targetBodyId === 'andromeda-m31') {
          this._targetWorldPos.copy(this.cosmicWebRig.m31Group.position);
        } else {
          this._targetWorldPos.copy(this.cosmicWebRig.m31Group.position).multiplyScalar(0.35);
        }
      } else if (S < 8.9) {
        // Level 2: Laniakea & Virgo Superclusters (1 unit = 1 Mly -> 10^6 ly)
        orbitDist = THREE.MathUtils.clamp(Math.pow(10, S - 6.0) * 1.15, 16.0, 950);
        this._targetWorldPos.set(-90, -18, 55);
      } else {
        // Level 1: Observable Universe & Cosmic Web (1 unit = 100 Mly -> 10^8 ly)
        orbitDist = THREE.MathUtils.clamp(Math.pow(10, S - 8.0) * 1.15, 14.0, 1450);
        this._targetWorldPos.set(0, 0, 0);
      }

      const cosP = Math.cos(this.state.pitch);
      this._desiredCamPos.set(
        this._targetWorldPos.x + orbitDist * cosP * Math.cos(this.state.yaw),
        this._targetWorldPos.y + orbitDist * Math.sin(this.state.pitch),
        this._targetWorldPos.z + orbitDist * cosP * Math.sin(this.state.yaw)
      );
      this.camera.position.copy(this._desiredCamPos);
      this.camera.lookAt(this._targetWorldPos);
    }

    this.composer.render();

    // Push Telemetry to React HUD (~10 Hz)
    if (now - this._lastTelemetryPush >= 95 && this.onTelemetry) {
      this._lastTelemetryPush = now;
      const spanLy = Math.pow(10, S);
      const bodyTelemetry = this.solarSystemRig.getBodyTelemetry(this.state.targetBodyId, {
        darkEnergyFactor: this.state.darkEnergyFactor,
      });

      // Galactic Stability Telemetry (8.178 kpc solar circle)
      const galEval = evaluateGalacticPotential(8.178, 0.021, {
        nfwHaloEnabled: this.state.showNfwHalo,
        hollowCoreEnabled: this.state.hollowCore,
        darkEnergyFactor: this.state.darkEnergyFactor,
        emitterStrength: this.state.emitterStrength,
      });
      const solarV = this.state.hollowCore ? 265.0 : 228.0;
      const galEnergy = computeSpecificOrbitalEnergy(solarV, galEval.phi);

      this.onTelemetry({
        level: activeLvl,
        logScale: S,
        spanLy,
        distFromSunAU,
        exposure,
        fps: this._currentFps,
        frameMs: Math.round(dtMs * 10) / 10,
        hubbleV: hubbleRecessionVelocity(spanLy),
        body: bodyTelemetry,
        galactic: {
          vCirc: galEval.vCirc,
          vEsc: galEval.vEsc,
          aNet: galEval.aNet,
          energy: galEnergy,
        },
      });
    }
  };

  dispose() {
    this.disposed = true;
    const dom = this.renderer.domElement;
    dom.removeEventListener('pointerdown', this._onPointerDown);
    window.removeEventListener('pointermove', this._onPointerMove);
    window.removeEventListener('pointerup', this._onPointerUp);
    dom.removeEventListener('wheel', this._onWheel);
    window.removeEventListener('resize', this._onResize);
    this.composer.dispose();
    this.renderer.dispose();
    if (dom.parentNode === this.container) {
      this.container.removeChild(dom);
    }
  }
}
