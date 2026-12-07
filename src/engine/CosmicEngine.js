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

function smoothWindow(x, min, max, fade = 0.65) {
  const inUp = THREE.MathUtils.smoothstep(x, min - fade, min + fade * 0.5);
  const outDown = 1.0 - THREE.MathUtils.smoothstep(x, max - fade * 0.5, max + fade);
  return THREE.MathUtils.clamp(inUp * outDown, 0, 1);
}

export class CosmicEngine {
  constructor(container, labelsContainer, onTelemetry) {
    this.container = container;
    this.labelsContainer = labelsContainer;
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
    this.renderer.toneMappingExposure = 1.02;
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x020308);
    this.camera = new THREE.PerspectiveCamera(46, width / height, 0.02, 50000);

    this.scene.add(this._createInfiniteStarSphere());

    this.composer = new EffectComposer(this.renderer);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.bloomPass = new UnrealBloomPass(
      new THREE.Vector2(Math.max(1, Math.floor(width / 2)), Math.max(1, Math.floor(height / 2))),
      0.32,
      0.48,
      0.85
    );
    this.composer.addPass(this.bloomPass);
    this.composer.addPass(new OutputPass());

    // Floating HUD Label Registry (zero React churn!)
    this._labels = [];
    const registerLabel = (text, object3d, kind = 'star', priority = 50, domain = 'global') => {
      if (!this.labelsContainer) return;
      const el = document.createElement('div');
      el.className = `space-label ${kind}`;
      el.textContent = text;
      this.labelsContainer.appendChild(el);
      this._labels.push({ el, object3d, priority, domain, kind });
    };

    const regSolar = (t, o, k, p) => registerLabel(t, o, k, p, 'solar');
    const regMW = (t, o, k, p) => registerLabel(t, o, k, p, k === 'local-star' || k === 'nebula' ? 'local' : 'mw');
    const regWeb = (t, o, k, p, dom = 'cw') => registerLabel(t, o, k, p, dom);

    this.solarSystemRig = createSolarSystemRig(regSolar);
    this.milkyWayRig = createMilkyWayAndLocalBubbleRig(regMW);
    this.cosmicWebRig = createCosmicScaleWebRig(regWeb);

    this.solarSystemWrapper = new THREE.Group();
    this.solarSystemWrapper.add(this.solarSystemRig.root);
    this.scene.add(this.solarSystemWrapper);
    this.scene.add(this.milkyWayRig.localBubbleRoot);
    this.scene.add(this.milkyWayRig.mwRoot);
    this.scene.add(this.cosmicWebRig.localGroupRoot);
    this.scene.add(this.cosmicWebRig.superclusterRoot);
    this.scene.add(this.cosmicWebRig.cosmicWebRoot);

    this.state = {
      logScale: -3.65,
      targetLogScale: -3.65,
      yaw: 0.65,
      pitch: 0.42,
      targetYaw: 0.65,
      targetPitch: 0.42,
      targetBodyId: 'sun',
      nightSkyMode: false,
      paused: false,
      timeScale: 1.0,
      scaleMode: 'orrery',
      autoExposure: true,
      showSolarWind: true,
      showFermiBubbles: true,
      showNfwHalo: true,
      hollowCore: false,
      showCmbDipole: false,
      showLabels: true,
      darkEnergyFactor: 1.0,
      emitterStrength: 0.0,
      oortTideBoost: 1.0,
      tourMode: false,
    };

    this.elapsedTime = 0;
    this._lastTime = performance.now();
    this._fpsAccum = 0;
    this._fpsFrames = 0;
    this._currentFps = 60;
    this._lastTelemetryPush = 0;

    this._targetWorldPos = new THREE.Vector3();
    this._earthPos = new THREE.Vector3();
    this._mwCenterPos = new THREE.Vector3();
    this._desiredCamPos = new THREE.Vector3();
    this._lookAtPos = new THREE.Vector3();
    this._projVec = new THREE.Vector3();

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
      const b = 0.22 + Math.random() * 0.62;
      col[i * 3 + 0] = b * 0.9;
      col[i * 3 + 1] = b * 0.94;
      col[i * 3 + 2] = b;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    return new THREE.Points(
      geo,
      new THREE.PointsMaterial({ size: 12, vertexColors: true, transparent: true, opacity: 0.55, depthWrite: false })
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

  _updateLabels(wSolar, wLocal, wMW, wLG, wSC, wCW) {
    if (!this.labelsContainer) return;
    if (!this.state.showLabels) {
      this.labelsContainer.style.display = 'none';
      return;
    }
    this.labelsContainer.style.display = 'block';
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;

    for (let i = 0; i < this._labels.length; i++) {
      const lbl = this._labels[i];
      let domAlpha = 0;
      if (lbl.domain === 'solar') domAlpha = wSolar;
      else if (lbl.domain === 'local') domAlpha = wLocal;
      else if (lbl.domain === 'mw') domAlpha = wMW;
      else if (lbl.domain === 'lg') domAlpha = wLG;
      else if (lbl.domain === 'sc') domAlpha = wSC;
      else domAlpha = wCW;

      if (domAlpha < 0.25) {
        lbl.el.style.opacity = '0';
        continue;
      }

      lbl.object3d.getWorldPosition(this._projVec);
      this._projVec.project(this.camera);

      if (this._projVec.z > 1.0 || this._projVec.z < -1.0) {
        lbl.el.style.opacity = '0';
        continue;
      }

      const sx = (this._projVec.x * 0.5 + 0.5) * w;
      const sy = (-this._projVec.y * 0.5 + 0.5) * h;
      if (sx < 30 || sx > w - 40 || sy < 48 || sy > h - 85) {
        lbl.el.style.opacity = '0';
        continue;
      }

      lbl.el.style.transform = `translate3d(${sx.toFixed(1)}px, ${sy.toFixed(1)}px, 0)`;
      lbl.el.style.opacity = String((domAlpha * 0.88).toFixed(2));
    }
  }

  _animate = () => {
    if (this.disposed) return;
    requestAnimationFrame(this._animate);

    const now = performance.now();
    const dtMs = Math.min(60, now - this._lastTime);
    const dtSec = dtMs / 1000;
    this._lastTime = now;

    this._fpsAccum += dtMs;
    this._fpsFrames += 1;
    if (this._fpsAccum >= 450) {
      this._currentFps = Math.round((this._fpsFrames * 1000) / this._fpsAccum);
      this._fpsAccum = 0;
      this._fpsFrames = 0;
    }

    const activeDt = this.state.paused ? 0 : dtSec;
    if (!this.state.paused) {
      this.elapsedTime += dtSec * this.state.timeScale;
    }

    if (this.state.tourMode) {
      this.state.targetLogScale += dtSec * 0.40;
      this.state.targetYaw += dtSec * 0.12;
      if (this.state.targetLogScale >= LOG_SCALE_MAX - 0.25) {
        this.state.tourMode = false;
      }
    }

    const damp = 1.0 - Math.exp(-dtSec * 6.5);
    this.state.logScale = THREE.MathUtils.lerp(this.state.logScale, this.state.targetLogScale, damp);
    this.state.yaw = THREE.MathUtils.lerp(this.state.yaw, this.state.targetYaw, damp);
    this.state.pitch = THREE.MathUtils.lerp(this.state.pitch, this.state.targetPitch, damp);

    const S = this.state.logScale;
    const activeLvl = getLevelForLogScale(S);

    const wSolar = smoothWindow(S, -10.0, -0.9, 0.95);
    const wLocalBubble = smoothWindow(S, 0.25, 3.65, 0.65);
    // Level 4 (Milky Way) and Level 3 (Local Group) share 1 unit = 1 kly seamlessly!
    // So the ONE Milky Way stays visible across BOTH L4 & L3, fading out ONLY as Level 2 Superclusters appear!
    const wMilkyWay = smoothWindow(S, 3.1, 7.15, 0.55);
    const wLocalGroup = smoothWindow(S, 5.4, 7.15, 0.55);
    const wSupercluster = smoothWindow(S, 6.9, 9.05, 0.55);
    const wCosmicWeb = smoothWindow(S, 8.6, 12.0, 0.65);

    this.solarSystemWrapper.visible = wSolar > 0.02;
    this.milkyWayRig.localBubbleRoot.visible = wLocalBubble > 0.02 || this.state.nightSkyMode;
    this.milkyWayRig.mwRoot.visible = wMilkyWay > 0.02 || this.state.nightSkyMode;
    this.cosmicWebRig.localGroupRoot.visible = wLocalGroup > 0.02;
    this.cosmicWebRig.superclusterRoot.visible = wSupercluster > 0.02;
    this.cosmicWebRig.cosmicWebRoot.visible = wCosmicWeb > 0.02;

    const distFromSunAU = Math.pow(10, S) / AU_TO_LY;
    const exposure = computeAutoExposure(distFromSunAU, this.state.autoExposure);

    const tiltBlend = THREE.MathUtils.smoothstep(S, -1.6, 0.8);
    this.solarSystemWrapper.rotation.x = ECLIPTIC_TO_GALACTIC_TILT_RAD * tiltBlend;

    if (this.state.nightSkyMode) {
      this.solarSystemRig.getBodyWorldPos('earth', this._earthPos);
      this.camera.position.copy(this._earthPos).add(new THREE.Vector3(0, 0.95, 0));
      const lookDir = new THREE.Vector3(
        Math.cos(this.state.pitch) * Math.cos(this.state.yaw),
        Math.sin(this.state.pitch),
        Math.cos(this.state.pitch) * Math.sin(this.state.yaw)
      );
      this.camera.lookAt(this._lookAtPos.copy(this.camera.position).add(lookDir));
      this.milkyWayRig.mwRoot.position.copy(this.milkyWayRig.sunGalacticPos).negate().multiplyScalar(0.8);
      this.milkyWayRig.mwRoot.scale.setScalar(18.0);
      this.milkyWayRig.mwRoot.rotation.x = ECLIPTIC_TO_GALACTIC_TILT_RAD;
      this.milkyWayRig.localBubbleRoot.position.set(0, 0, 0);
      this.milkyWayRig.localBubbleRoot.scale.setScalar(2.4);
      this.milkyWayRig.localBubbleRoot.rotation.x = ECLIPTIC_TO_GALACTIC_TILT_RAD;
    } else {
      this.milkyWayRig.mwRoot.position.set(0, 0, 0);
      this.milkyWayRig.mwRoot.scale.setScalar(1.0);
      this.milkyWayRig.mwRoot.rotation.set(0, 0, 0);
      this.milkyWayRig.localBubbleRoot.position.set(0, 0, 0);
      this.milkyWayRig.localBubbleRoot.scale.setScalar(1.0);
      this.milkyWayRig.localBubbleRoot.rotation.set(0, 0, 0);

      let orbitDist = 36;
      this._targetWorldPos.set(0, 0, 0);

      if (S < -1.0) {
        const normT = THREE.MathUtils.clamp((S - LOG_SCALE_MIN) / (-1.0 - LOG_SCALE_MIN), 0, 1);
        orbitDist = 1.05 * Math.pow(360, normT);
        if (this.state.targetBodyId && this.state.targetBodyId !== 'milky-way' && this.state.targetBodyId !== 'andromeda-m31') {
          this.solarSystemRig.getBodyWorldPos(this.state.targetBodyId, this._targetWorldPos);
        }
        const exitShrink = 1.0 - THREE.MathUtils.smoothstep(S, -1.8, 0.25) * 0.85;
        this.solarSystemWrapper.scale.setScalar(exitShrink);
      } else if (S < 3.4) {
        this.solarSystemWrapper.scale.setScalar(0.08);
        orbitDist = THREE.MathUtils.clamp(Math.pow(10, S) * 0.45, 3.0, 1200);
      } else if (S < 7.15) {
        // Unified Level 4 Milky Way + Level 3 Local Group (1 unit = 1 kly)!
        // S=4.9 -> orbitDist=91; S=6.0 -> orbitDist=1,150; S=6.68 (Local Group) -> orbitDist=5,500
        orbitDist = THREE.MathUtils.clamp(Math.pow(10, S - 3.0) * 1.15, 3.0, 14000);
        if (S < 5.4 && (this.state.targetBodyId === 'earth' || this.state.targetBodyId === 'sun')) {
          const toCenterBlend = THREE.MathUtils.smoothstep(S, 3.45, 4.4);
          this._targetWorldPos.copy(this.milkyWayRig.sunGalacticPos).lerp(this._mwCenterPos, toCenterBlend);
        } else if (this.state.targetBodyId === 'andromeda-m31') {
          this._targetWorldPos.copy(this.cosmicWebRig.m31Group.position);
        } else if (S >= 5.8) {
          this._targetWorldPos.copy(this.cosmicWebRig.m31Group.position).multiplyScalar(0.35);
        }
      } else if (S < 8.9) {
        orbitDist = THREE.MathUtils.clamp(Math.pow(10, S - 6.0) * 1.15, 16.0, 950);
        this._targetWorldPos.set(-90, -18, 55);
      } else {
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

    const distToFocus = this.camera.position.distanceTo(this._targetWorldPos);
    const focusedRadius = this.solarSystemRig.getBodyRadius(this.state.targetBodyId);

    this.solarSystemRig.update(activeDt, this.elapsedTime, this.state.timeScale, exposure, this.camera, {
      solarOpacity: wSolar,
      showSolarWind: this.state.showSolarWind,
      emitterStrength: this.state.emitterStrength,
      darkEnergyFactor: this.state.darkEnergyFactor,
      oortTideBoost: this.state.oortTideBoost,
      distToFocus,
      focusedRadius,
      logScale: S,
    });

    this.milkyWayRig.update(activeDt, this.elapsedTime, this.state.timeScale, {
      nfwHalo: this.state.showNfwHalo,
      hollowCore: this.state.hollowCore,
      fermiBubbles: this.state.showFermiBubbles,
      exposure,
      mwOpacity: this.state.nightSkyMode ? 1.0 : wMilkyWay,
      lbOpacity: this.state.nightSkyMode ? 1.0 : wLocalBubble,
    });

    this.cosmicWebRig.update(this.elapsedTime, {
      darkEnergyFactor: this.state.darkEnergyFactor,
      exposure,
      showCmbDipole: this.state.showCmbDipole,
      lgOpacity: wLocalGroup,
      scOpacity: wSupercluster,
      cwOpacity: wCosmicWeb,
    });

    this.composer.render();
    this._updateLabels(wSolar, wLocalBubble, wMilkyWay, wLocalGroup, wSupercluster, wCosmicWeb);

    if (now - this._lastTelemetryPush >= 95 && this.onTelemetry) {
      this._lastTelemetryPush = now;
      const spanLy = Math.pow(10, S);
      const bodyTelemetry = this.solarSystemRig.getBodyTelemetry(this.state.targetBodyId, {
        darkEnergyFactor: this.state.darkEnergyFactor,
      });

      const galEval = evaluateGalacticPotential(8.178, 0.021, {
        nfwHaloEnabled: this.state.showNfwHalo,
        hollowCoreEnabled: this.state.hollowCore,
        darkEnergyFactor: this.state.darkEnergyFactor,
        emitterStrength: this.state.emitterStrength,
      });
      const galEnergy = computeSpecificOrbitalEnergy(this.state.hollowCore ? 265.0 : 228.0, galEval.phi);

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
    if (this.labelsContainer) this.labelsContainer.innerHTML = '';
    this.composer.dispose();
    this.renderer.dispose();
    if (dom.parentNode === this.container) {
      this.container.removeChild(dom);
    }
  }
}
