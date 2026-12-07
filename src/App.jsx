import { useCallback, useEffect, useRef, useState } from 'react';
import { CelestialInspector } from './components/CelestialInspector.jsx';
import { ScaleCaption } from './components/ScaleCaption.jsx';
import { TopTimeHeader } from './components/TopTimeHeader.jsx';
import { UnifiedTimelineDock } from './components/UnifiedTimelineDock.jsx';
import { CosmicEngine } from './engine/CosmicEngine.js';
import { COSMIC_LEVELS } from './physics/constants.js';

export default function App() {
  const mountRef = useRef(null);
  const labelsRef = useRef(null);
  const engineRef = useRef(null);

  const [telemetry, setTelemetry] = useState(null);
  const [activePresetId, setActivePresetId] = useState(null);
  const [inspectorOpen, setInspectorOpen] = useState(true);
  const [hudHidden, setHudHidden] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);

  const [settings, setSettings] = useState({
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
  });

  useEffect(() => {
    const container = mountRef.current;
    const labels = labelsRef.current;
    if (!container) return undefined;

    const engine = new CosmicEngine(container, labels, (snap) => {
      setTelemetry(snap);
    });
    engineRef.current = engine;

    const onFsChange = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFsChange);

    return () => {
      document.removeEventListener('fullscreenchange', onFsChange);
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  const handleUpdateSettings = useCallback((patch) => {
    setSettings((prev) => {
      const next = { ...prev, ...patch };
      engineRef.current?.updateSettings(patch);
      return next;
    });
  }, []);

  const handleSelectLevel = useCallback((lvl) => {
    setActivePresetId(null);
    engineRef.current?.updateSettings({ nightSkyMode: false, tourMode: false });
    engineRef.current?.setTargetLogScale(lvl.defaultLog);
    setSettings((prev) => ({ ...prev, nightSkyMode: false, tourMode: false }));
  }, []);

  const handleStepLevel = useCallback(
    (dir) => {
      const curLvl = telemetry?.level?.level ?? 6;
      const targetNum = Math.min(7, Math.max(1, curLvl + dir));
      const found = COSMIC_LEVELS.find((l) => l.level === targetNum);
      if (found) handleSelectLevel(found);
    },
    [telemetry?.level?.level, handleSelectLevel]
  );

  const handleSelectBody = useCallback((body) => {
    setActivePresetId(null);
    const zoomScale =
      body.id === 'sun'
        ? -6.65
        : body.id === 'jupiter' || body.id === 'saturn'
          ? -6.45
          : -7.15;
    engineRef.current?.focusBody(body.id, zoomScale);
    setSettings((prev) => ({ ...prev, targetBodyId: body.id, nightSkyMode: false, tourMode: false }));
  }, []);

  const handleFocusGalaxy = useCallback((id, logScale) => {
    setActivePresetId(null);
    engineRef.current?.focusBody(id, logScale);
    setSettings((prev) => ({ ...prev, targetBodyId: id, nightSkyMode: false, tourMode: false }));
  }, []);

  const handleRunPreset = useCallback((preset) => {
    setActivePresetId(preset.id);
    engineRef.current?.applyPreset(preset);
    setSettings((prev) => ({
      ...prev,
      ...preset.config,
      targetBodyId: preset.targetBody || 'earth',
      nightSkyMode: false,
    }));
  }, []);

  const toggleFullscreen = useCallback(() => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen?.().catch(() => {});
    } else {
      document.exitFullscreen?.().catch(() => {});
    }
  }, []);

  // Keyboard shortcuts matching Big Bang feel (Space Play/Pause, H Showcase, F Fullscreen, -/+ Zoom)
  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.target.tagName === 'INPUT') return;
      if (e.code === 'Space') {
        e.preventDefault();
        handleUpdateSettings({ paused: !settings.paused });
      } else if (e.key === 'h' || e.key === 'H') {
        setHudHidden((h) => !h);
      } else if (e.key === 'f' || e.key === 'F') {
        toggleFullscreen();
      } else if (e.key === '=' || e.key === '+') {
        engineRef.current?.stepZoom(-0.45);
      } else if (e.key === '-' || e.key === '_') {
        engineRef.current?.stepZoom(0.45);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleUpdateSettings, settings.paused, toggleFullscreen]);

  const currentLogScale = telemetry?.logScale ?? -3.65;

  return (
    <main className="cosmos-viewport">
      <div ref={mountRef} className="webgl-canvas-mount" />
      <div ref={labelsRef} className="floating-labels-layer" />

      <div className="hud-overlay">
        <TopTimeHeader telemetry={telemetry} />

        <div className="hud-bottom-stack">
          <ScaleCaption telemetry={telemetry} nightSkyMode={settings.nightSkyMode} />

          <UnifiedTimelineDock
            telemetry={telemetry}
            logScale={currentLogScale}
            onLogScaleChange={(v) => {
              engineRef.current?.updateSettings({ tourMode: false });
              engineRef.current?.setTargetLogScale(v);
            }}
            onStepZoom={(delta) => engineRef.current?.stepZoom(delta)}
            isPlaying={!settings.paused}
            onTogglePlay={() => handleUpdateSettings({ paused: !settings.paused })}
            speed={settings.timeScale}
            onSpeedChange={(spd) => handleUpdateSettings({ timeScale: spd, paused: false })}
            onSelectLevel={handleSelectLevel}
            onPrevLevel={() => handleStepLevel(1)}
            onNextLevel={() => handleStepLevel(-1)}
            nightSkyMode={settings.nightSkyMode}
            onToggleNightSky={() =>
              handleUpdateSettings({ nightSkyMode: !settings.nightSkyMode, tourMode: false })
            }
            inspectorOpen={inspectorOpen}
            onToggleInspector={() => setInspectorOpen((o) => !o)}
            hudHidden={hudHidden}
            onToggleHud={() => setHudHidden((h) => !h)}
            isFullscreen={isFullscreen}
            onToggleFullscreen={toggleFullscreen}
          />
        </div>
      </div>

      {hudHidden && (
        <button
          type="button"
          className="hud-restore-btn"
          onClick={() => setHudHidden(false)}
        >
          Show Controls (H)
        </button>
      )}

      <CelestialInspector
        isOpen={inspectorOpen}
        hudHidden={hudHidden}
        telemetry={telemetry}
        settings={settings}
        activePresetId={activePresetId}
        onSelectBody={handleSelectBody}
        onUpdateSettings={handleUpdateSettings}
        onRunPreset={handleRunPreset}
        onFocusGalaxy={handleFocusGalaxy}
      />
    </main>
  );
}
